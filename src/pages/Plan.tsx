import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CalendarPlus, Download, Sparkles, TrendingDown } from 'lucide-react';
import { Link } from 'react-router';
import { useApp } from '../lib/store';
import { api } from '../lib/api';
import { guard } from '../lib/actions';
import { Button, Card, MoneyInput, PageHeader, ProgressBar, Segmented } from '../components/ui';
import { brl, brlShort, compact, monthLabel } from '../lib/format';
import { exportCSV, exportICS } from '../lib/exports';
import { forecast, healthIndex, orderForStrategy, remainingCents, simulatePayoff, todayBR, type Strategy } from '../../shared/finance';
import type { Reward } from '../lib/types';

export default function Plan() {
  const { user, debts, payments } = useApp((s) => s.data)!;
  const { reload, toast, celebrate } = useApp();
  const [income, setIncome] = useState(user.incomeCents);
  const [saving, setSaving] = useState(false);
  const [strategy, setStrategy] = useState<Strategy>('avalanche');
  const [extra, setExtra] = useState(0);
  useEffect(() => setIncome(user.incomeCents), [user.incomeCents]);

  const today = todayBR();
  const rows = useMemo(() => forecast(debts, 6, today), [debts, today]);
  const max = Math.max(1, ...rows.map((r) => r.cents));
  const health = healthIndex(debts, user.incomeCents, payments, today);
  const ratio = user.incomeCents ? rows[0].cents / user.incomeCents : null;
  const order = useMemo(() => orderForStrategy(debts, strategy), [debts, strategy]);
  const base = useMemo(() => simulatePayoff(debts, 0, strategy), [debts, strategy]);
  const sim = useMemo(() => simulatePayoff(debts, extra, strategy), [debts, extra, strategy]);
  const saved = base.months - sim.months;
  const sliderMax = Math.max(50_000, Math.round((user.incomeCents || 500_000) * 0.3 / 5_000) * 5_000);

  async function saveIncome() {
    setSaving(true);
    const r = await guard(() => api<{ reward: Reward | null }>('/me', { method: 'PUT', body: { incomeCents: income } }), 'Renda salva');
    setSaving(false);
    if (r) {
      await reload();
      celebrate(r.reward);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Plano" />

      {/* Previsão */}
      <Card>
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">Próximos 6 meses</h2>
          <span className="text-sm text-muted">{brlShort(rows.reduce((s, r) => s + r.cents, 0))}</span>
        </div>
        <div className="mt-4 flex h-40 items-end gap-2">
          {rows.map((r, i) => (
            <div key={r.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
              <span className="text-[11px] font-semibold text-muted">{r.cents ? compact(r.cents) : ''}</span>
              <motion.div
                className="w-full rounded-xl"
                style={{ background: i === 0 ? 'linear-gradient(180deg,#FF9A2E,#FF6A00)' : 'var(--surface-2)' }}
                initial={{ height: 0 }}
                animate={{ height: `${Math.max(4, (r.cents / max) * 100)}%` }}
                transition={{ duration: 0.7, delay: i * 0.05, ease: [0.22, 1, 0.36, 1] }}
              />
              <span className={`text-xs font-semibold ${i === 0 ? 'text-fg' : 'text-muted'}`}>{monthLabel(r.month)}</span>
            </div>
          ))}
        </div>
        {rows[0].overdue > 0 && <p className="mt-3 text-sm text-bad">Inclui {brl(rows[0].overdue)} em atraso.</p>}
      </Card>

      {/* Renda */}
      <Card>
        <h2 className="font-bold">Renda mensal</h2>
        <div className="mt-3 flex gap-2">
          <div className="flex-1">
            <MoneyInput value={income} onChange={setIncome} />
          </div>
          <Button onClick={saveIncome} loading={saving} disabled={income === user.incomeCents}>
            Salvar
          </Button>
        </div>
        {ratio !== null && (
          <div className="mt-4">
            <div className="flex justify-between text-sm">
              <span className="text-muted">Comprometido este mês</span>
              <span className="font-bold" style={{ color: ratio > 0.45 ? '#F43F5E' : ratio > 0.3 ? '#F59E0B' : '#22C55E' }}>
                {Math.round(ratio * 100)}%
              </span>
            </div>
            <ProgressBar className="mt-2" value={ratio} color={ratio > 0.45 ? '#F43F5E' : ratio > 0.3 ? '#F59E0B' : '#22C55E'} />
            <p className="mt-2 text-xs text-muted">Ideal: até 30% · Saúde financeira {health.score}/100 ({health.label})</p>
          </div>
        )}
      </Card>

      {/* Estratégia */}
      <Card>
        <div className="flex items-center gap-2">
          <TrendingDown className="size-5 text-brand-2" />
          <h2 className="font-bold">Ordem de quitação</h2>
        </div>
        <div className="mt-3">
          <Segmented value={strategy} onChange={setStrategy} options={[{ value: 'avalanche', label: 'Maior juros' }, { value: 'bola-de-neve', label: 'Menor saldo' }]} />
        </div>
        <p className="mt-2 text-xs text-muted">{strategy === 'avalanche' ? 'Economiza mais em juros.' : 'Vitórias rápidas para manter o ritmo.'}</p>
        {order.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Sem dívidas parceladas em aberto.</p>
        ) : (
          <ol className="mt-4 space-y-2">
            {order.slice(0, 6).map((d, i) => {
              const done = sim.schedule.find((s) => s.id === d.id)?.doneAt ?? 0;
              return (
                <li key={d.id} className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-black text-white">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{d.name}</span>
                    <span className="block text-xs text-muted">
                      {brl(remainingCents(d))}
                      {d.interestMonthly ? ` · ${d.interestMonthly.toLocaleString('pt-BR')}% a.m.` : ''}
                    </span>
                  </span>
                  <span className="text-right text-xs text-muted">
                    quita em
                    <b className="block text-sm text-fg">{done} {done === 1 ? 'mês' : 'meses'}</b>
                  </span>
                </li>
              );
            })}
          </ol>
        )}

        {order.length > 0 && (
          <div className="mt-5 border-t border-line pt-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold">E se eu pagar a mais por mês?</span>
              <span className="font-bold text-brand-2">{brl(extra)}</span>
            </div>
            <input type="range" min={0} max={sliderMax} step={5_000} value={extra} onChange={(e) => setExtra(Number(e.target.value))} className="mt-3 w-full" aria-label="Valor extra por mês" />
            <div className="mt-3 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl bg-surface-2 p-3">
                <p className="text-xs text-muted">Livre de dívidas em</p>
                <p className="text-xl font-extrabold">
                  {sim.months} <span className="text-sm font-semibold text-muted">{sim.months === 1 ? 'mês' : 'meses'}</span>
                </p>
              </div>
              <div className="rounded-2xl bg-surface-2 p-3">
                <p className="text-xs text-muted">Você ganha</p>
                <p className={`text-xl font-extrabold ${saved > 0 ? 'text-ok' : ''}`}>
                  {saved} <span className="text-sm font-semibold text-muted">{saved === 1 ? 'mês' : 'meses'}</span>
                </p>
              </div>
            </div>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <Button
          variant="secondary"
          icon={<CalendarPlus className="size-4" />}
          onClick={() => {
            const n = exportICS(debts);
            toast(n ? `${n} vencimentos exportados` : 'Nenhum vencimento para exportar', n ? 'ok' : 'info');
          }}
        >
          Calendário
        </Button>
        <Button variant="secondary" icon={<Download className="size-4" />} onClick={() => exportCSV(debts, payments)}>
          Planilha
        </Button>
      </div>

      <Link to="/assistente" className="flex items-center justify-center gap-2 py-2 text-sm font-semibold text-brand-2">
        <Sparkles className="size-4" /> Pedir um plano ao assistente
      </Link>
    </div>
  );
}
