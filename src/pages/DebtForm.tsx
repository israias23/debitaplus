import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { api } from '../lib/api';
import { useApp } from '../lib/store';
import { guard } from '../lib/actions';
import { Button, Field, Input, MoneyInput, Segmented, Sheet, cx } from '../components/ui';
import { brl } from '../lib/format';
import { CATEGORIES, KINDS, todayBR, type Category, type Debt, type DebtKind } from '../../shared/finance';
import type { Reward } from '../lib/types';

interface Form {
  name: string;
  category: Category;
  kind: DebtKind;
  amountCents: number;
  installments: number;
  paidCount: number;
  firstDue: string;
  interestMonthly: string;
  creditor: string;
}

const empty = (): Form => ({
  name: '',
  category: 'cartao',
  kind: 'parcelada',
  amountCents: 0,
  installments: 12,
  paidCount: 0,
  firstDue: todayBR(),
  interestMonthly: '',
  creditor: '',
});

export function DebtForm({ open, onClose, editing }: { open: boolean; onClose: () => void; editing: Debt | null }) {
  const [f, setF] = useState<Form>(empty);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { reload, celebrate } = useApp();

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setF({
        name: editing.name,
        category: editing.category,
        kind: editing.kind,
        amountCents: editing.amountCents,
        installments: editing.installments ?? 12,
        paidCount: editing.paidCount,
        firstDue: editing.firstDue,
        interestMonthly: editing.interestMonthly ? String(editing.interestMonthly).replace('.', ',') : '',
        creditor: editing.creditor ?? '',
      });
      setMore(!!(editing.interestMonthly || editing.creditor));
    } else {
      setF(empty());
      setMore(false);
    }
  }, [open, editing]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((s) => ({ ...s, [k]: v }));

  async function save() {
    if (!f.name.trim()) return setError('Dê um nome para a dívida.');
    if (!f.amountCents) return setError('Informe o valor.');
    if (f.kind === 'parcelada' && f.installments < 2) return setError('Parcelada precisa de 2 parcelas ou mais.');
    if (f.kind === 'parcelada' && f.paidCount >= f.installments) return setError('Parcelas já pagas devem ser menores que o total.');
    const interest = parseFloat(f.interestMonthly.replace(',', '.')) || 0;
    setError('');
    setBusy(true);
    const payload = {
      name: f.name.trim(),
      category: f.category,
      kind: f.kind,
      amountCents: f.amountCents,
      installments: f.kind === 'parcelada' ? f.installments : null,
      paidCount: f.kind === 'parcelada' ? f.paidCount : 0,
      firstDue: f.firstDue,
      interestMonthly: Math.min(30, Math.max(0, interest)),
      creditor: f.creditor.trim() || null,
    };
    const r = await guard(
      () => (editing ? api(`/debts/${editing.id}`, { method: 'PUT', body: payload }) : api<{ reward: Reward }>('/debts', { body: payload })),
      editing ? 'Dívida atualizada' : 'Dívida adicionada',
    );
    setBusy(false);
    if (!r) return;
    await reload();
    onClose();
    if (!editing) celebrate((r as { reward: Reward }).reward);
  }

  const amountLabel = f.kind === 'parcelada' ? 'Valor da parcela' : f.kind === 'unica' ? 'Valor' : f.kind === 'anual' ? 'Valor anual' : 'Valor mensal';
  const dueLabel = f.kind === 'parcelada' ? 'Vencimento da 1ª parcela' : f.kind === 'unica' ? 'Vencimento' : 'Próximo vencimento';

  return (
    <Sheet open={open} onClose={onClose} title={editing ? 'Editar dívida' : 'Nova dívida'}>
      <div className="space-y-5 pb-4">
        <Field label="Nome">
          {(id) => <Input id={id} value={f.name} maxLength={60} onChange={(e) => set('name', e.target.value)} placeholder="Ex.: Cartão Nubank" autoFocus={!editing} />}
        </Field>

        <div>
          <p className="mb-2 text-[13px] font-medium text-muted">Categoria</p>
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {(Object.keys(CATEGORIES) as Category[]).map((c) => (
              <button
                key={c}
                onClick={() => set('category', c)}
                className={cx(
                  'flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors',
                  f.category === c ? 'border-brand bg-brand/12 text-fg' : 'border-line text-muted',
                )}
              >
                <span className="size-2.5 rounded-full" style={{ background: CATEGORIES[c].color }} />
                {CATEGORIES[c].label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[13px] font-medium text-muted">Tipo</p>
          <Segmented value={f.kind} onChange={(v) => set('kind', v)} options={(Object.keys(KINDS) as DebtKind[]).map((k) => ({ value: k, label: KINDS[k] }))} />
        </div>

        <Field label={amountLabel}>{(id) => <MoneyInput id={id} value={f.amountCents} onChange={(v) => set('amountCents', v)} />}</Field>

        <AnimatePresence initial={false}>
          {f.kind === 'parcelada' && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Total de parcelas">
                  {(id) => <Input id={id} inputMode="numeric" value={f.installments || ''} onChange={(e) => set('installments', Math.min(600, parseInt(e.target.value.replace(/\D/g, '') || '0', 10)))} />}
                </Field>
                <Field label="Já pagas">
                  {(id) => <Input id={id} inputMode="numeric" value={f.paidCount || ''} placeholder="0" onChange={(e) => set('paidCount', Math.min(600, parseInt(e.target.value.replace(/\D/g, '') || '0', 10)))} />}
                </Field>
              </div>
              {f.amountCents > 0 && f.installments > 0 && (
                <p className="mt-2 text-sm text-muted">
                  Total: <b className="text-fg">{brl(f.amountCents * f.installments)}</b> · Restante: <b className="text-fg">{brl(f.amountCents * Math.max(0, f.installments - f.paidCount))}</b>
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <Field label={dueLabel}>{(id) => <Input id={id} type="date" value={f.firstDue} onChange={(e) => e.target.value && set('firstDue', e.target.value)} />}</Field>

        <button className="flex items-center gap-1 text-sm font-semibold text-brand-2" onClick={() => setMore((m) => !m)}>
          Mais opções <ChevronDown className={cx('size-4 transition-transform', more && 'rotate-180')} />
        </button>
        <AnimatePresence initial={false}>
          {more && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="space-y-4 overflow-hidden">
              <Field label="Juros ao mês (%)" hint="Usado para sugerir o que quitar primeiro.">
                {(id) => <Input id={id} inputMode="decimal" placeholder="Ex.: 12,5" value={f.interestMonthly} onChange={(e) => set('interestMonthly', e.target.value.replace(/[^\d,.]/g, '').slice(0, 5))} />}
              </Field>
              <Field label="Credor">{(id) => <Input id={id} maxLength={60} placeholder="Ex.: Banco X" value={f.creditor} onChange={(e) => set('creditor', e.target.value)} />}</Field>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <p className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad" role="alert">
            {error}
          </p>
        )}
        <Button size="lg" className="w-full" loading={busy} onClick={save}>
          {editing ? 'Salvar alterações' : 'Adicionar dívida'}
        </Button>
      </div>
    </Sheet>
  );
}
