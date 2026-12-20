import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireUnlocked } from '../lib/auth';
import { body, HttpError } from '../lib/http';
import { rateLimit } from '../lib/ratelimit';
import { isPushEndpoint, pushEnabled, pushToUser } from '../lib/webpush';

export const push = new Hono<AppEnv>();

push.get('/key', (c) => c.json({ enabled: pushEnabled(c.env), publicKey: c.env.VAPID_PUBLIC_KEY ?? null }));

push.use('*', requireUnlocked);

const b64 = z.string().regex(/^[A-Za-z0-9_-]+=*$/).max(200);

push.post('/subscribe', async (c) => {
  if (!pushEnabled(c.env)) throw new HttpError(503, 'Notificações indisponíveis no momento.', 'PUSH_OFF');
  const { userId } = c.get('auth');
  const s = await body(c, z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: b64, auth: b64 }) }));
  if (!isPushEndpoint(s.endpoint)) throw new HttpError(400, 'Serviço de notificação não suportado.', 'PUSH_ENDPOINT');
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM push_subs WHERE user_id = ?').bind(userId).first<{ n: number }>();
  if ((n?.n ?? 0) >= 10) await c.env.DB.prepare('DELETE FROM push_subs WHERE user_id = ? AND endpoint IN (SELECT endpoint FROM push_subs WHERE user_id = ? ORDER BY created_at LIMIT 1)').bind(userId, userId).run();
  await c.env.DB.prepare(
    `INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
  )
    .bind(s.endpoint, userId, s.keys.p256dh, s.keys.auth, Date.now())
    .run();
  return c.json({ ok: true });
});

push.post('/unsubscribe', async (c) => {
  const { endpoint } = await body(c, z.object({ endpoint: z.string().max(1000) }));
  await c.env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?').bind(endpoint, c.get('auth').userId).run();
  return c.json({ ok: true });
});

push.post('/test', async (c) => {
  const { userId } = c.get('auth');
  await rateLimit(c.env, `pushtest:${userId}`, 5, 3_600_000);
  const r = await pushToUser(c.env, userId, { title: 'Débita+ 🔔', body: 'Notificações ativadas! Vamos te avisar antes de cada vencimento.', url: '/app', tag: 'teste' });
  return c.json(r);
});
