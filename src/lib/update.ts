import { create } from 'zustand';
import { registerSW } from 'virtual:pwa-register';

export const APP_VERSION = `${__APP_VERSION__}`;
export const APP_BUILD = __APP_BUILD__;

type Status = 'idle' | 'checking' | 'available' | 'latest' | 'updating' | 'error' | 'unsupported';

interface UpdateState {
  status: Status;
  /** Mostra o aviso flutuante (some quando o usuário dispensa, mas a opção continua no Perfil) */
  banner: boolean;
  check: () => Promise<'available' | 'latest' | 'error' | 'unsupported'>;
  apply: () => Promise<void>;
  dismiss: () => void;
}

let reg: ServiceWorkerRegistration | undefined;
let updateSW: ((reload?: boolean) => Promise<void>) | undefined;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const useUpdate = create<UpdateState>((set, get) => ({
  status: 'serviceWorker' in navigator ? 'idle' : 'unsupported',
  banner: false,

  async check() {
    if (!('serviceWorker' in navigator) || !reg) {
      set({ status: 'unsupported' });
      return 'unsupported';
    }
    if (get().status === 'available') return 'available';
    set({ status: 'checking' });
    const started = Date.now();
    try {
      await reg.update();
      // Dá tempo para o novo service worker terminar de instalar
      for (let i = 0; i < 20 && reg.installing; i++) await sleep(250);
      await sleep(Math.max(0, 900 - (Date.now() - started))); // animação mínima, sem "piscar"
      if (reg.waiting) {
        set({ status: 'available', banner: true });
        return 'available';
      }
      set({ status: 'latest' });
      return 'latest';
    } catch {
      set({ status: 'error' });
      return 'error';
    }
  },

  async apply() {
    set({ status: 'updating', banner: false });
    try {
      sessionStorage.setItem('dp-updated-from', APP_VERSION + '+' + APP_BUILD);
    } catch {
      /* modo privado */
    }
    await sleep(1600); // deixa a animação de atualização aparecer
    if (updateSW && reg?.waiting) await updateSW(true);
    // Segurança: se nada recarregar em 4 s, recarrega manualmente
    setTimeout(() => location.reload(), 4000);
  },

  dismiss() {
    set({ banner: false });
  },
}));

/** Registra o service worker e procura atualizações periodicamente (e ao voltar para o app). */
export function initUpdates() {
  if (!('serviceWorker' in navigator)) return;
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      useUpdate.setState({ status: 'available', banner: true });
    },
    onRegisteredSW(_url, r) {
      reg = r;
      if (!r) return;
      if (r.waiting) useUpdate.setState({ status: 'available', banner: true });
      setInterval(() => r.update().catch(() => {}), 30 * 60_000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') r.update().catch(() => {});
      });
    },
  });
}

/** Depois de recarregar por uma atualização: diz de qual versão veio (para o aviso "Atualizado!"). */
export function consumeUpdatedFlag() {
  try {
    const from = sessionStorage.getItem('dp-updated-from');
    sessionStorage.removeItem('dp-updated-from');
    return from && from !== APP_VERSION + '+' + APP_BUILD ? from : null;
  } catch {
    return null;
  }
}
