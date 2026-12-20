import { create } from 'zustand';
import { api, onAuthLost, setUnlock, getUnlock } from './api';
import type { Bootstrap, Reward, Unlock } from './types';
import { platformAuthAvailable } from './device';

type Phase = 'boot' | 'auth' | 'locked' | 'enroll' | 'ready';
export interface Toast {
  id: number;
  text: string;
  tone: 'ok' | 'bad' | 'info';
  action?: { label: string; run: () => void };
}

interface State {
  phase: Phase;
  firstName: string;
  hasPasskey: boolean;
  data: Bootstrap | null;
  toasts: Toast[];
  rewards: Reward[];
  chat: { role: 'user' | 'assistant'; content: string }[];
  boot: () => Promise<void>;
  unlocked: (u: Unlock, opts?: { hasPasskey?: boolean; fresh?: boolean }) => Promise<void>;
  finishEnroll: () => void;
  lock: () => void;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
  toast: (text: string, tone?: Toast['tone'], action?: Toast['action']) => void;
  dismissToast: (id: number) => void;
  celebrate: (r: Reward | null | undefined) => void;
  shiftReward: () => void;
}

let toastId = 0;

export const useApp = create<State>((set, get) => ({
  phase: 'boot',
  firstName: '',
  hasPasskey: false,
  data: null,
  toasts: [],
  rewards: [],
  chat: [],

  async boot() {
    try {
      const s = await api<{ hasSession: boolean; firstName?: string; hasPasskey?: boolean }>('/auth/state');
      if (!s.hasSession) return set({ phase: 'auth' });
      set({ phase: 'locked', firstName: s.firstName ?? '', hasPasskey: !!s.hasPasskey });
    } catch {
      set({ phase: 'auth' });
    }
  },

  async unlocked(u, opts = {}) {
    setUnlock(u);
    const data = await api<Bootstrap>('/bootstrap');
    const hasPasskey = opts.hasPasskey ?? data.user.passkeys > 0;
    set({ data, firstName: data.user.name.split(' ')[0], hasPasskey });
    // Depois de entrar com senha num aparelho com biometria, oferece ativar Face ID / digital.
    if (!hasPasskey && opts.fresh && (await platformAuthAvailable())) set({ phase: 'enroll' });
    else set({ phase: 'ready' });
  },

  finishEnroll() {
    set({ phase: 'ready' });
  },

  lock() {
    if (get().phase !== 'ready') return;
    setUnlock(null);
    set({ phase: 'locked', data: null, chat: [] });
  },

  async logout() {
    await api('/auth/logout', { body: {} }).catch(() => {});
    setUnlock(null);
    set({ phase: 'auth', data: null, hasPasskey: false, chat: [] });
  },

  async reload() {
    const data = await api<Bootstrap>('/bootstrap');
    set({ data });
  },

  toast(text, tone = 'info', action) {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone, action }] }));
    setTimeout(() => get().dismissToast(id), action ? 5000 : 3200);
  },
  dismissToast(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },

  celebrate(r) {
    if (!r || (!r.levelUp && r.achievements.length === 0)) return;
    set((s) => ({ rewards: [...s.rewards, r] }));
  },
  shiftReward() {
    set((s) => ({ rewards: s.rewards.slice(1) }));
  },
}));

onAuthLost((reason) => {
  const s = useApp.getState();
  if (reason === 'NO_SESSION') useApp.setState({ phase: 'auth', data: null });
  else if (s.phase === 'ready') s.lock();
});

// ── Bloqueio automático ao sair do app + renovação enquanto está em uso ─────────
const LOCK_AFTER_MS = 15_000;
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') hiddenAt = Date.now();
  else if (hiddenAt && Date.now() - hiddenAt > LOCK_AFTER_MS) useApp.getState().lock();
});
// iOS PWA: "pageshow" vindo do cache de navegação também conta como reabrir o app
window.addEventListener('pageshow', (e) => {
  if (e.persisted) useApp.getState().lock();
});

setInterval(async () => {
  const u = getUnlock();
  if (!u || document.visibilityState !== 'visible' || useApp.getState().phase !== 'ready') return;
  if (u.expiresAt - Date.now() < 6 * 60_000) {
    try {
      const r = await api<{ unlock: Unlock }>('/auth/refresh', { body: {} });
      setUnlock(r.unlock);
    } catch {
      /* o api() já trata o bloqueio */
    }
  }
}, 60_000);
