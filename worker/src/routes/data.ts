import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireUnlocked } from '../lib/auth';
import { body, HttpError } from '../lib/http';
import { newId } from '../lib/crypto';
import { rateLimit } from '../lib/ratelimit';
import { consumeCode, issueCode } from '../lib/codes';
import { mails, sendMail } from '../lib/email';
import { toDebt, toPayment, type DebtRow, type PaymentRow, type UserRow } from '../lib/db';
import { reward } from '../lib/gamify';
import {
  CATEGORIES,
  dueOf,
  isFinished,
  levelOf,
  orderForStrategy,
  todayBR,
  totalInstallments,
  XP,
  type AchievementCode,
} from '../../../shared/finance';

export const data = new Hono<AppEnv>();
data.use('*', requireUnlocked);

const debtSchema = z
  .object({
    name: z.string().trim().min(1, 'Dê um nome para a dívida.').max(60),
    category: z.enum(Object.keys(CATEGORIES) as [keyof typeof CATEGORIES, ...(keyof typeof CATEGORIES)[]]),
    kind: z.enum(['unica', 'parcelada', 'recorrente', 'anual']),
    amountCents: z.number().int().min(1, 'Informe o valor.').max(100_000_000_00),
    installments: z.number().int().min(1).max(600).nullable().optional(),
    paidCount: z.number().int().min(0).max(600).optional(),
    firstDue: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.'),
    interestMonthly: z.number().min(0).max(30).optional(),
    creditor: z.string().trim().max(60).nullable().optional(),
  })
  .refine((d) => d.kind !== 'parcelada' || (d.installments ?? 0) >= 2, { message: 'Parcelada precisa de 2 parcelas ou mais.' })
  .refine((d) => d.kind !== 'parcelada' || (d.paidCount ?? 0) < (d.installments ?? 0), { message: 'Parcelas já pagas devem ser menores que o total.' });

async function getUser(c: any, userId: string) {
  const u = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first() as UserRow | null;
  if (!u) throw new HttpError(404, 'Conta não encontrada.', 'NO_USER');
  return u;
}

// Carga inicial única: tudo o que o app precisa em uma ida ao servidor
data.get('/bootstrap', async (c) => {
  const { userId } = c.get('auth');
  const [u, debts, payments, ach, score, pk] = await Promise.all([
    getUser(c, userId),
    c.env.DB.prepare('SELECT * FROM debts WHERE user_id = ? ORDER BY created_at DESC').bind(userId).all<DebtRow>(),
    c.env.DB.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY paid_at DESC LIMIT 200').bind(userId).all<PaymentRow>(),
    c.env.DB.prepare('SELECT code, unlocked_at FROM achievements WHERE user_id = ?').bind(userId).all<{ code: string; unlocked_at: number }>(),
    c.env.DB.prepare('SELECT score, fetched_at, provider FROM score_snapshots WHERE user_id = ? ORDER BY fetched_at DESC LIMIT 12').bind(userId).all(),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM passkeys WHERE user_id = ?').bind(userId).first<{ n: number }>(),
  ]);
  return c.json({
    user: {
      name: u.name,
      email: u.email,
      incomeCents: u.income_cents,
      xp: u.xp,
      level: levelOf(u.xp),
      streak: u.streak,
      bestStreak: u.best_streak,
      cpfLinked: !!u.cpf_hash,
      cpfLast2: u.cpf_last2,
      passkeys: pk?.n ?? 0,
      createdAt: u.created_at,
    },
    debts: debts.results.map(toDebt),
    payments: payments.results.map(toPayment),
    achievements: ach.results,
    scoreHistory: score.results,
  });
});

data.put('/me', async (c) => {
  const { userId } = c.get('auth');
  const d = await body(
    c,
    z.object({ name: z.string().trim().min(2).max(80).optional(), incomeCents: z.number().int().min(0).max(100_000_000_00).optional() }),
  );
  if (d.name !== undefined) await c.env.DB.prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ?').bind(d.name, Date.now(), userId).run();
  let r = null;
  if (d.incomeCents !== undefined) {
    await c.env.DB.prepare('UPDATE users SET income_cents = ?, updated_at = ? WHERE id = ?').bind(d.incomeCents, Date.now(), userId).run();
    if (d.incomeCents > 0) r = await reward(c.env, userId, 0, ['orcamento']);
  }
  return c.json({ ok: true, reward: r });
});

