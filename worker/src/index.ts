import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import type { AppEnv, Env } from './env';
import { HttpError } from './lib/http';
import { auth } from './routes/auth';
import { data } from './routes/data';
import { score } from './routes/score';
import { ai } from './routes/ai';
import { push } from './routes/push';
import { sendDueReminders } from './lib/reminders';
import { serveSite, serverError, type Loader } from './site';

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
app.route('/push', push);
app.route('/', data);

app.notFound((c) => c.json({ error: 'Não encontrado.', code: 'NOT_FOUND' }, 404));
app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message, code: err.code }, err.status as any);
  console.error(err);
  return c.json({ error: 'Algo deu errado. Tente novamente.', code: 'INTERNAL' }, 500);
});

// Todo dia às 8h (Brasília): lembretes de vencimento + limpeza de sessões, códigos e limites expirados
export async function scheduled(_e: ScheduledController, env: Env, ctx: ExecutionContext) {
  const now = Date.now();
  ctx.waitUntil(sendDueReminders(env).catch((e) => console.error('lembretes', e)));
  await env.DB.batch([
    env.DB.prepare('DELETE FROM email_codes WHERE expires_at < ?').bind(now),
    // Cadastros nunca confirmados somem depois de 7 dias
    env.DB.prepare('DELETE FROM users WHERE email_verified_at IS NULL AND created_at < ?').bind(now - 7 * 86_400_000),
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('DELETE FROM challenges WHERE expires_at < ?').bind(now),
    env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(now - 2 * 86_400_000),
  ]);
}

export const api = app;

/** Modo padrão (Workers Static Assets): o Worker decide o que servir para cada endereço. */
export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return app.fetch(req, env, ctx);
    const load: Loader = async (p) => {
      const r = await env.ASSETS.fetch(new URL(p, url.origin));
      return r.ok ? r : null;
    };
    try {
      return await serveSite(req, load);
    } catch (e) {
      console.error(e);
      return serverError(load);
    }
  },
  scheduled,
} satisfies ExportedHandler<Env>;
