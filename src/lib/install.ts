import { create } from 'zustand';
import { isAndroid, isIOS } from './device';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const ua = navigator.userAgent;
/** Navegadores embutidos (Instagram, Facebook, TikTok, WhatsApp, Telegram…) não instalam apps. */
export const inAppBrowser = /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|Snapchat|Twitter|LinkedInApp|WhatsApp|Telegram|; wv\)/i.test(ua);
export const isIOSSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
export const isIOSOtherBrowser = isIOS && /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
export const isSamsung = /SamsungBrowser/.test(ua);

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

type How = 'prompt' | 'ios-safari' | 'ios-other' | 'in-app' | 'android-menu' | 'desktop-menu' | 'installed';

interface InstallState {
  deferred: BIPEvent | null;
  installed: boolean;
  how: () => How;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'manual'>;
}

export const useInstall = create<InstallState>((set, get) => ({
  deferred: null,
  installed: isStandalone(),
  how() {
    if (get().installed) return 'installed';
    if (inAppBrowser) return 'in-app';
    if (get().deferred) return 'prompt';
    if (isIOS) return isIOSSafari ? 'ios-safari' : 'ios-other';
    if (isAndroid) return 'android-menu';
    return 'desktop-menu';
  },
  async promptInstall() {
    const e = get().deferred;
    if (!e) return 'manual';
    await e.prompt();
    const { outcome } = await e.userChoice;
    set({ deferred: null });
    return outcome;
  },
}));

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // guardamos para mostrar nosso próprio botão "Instalar"
  useInstall.setState({ deferred: e as BIPEvent });
});
window.addEventListener('appinstalled', () => useInstall.setState({ installed: true, deferred: null }));