// Exclusão da conta: exige um código de 6 dígitos enviado ao e-mail (válido por 5 minutos)
data.post('/me/delete-code', async (c) => {
  const { userId } = c.get('auth');
  const u = await getUser(c, userId);
  await rateLimit(c.env, `mail:${u.email}`, 4, 15 * 60_000, 'Muitos e-mails enviados. Aguarde alguns minutos.');
  const { token } = await issueCode(c.env, userId, 'delete', 'code');
  await sendMail(c.env, mails.deleteAccount(c.env, u.email, u.name, token));
  return c.json({ ok: true, email: u.email, expiresInSec: 300 });
});

data.delete('/me', async (c) => {
  const { userId } = c.get('auth');
  const { code } = await body(c, z.object({ code: z.string().min(6).max(12) }));
  await consumeCode(c.env, userId, 'delete', code);
  await c.env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId).run(); // ON DELETE CASCADE apaga o resto
  return c.json({ ok: true });
});

// ── Dívidas ──────────────────────────────────────────────────────────────
data.post('/debts', async (c) => {
  const { userId } = c.get('auth');
  const d = await body(c, debtSchema);
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM debts WHERE user_id = ?').bind(userId).first<{ n: number }>();
  if ((count?.n ?? 0) >= 300) throw new HttpError(400, 'Limite de dívidas atingido.');
  const id = newId();
  const now = Date.now();
  await c.env.DB.prepare(
    `INSERT INTO debts (id, user_id, name, category, kind, amount_cents, installments, paid_count, first_due, interest_monthly, creditor, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, userId, d.name, d.category, d.kind, d.amountCents, d.kind === 'parcelada' ? d.installments : null,
      d.kind === 'parcelada' ? d.paidCount ?? 0 : 0, d.firstDue, d.interestMonthly ?? 0, d.creditor ?? null, now, now)
    .run();
  const r = await reward(c.env, userId, count?.n ? 0 : XP.firstDebt, ['primeiro_passo']);
  const row = await c.env.DB.prepare('SELECT * FROM debts WHERE id = ?').bind(id).first<DebtRow>();
  return c.json({ debt: toDebt(row!), reward: r }, 201);
});

data.put('/debts/:id', async (c) => {
  const { userId } = c.get('auth');
  const d = await body(c, debtSchema);
  const res = await c.env.DB.prepare(
    `UPDATE debts SET name = ?, category = ?, kind = ?, amount_cents = ?, installments = ?, paid_count = ?, first_due = ?,
       interest_monthly = ?, creditor = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
  )
    .bind(d.name, d.category, d.kind, d.amountCents, d.kind === 'parcelada' ? d.installments : null,
      d.kind === 'parcelada' ? d.paidCount ?? 0 : 0, d.firstDue, d.interestMonthly ?? 0, d.creditor ?? null, Date.now(), c.req.param('id'), userId)
    .run();
  if (!res.meta.changes) throw new HttpError(404, 'Dívida não encontrada.');
  const row = await c.env.DB.prepare('SELECT * FROM debts WHERE id = ?').bind(c.req.param('id')).first<DebtRow>();
  return c.json({ debt: toDebt(row!) });
});

data.delete('/debts/:id', async (c) => {
  const res = await c.env.DB.prepare('DELETE FROM debts WHERE id = ? AND user_id = ?').bind(c.req.param('id'), c.get('auth').userId).run();
  if (!res.meta.changes) throw new HttpError(404, 'Dívida não encontrada.');
  return c.json({ ok: true });
});

/** Encerra uma dívida recorrente/anual (ex.: cancelou a assinatura). */
data.post('/debts/:id/close', async (c) => {
  const res = await c.env.DB.prepare('UPDATE debts SET closed_at = ?, updated_at = ? WHERE id = ? AND user_id = ? AND closed_at IS NULL')
    .bind(Date.now(), Date.now(), c.req.param('id'), c.get('auth').userId)
    .run();
  if (!res.meta.changes) throw new HttpError(404, 'Dívida não encontrada.');
  return c.json({ ok: true });
});

