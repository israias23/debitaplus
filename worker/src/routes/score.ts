import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireUnlocked } from '../lib/auth';
import { body, HttpError } from '../lib/http';
import { decrypt, encrypt, hmac, newId } from '../lib/crypto';
import { rateLimit } from '../lib/ratelimit';
import { activeProvider, nameMatches } from '../lib/score';
import { reward } from '../lib/gamify';
import { isValidCPF, onlyDigits, XP } from '../../../shared/finance';
import type { UserRow } from '../lib/db';

export const score = new Hono<AppEnv>();
score.use('*', requireUnlocked);

const DAY = 86_400_000;

async function history(c: any, userId: string) {
  const r = await c.env.DB.prepare('SELECT score, fetched_at FROM score_snapshots WHERE user_id = ? ORDER BY fetched_at DESC LIMIT 12')
    .bind(userId)
    .all();
  return r.results as { score: number; fetched_at: number }[];
}

async function state(c: any, userId: string) {
  const provider = activeProvider(c.env);
  const u = (await c.env.DB.prepare('SELECT cpf_hash, cpf_last2 FROM users WHERE id = ?').bind(userId).first()) as UserRow;
  const h = await history(c, userId);
  return {
    provider: provider.label,
    configured: provider.configured(c.env),
    linked: !!u.cpf_hash,
    cpfLast2: u.cpf_last2,
    current: h[0] ?? null,
    history: h,
    nextRefreshAt: h[0] ? h[0].fetched_at + DAY : null,
  };
}

async function fetchAndStore(c: any, userId: string) {
  const provider = activeProvider(c.env);
  if (!provider.configured(c.env)) return;
  const u = (await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first()) as UserRow;
  if (!u.cpf_enc) return;
  const cpf = await decrypt(c.env.CPF_ENC_KEY, u.cpf_enc);
  const result = await provider.fetch(c.env, cpf);
  if (!nameMatches(u.name, result.holderName)) {
    await c.env.DB.prepare('UPDATE users SET cpf_enc = NULL, cpf_hash = NULL, cpf_last2 = NULL, score_consent_at = NULL WHERE id = ?').bind(userId).run();
    throw new HttpError(403, 'O CPF informado não pertence ao titular desta conta.', 'CPF_MISMATCH');
  }
  await c.env.DB.prepare('INSERT INTO score_snapshots (id, user_id, provider, score, fetched_at) VALUES (?, ?, ?, ?, ?)')
    .bind(newId(), userId, provider.id, result.score, Date.now())
    .run();
}

score.get('/', async (c) => c.json(await state(c, c.get('auth').userId)));

score.post('/link', async (c) => {
  const { userId } = c.get('auth');
  await rateLimit(c.env, `cpf:${userId}`, 5, DAY);
  const d = await body(c, z.object({ cpf: z.string(), consent: z.literal(true, { message: 'É preciso autorizar a consulta.' }) }));
  const cpf = onlyDigits(d.cpf);
  if (!isValidCPF(cpf)) throw new HttpError(400, 'CPF inválido.', 'CPF_INVALID');
  const cpfHash = await hmac(c.env.SESSION_SECRET, `cpf:${cpf}`);
  const taken = await c.env.DB.prepare('SELECT id FROM users WHERE cpf_hash = ? AND id != ?').bind(cpfHash, userId).first();
  if (taken) throw new HttpError(409, 'Este CPF já está vinculado a outra conta.', 'CPF_TAKEN');
  await c.env.DB.prepare('UPDATE users SET cpf_enc = ?, cpf_hash = ?, cpf_last2 = ?, score_consent_at = ?, updated_at = ? WHERE id = ?')
    .bind(await encrypt(c.env.CPF_ENC_KEY, cpf), cpfHash, cpf.slice(-2), Date.now(), Date.now(), userId)
    .run();
  await fetchAndStore(c, userId);
  const st = await state(c, userId);
  // XP só quando o score foi de fato obtido no bureau
  const r = st.current ? await reward(c.env, userId, XP.scoreLinked, ['score_conectado']) : null;
  return c.json({ ...st, reward: r });
});

score.post('/refresh', async (c) => {
  const { userId } = c.get('auth');
  const s = await state(c, userId);
  if (!s.linked) throw new HttpError(400, 'Vincule seu CPF primeiro.', 'NOT_LINKED');
  if (!s.configured) return c.json(s);
  // Cada consulta ao bureau tem custo: no máximo uma por dia por usuário.
  if (s.current && Date.now() - s.current.fetched_at < DAY) return c.json(s);
  await rateLimit(c.env, `score:${userId}`, 3, DAY);
  await fetchAndStore(c, userId);
  const r = await reward(c.env, userId, 0, ['score_conectado']);
  return c.json({ ...(await state(c, userId)), reward: r.achievements.length ? r : null });
});

// Revogação do consentimento (LGPD): apaga CPF e histórico
score.delete('/link', async (c) => {
  const { userId } = c.get('auth');
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET cpf_enc = NULL, cpf_hash = NULL, cpf_last2 = NULL, score_consent_at = NULL WHERE id = ?').bind(userId),
    c.env.DB.prepare('DELETE FROM score_snapshots WHERE user_id = ?').bind(userId),
  ]);
  return c.json(await state(c, userId));
});
