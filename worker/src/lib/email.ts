import type { Env } from '../env';
import { HttpError } from './http';

interface Mail {
  to: string;
  subject: string;
  /** Linha de pré-visualização mostrada pelo app de e-mail */
  preview: string;
  title: string;
  paragraphs: string[];
  /** Botão (link) ou código em destaque */
  button?: { label: string; url: string };
  code?: string;
  footnote?: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function render(env: Env, m: Mail) {
  const origin = env.APP_ORIGIN;
  const p = m.paragraphs.map((t) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#3b4456">${esc(t)}</p>`).join('');
  const button = m.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="border-radius:14px;background:#ff6a00">
        <a href="${esc(m.button.url)}" style="display:inline-block;padding:15px 28px;font-size:16px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:14px">${esc(m.button.label)}</a>
      </td></tr></table>
      <p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:#8e98ad">Se o botão não abrir, copie este endereço:<br><span style="color:#5e6779;word-break:break-all">${esc(m.button.url)}</span></p>`
    : '';
  const code = m.code
    ? `<div style="margin:8px 0 20px;padding:18px;border-radius:16px;background:#fff4eb;text-align:center;font-size:34px;font-weight:800;letter-spacing:10px;color:#0b0f17;font-family:ui-monospace,Menlo,Consolas,monospace">${esc(m.code)}</div>`
    : '';
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(m.subject)}</title></head>
<body style="margin:0;background:#f5f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(m.preview)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f6f8;padding:32px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
    <tr><td style="padding:0 4px 18px">
      <img src="${origin}/icons/icon-192.png" width="44" height="44" alt="Débita+" style="vertical-align:middle;border-radius:12px">
      <span style="vertical-align:middle;margin-left:10px;font-size:22px;font-weight:800;color:#0b0f17">Débita<span style="color:#ff6a00">+</span></span>
    </td></tr>
    <tr><td style="background:#ffffff;border:1px solid #e1e5ec;border-radius:24px;padding:30px 26px">
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0b0f17">${esc(m.title)}</h1>
      ${p}${button}${code}
      ${m.footnote ? `<p style="margin:0;font-size:13px;line-height:1.5;color:#8e98ad">${esc(m.footnote)}</p>` : ''}
    </td></tr>
    <tr><td style="padding:18px 6px;font-size:12px;line-height:1.5;color:#8e98ad;text-align:center">
      Você recebeu este e-mail porque ele foi usado no Débita+. Nunca pedimos sua senha por e-mail.<br>
      <a href="${origin}" style="color:#8e98ad">${origin.replace('https://', '')}</a>
    </td></tr>
  </table>
</td></tr></table></body></html>`;
  const text = [m.title, '', ...m.paragraphs, '', m.button ? `${m.button.label}: ${m.button.url}` : '', m.code ? `Código: ${m.code}` : '', '', m.footnote ?? '', '', origin]
    .filter((l, i, a) => l !== '' || a[i - 1] !== '')
    .join('\n');
  return { html, text };
}

export async function sendMail(env: Env, m: Mail) {
  const { html, text } = render(env, m);
  if (!env.RESEND_API_KEY) {
    if (env.EMAIL_DEV_LOG) {
      console.log(`[email:dev] to=${m.to} subject=${m.subject}\n${text}`);
      return;
    }
    console.error('RESEND_API_KEY ausente: e-mail não enviado');
    throw new HttpError(503, 'Não conseguimos enviar o e-mail agora. Tente em alguns minutos.', 'EMAIL_UNAVAILABLE');
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.EMAIL_FROM || 'Débita+ <nao-responda@debitaplus.israias.com>',
      to: [m.to],
      subject: m.subject,
      html,
      text,
      headers: { 'X-Entity-Ref-ID': crypto.randomUUID() }, // evita que o Gmail agrupe códigos diferentes
    }),
  });
  if (!res.ok) {
    console.error('Resend falhou', res.status, (await res.text()).slice(0, 300));
    throw new HttpError(503, 'Não conseguimos enviar o e-mail agora. Tente em alguns minutos.', 'EMAIL_UNAVAILABLE');
  }
}

const first = (name: string) => name.split(' ')[0];

export const mails = {
  verify: (env: Env, to: string, name: string, token: string): Mail => ({
    to,
    subject: 'Confirme seu e-mail no Débita+',
    preview: 'Falta só um toque para liberar sua conta.',
    title: `Oi, ${first(name)}! Confirme seu e-mail`,
    paragraphs: ['Toque no botão abaixo para ativar sua conta no Débita+. O link vale por 5 minutos.'],
    button: { label: 'Confirmar meu e-mail', url: `${env.APP_ORIGIN}/app/confirmar?t=${encodeURIComponent(token)}` },
    footnote: 'Não criou uma conta? Ignore este e-mail: nada será ativado.',
  }),
  alreadyRegistered: (env: Env, to: string, name: string): Mail => ({
    to,
    subject: 'Tentativa de cadastro com seu e-mail',
    preview: 'Você já tem conta no Débita+.',
    title: `Oi, ${first(name)}! Você já tem conta`,
    paragraphs: [
      'Alguém tentou criar uma conta no Débita+ com este e-mail. Como ele já está cadastrado, nada foi alterado.',
      'Se foi você, é só entrar. Esqueceu a senha? Use "Esqueci minha senha" na tela de entrada.',
    ],
    button: { label: 'Entrar no Débita+', url: `${env.APP_ORIGIN}/app` },
    footnote: 'Não foi você? Pode ignorar: sua conta continua protegida.',
  }),
  reset: (env: Env, to: string, name: string, code: string): Mail => ({
    to,
    subject: `${code} é seu código para redefinir a senha`,
    preview: 'Use em até 5 minutos.',
    title: 'Redefinir sua senha',
    paragraphs: [`Oi, ${first(name)}. Use o código abaixo no app para criar uma nova senha. Ele vale por 5 minutos.`],
    code,
    footnote: 'Não pediu isso? Ignore este e-mail: sua senha continua a mesma.',
  }),
  deleteAccount: (env: Env, to: string, name: string, code: string): Mail => ({
    to,
    subject: `${code} é seu código para excluir a conta`,
    preview: 'Confirmação de exclusão da conta.',
    title: 'Confirmar exclusão da conta',
    paragraphs: [
      `Oi, ${first(name)}. Recebemos um pedido para excluir sua conta e todos os seus dados no Débita+.`,
      'Para confirmar, digite este código no app. Ele vale por 5 minutos.',
    ],
    code,
    footnote: 'Não foi você? Não digite o código e troque sua senha.',
  }),
};
