import type { Env } from '../env';
import { hashPassword, hmac, safeEqual, PBKDF2_ITER } from './crypto';
import type { UserRow } from './db';

/**
 * Senhas nunca são guardadas: só um hash lento e salgado (PBKDF2-SHA256) passado por um
 * HMAC com uma "pimenta" que existe apenas nos segredos do Worker. Mesmo com uma cópia
 * completa do banco, sem a pimenta não dá nem para testar senhas.
 */
export const PASSWORD_VER = 2;

export async function newPasswordHash(env: Env, password: string) {
  const { hash, salt, iterations } = await hashPassword(password);
  return { hash: await hmac(env.PASSWORD_PEPPER, hash), salt, iterations, ver: PASSWORD_VER };
}

type Stored = Pick<UserRow, 'password_hash' | 'password_salt' | 'password_iter' | 'password_ver'>;

/** Confere a senha. `upgrade` indica hash antigo (v1) que deve ser regravado no formato atual. */
export async function checkPassword(env: Env, user: Stored, password: string) {
  const { hash } = await hashPassword(password, user.password_salt, user.password_iter);
  const v2 = await hmac(env.PASSWORD_PEPPER, hash);
  const ok = user.password_ver >= 2 ? safeEqual(v2, user.password_hash) : safeEqual(hash, user.password_hash);
  return { ok, upgrade: ok && (user.password_ver < PASSWORD_VER || user.password_iter < PBKDF2_ITER) };
}

/** Gasta o mesmo tempo de uma verificação real (evita descobrir e-mails pelo tempo de resposta). */
export async function burnPasswordTime(env: Env, password: string) {
  const { hash } = await hashPassword(password, 'AAAAAAAAAAAAAAAAAAAAAA', PBKDF2_ITER);
  await hmac(env.PASSWORD_PEPPER, hash);
}

export async function upgradeIfNeeded(env: Env, userId: string, password: string, upgrade: boolean) {
  if (!upgrade) return;
  const h = await newPasswordHash(env, password);
  await env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ?, password_iter = ?, password_ver = ? WHERE id = ?')
    .bind(h.hash, h.salt, h.iterations, h.ver, userId)
    .run();
}
