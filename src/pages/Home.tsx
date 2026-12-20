import { useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ChevronRight, Flame, Sparkles, AlertTriangle, Check, Wallet, ShieldCheck, Gauge, Plus } from 'lucide-react';
import { useApp } from '../lib/store';
import { AnimatedMoney, Card, Pill, ProgressBar, Ring, Empty, Button } from '../components/ui';
import { brl, dayLabel, relDays } from '../lib/format';
import { payDebt } from '../lib/actions';
import { bioLabel } from '../lib/device';
import { CATEGORIES, addMonths, daysBetween, dueItemsUntil, healthIndex, scoreBand, todayBR, type Debt } from '../../shared/finance';

const item = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

export function Home() {
  const data = useApp((s) => s.data)!;
  const nav = useNavigate();
  const today = todayBR();
  const { user, debts, payments, scoreHistory } = data;

  const m = useMemo(() => {
    const monthStart = today.slice(0, 7) + '-01';
    const monthEnd = addMonths(monthStart, 1);
    const open = dueItemsUntil(debts, monthEnd).filter((i) => i.due < monthEnd);
    const toPay = open.reduce((s, i) => s + i.debt.amountCents, 0);
    const paid = payments.filter((p) => todayBR(new Date(p.paidAt)).slice(0, 7) === today.slice(0, 7)).reduce((s, p) => s + p.amountCents, 0);
    const seen = new Set<string>();
    const upcoming = dueItemsUntil(debts, addMonths(today, 2)).filter((i) => (seen.has(i.debt.id) ? false : (seen.add(i.debt.id), true))).slice(0, 5);
    const overdue = open.filter((i) => i.due < today);
    return { toPay, paid, upcoming, overdue, health: healthIndex(debts, user.incomeCents, payments, today) };
  }, [debts, payments, user.incomeCents, today]);

  const score = scoreHistory[0];
  const band = score ? scoreBand(score.score) : null;
  const total = m.paid + m.toPay;

  const nextStep = (() => {
    if (m.overdue.length) return { icon: AlertTriangle, tone: 'text-bad', title: `${m.overdue.length} parcela${m.overdue.length > 1 ? 's' : ''} em atraso`, text: 'Regularize para não pagar mais juros.', to: '/dividas' };
    if (!debts.length) return { icon: Plus, tone: 'text-brand-2', title: 'Cadastre sua primeira dívida', text: 'Leva 20 segundos.', to: '/dividas?nova=1' };
    if (!user.passkeys) return { icon: ShieldCheck, tone: 'text-ok', title: `Ative o ${bioLabel}`, text: 'Entrada rápida e protegida.', to: '/perfil' };
    if (!user.incomeCents) return { icon: Wallet, tone: 'text-brand-2', title: 'Informe sua renda', text: 'Veja quanto as dívidas pesam no mês.', to: '/plano' };
    if (!user.cpfLinked) return { icon: Gauge, tone: 'text-brand-2', title: 'Conecte seu score', text: 'Acompanhe pelo CPF.', to: '/score' };
    return null;
  })();

  return (
    <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.05 } } }}>
      <header className="pt-safe flex items-center justify-between pb-5">
        <div>
          <p className="text-sm text-muted">Olá,</p>
          <h1 className="text-2xl font-extrabold tracking-tight">{user.name.split(' ')[0]}</h1>
        </div>
        <Link to="/perfil" className="relative" aria-label="Perfil e conquistas">
          <Ring value={user.level.progress} max={1} size={52} stroke={4}>
            <span className="grid size-10 place-items-center rounded-full bg-surface-2 text-sm font-bold">{initials(user.name)}</span>
          </Ring>
          <span className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full border-2 border-bg bg-brand text-[11px] font-black text-white">{user.level.index}</span>
        </Link>
      </header>

      <div className="lg:grid lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-6">
      <div>
      {/* Mês atual */}
      <motion.div variants={item}>
        <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#FF8A2E] via-brand to-[#E0400C] p-5 text-white">
          <div className="pointer-events-none absolute -right-10 -top-16 size-48 rounded-full bg-white/15 blur-2xl" />
          <p className="text-sm font-medium text-white/80">Falta pagar este mês</p>
          <AnimatedMoney cents={m.toPay} className="mt-1 block text-[38px] font-extrabold leading-none tracking-tight" />
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-black/20">
            <motion.div className="h-full rounded-full bg-white" initial={{ width: 0 }} animate={{ width: `${total ? (m.paid / total) * 100 : 0}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
          </div>
          <div className="mt-2 flex justify-between text-[13px] text-white/85">
            <span>Pago: {brl(m.paid)}</span>
            {user.streak > 0 && (
              <span className="flex items-center gap-1 font-semibold">
                <Flame className="size-4" /> {user.streak} em dia
              </span>
            )}
          </div>
        </div>
      </motion.div>

      {nextStep && (
        <motion.div variants={item} className="mt-3">
          <Card onClick={() => nav(nextStep.to)} className="flex items-center gap-3">
            <span className={`grid size-10 shrink-0 place-items-center rounded-xl bg-surface-2 ${nextStep.tone}`}>
              <nextStep.icon className="size-5" />
            </span>
            <span className="flex-1">
              <span className="block font-semibold">{nextStep.title}</span>
              <span className="block text-sm text-muted">{nextStep.text}</span>
            </span>
            <ChevronRight className="size-5 text-muted" />
          </Card>
        </motion.div>
      )}

      {/* Score + Saúde */}
      <motion.div variants={item} className="mt-3 grid grid-cols-2 gap-3">
        <Card onClick={() => nav('/score')} className="flex flex-col">
          <span className="text-[13px] font-medium text-muted">Score Serasa</span>
          {score && band ? (
            <>
              <span className="mt-2 text-3xl font-extrabold" style={{ color: band.color }}>
                {score.score}
              </span>
              <span className="text-sm text-muted">{band.label}</span>
            </>
          ) : (
            <>
              <span className="mt-2 text-3xl font-extrabold text-muted/50">—</span>
              <span className="text-sm text-brand-2">{user.cpfLinked ? 'Aguardando' : 'Conectar CPF'}</span>
            </>
          )}
        </Card>
        <Card onClick={() => nav('/plano')} className="flex items-center gap-3">
          <Ring value={m.health.score} size={64} stroke={7} color={m.health.score >= 70 ? '#22C55E' : m.health.score >= 50 ? '#F59E0B' : '#F43F5E'}>
            <span className="text-lg font-extrabold">{m.health.score}</span>
          </Ring>
          <span>
            <span className="block text-[13px] font-medium text-muted">Saúde</span>
            <span className="block font-semibold">{m.health.label}</span>
          </span>
        </Card>
      </motion.div>

      {/* Assistente */}
      <motion.div variants={item} className="mt-6">
        <Card onClick={() => nav('/assistente')} className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-brand/15 text-brand-2">
            <Sparkles className="size-5" />
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Assistente financeiro</span>
            <span className="block text-sm text-muted">Pergunte o que pagar primeiro</span>
          </span>
          <ChevronRight className="size-5 text-muted" />
        </Card>
      </motion.div>

      <motion.div variants={item} className="mt-3">
        <ProgressBar value={user.level.progress} />
        <p className="mt-1.5 text-center text-xs text-muted">
          Nível {user.level.index} · {user.level.name}
          {user.level.toNext > 0 && ` · faltam ${user.level.toNext} XP`}
        </p>
      </motion.div>
      </div>
      {/* Próximos vencimentos */}
      <motion.section variants={item} className="mt-6 lg:mt-0">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-bold">Próximos vencimentos</h2>
          <Link to="/dividas" className="text-sm font-semibold text-brand-2">
            Ver todas
          </Link>
        </div>
        {m.upcoming.length === 0 ? (
          <Card>
            <Empty
              icon={<Check className="size-7" />}
              title={debts.length ? 'Nada vencendo nos próximos 2 meses' : 'Nenhuma dívida cadastrada'}
              action={!debts.length && <Button onClick={() => nav('/dividas?nova=1')}>Adicionar dívida</Button>}
            />
          </Card>
        ) : (
          <div className="space-y-2">
            {m.upcoming.map((i) => (
              <DueRow key={i.debt.id} debt={i.debt} due={i.due} today={today} />
            ))}
          </div>
        )}
      </motion.section>

      </div>
    </motion.div>
  );
}

function DueRow({ debt, due, today }: { debt: Debt; due: string; today: string }) {
  const btn = useRef<HTMLButtonElement>(null);
  const days = daysBetween(today, due);
  const tone = days < 0 ? 'bad' : days <= 5 ? 'warn' : 'muted';
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
      <span className="h-10 w-1.5 shrink-0 rounded-full" style={{ background: CATEGORIES[debt.category].color }} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{debt.name}</p>
        <p className="text-sm text-muted">
          {dayLabel(due)} · <Pill tone={tone}>{days < 0 ? `atrasada ${-days}d` : relDays(days)}</Pill>
        </p>
      </div>
      <div className="text-right">
        <p className="font-bold">{brl(debt.amountCents)}</p>
        <button ref={btn} onClick={() => payDebt(debt, btn.current)} className="mt-0.5 text-sm font-semibold text-brand-2 active:opacity-60">
          Pagar
        </button>
      </div>
    </div>
  );
}

export function initials(name: string) {
  const p = name.trim().split(/\s+/);
  return ((p[0]?.[0] ?? '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}
