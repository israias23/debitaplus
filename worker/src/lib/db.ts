import type { Debt, Payment, Category, DebtKind } from '../../../shared/finance';

export interface DebtRow {
  id: string; user_id: string; name: string; category: string; kind: string; amount_cents: number;
  installments: number | null; paid_count: number; first_due: string; interest_monthly: number;
  creditor: string | null; closed_at: number | null; created_at: number; updated_at: number;
}
export function toDebt(r: DebtRow): Debt {
  return {
    id: r.id, name: r.name, category: r.category as Category, kind: r.kind as DebtKind,
    amountCents: r.amount_cents, installments: r.installments, paidCount: r.paid_count,
    firstDue: r.first_due, interestMonthly: r.interest_monthly, creditor: r.creditor,
    closedAt: r.closed_at, createdAt: r.created_at,
  };
}
export interface PaymentRow {
  id: string; debt_id: string | null; debt_name: string; amount_cents: number; due_date: string;
  paid_at: number; on_time: number; installment: number;
}
export function toPayment(r: PaymentRow): Payment {
  return {
    id: r.id, debtId: r.debt_id, debtName: r.debt_name, amountCents: r.amount_cents, dueDate: r.due_date,
    paidAt: r.paid_at, onTime: r.on_time === 1, installment: r.installment,
  };
}
export interface UserRow {
  id: string; email: string; name: string; password_hash: string; password_salt: string; password_iter: number;
  cpf_enc: string | null; cpf_hash: string | null; cpf_last2: string | null; score_consent_at: number | null;
  income_cents: number; xp: number; streak: number; best_streak: number; created_at: number;
  email_verified_at: number | null; password_ver: number;
}
