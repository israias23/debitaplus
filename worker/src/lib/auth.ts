import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { AppEnv, Env } from '../env';
import { hmac, randomToken, safeEqual, sha256 } from './crypto';
import { HttpError } from './http';

const COOKIE = 'dp_sess';
const SESSION_DAYS = 30;
export const UNLOCK_TTL_MS = 15 * 60_000;

function secure(env: Env) {
  return env.APP_ORIGIN.startsWith('https://');
}

/** Cria a sessão do dispositivo (cookie httpOnly) e devolve o id da sessão. */
export async function createSession(c: Context<AppEnv>, userId: string) {
  const token = randomToken();
  const id = await sha256(token);
  const now = Date.now();
  await c.env.DB.prepare(
    'INSERT INTO sessions (id, user_id, user_agent, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(id, userId, (c.req.header('user-agent') ?? '').slice(0, 200), now, now, now + SESSION_DAYS * 86_400_000)
    .run();
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: secure(c.env),
    sameSite: 'Strict',
    path: '/api',
    maxAge: SESSION_DAYS * 86_400,
  });
  return id;
}

export async function destroySession(c: Context<AppEnv>) {
  const token = getCookie(c, COOKIE);
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(await sha256(token)).run();
  deleteCookie(c, COOKIE, { path: '/api', secure: secure(c.env) });
}

async function loadSession(c: Context<AppEnv>) {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const id = await sha256(token);
  const row = await c.env.DB.prepare('SELECT id, user_id, expires_at, last_seen_at FROM sessions WHERE id = ?')
    .bind(id)
    .first<{ id: string; user_id: string; expires_at: number; last_seen_at: number }>();
  if (!row || row.expires_at < Date.now()) return null;
  if (Date.now() - row.last_seen_at > 3_600_000) {
    c.executionCtx.waitUntil(c.env.DB.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').bind(Date.now(), id).run());
  }
  return { sessionId: row.id, userId: row.user_id };
}

/**
 * Token de desbloqueio: curto (15 min), vinculado à sessão e guardado SÓ na memória do app.
 * Fechar/reabrir o app = token perdido = biometria de novo. É isso que garante
 * "pedir Face ID / digital toda vez que entrar".
 */
export async function issueUnlockToken(env: Env, sessionId: string) {
  const exp = Date.now() + UNLOCK_TTL_MS;
  const body = `${sessionId}.${exp}`;
  return { token: `${exp}.${await hmac(env.SESSION_SECRET, body)}`, expiresAt: exp };
}

async function verifyUnlock(env: Env, sessionId: string, token: string | undefined) {
  if (!token) return false;
  const [expStr, sig] = token.split('.');
  const exp = Number(expStr);
  if (!exp || exp < Date.now() || !sig) return false;
  return safeEqual(sig, await hmac(env.SESSION_SECRET, `${sessionId}.${exp}`));
}

/** Exige apenas o cookie de sessão do dispositivo (usado para desbloquear). */
export const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  const s = await loadSession(c);
  if (!s) throw new HttpError(401, 'Sessão expirada. Entre novamente.', 'NO_SESSION');
  c.set('auth', s);
  await next();
};

/** Exige sessão + desbloqueio recente (biometria ou senha). */
export const requireUnlocked: MiddlewareHandler<AppEnv> = async (c, next) => {
  const s = await loadSession(c);
  if (!s) throw new HttpError(401, 'Sessão expirada. Entre novamente.', 'NO_SESSION');
  const bearer = c.req.header('authorization')?.replace(/^Bearer /, '');
  if (!(await verifyUnlock(c.env, s.sessionId, bearer))) throw new HttpError(401, 'App bloqueado.', 'LOCKED');
  c.set('auth', s);
  await next();
};
