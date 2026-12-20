import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, ListChecks, Pencil, Trash2, Undo2, CircleSlash, Search } from 'lucide-react';
import { useApp } from '../lib/store';
import { api } from '../lib/api';
import { guard, payDebt, undoPayment } from '../lib/actions';
import { Button, Confirm, Empty, PageHeader, Pill, ProgressBar, Segmented, Sheet, inputCls } from '../components/ui';
import { DebtForm } from './DebtForm';
import { brl, dayLabel, relDays, dateTime } from '../lib/format';
import { CATEGORIES, KINDS, daysBetween, isFinished, nextDue, remainingCents, statusOf, todayBR, totalInstallments, type Debt, type Payment } from '../../shared/finance';

type Filter = 'abertas' | 'quitadas' | 'todas';

export default function Debts() {
  const { debts, payments } = useApp((s) => s.data)!;
  const reload = useApp((s) => s.reload);
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('abertas');
  const [q, setQ] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Debt | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<null | 'delete' | 'close'>(null);
  const today = todayBR();

  useEffect(() => {
    if (params.get('nova')) {
      setEditing(null);
      setFormOpen(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return debts
      .filter((d) => (filter === 'todas' ? true : filter === 'quitadas' ? isFinished(d) : !isFinished(d)))
      .filter((d) => !term || d.name.toLowerCase().includes(term) || (d.creditor ?? '').toLowerCase().includes(term))
      .sort((a, b) => (nextDue(a) ?? '9999').localeCompare(nextDue(b) ?? '9999'));
  }, [debts, filter, q]);

  const openTotal = debts.reduce((s, d) => s + remainingCents(d), 0);
  const detail = debts.find((d) => d.id === detailId) ?? null;

  return (
    <div>
      <PageHeader
        title="Dívidas"
        right={
          <Button size="sm" icon={<Plus className="size-4" />} onClick={() => { setEditing(null); setFormOpen(true); }}>
            Nova
          </Button>
        }
      />
      <p className="-mt-2 mb-4 text-sm text-muted">
        Saldo parcelado restante: <b className="text-fg">{brl(openTotal)}</b>
      </p>

      <Segmented value={filter} onChange={setFilter} options={[{ value: 'abertas', label: 'Abertas' }, { value: 'quitadas', label: 'Quitadas' }, { value: 'todas', label: 'Todas' }]} />
      {debts.length > 5 && (
        <div className="relative mt-3">
          <Search className="absolute left-3.5 top-3.5 size-5 text-muted" />
          <input className={inputCls + ' pl-11'} placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar dívidas" />
        </div>
      )}

      <div className="mt-4 grid gap-2.5 lg:grid-cols-2">
        <AnimatePresence initial={false} mode="popLayout">
          {list.map((d) => (
            <motion.div key={d.id} layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: 0.2 }}>
              <DebtCard debt={d} today={today} onOpen={() => setDetailId(d.id)} />
            </motion.div>
          ))}
        </AnimatePresence>
        {list.length === 0 && (
          <Empty
            icon={<ListChecks className="size-7" />}
            title={filter === 'quitadas' ? 'Nenhuma dívida quitada ainda' : q ? 'Nada encontrado' : 'Nenhuma dívida em aberto'}
            text={filter === 'abertas' && !q ? 'Cadastre cartões, empréstimos e contas para acompanhar tudo aqui.' : undefined}
            action={filter === 'abertas' && !q && <Button onClick={() => { setEditing(null); setFormOpen(true); }}>Adicionar dívida</Button>}
          />
        )}
      </div>

      <DebtForm open={formOpen} onClose={() => setFormOpen(false)} editing={editing} />

      <Sheet open={!!detail} onClose={() => setDetailId(null)} title={detail?.name}>
        {detail && (
          <DebtDetail
            debt={detail}
            payments={payments.filter((p) => p.debtId === detail.id)}
            onEdit={() => { setEditing(detail); setDetailId(null); setFormOpen(true); }}
            onDelete={() => setConfirm('delete')}
            onCloseDebt={() => setConfirm('close')}
          />
        )}
      </Sheet>

      <Confirm
        open={confirm === 'delete'}
        title="Excluir dívida?"
        text={`"${detail?.name ?? ''}" sai da lista. O histórico de pagamentos continua salvo.`}
        confirmLabel="Excluir"
        danger
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!detail) return;
          const ok = await guard(() => api(`/debts/${detail.id}`, { method: 'DELETE' }), 'Dívida excluída');
          if (ok) { setDetailId(null); await reload(); }
        }}
      />
      <Confirm
        open={confirm === 'close'}
        title="Encerrar cobrança?"
        text="Use quando cancelar uma conta fixa ou assinatura. Ela vai para Quitadas."
        confirmLabel="Encerrar"
        onClose={() => setConfirm(null)}
        onConfirm={async () => {
          if (!detail) return;
          const ok = await guard(() => api(`/debts/${detail.id}/close`, { body: {} }), 'Cobrança encerrada');
          if (ok) { setDetailId(null); await reload(); }
        }}
      />
    </div>
  );
}

