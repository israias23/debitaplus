import { api, ApiError } from './api';
import { isIOS } from './device';
import { isStandalone } from './install';

export type PushStatus = 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on' | 'server-off';

function b64ToBytes(b64: string) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export async function pushStatus(): Promise<PushStatus> {
  // No iPhone/iPad, notificações de sites só funcionam com o app instalado na tela de início (iOS 16.4+)
  if (isIOS && !isStandalone()) return 'needs-install';
  if (!supported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

export async function enablePush(): Promise<PushStatus> {
  const key = await api<{ enabled: boolean; publicKey: string | null }>('/push/key');
  if (!key.enabled || !key.publicKey) return 'server-off';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key.publicKey) });
  const json = sub.toJSON();
  await api('/push/subscribe', { body: { endpoint: json.endpoint, keys: json.keys } });
  return 'on';
}

export async function disablePush(): Promise<PushStatus> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await api('/push/unsubscribe', { body: { endpoint: sub.endpoint } }).catch((e) => {
      if (!(e instanceof ApiError)) throw e;
    });
    await sub.unsubscribe();
  }
  return 'off';
}

export const testPush = () => api<{ sent: number }>('/push/test', { body: {} });