// ── Pagamentos ───────────────────────────────────────────────────────────
data.post('/debts/:id/pay', async (c) => {
  const { userId } = c.get('auth');
  const row = await c.env.DB.prepare('SELECT * FROM debts WHERE id = ? AND user_id = ?').bind(c.req.param('id'), userId).first<DebtRow>();
  if (!row) throw new HttpError(404, 'Dívida não encontrada.');
  const debt = toDebt(row);
  if (isFinished(debt)) throw new HttpError(400, 'Esta dívida já está quitada.', 'ALREADY_PAID');

  const n = debt.paidCount + 1;
  const due = dueOf(debt, n);
  const today = todayBR();
  const onTime = today <= due;
  const u = await getUser(c, userId);
  const streak = onTime ? u.streak + 1 : 0;

  // Atualização condicional (paid_count = ?) evita pagamento duplicado em toques repetidos
  const upd = await c.env.DB.prepare('UPDATE debts SET paid_count = paid_count + 1, updated_at = ? WHERE id = ? AND paid_count = ?')
    .bind(Date.now(), debt.id, debt.paidCount)
    .run();
  if (!upd.meta.changes) throw new HttpError(409, 'Pagamento já registrado.', 'DUPLICATE');
  const paymentId = newId();
  await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO payments (id, user_id, debt_id, debt_name, amount_cents, due_date, paid_at, on_time, installment) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ).bind(paymentId, userId, debt.id, debt.name, debt.amountCents, due, Date.now(), onTime ? 1 : 0, n),
    c.env.DB.prepare('UPDATE users SET streak = ?, best_streak = MAX(best_streak, ?) WHERE id = ?').bind(streak, streak, userId),
  ]);

  const total = totalInstallments(debt);
  const cleared = total !== null && n >= total;
  const codes: AchievementCode[] = ['primeiro_pagamento'];
  if (streak >= 5) codes.push('pontual_5');
  if (streak >= 15) codes.push('pontual_15');
  let xp = XP.payment + (onTime ? XP.onTimeBonus : 0);
  if (cleared) {
    xp += XP.debtCleared;
    codes.push('quitou_1');
    const all = await c.env.DB.prepare('SELECT * FROM debts WHERE user_id = ?').bind(userId).all<DebtRow>();
    const debts = all.results.map(toDebt);
    const finishedFinite = debts.filter((d) => totalInstallments(d) !== null && isFinished(d)).length;
    if (finishedFinite >= 5) codes.push('quitou_5');
    if (orderForStrategy(debts, 'avalanche').length === 0) codes.push('livre');
  }
  const r = await reward(c.env, userId, xp, codes);
  return c.json({ paymentId, onTime, cleared, streak, reward: r });
});

/** Desfaz o último pagamento da dívida (toque errado acontece). Remove o XP concedido pelo pagamento. */
data.post('/debts/:id/undo', async (c) => {
  const { userId } = c.get('auth');
  const last = await c.env.DB.prepare('SELECT * FROM payments WHERE debt_id = ? AND user_id = ? ORDER BY installment DESC LIMIT 1')
    .bind(c.req.param('id'), userId)
    .first<PaymentRow>();
  if (!last) throw new HttpError(400, 'Nenhum pagamento para desfazer.');
  const row = await c.env.DB.prepare('SELECT * FROM debts WHERE id = ?').bind(c.req.param('id')).first<DebtRow>();
  const total = row ? totalInstallments(toDebt(row)) : null;
  const xp = XP.payment + (last.on_time ? XP.onTimeBonus : 0) + (total !== null && last.installment >= total ? XP.debtCleared : 0);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM payments WHERE id = ?').bind(last.id),
    c.env.DB.prepare('UPDATE debts SET paid_count = MAX(0, paid_count - 1), updated_at = ? WHERE id = ?').bind(Date.now(), c.req.param('id')),
    c.env.DB.prepare('UPDATE users SET xp = MAX(0, xp - ?), streak = MAX(0, streak - ?) WHERE id = ?').bind(xp, last.on_time ? 1 : 0, userId),
  ]);
  return c.json({ ok: true });
});
