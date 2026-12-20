import type { Env } from '../env';
import { HttpError } from './http';

/**
 * Provedores de score de crédito.
 *
 * A Serasa Experian NÃO oferece API pública gratuita para consulta de score de pessoa física:
 * o acesso é B2B, mediante contrato (portal de desenvolvedores da Serasa Experian), com
 * credenciais client_id/client_secret. Este adaptador usa o fluxo OAuth2 client_credentials
 * e as URLs informadas no contrato (SERASA_AUTH_URL / SERASA_SCORE_URL).
 *
 * Para trocar de fornecedor (ex.: outro bureau ou um agregador autorizado), implemente
 * `ScoreProvider` e registre em `providers` abaixo. Nenhum score é inventado: sem
 * credenciais, a API responde `unconfigured` e o app mostra isso com clareza.
 */
export interface ScoreResult {
  score: number;
  holderName?: string;
}
export interface ScoreProvider {
  id: string;
  label: string;
  configured(env: Env): boolean;
  fetch(env: Env, cpf: string): Promise<ScoreResult>;
}

let cachedToken: { value: string; exp: number } | null = null;

const serasa: ScoreProvider = {
  id: 'serasa',
  label: 'Serasa Experian',
  configured: (env) => !!(env.SERASA_CLIENT_ID && env.SERASA_CLIENT_SECRET && env.SERASA_AUTH_URL && env.SERASA_SCORE_URL),
  async fetch(env, cpf) {
    if (!cachedToken || cachedToken.exp < Date.now() + 30_000) {
      const res = await fetch(env.SERASA_AUTH_URL!, {
        method: 'POST',
        headers: {
          Authorization: 'Basic ' + btoa(`${env.SERASA_CLIENT_ID}:${env.SERASA_CLIENT_SECRET}`),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ grant_type: 'client_credentials' }),
      });
      if (!res.ok) throw new HttpError(502, 'O provedor de score está indisponível agora.', 'PROVIDER_AUTH');
      const j = (await res.json()) as Record<string, any>;
      const token = j.accessToken ?? j.access_token;
      const ttl = Number(j.expiresIn ?? j.expires_in ?? 3600);
      if (!token) throw new HttpError(502, 'Resposta inesperada do provedor de score.', 'PROVIDER_AUTH');
      cachedToken = { value: token, exp: Date.now() + ttl * 1000 };
    }
    const url = env.SERASA_SCORE_URL!.replace('{cpf}', cpf);
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${cachedToken.value}`, 'X-Document-Id': cpf, Accept: 'application/json' },
    });
    if (res.status === 404) throw new HttpError(404, 'Nenhum score encontrado para este CPF.', 'SCORE_NOT_FOUND');
    if (!res.ok) throw new HttpError(502, 'O provedor de score está indisponível agora.', 'PROVIDER');
    return parseScore(await res.json());
  },
};

/**
 * Mapeia a resposta do provedor. Ajuste aqui conforme o layout do seu contrato
 * (os nomes de campo variam entre produtos de score).
 */
export function parseScore(json: unknown): ScoreResult {
  let score: number | undefined;
  let holderName: string | undefined;
  const visit = (v: unknown, depth: number) => {
    if (depth > 6 || v === null || typeof v !== 'object') return;
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (score === undefined && /^(score|scoreValue|pontuacao|scorePontos)$/i.test(k)) {
        const n = Number(typeof val === 'object' && val ? (val as any).value ?? (val as any).score : val);
        if (Number.isFinite(n) && n >= 0 && n <= 1000) score = Math.round(n);
      }
      if (!holderName && /^(name|nome|nomeCompleto|fullName)$/i.test(k) && typeof val === 'string') holderName = val;
      visit(val, depth + 1);
    }
  };
  visit(json, 0);
  if (score === undefined) throw new HttpError(502, 'Resposta do provedor sem score.', 'PROVIDER_PARSE');
  return { score, holderName };
}

export const providers: Record<string, ScoreProvider> = { serasa };
export function activeProvider(env: Env) {
  return providers[env.SCORE_PROVIDER ?? 'serasa'] ?? serasa;
}

/** Confere se o nome do titular do CPF bate com o da conta (primeiro e último nome). */
export function nameMatches(accountName: string, holderName?: string) {
  if (!holderName) return true;
  const norm = (s: string) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const acc = norm(accountName);
  const holder = new Set(norm(holderName));
  if (acc.length === 0) return false;
  return holder.has(acc[0]) && (acc.length === 1 || holder.has(acc[acc.length - 1]));
}
