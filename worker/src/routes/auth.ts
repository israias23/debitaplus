import { Hono, type Context } from 'hono';
import { z } from 'zod';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import type { AppEnv } from '../env';
import { body, HttpError } from '../lib/http';
import { b64url, fromB64url, newId } from '../lib/crypto';
import { burnPasswordTime, checkPassword, newPasswordHash, upgradeIfNeeded } from '../lib/passwords';
import { consumeCode, consumeLink, issueCode } from '../lib/codes';
import { mails, sendMail } from '../lib/email';
import { createSession, destroySession, issueUnlockToken, requireSession, requireUnlocked } from '../lib/auth';
import { clearRateLimit, rateLimit } from '../lib/ratelimit';
import { reward } from '../lib/gamify';
import { XP } from '../../../shared/finance';
import type { UserRow } from '../lib/db';
import { getCookie } from 'hono/cookie';

export const auth = new Hono<AppEnv>();

const email = z.string().trim().toLowerCase().email('E-mail inválido.').max(120);
const password = z
  .string()
  .min(8, 'A senha precisa de pelo menos 8 caracteres.')
  .max(128)
  .regex(/[A-Za-z]/, 'Use letras e números na senha.')
  .regex(/\d/, 'Use letras e números na senha.');

const ip = (c: Context<AppEnv>) => c.req.header('cf-connecting-ip') ?? 'local';

async function verifyPassword(c: Context<AppEnv>, user: UserRow, pwd: string) {
  const r = await checkPassword(c.env, user, pwd);
  if (r.ok) await upgradeIfNeeded(c.env, user.id, pwd, r.upgrade);
  return r.ok;
}

async function hasPasskey(c: Context<AppEnv>, userId: string) {
  const r = await c.env.DB.prepare('SELECT 1 FROM passkeys WHERE user_id = ? LIMIT 1').bind(userId).first();
  return !!r;
}

// ── Estado para a tela de bloqueio (não expõe dados além do primeiro nome) ─────
auth.get('/state', async (c) => {
  const token = getCookie(c, 'dp_sess');
  if (!token) return c.json({ hasSession: false });
  try {
    let result: unknown = { hasSession: false };
    await requireSession(c, async () => {
      const { userId } = c.get('auth');
      const u = await c.env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(userId).first<{ name: string }>();
      result = { hasSession: true, firstName: u?.name.split(' ')[0] ?? '', hasPasskey: await hasPasskey(c, userId) };
    });
    return c.json(result);
  } catch {
    return c.json({ hasSession: false });
  }
});

