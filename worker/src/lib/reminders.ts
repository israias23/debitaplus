import type { Env } from '../env';
import { toDebt, type DebtRow } from './db';
import { addDays, daysBetween, dueItemsUntil, todayBR } from '../../../shared/finance';
import { pushToUser } from './webpush';

const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Roda todo dia de manhã: avisa contas atrasadas, que vencem hoje, amanhã ou em 3 dias. */
export async function sendDueReminders(env: Env) {
  const today = todayBR();
  const users = await env.DB.prepare('SELECT DISTINCT user_id FROM push_subs').all<{ user_id: string }>();
  for (const { user_id } of users.results) {
    const rows = await env.DB.prepare('SELECT * FROM debts WHERE user_id = ? AND closed_at IS NULL').bind(user_id).all<DebtRow>();
    const items = dueItemsUntil(rows.results.map(toDebt), addDays(today, 3));
    if (!items.length) continue;
    const late = items.filter((i) => i.due < today);
    const todayItems = items.filter((i) => i.due === today);
    const soon = items.filter((i) => i.due > today && [1, 3].includes(daysBetween(today, i.due)));
    let msg: { title: string; body: string } | null = null;
    const sum = (l: typeof items) => brl(l.reduce((s, i) => s + i.debt.amountCents, 0));
    if (todayItems.length) {
      msg = todayItems.length === 1
        ? { title: `Vence hoje: ${todayItems[0].debt.name}`, body: `${sum(todayItems)}. Pague e marque no app para manter sua sequência 🔥` }
        : { title: `${todayItems.length} contas vencem hoje`, body: `Total de ${sum(todayItems)}. Toque para ver e marcar como pagas.` };
    } else if (late.length) {
      msg = { title: late.length === 1 ? `Conta atrasada: ${late[0].debt.name}` : `${late.length} contas atrasadas`, body: `${sum(late)} em atraso. Quanto antes pagar, menos juros.` };
    } else if (soon.length) {
      const d = daysBetween(today, soon[0].due);
      msg = { title: d === 1 ? `Amanhã vence: ${soon[0].debt.name}` : `Em 3 dias vence: ${soon[0].debt.name}`, body: `${sum(soon.filter((i) => i.due === soon[0].due))}. Já deixa separado.` };
    }
    if (msg) await pushToUser(env, user_id, { ...msg, url: '/app/dividas', tag: `venc-${today}` });
  }
}
