import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { AppEnv, Env } from './env';
import { HttpError } from './lib/http';
import { auth } from './routes/auth';
import { data } from './routes/data';
import { score } from './routes/score';
import { ai } from './routes/ai';

const app = new Hono<AppEnv>().basePath('/api');

app.use('*', secureHeaders({ crossOriginResourcePolicy: 'same-origin', referrerPolicy: 'no-referrer' }));
app.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  // Defesa extra contra CSRF: requisições que alteram dados precisam vir do próprio app.
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    const origin = c.req.header('origin');
    if (origin && origin !== c.env.APP_ORIGIN) throw new HttpError(403, 'Origem não permitida.', 'BAD_ORIGIN');
  }
  await next();
});

app.get('/health', (c) => c.json({ ok: true }));
app.route('/auth', auth);
app.route('/score', score);
app.route('/ai', ai);
app.route('/', data);

app.notFound((c) => c.json({ error: 'Não encontrado.', code: 'NOT_FOUND' }, 404));
app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message, code: err.code }, err.status as any);
  console.error(err);
  return c.json({ error: 'Algo deu errado. Tente novamente.', code: 'INTERNAL' }, 500);
});

export default {
  fetch: app.fetch,
  // Limpeza diária de sessões, desafios e limites expirados
  async scheduled(_e: ScheduledController, env: Env) {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
      env.DB.prepare('DELETE FROM challenges WHERE expires_at < ?').bind(now),
      env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(now - 2 * 86_400_000),
    ]);
  },
} satisfies ExportedHandler<Env>;
