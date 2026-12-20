import type { Env } from '../env';
import { HttpError } from './http';

/** Janela fixa em D1. Suficiente para login/IA/score; sem dependências extras. */
export async function rateLimit(env: Env, key: string, max: number, windowMs: number, message?: string) {
  const now = Date.now();
  const row = await env.DB.prepare('SELECT count, window_start FROM rate_limits WHERE key = ?')
    .bind(key)
    .first<{ count: number; window_start: number }>();
  if (!row || now - row.window_start > windowMs) {
    await env.DB.prepare('INSERT OR REPLACE INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)').bind(key, now).run();
    return;
  }
  if (row.count >= max) {
    const mins = Math.ceil((row.window_start + windowMs - now) / 60_000);
    throw new HttpError(429, message ?? `Muitas tentativas. Tente de novo em ${mins} min.`, 'RATE_LIMIT');
  }
  await env.DB.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
}
export async function clearRateLimit(env: Env, key: string) {
  await env.DB.prepare('DELETE FROM rate_limits WHERE key = ?').bind(key).run();
}
