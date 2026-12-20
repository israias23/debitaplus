// Regras de negócio compartilhadas entre o app (src/) e a API (worker/).
// Todos os valores monetários são inteiros em centavos — nada de float para dinheiro.

export type DebtKind = 'unica' | 'parcelada' | 'recorrente' | 'anual';

export const CATEGORIES = {
  cartao: { label: 'Cartão', color: '#FF7A1A' },
  emprestimo: { label: 'Empréstimo', color: '#F43F5E' },
  financiamento: { label: 'Financiamento', color: '#A855F7' },
  contas: { label: 'Contas da casa', color: '#38BDF8' },
  moradia: { label: 'Moradia', color: '#22C55E' },
  educacao: { label: 'Educação', color: '#EAB308' },
  saude: { label: 'Saúde', color: '#14B8A6' },
  outros: { label: 'Outros', color: '#94A3B8' },
} as const;
export type Category = keyof typeof CATEGORIES;

export const KINDS: Record<DebtKind, string> = {
  unica: 'Única',
  parcelada: 'Parcelada',
  recorrente: 'Mensal fixa',
  anual: 'Anual',
};

export interface Debt {
  id: string;
  name: string;
  category: Category;
  kind: DebtKind;
  amountCents: number;
  installments: number | null;
  paidCount: number;
  firstDue: string; // YYYY-MM-DD
  interestMonthly: number;
  creditor: string | null;
  closedAt: number | null;
  createdAt: number;
}

export interface Payment {
  id: string;
  debtId: string | null;
  debtName: string;
  amountCents: number;
  dueDate: string;
  paidAt: number;
  onTime: boolean;
  installment: number;
}

// ── datas (sempre em "data civil", sem fuso) ─────────────────────────────
export function parseDay(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function fmtDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}
/** Soma meses preservando o dia; 31/jan + 1 mês = 28/29 fev (sem "pular" para março). */
export function addMonths(day: string, months: number): string {
  const d = parseDay(day);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), lastDay));
  return fmtDay(target);
}
export function addDays(day: string, days: number): string {
  const d = parseDay(day);
  d.setUTCDate(d.getUTCDate() + days);
  return fmtDay(d);
}
export function todayBR(now = new Date()): string {
  // Data civil em America/Sao_Paulo
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}
export function daysBetween(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);
}

// ── regras por dívida ────────────────────────────────────────────────────
export function totalInstallments(d: Pick<Debt, 'kind' | 'installments'>): number | null {
  if (d.kind === 'unica') return 1;
  if (d.kind === 'parcelada') return d.installments ?? 1;
  return null; // recorrente/anual não terminam sozinhas
}
export function isFinished(d: Debt): boolean {
  if (d.closedAt) return true;
  const total = totalInstallments(d);
  return total !== null && d.paidCount >= total;
}
function stepMonths(kind: DebtKind) {
  return kind === 'anual' ? 12 : 1;
}
/** Vencimento da parcela de número n (1-based). */
export function dueOf(d: Pick<Debt, 'kind' | 'firstDue'>, n: number): string {
  return addMonths(d.firstDue, (n - 1) * stepMonths(d.kind));
}
export function nextDue(d: Debt): string | null {
  if (isFinished(d)) return null;
  return dueOf(d, d.paidCount + 1);
}
export function remainingCents(d: Debt): number {
  const total = totalInstallments(d);
  if (isFinished(d) || total === null) return 0;
  return (total - d.paidCount) * d.amountCents;
}
export function monthlyCents(d: Debt): number {
  if (isFinished(d)) return 0;
  if (d.kind === 'anual') return Math.round(d.amountCents / 12);
  if (d.kind === 'unica') return 0;
  return d.amountCents;
}

export type DebtStatus = 'paga' | 'atrasada' | 'vence-logo' | 'em-dia';
export function statusOf(d: Debt, today = todayBR()): DebtStatus {
  const due = nextDue(d);
  if (!due) return 'paga';
  const diff = daysBetween(today, due);
  if (diff < 0) return 'atrasada';
  if (diff <= 5) return 'vence-logo';
  return 'em-dia';
}

/** Lista as parcelas em aberto até uma data limite (inclui as atrasadas). */
export function dueItemsUntil(debts: Debt[], until: string) {
  const items: { debt: Debt; due: string; n: number }[] = [];
  for (const d of debts) {
    if (isFinished(d)) continue;
    const total = totalInstallments(d) ?? Infinity;
    for (let n = d.paidCount + 1; n <= total; n++) {
      const due = dueOf(d, n);
      if (due > until) break;
      items.push({ debt: d, due, n });
      if (items.length > 500) break;
    }
  }
  return items.sort((a, b) => a.due.localeCompare(b.due));
}

/** Total a pagar em cada um dos próximos `months` meses (YYYY-MM). */
export function forecast(debts: Debt[], months = 6, today = todayBR()) {
  const start = today.slice(0, 7) + '-01';
  const rows = Array.from({ length: months }, (_, i) => ({ month: addMonths(start, i).slice(0, 7), cents: 0, overdue: 0 }));
  const end = addMonths(start, months);
  for (const it of dueItemsUntil(debts, end)) {
    const key = it.due < start ? rows[0].month : it.due.slice(0, 7);
    const row = rows.find((r) => r.month === key);
    if (!row) continue;
    row.cents += it.debt.amountCents;
    if (it.due < today) row.overdue += it.debt.amountCents;
  }
  return rows;
}

