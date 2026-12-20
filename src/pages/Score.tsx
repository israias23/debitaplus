import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Lock, RefreshCw, ShieldCheck, Unlink, Clock } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useApp } from '../lib/store';
import { guard } from '../lib/actions';
import { Button, Card, Confirm, Field, Input, PageHeader, Skeleton, cx } from '../components/ui';
import { dateTime, maskCPF } from '../lib/format';
import { isValidCPF, scoreBand } from '../../shared/finance';
import type { ScoreState } from '../lib/types';

export default function Score() {
  const { reload, celebrate } = useApp();
  const [s, setS] = useState<ScoreState | null>(null);
  const [cpf, setCpf] = useState('');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [unlink, setUnlink] = useState(false);

  useEffect(() => {
    guard(() => api<ScoreState>('/score')).then((r) => r && setS(r));
  }, []);

  async function link(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidCPF(cpf)) return setError('CPF inválido. Confira os números.');
    if (!consent) return setError('Marque a autorização para continuar.');
    setError('');
    setBusy(true);
    try {
      const r = await api<ScoreState>('/score/link', { body: { cpf, consent: true } });
      setS(r);
      setCpf('');
      await reload();
      celebrate(r.reward);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Algo deu errado.');
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    setBusy(true);
    const r = await guard(() => api<ScoreState>('/score/refresh', { body: {} }));
    setBusy(false);
    if (r) {
      setS(r);
      await reload();
      celebrate(r.reward);
    }
  }

  if (!s)
    return (
      <div>
        <PageHeader title="Score" />
        <Skeleton className="h-72" />
      </div>
    );

  const canRefresh = s.configured && (!s.nextRefreshAt || s.nextRefreshAt <= Date.now());

  return (
    <div className="space-y-4">
      <PageHeader title="Score" />

      {!s.linked ? (
        <Card>
          <div className="grid size-12 place-items-center rounded-2xl bg-brand/15 text-brand-2">
            <ShieldCheck className="size-6" />
          </div>
          <h2 className="mt-4 text-xl font-extrabold">Veja seu score {s.provider.split(' ')[0]}</h2>
          <p className="mt-1 text-sm text-muted">Conectado ao seu CPF, atualizado no app.</p>
          <form onSubmit={link} className="mt-5 space-y-4">
            <Field label="CPF">{(id) => <Input id={id} inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" value={cpf} onChange={(e) => setCpf(maskCPF(e.target.value))} />}</Field>
            <label className="flex cursor-pointer gap-3 text-sm text-muted">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[#FF6A00]" />
              <span>Autorizo o Débita+ a consultar meu score na {s.provider} com este CPF (LGPD). Posso revogar quando quiser.</span>
            </label>
            {error && <p className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
            <Button type="submit" size="lg" className="w-full" loading={busy}>
              Conectar CPF
            </Button>
          </form>
          <p className="mt-4 flex items-center gap-2 text-xs text-muted">
            <Lock className="size-3.5" /> CPF criptografado. Usado só para consultar o seu score.
          </p>
        </Card>
      ) : (
        <>
          <Card className="flex flex-col items-center pb-6 pt-6">
            <Gauge score={s.current?.score ?? null} />
            {s.current ? (
              <p className="mt-1 text-sm text-muted">Atualizado {dateTime(s.current.fetched_at)}</p>
            ) : s.configured ? (
              <p className="mt-2 text-center text-sm text-muted">Toque em atualizar para buscar seu score.</p>
            ) : (
              <div className="mt-3 flex items-start gap-2 rounded-2xl bg-surface-2 p-3 text-sm text-muted">
                <Clock className="mt-0.5 size-4 shrink-0 text-warn" />
                <span>CPF vinculado. A consulta será liberada quando a integração com a {s.provider} estiver ativa.</span>
              </div>
            )}
            <p className="mt-3 text-xs text-muted">CPF •••.•••.•••-{s.cpfLast2} · {s.provider}</p>
            {s.configured && (
              <Button variant="secondary" size="sm" className="mt-4" icon={<RefreshCw className={cx('size-4', busy && 'animate-spin')} />} disabled={!canRefresh || busy} onClick={refresh}>
                {canRefresh ? 'Atualizar' : `Nova consulta ${dateTime(s.nextRefreshAt!)}`}
              </Button>
            )}
          </Card>

          {s.history.length > 1 && (
            <Card>
              <h2 className="font-bold">Evolução</h2>
              <Spark points={[...s.history].reverse().map((h) => h.score)} />
            </Card>
          )}

          <Card>
            <h2 className="font-bold">Para subir o score</h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              {['Pague tudo até o vencimento — atraso é o que mais derruba.', 'Negocie e quite dívidas negativadas.', 'Ative o Cadastro Positivo.', 'Evite muitos pedidos de crédito em pouco tempo.'].map((t) => (
                <li key={t} className="flex gap-2.5">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />
                  <span className="text-muted">{t}</span>
                </li>
              ))}
            </ul>
          </Card>

          <button className="flex w-full items-center justify-center gap-2 py-2 text-sm font-semibold text-muted" onClick={() => setUnlink(true)}>
            <Unlink className="size-4" /> Desvincular CPF
          </button>
          <Confirm
            open={unlink}
            title="Desvincular CPF?"
            text="Apagamos seu CPF e o histórico de score. Você pode conectar de novo depois."
            confirmLabel="Desvincular"
            danger
            onClose={() => setUnlink(false)}
            onConfirm={async () => {
              const r = await guard(() => api<ScoreState>('/score/link', { method: 'DELETE' }), 'CPF desvinculado');
              if (r) {
                setS(r);
                await reload();
              }
            }}
          />
        </>
      )}
    </div>
  );
}

/** Medidor semicircular 0–1000 com as faixas da Serasa. */
function Gauge({ score }: { score: number | null }) {
  const W = 260;
  const r = 110;
  const cx0 = W / 2;
  const cy0 = 130;
  const arc = (from: number, to: number) => {
    const a0 = Math.PI * (1 - from / 1000);
    const a1 = Math.PI * (1 - to / 1000);
    const p = (a: number) => `${cx0 + r * Math.cos(a)} ${cy0 - r * Math.sin(a)}`;
    return `M ${p(a0)} A ${r} ${r} 0 0 1 ${p(a1)}`;
  };
  const segs = [
    [0, 300, '#F43F5E'],
    [300, 500, '#F59E0B'],
    [500, 700, '#22C55E'],
    [700, 1000, '#10B981'],
  ] as const;
  const band = score !== null ? scoreBand(score) : null;
  const angle = score !== null ? -90 + (score / 1000) * 180 : -90;
  return (
    <div className="relative" style={{ width: W, height: 150 }}>
      <svg width={W} height={150}>
        {segs.map(([a, b, c]) => (
          <path key={a} d={arc(a + 6, b - 6)} stroke={c} strokeOpacity={score === null ? 0.2 : 0.9} strokeWidth={16} strokeLinecap="round" fill="none" />
        ))}
        <motion.g style={{ transformOrigin: `${cx0}px ${cy0}px`, transformBox: 'view-box' }} initial={{ rotate: -90 }} animate={{ rotate: angle }} transition={{ type: 'spring', damping: 14, stiffness: 60, delay: 0.2 }}>
          {score !== null && <line x1={cx0} y1={cy0} x2={cx0} y2={cy0 - r + 26} stroke="var(--fg)" strokeWidth={4} strokeLinecap="round" />}
        </motion.g>
        {score !== null && <circle cx={cx0} cy={cy0} r={8} fill="var(--fg)" />}
      </svg>
      <div className="absolute inset-x-0 top-[62px] text-center">
        <motion.p className="text-[44px] font-black leading-none tracking-tight" style={{ color: band?.color }} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}>
          {score ?? '—'}
        </motion.p>
        <p className="text-sm font-semibold text-muted">{band?.label ?? 'sem dados'}</p>
      </div>
    </div>
  );
}

function Spark({ points }: { points: number[] }) {
  const W = 300;
  const H = 70;
  const min = Math.min(...points) - 20;
  const max = Math.max(...points) + 20;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * W, H - ((p - min) / (max - min)) * H]);
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H + 6}`} className="mt-3 w-full">
      <motion.path d={d} fill="none" stroke="#FF6A00" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1 }} />
      {xy.length > 0 && <circle cx={xy[xy.length - 1][0]} cy={xy[xy.length - 1][1]} r={5} fill="#FF6A00" />}
    </svg>
  );
}
