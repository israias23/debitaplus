import type { Env } from '../env';
import { hmac, newId, randomToken, safeEqual } from './crypto';
import { HttpError } from './http';

/** Todo link ou código enviado por e-mail vale 5 minutos. Depois disso, é preciso pedir outro. */
export const CODE_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;

export type Purpose = 'verify' | 'reset' | 'delete';

const digest = (env: Env, purpose: Purpose, token: string) => hmac(env.SESSION_SECRET, `code:${purpose}:${token}`);

function sixDigits() {
  // Rejeição para distribuição uniforme entre 000000 e 999999
  const buf = new Uint32Array(1);
  let n: number;
  do n = crypto.getRandomValues(buf)[0]; while (n >= 4_294_000_000);
  return String(n % 1_000_000).padStart(6, '0');
}

/** Gera um link (token longo) ou um código de 6 dígitos. Invalida os anteriores da mesma finalidade. */
export async function issueCode(env: Env, userId: string, purpose: Purpose, kind: 'link' | 'code') {
  const token = kind === 'link' ? randomToken(32) : sixDigits();
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM email_codes WHERE user_id = ? AND purpose = ?').bind(userId, purpose),
    env.DB.prepare('INSERT INTO email_codes (id, user_id, purpose, code_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(newId(), userId, purpose, await digest(env, purpose, token), now + CODE_TTL_MS, now),
  ]);
  return { token, expiresAt: now + CODE_TTL_MS };
}

const expired = () => new HttpError(400, 'Este código expirou. Peça um novo e use em até 5 minutos.', 'CODE_EXPIRED');

/** Link de confirmação: localizado pelo próprio token. Retorna o dono. */
export async function consumeLink(env: Env, purpose: Purpose, token: string) {
  const row = await env.DB.prepare('DELETE FROM email_codes WHERE code_hash = ? AND purpose = ? RETURNING user_id, expires_at')
    .bind(await digest(env, purpose, token), purpose)
    .first<{ user_id: string; expires_at: number }>();
  if (!row) throw new HttpError(400, 'Link inválido ou já usado. Peça um novo.', 'CODE_INVALID');
  if (row.expires_at < Date.now()) throw expired();
  return row.user_id;
}

/** Código de 6 dígitos: no máximo 5 tentativas; depois disso o código é descartado. */
export async function consumeCode(env: Env, userId: string, purpose: Purpose, code: string) {
  const row = await env.DB.prepare('SELECT id, code_hash, expires_at, attempts FROM email_codes WHERE user_id = ? AND purpose = ?')
    .bind(userId, purpose)
    .first<{ id: string; code_hash: string; expires_at: number; attempts: number }>();
  if (!row) throw new HttpError(400, 'Nenhum código ativo. Peça um novo.', 'CODE_INVALID');
  if (row.expires_at < Date.now()) {
    await env.DB.prepare('DELETE FROM email_codes WHERE id = ?').bind(row.id).run();
    throw expired();
  }
  const clean = code.replace(/\D/g, '');
  if (clean.length !== 6 || !safeEqual(await digest(env, purpose, clean), row.code_hash)) {
    if (row.attempts + 1 >= MAX_ATTEMPTS) {
      await env.DB.prepare('DELETE FROM email_codes WHERE id = ?').bind(row.id).run();
      throw new HttpError(400, 'Muitas tentativas. Peça um novo código.', 'CODE_LOCKED');
    }
    await env.DB.prepare('UPDATE email_codes SET attempts = attempts + 1 WHERE id = ?').bind(row.id).run();
    throw new HttpError(400, 'Código incorreto.', 'CODE_WRONG');
  }
  await env.DB.prepare('DELETE FROM email_codes WHERE id = ?').bind(row.id).run();
}