// ── Índice de saúde financeira (interno, 0-100) ─────────────────────────
// Não é o score de crédito do bureau: mede a organização do usuário dentro do app.
export function healthIndex(debts: Debt[], incomeCents: number, payments: Payment[], today = todayBR()) {
  const open = debts.filter((d) => !isFinished(d));
  let score = 100;
  const overdue = open.filter((d) => statusOf(d, today) === 'atrasada');
  score -= Math.min(45, overdue.length * 15);
  const monthly = forecast(debts, 1, today)[0]?.cents ?? 0;
  const ratio = incomeCents > 0 ? monthly / incomeCents : null;
  if (ratio !== null) {
    if (ratio > 0.6) score -= 30;
    else if (ratio > 0.45) score -= 20;
    else if (ratio > 0.3) score -= 10;
  }
  const recent = payments.slice(0, 12);
  if (recent.length >= 3) {
    const onTime = recent.filter((p) => p.onTime).length / recent.length;
    score -= Math.round((1 - onTime) * 20);
  }
  score = Math.max(0, Math.min(100, score));
  const label = score >= 85 ? 'Excelente' : score >= 70 ? 'Boa' : score >= 50 ? 'Atenção' : 'Crítica';
  return { score, label, overdue: overdue.length, ratio };
}

// ── Estratégias de quitação ─────────────────────────────────────────────
export type Strategy = 'avalanche' | 'bola-de-neve';
export function orderForStrategy(debts: Debt[], strategy: Strategy) {
  const finite = debts.filter((d) => !isFinished(d) && totalInstallments(d) !== null);
  return finite.sort((a, b) =>
    strategy === 'avalanche'
      ? b.interestMonthly - a.interestMonthly || remainingCents(a) - remainingCents(b)
      : remainingCents(a) - remainingCents(b),
  );
}

/**
 * Simula a quitação mês a mês: paga as parcelas normais e usa `extraCents`
 * (mais o que for sendo liberado pelas dívidas quitadas) para antecipar parcelas,
 * na ordem da estratégia. Retorna em quantos meses tudo fica quitado.
 */
export function simulatePayoff(debts: Debt[], extraCents: number, strategy: Strategy) {
  const order = orderForStrategy(debts, strategy);
  const state = order.map((d) => ({ id: d.id, name: d.name, amount: d.amountCents, left: (totalInstallments(d) ?? 0) - d.paidCount, doneAt: 0 }));
  const baseMonthly = state.reduce((s, x) => s + x.amount, 0);
  let month = 0;
  while (state.some((x) => x.left > 0) && month < 600) {
    month++;
    let budget = baseMonthly + extraCents;
    for (const x of state) {
      if (x.left <= 0) continue;
      x.left--;
      budget -= x.amount;
      if (x.left === 0) x.doneAt = month;
    }
    for (const x of state) {
      while (x.left > 0 && budget >= x.amount) {
        x.left--;
        budget -= x.amount;
        if (x.left === 0) x.doneAt = month;
      }
    }
  }
  return { months: month, schedule: state.map(({ id, name, doneAt }) => ({ id, name, doneAt })) };
}

// ── Gamificação ─────────────────────────────────────────────────────────
export const LEVELS = ['Iniciante', 'Organizado', 'Disciplinado', 'Estrategista', 'Mestre', 'Livre'];
export function levelOf(xp: number) {
  // XP necessário cresce de forma quadrática: 0, 100, 300, 600, 1000, 1500
  const thresholds = [0, 100, 300, 600, 1000, 1500];
  let i = 0;
  while (i < thresholds.length - 1 && xp >= thresholds[i + 1]) i++;
  const cur = thresholds[i];
  const next = thresholds[i + 1] ?? null;
  return {
    index: i + 1,
    name: LEVELS[i],
    xp,
    progress: next === null ? 1 : (xp - cur) / (next - cur),
    toNext: next === null ? 0 : next - xp,
  };
}

export const XP = { firstDebt: 20, payment: 10, onTimeBonus: 10, debtCleared: 100, scoreLinked: 50, passkey: 30 } as const;

export const ACHIEVEMENTS = {
  primeiro_passo: { icon: '🚀', title: 'Primeiro passo', desc: 'Cadastrou a primeira dívida' },
  primeiro_pagamento: { icon: '✅', title: 'Começou a pagar', desc: 'Registrou o primeiro pagamento' },
  pontual_5: { icon: '⏱️', title: 'Pontual', desc: '5 pagamentos seguidos em dia' },
  pontual_15: { icon: '🔥', title: 'Imparável', desc: '15 pagamentos seguidos em dia' },
  quitou_1: { icon: '🏁', title: 'Quitou!', desc: 'Quitou uma dívida' },
  quitou_5: { icon: '🏆', title: 'Destruidor de dívidas', desc: 'Quitou 5 dívidas' },
  livre: { icon: '🕊️', title: 'Livre', desc: 'Zerou todas as dívidas com prazo' },
  blindado: { icon: '🛡️', title: 'Blindado', desc: 'Ativou o acesso por biometria' },
  score_conectado: { icon: '📈', title: 'De olho no score', desc: 'Conectou o score ao CPF' },
  orcamento: { icon: '🎯', title: 'No controle', desc: 'Informou a renda mensal' },
} as const;
export type AchievementCode = keyof typeof ACHIEVEMENTS;

// ── CPF ─────────────────────────────────────────────────────────────────
export function onlyDigits(s: string) {
  return s.replace(/\D/g, '');
}
export function isValidCPF(input: string): boolean {
  const cpf = onlyDigits(input);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

export function scoreBand(score: number) {
  // Faixas usadas pela Serasa (0–1000)
  if (score <= 300) return { label: 'Baixo', color: '#F43F5E' };
  if (score <= 500) return { label: 'Regular', color: '#F59E0B' };
  if (score <= 700) return { label: 'Bom', color: '#22C55E' };
  return { label: 'Excelente', color: '#10B981' };
}