// ── Cadastro ─────────────────────────────────────────────────────────────
// A conta só é liberada depois que o dono confirma o e-mail (link válido por 5 minutos).
// A resposta é sempre a mesma, exista o e-mail ou não: não dá para descobrir quem tem conta.
auth.post('/signup', async (c) => {
  await rateLimit(c.env, `signup:${ip(c)}`, 10, 3_600_000);
  const data = await body(
    c,
    z.object({ name: z.string().trim().min(2, 'Informe seu nome.').max(80), email, password }),
  );
  await rateLimit(c.env, `mail:${data.email}`, 4, 15 * 60_000, 'Muitos e-mails enviados. Aguarde alguns minutos.');
  const existing = await c.env.DB.prepare('SELECT id, name, email_verified_at FROM users WHERE email = ?')
    .bind(data.email)
    .first<{ id: string; name: string; email_verified_at: number | null }>();
  const h = await newPasswordHash(c.env, data.password);
  const now = Date.now();
  if (existing?.email_verified_at) {
    await sendMail(c.env, mails.alreadyRegistered(c.env, data.email, existing.name));
  } else {
    let id = existing?.id;
    if (id) {
      // Conta nunca confirmada: quem tem acesso ao e-mail pode refazer o cadastro (evita "sequestro" de e-mail).
      await c.env.DB.prepare('UPDATE users SET name = ?, password_hash = ?, password_salt = ?, password_iter = ?, password_ver = ?, updated_at = ? WHERE id = ?')
        .bind(data.name, h.hash, h.salt, h.iterations, h.ver, now, id)
        .run();
    } else {
      id = newId();
      await c.env.DB.prepare(
        `INSERT INTO users (id, email, name, password_hash, password_salt, password_iter, password_ver, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(id, data.email, data.name, h.hash, h.salt, h.iterations, h.ver, now, now)
        .run();
    }
    const { token } = await issueCode(c.env, id, 'verify', 'link');
    await sendMail(c.env, mails.verify(c.env, data.email, data.name, token));
  }
  return c.json({ pending: true, email: data.email, expiresInSec: 300 }, 202);
});

// Reenvia o link de confirmação (resposta sempre igual)
auth.post('/verify/resend', async (c) => {
  await rateLimit(c.env, `resend:${ip(c)}`, 10, 3_600_000);
  const data = await body(c, z.object({ email }));
  await rateLimit(c.env, `mail:${data.email}`, 4, 15 * 60_000, 'Muitos e-mails enviados. Aguarde alguns minutos.');
  const u = await c.env.DB.prepare('SELECT id, name, email_verified_at FROM users WHERE email = ?')
    .bind(data.email)
    .first<{ id: string; name: string; email_verified_at: number | null }>();
  if (u && !u.email_verified_at) {
    const { token } = await issueCode(c.env, u.id, 'verify', 'link');
    await sendMail(c.env, mails.verify(c.env, data.email, u.name, token));
  }
  return c.json({ ok: true, expiresInSec: 300 });
});

// Confirma o e-mail pelo link recebido
auth.post('/verify', async (c) => {
  await rateLimit(c.env, `verify:${ip(c)}`, 20, 15 * 60_000);
  const { token } = await body(c, z.object({ token: z.string().min(20).max(100) }));
  const userId = await consumeLink(c.env, 'verify', token);
  const u = await c.env.DB.prepare('UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ? RETURNING email')
    .bind(Date.now(), userId)
    .first<{ email: string }>();
  return c.json({ ok: true, email: u?.email ?? '' });
});

// ── Login com senha ──────────────────────────────────────────────────────
auth.post('/login', async (c) => {
  const data = await body(c, z.object({ email, password: z.string().min(1).max(128) }));
  const key = `login:${ip(c)}:${data.email}`;
  await rateLimit(c.env, key, 8, 15 * 60_000);
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(data.email).first<UserRow>();
  // Executa o hash mesmo sem usuário para não vazar, pelo tempo de resposta, quais e-mails existem.
  const ok = user ? await verifyPassword(c, user, data.password) : (await burnPasswordTime(c.env, data.password), false);
  if (!user || !ok) throw new HttpError(401, 'E-mail ou senha incorretos.', 'BAD_CREDENTIALS');
  if (!user.email_verified_at) throw new HttpError(403, 'Confirme seu e-mail para entrar.', 'EMAIL_UNVERIFIED');
  await clearRateLimit(c.env, key);
  await destroySession(c);
  const sessionId = await createSession(c, user.id);
  return c.json({ unlock: await issueUnlockToken(c.env, sessionId), hasPasskey: await hasPasskey(c, user.id) });
});

// ── Esqueci a senha: código de 6 dígitos por e-mail (5 minutos) ──────────────
auth.post('/password/forgot', async (c) => {
  await rateLimit(c.env, `forgot:${ip(c)}`, 10, 3_600_000);
  const data = await body(c, z.object({ email }));
  await rateLimit(c.env, `mail:${data.email}`, 4, 15 * 60_000, 'Muitos e-mails enviados. Aguarde alguns minutos.');
  const u = await c.env.DB.prepare('SELECT id, name FROM users WHERE email = ?').bind(data.email).first<{ id: string; name: string }>();
  if (u) {
    const { token } = await issueCode(c.env, u.id, 'reset', 'code');
    await sendMail(c.env, mails.reset(c.env, data.email, u.name, token));
  }
  return c.json({ ok: true, expiresInSec: 300 });
});

auth.post('/password/reset', async (c) => {
  await rateLimit(c.env, `reset:${ip(c)}`, 15, 15 * 60_000);
  const data = await body(c, z.object({ email, code: z.string().min(6).max(12), password }));
  const u = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(data.email).first<{ id: string }>();
  if (!u) throw new HttpError(400, 'Código incorreto.', 'CODE_WRONG');
  await consumeCode(c.env, u.id, 'reset', data.code);
  const h = await newPasswordHash(c.env, data.password);
  await c.env.DB.batch([
    // O código chegou no e-mail: isso também confirma o endereço.
    c.env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ?, password_iter = ?, password_ver = ?, email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?')
      .bind(h.hash, h.salt, h.iterations, h.ver, Date.now(), Date.now(), u.id),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id),
  ]);
  await clearRateLimit(c.env, `login:${ip(c)}:${data.email}`);
  return c.json({ ok: true });
});

// ── Desbloqueio com senha (alternativa quando a biometria falha) ────────────
auth.post('/unlock/password', requireSession, async (c) => {
  const { userId, sessionId } = c.get('auth');
  await rateLimit(c.env, `unlock:${userId}`, 6, 15 * 60_000);
  const { password: pwd } = await body(c, z.object({ password: z.string().min(1).max(128) }));
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
  if (!user || !(await verifyPassword(c, user, pwd))) throw new HttpError(401, 'Senha incorreta.', 'BAD_CREDENTIALS');
  await clearRateLimit(c.env, `unlock:${userId}`);
  return c.json({ unlock: await issueUnlockToken(c.env, sessionId) });
});

// Renova o desbloqueio enquanto o app está aberto e em uso
auth.post('/refresh', requireUnlocked, async (c) => {
  return c.json({ unlock: await issueUnlockToken(c.env, c.get('auth').sessionId) });
});

auth.post('/logout', async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

auth.post('/logout-all', requireUnlocked, async (c) => {
  await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(c.get('auth').userId).run();
  await destroySession(c);
  return c.json({ ok: true });
});

// ── Passkeys (Face ID / Touch ID / digital) ───────────────────────────────
function origins(c: Context<AppEnv>) {
  return [c.env.APP_ORIGIN];
}

async function saveChallenge(c: Context<AppEnv>, kind: string, challenge: string, userId: string | null) {
  const id = newId();
  await c.env.DB.prepare('INSERT INTO challenges (id, user_id, challenge, kind, expires_at) VALUES (?, ?, ?, ?, ?)')
    .bind(id, userId, challenge, kind, Date.now() + 5 * 60_000)
    .run();
  return id;
}
async function takeChallenge(c: Context<AppEnv>, id: string, kind: string) {
  const row = await c.env.DB.prepare('DELETE FROM challenges WHERE id = ? AND kind = ? RETURNING challenge, user_id, expires_at')
    .bind(id, kind)
    .first<{ challenge: string; user_id: string | null; expires_at: number }>();
  if (!row || row.expires_at < Date.now()) throw new HttpError(400, 'Tempo esgotado. Tente novamente.', 'CHALLENGE');
  return row;
}

auth.post('/passkey/register/options', requireUnlocked, async (c) => {
  const { userId } = c.get('auth');
  const user = await c.env.DB.prepare('SELECT email, name FROM users WHERE id = ?').bind(userId).first<{ email: string; name: string }>();
  if (!user) throw new HttpError(404, 'Conta não encontrada.');
  const existing = await c.env.DB.prepare('SELECT id, transports FROM passkeys WHERE user_id = ?')
    .bind(userId)
    .all<{ id: string; transports: string | null }>();
  const options = await generateRegistrationOptions({
    rpName: c.env.RP_NAME,
    rpID: c.env.RP_ID,
    userName: user.email,
    userDisplayName: user.name,
    userID: new TextEncoder().encode(userId),
    attestationType: 'none',
    excludeCredentials: existing.results.map((p) => ({ id: p.id, transports: p.transports ? JSON.parse(p.transports) : undefined })),
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
  });
  const challengeId = await saveChallenge(c, 'register', options.challenge, userId);
  return c.json({ options, challengeId });
});

auth.post('/passkey/register/verify', requireUnlocked, async (c) => {
  const { userId } = c.get('auth');
  const data = await body(
    c,
    z.object({ challengeId: z.string(), deviceName: z.string().trim().max(40).optional(), response: z.any() }),
  );
  const ch = await takeChallenge(c, data.challengeId, 'register');
  if (ch.user_id !== userId) throw new HttpError(400, 'Desafio inválido.');
  const v = await verifyRegistrationResponse({
    response: data.response as RegistrationResponseJSON,
    expectedChallenge: ch.challenge,
    expectedOrigin: origins(c),
    expectedRPID: c.env.RP_ID,
    requireUserVerification: true,
  }).catch(() => ({ verified: false as const }));
  if (!v.verified) throw new HttpError(400, 'Não foi possível confirmar a biometria.', 'PASSKEY_FAIL');
  const cred = v.registrationInfo.credential;
  await c.env.DB.prepare(
    'INSERT INTO passkeys (id, user_id, public_key, counter, transports, device_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(cred.id, userId, b64url(cred.publicKey), cred.counter, JSON.stringify(cred.transports ?? []), data.deviceName || 'Este aparelho', Date.now())
    .run();
  const r = await reward(c.env, userId, XP.passkey, ['blindado']);
  return c.json({ ok: true, reward: r });
});

auth.post('/passkey/auth/options', async (c) => {
  await rateLimit(c.env, `pkopt:${ip(c)}`, 30, 60_000);
  // Se o aparelho já tem sessão, lista as credenciais da conta: ajuda Android/navegadores
  // que não localizam passkeys "descobríveis" sozinhos.
  let userId: string | null = null;
  try {
    await requireSession(c, async () => {
      userId = c.get('auth').userId;
    });
  } catch {
    /* sem sessão: login direto por passkey */
  }
  let allow: { id: string; transports?: any }[] = [];
  if (userId) {
    const rows = await c.env.DB.prepare('SELECT id, transports FROM passkeys WHERE user_id = ?')
      .bind(userId)
      .all<{ id: string; transports: string | null }>();
    allow = rows.results.map((p) => ({ id: p.id, transports: p.transports ? JSON.parse(p.transports) : undefined }));
  }
  const options = await generateAuthenticationOptions({ rpID: c.env.RP_ID, userVerification: 'required', allowCredentials: allow });
  const challengeId = await saveChallenge(c, 'auth', options.challenge, userId);
  return c.json({ options, challengeId });
});

auth.post('/passkey/auth/verify', async (c) => {
  await rateLimit(c.env, `pkver:${ip(c)}`, 20, 60_000);
  const data = await body(c, z.object({ challengeId: z.string(), response: z.any() }));
  const ch = await takeChallenge(c, data.challengeId, 'auth');
  const response = data.response as AuthenticationResponseJSON;
  const pk = await c.env.DB.prepare('SELECT * FROM passkeys WHERE id = ?')
    .bind(String(response?.id ?? ''))
    .first<{ id: string; user_id: string; public_key: string; counter: number; transports: string | null }>();
  if (!pk || (ch.user_id && ch.user_id !== pk.user_id)) throw new HttpError(401, 'Biometria não reconhecida para esta conta.', 'PASSKEY_FAIL');
  const v = await verifyAuthenticationResponse({
    response,
    expectedChallenge: ch.challenge,
    expectedOrigin: origins(c),
    expectedRPID: c.env.RP_ID,
    requireUserVerification: true,
    credential: { id: pk.id, publicKey: fromB64url(pk.public_key), counter: pk.counter, transports: pk.transports ? JSON.parse(pk.transports) : undefined },
  }).catch(() => ({ verified: false as const, authenticationInfo: undefined }));
  if (!v.verified) throw new HttpError(401, 'Biometria não confirmada.', 'PASSKEY_FAIL');
  await c.env.DB.prepare('UPDATE passkeys SET counter = ?, last_used_at = ? WHERE id = ?')
    .bind(v.authenticationInfo.newCounter, Date.now(), pk.id)
    .run();

  // Reaproveita a sessão do aparelho se for da mesma conta; senão cria uma nova.
  let sessionId: string | null = null;
  try {
    await requireSession(c, async () => {
      if (c.get('auth').userId === pk.user_id) sessionId = c.get('auth').sessionId;
    });
  } catch {
    /* sem sessão */
  }
  if (!sessionId) {
    await destroySession(c);
    sessionId = await createSession(c, pk.user_id);
  }
  return c.json({ unlock: await issueUnlockToken(c.env, sessionId) });
});

auth.get('/passkeys', requireUnlocked, async (c) => {
  const rows = await c.env.DB.prepare('SELECT id, device_name, created_at, last_used_at FROM passkeys WHERE user_id = ? ORDER BY created_at')
    .bind(c.get('auth').userId)
    .all();
  return c.json({ passkeys: rows.results });
});

auth.delete('/passkeys/:id', requireUnlocked, async (c) => {
  await c.env.DB.prepare('DELETE FROM passkeys WHERE id = ? AND user_id = ?').bind(c.req.param('id'), c.get('auth').userId).run();
  return c.json({ ok: true });
});

auth.post('/password', requireUnlocked, async (c) => {
  const { userId, sessionId } = c.get('auth');
  const data = await body(c, z.object({ current: z.string().min(1), next: password }));
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
  if (!user || !(await verifyPassword(c, user, data.current))) throw new HttpError(401, 'Senha atual incorreta.', 'BAD_CREDENTIALS');
  const h = await newPasswordHash(c.env, data.next);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ?, password_iter = ?, password_ver = ?, updated_at = ? WHERE id = ?').bind(h.hash, h.salt, h.iterations, h.ver, Date.now(), userId),
    // Troca de senha derruba as outras sessões
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').bind(userId, sessionId),
  ]);
  return c.json({ ok: true });
});
