import { api, ApiError } from './api';
import { useApp } from './store';
import { haptic } from './device';
import { burst } from '../components/RewardOverlay';
import type { Debt } from '../../shared/finance';
import type { Reward } from './types';

const st = () => useApp.getState();

export async function guard<T>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> {
  try {
    const r = await fn();
    if (okMsg) st().toast(okMsg, 'ok');
    return r;
  } catch (e) {
    if (e instanceof ApiError && (e.code === 'LOCKED' || e.code === 'NO_SESSION')) return;
    st().toast(e instanceof ApiError ? e.message : 'Algo deu errado.', 'bad');
  }
}

export async function payDebt(debt: Debt, el?: HTMLElement | null) {
  const r = await guard(() =>
    api<{ onTime: boolean; cleared: boolean; streak: number; reward: Reward }>(`/debts/${debt.id}/pay`, { body: {} }),
  );
  if (!r) return;
  haptic(r.cleared ? [15, 50, 25] : 12);
  if (el || r.cleared) {
    const rect = el?.getBoundingClientRect();
    burst(rect ? { x: (rect.left + rect.width / 2) / innerWidth, y: (rect.top + rect.height / 2) / innerHeight } : undefined);
  }
  await st().reload();
  const msg = r.cleared ? `${debt.name} quitada!` : r.onTime ? `Pago em dia · +${r.reward.xp} XP` : `Pagamento registrado · +${r.reward.xp} XP`;
  st().toast(msg, 'ok', {
    label: 'Desfazer',
    run: () => undoPayment(debt),
  });
  st().celebrate(r.reward);
}

export async function undoPayment(debt: Debt) {
  const ok = await guard(() => api(`/debts/${debt.id}/undo`, { body: {} }), 'Pagamento desfeito');
  if (ok) await st().reload();
}