function DebtCard({ debt, today, onOpen }: { debt: Debt; today: string; onOpen: () => void }) {
  const btn = useRef<HTMLButtonElement>(null);
  const status = statusOf(debt, today);
  const due = nextDue(debt);
  const total = totalInstallments(debt);
  const days = due ? daysBetween(today, due) : 0;
  return (
    <div className="rounded-3xl border border-line bg-surface p-4">
      <button className="block w-full text-left" onClick={onOpen}>
        <div className="flex items-start gap-3">
          <span className="mt-1 size-3 shrink-0 rounded-full" style={{ background: CATEGORIES[debt.category].color }} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{debt.name}</p>
            <p className="text-sm text-muted">
              {CATEGORIES[debt.category].label} · {KINDS[debt.kind]}
            </p>
          </div>
          <div className="text-right">
            <p className="font-bold">{brl(debt.amountCents)}</p>
            {status === 'paga' ? (
              <Pill tone="ok">Quitada</Pill>
            ) : (
              <Pill tone={status === 'atrasada' ? 'bad' : status === 'vence-logo' ? 'warn' : 'muted'}>
                {status === 'atrasada' ? `Atrasada ${-days}d` : `${dayLabel(due!)} · ${relDays(days)}`}
              </Pill>
            )}
          </div>
        </div>
        {total !== null && total > 1 && (
          <div className="mt-3">
            <ProgressBar value={debt.paidCount / total} color={status === 'paga' ? 'var(--color-ok)' : undefined} />
            <p className="mt-1.5 text-xs text-muted">
              {debt.paidCount}/{total} parcelas · restam {brl(remainingCents(debt))}
            </p>
          </div>
        )}
      </button>
      {status !== 'paga' && (
        <Button ref={btn} variant={status === 'atrasada' ? 'primary' : 'secondary'} size="sm" className="mt-3 w-full" onClick={() => payDebt(debt, btn.current)}>
          Marcar {total !== null && total > 1 ? `parcela ${debt.paidCount + 1}` : 'como paga'}
        </Button>
      )}
    </div>
  );
}

function DebtDetail({ debt, payments, onEdit, onDelete, onCloseDebt }: { debt: Debt; payments: Payment[]; onEdit: () => void; onDelete: () => void; onCloseDebt: () => void }) {
  const total = totalInstallments(debt);
  const recurring = total === null;
  return (
    <div className="space-y-4 pb-4">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Parcela" value={brl(debt.amountCents)} />
        <Stat label="Próximo vencimento" value={nextDue(debt) ? dayLabel(nextDue(debt)!) : '—'} />
        {total !== null && <Stat label="Pagas" value={`${debt.paidCount}/${total}`} />}
        {total !== null && <Stat label="Restante" value={brl(remainingCents(debt))} />}
        {debt.interestMonthly > 0 && <Stat label="Juros" value={`${debt.interestMonthly.toLocaleString('pt-BR')}% a.m.`} />}
        {debt.creditor && <Stat label="Credor" value={debt.creditor} />}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={onEdit}>
          Editar
        </Button>
        <Button variant="secondary" icon={<Undo2 className="size-4" />} disabled={!payments.length} onClick={() => undoPayment(debt)}>
          Desfazer último
        </Button>
        {recurring && !debt.closedAt && (
          <Button variant="secondary" icon={<CircleSlash className="size-4" />} onClick={onCloseDebt}>
            Encerrar
          </Button>
        )}
        <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={onDelete} className={recurring && !debt.closedAt ? '' : 'col-span-2'}>
          Excluir
        </Button>
      </div>
      <div>
        <h3 className="mb-2 font-bold">Pagamentos</h3>
        {payments.length === 0 ? (
          <p className="text-sm text-muted">Nenhum pagamento registrado.</p>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line">
            {payments.slice(0, 24).map((p) => (
              <li key={p.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <span>
                  <span className="font-semibold">Parcela {p.installment}</span>
                  <span className="block text-muted">{dateTime(p.paidAt)}</span>
                </span>
                <span className="text-right">
                  <span className="block font-semibold">{brl(p.amountCents)}</span>
                  <Pill tone={p.onTime ? 'ok' : 'warn'}>{p.onTime ? 'Em dia' : 'Com atraso'}</Pill>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-0.5 truncate font-bold">{value}</p>
    </div>
  );
}
