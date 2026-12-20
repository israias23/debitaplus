import type { Unlock } from './types';

export class ApiError extends Error {
  constructor(public status: number, message: string, public code: string) {
    super(message);
  }
}

// O token de desbloqueio vive só na memória: fechar o app = pedir biometria de novo.
let unlock: Unlock | null = null;
let onLocked: (reason: 'LOCKED' | 'NO_SESSION') => void = () => {};

export function setUnlock(u: Unlock | null) {
  unlock = u;
}
export function getUnlock() {
  return unlock;
}
export function onAuthLost(fn: typeof onLocked) {
  onLocked = fn;
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (unlock) headers.Authorization = `Bearer ${unlock.token}`;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin',
      signal: opts.signal,
    });
  } catch {
    throw new ApiError(0, 'Sem conexão. Verifique sua internet.', 'OFFLINE');
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = json.code ?? 'ERROR';
    if (res.status === 401 && (code === 'LOCKED' || code === 'NO_SESSION')) {
      unlock = null;
      onLocked(code);
    }
    throw new ApiError(res.status, json.error ?? 'Algo deu errado.', code);
  }
  return json as T;
}
