import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ChevronLeft, Fingerprint, KeyRound, LogOut, Moon, ScanFace, Smartphone, Sun, Trash2, MonitorSmartphone, Flame, Trophy, Bell, BellOff, Download, RefreshCw, CheckCircle2, Sparkles, Loader2, Send } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useApp } from '../lib/store';
import { guard } from '../lib/actions';
import { passkeyRegister } from '../lib/passkey';
import { bioLabel, isIOS, platformAuthAvailable } from '../lib/device';
import { Button, Card, Confirm, Field, Input, ProgressBar, Sheet, cx } from '../components/ui';
import { initials } from './Home';
import { ACHIEVEMENTS, type AchievementCode } from '../../shared/finance';
import { dateTime } from '../lib/format';
import { useUpdate, APP_VERSION } from '../lib/update';
import { useInstall } from '../lib/install';
import { disablePush, enablePush, pushStatus, testPush, type PushStatus } from '../lib/push';
import { InstallSheet } from '../components/InstallSheet';
import { CodeInput, useCountdown } from '../components/CodeInput';

interface PK {
  id: string;
  device_name: string;
  created_at: number;
  last_used_at: number | null;
}

export default function Profile() {
  const nav = useNavigate();
  const { data, reload, logout, toast, celebrate } = useApp();
  const { user, achievements } = data!;
  const [pks, setPks] = useState<PK[]>([]);
  const [bioOk, setBioOk] = useState(false);
  const [theme, setTheme] = useState(document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');
  const [sheet, setSheet] = useState<null | 'password' | 'delete' | 'logoutAll' | 'name' | 'install'>(null);
  const installed = useInstall((s) => s.installed);
  const [removePk, setRemovePk] = useState<PK | null>(null);
  const BioIcon = isIOS ? ScanFace : Fingerprint;

  const loadPks = () => guard(() => api<{ passkeys: PK[] }>('/auth/passkeys')).then((r) => r && setPks(r.passkeys));
  useEffect(() => {
    loadPks();
    platformAuthAvailable().then(setBioOk);
  }, []);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (next === 'light') document.documentElement.dataset.theme = 'light';
    else delete document.documentElement.dataset.theme;
    localStorage.setItem('dp-theme', next);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'light' ? '#F5F6F8' : '#0B0F17');
  }

  async function addPasskey() {
    try {
      const r = await passkeyRegister();
      useApp.setState({ hasPasskey: true });
      toast(`${bioLabel} ativado neste aparelho`, 'ok');
      await Promise.all([loadPks(), reload()]);
      celebrate(r);
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'CANCELLED')) toast(e instanceof ApiError ? e.message : 'Não foi possível ativar.', 'bad');
    }
  }

  const unlocked = new Set(achievements.map((a) => a.code));
  const codes = Object.keys(ACHIEVEMENTS) as AchievementCode[];

  return (
    <div className="space-y-4">
      <header className="pt-safe flex items-center gap-2 pb-2">
        <button onClick={() => nav(-1)} className="grid size-10 place-items-center rounded-full bg-surface-2" aria-label="Voltar">
          <ChevronLeft className="size-5" />
        </button>
        <h1 className="text-xl font-extrabold">Perfil</h1>
      </header>

      <Card className="text-center">
        <div className="mx-auto grid size-20 place-items-center rounded-full bg-gradient-to-br from-brand-2 to-brand text-2xl font-black text-white">{initials(user.name)}</div>
        <button className="mt-3 text-lg font-extrabold" onClick={() => setSheet('name')}>
          {user.name}
        </button>
        <p className="text-sm text-muted">{user.email}</p>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <MiniStat icon={<Trophy className="size-4" />} label="Nível" value={`${user.level.index}`} />
          <MiniStat icon={<Flame className="size-4" />} label="Em dia" value={`${user.streak}`} />
          <MiniStat icon={<span className="text-sm">⚡</span>} label="XP" value={`${user.xp}`} />
        </div>
        <div className="mt-4 text-left">
          <div className="flex justify-between text-sm">
            <span className="font-semibold">{user.level.name}</span>
            <span className="text-muted">{user.level.toNext > 0 ? `${user.level.toNext} XP p/ próximo` : 'Nível máximo'}</span>
          </div>
          <ProgressBar className="mt-2" value={user.level.progress} />
        </div>
      </Card>

      <section>
        <h2 className="mb-2 text-lg font-bold">
          Conquistas <span className="text-sm font-semibold text-muted">{unlocked.size}/{codes.length}</span>
        </h2>
        <div className="grid grid-cols-3 gap-2">
          {codes.map((c, i) => {
            const on = unlocked.has(c);
            return (
              <motion.div
                key={c}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.03 }}
                className={cx('rounded-2xl border p-3 text-center', on ? 'border-brand/40 bg-brand/8' : 'border-line bg-surface opacity-50 grayscale')}
                title={ACHIEVEMENTS[c].desc}
              >
                <div className="text-2xl">{ACHIEVEMENTS[c].icon}</div>
                <p className="mt-1 text-[11px] font-semibold leading-tight">{ACHIEVEMENTS[c].title}</p>
              </motion.div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">Segurança</h2>
        <div className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
          {pks.map((p) => (
            <div key={p.id} className="flex items-center gap-3 px-4 py-3.5">
              <Smartphone className="size-5 text-ok" />
              <div className="flex-1">
                <p className="font-semibold">{p.device_name}</p>
                <p className="text-xs text-muted">{p.last_used_at ? `Usado ${dateTime(p.last_used_at)}` : `Criado ${dateTime(p.created_at)}`}</p>
              </div>
              <button className="text-sm font-semibold text-bad" onClick={() => setRemovePk(p)}>
                Remover
              </button>
            </div>
          ))}
          {bioOk && (
            <Row icon={<BioIcon className="size-5 text-brand-2" />} label={pks.length ? `Adicionar ${bioLabel} de outro aparelho` : `Ativar ${bioLabel}`} onClick={addPasskey} />
          )}
          {!bioOk && pks.length === 0 && <p className="px-4 py-3.5 text-sm text-muted">Este aparelho não oferece biometria para sites. O app vai pedir sua senha ao abrir.</p>}
          <Row icon={<KeyRound className="size-5 text-muted" />} label="Alterar senha" onClick={() => setSheet('password')} />
          <Row icon={<MonitorSmartphone className="size-5 text-muted" />} label="Sair de todos os aparelhos" onClick={() => setSheet('logoutAll')} />
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-bold">Preferências</h2>
        <div className="overflow-hidden rounded-3xl border border-line bg-surface">
          <Row icon={theme === 'dark' ? <Moon className="size-5 text-muted" /> : <Sun className="size-5 text-muted" />} label={theme === 'dark' ? 'Tema escuro' : 'Tema claro'} onClick={toggleTheme} right={<Toggle on={theme === 'dark'} />} />
        </div>
      </section>

      <NotificationsSection onInstall={() => setSheet('install')} />

      <section>
        <h2 className="mb-2 text-lg font-bold">Aplicativo</h2>
        <div className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
          {!installed && <Row icon={<Download className="size-5 text-brand-2" />} label="Instalar o app neste aparelho" onClick={() => setSheet('install')} />}
          <UpdateRow />
        </div>
      </section>

      <div className="space-y-2 pt-2">
        <Button variant="secondary" className="w-full" icon={<LogOut className="size-4" />} onClick={logout}>
          Sair
        </Button>
        <Button variant="ghost" className="w-full text-bad" icon={<Trash2 className="size-4" />} onClick={() => setSheet('delete')}>
          Excluir conta
        </Button>
      </div>
      <p className="pb-4 text-center text-xs text-muted">Débita+ {APP_VERSION} · <a className="underline" href="/privacidade">Privacidade</a> · <a className="underline" href="/termos">Termos</a></p>

      <NameSheet open={sheet === 'name'} onClose={() => setSheet(null)} current={user.name} />
      <PasswordSheet open={sheet === 'password'} onClose={() => setSheet(null)} />
      <DeleteSheet open={sheet === 'delete'} onClose={() => setSheet(null)} />
      <InstallSheet open={sheet === 'install'} onClose={() => setSheet(null)} />
      <Confirm
        open={sheet === 'logoutAll'}
        title="Sair de todos os aparelhos?"
        text="Você precisará entrar de novo em cada aparelho, inclusive neste."
        confirmLabel="Sair de todos"
        onClose={() => setSheet(null)}
        onConfirm={async () => {
          const ok = await guard(() => api('/auth/logout-all', { body: {} }));
          if (ok) useApp.setState({ phase: 'auth', data: null });
        }}
      />
      <Confirm
        open={!!removePk}
        title={`Remover ${removePk?.device_name ?? ''}?`}
        text={`Este aparelho deixará de entrar com ${bioLabel}.`}
        confirmLabel="Remover"
        danger
        onClose={() => setRemovePk(null)}
        onConfirm={async () => {
          if (!removePk) return;
          const ok = await guard(() => api(`/auth/passkeys/${encodeURIComponent(removePk.id)}`, { method: 'DELETE' }), 'Removido');
          if (ok) {
            await Promise.all([loadPks(), reload()]);
            useApp.setState({ hasPasskey: pks.length > 1 });
          }
        }}
      />
    </div>
  );
}

function MiniStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-3">
      <div className="flex items-center justify-center gap-1 text-brand-2">{icon}</div>
      <p className="mt-1 text-lg font-extrabold">{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  );
}

function Row({ icon, label, onClick, right }: { icon: React.ReactNode; label: string; onClick: () => void; right?: React.ReactNode }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors active:bg-surface-2">
      {icon}
      <span className="flex-1 font-medium">{label}</span>
      {right}
    </button>
  );
}

function Toggle({ on }: { on: boolean }) {
  return (
    <span className={cx('relative h-7 w-12 rounded-full transition-colors', on ? 'bg-brand' : 'bg-line')}>
      <motion.span className="absolute top-1 size-5 rounded-full bg-white shadow" animate={{ left: on ? 24 : 4 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} />
    </span>
  );
}

function NameSheet({ open, onClose, current }: { open: boolean; onClose: () => void; current: string }) {
  const [name, setName] = useState(current);
  const [busy, setBusy] = useState(false);
  const reload = useApp((s) => s.reload);
  useEffect(() => setName(current), [current, open]);
  return (
    <Sheet open={open} onClose={onClose} title="Seu nome">
      <div className="space-y-4 pb-4">
        <Field label="Nome completo" hint="Igual ao do CPF, para conectar o score.">
          {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />}
        </Field>
        <Button
          size="lg"
          className="w-full"
          loading={busy}
          disabled={name.trim().length < 2}
          onClick={async () => {
            setBusy(true);
            const ok = await guard(() => api('/me', { method: 'PUT', body: { name: name.trim() } }), 'Nome atualizado');
            setBusy(false);
            if (ok) {
              await reload();
              onClose();
            }
          }}
        >
          Salvar
        </Button>
      </div>
    </Sheet>
  );
}

function PasswordSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useApp((s) => s.toast);
  useEffect(() => {
    if (open) {
      setCurrent('');
      setNext('');
      setError('');
    }
  }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title="Alterar senha">
      <form
        className="space-y-4 pb-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            await api('/auth/password', { body: { current, next } });
            toast('Senha alterada. Outros aparelhos foram desconectados.', 'ok');
            onClose();
          } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Algo deu errado.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Senha atual">{(id) => <Input id={id} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}</Field>
        <Field label="Nova senha" hint="Mínimo 8 caracteres, com letras e números.">
          {(id) => <Input id={id} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />}
        </Field>
        {error && <p className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
        <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!current || !next}>
          Salvar nova senha
        </Button>
      </form>
    </Sheet>
  );
}

function DeleteSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState<'intro' | 'code'>('intro');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const countdown = useCountdown(expiresAt);
  useEffect(() => {
    if (open) {
      setStep('intro');
      setCode('');
      setError('');
      setExpiresAt(null);
    }
  }, [open]);

  async function sendCode() {
    setBusy(true);
    setError('');
    try {
      const r = await api<{ email: string; expiresInSec: number }>('/me/delete-code', { body: {} });
      setSentTo(r.email);
      setExpiresAt(Date.now() + r.expiresInSec * 1000);
      setCode('');
      setStep('code');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Algo deu errado.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Excluir conta">
      {step === 'intro' ? (
        <div className="space-y-4 pb-4">
          <p className="text-sm text-muted">Apaga para sempre suas dívidas, pagamentos, CPF, score e conquistas. Não dá para desfazer.</p>
          <p className="text-sm text-muted">Para confirmar que é você, vamos enviar um código de 6 dígitos para o seu e-mail. Ele vale por 5 minutos.</p>
          {error && <p className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
          <Button variant="danger" size="lg" className="w-full" loading={busy} onClick={sendCode}>
            Enviar código de confirmação
          </Button>
        </div>
      ) : (
        <form
          className="space-y-4 pb-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              await api('/me', { method: 'DELETE', body: { code } });
              useApp.setState({ phase: 'auth', data: null, hasPasskey: false });
            } catch (err) {
              setError(err instanceof ApiError ? err.message : 'Algo deu errado.');
              setBusy(false);
            }
          }}
        >
          <p className="text-sm text-muted">
            Digite o código enviado para <b className="text-fg">{sentTo}</b>.
          </p>
          <div className="flex justify-end text-[13px]">
            <span className={countdown.expired ? 'font-semibold text-bad' : 'tabular-nums text-muted'}>{countdown.expired ? 'Código expirado' : `Expira em ${countdown.label}`}</span>
          </div>
          <CodeInput value={code} onChange={setCode} autoFocus invalid={!!error} />
          {error && <p className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad">{error}</p>}
          <Button type="submit" variant="danger" size="lg" className="w-full" loading={busy} disabled={code.length !== 6 || countdown.expired}>
            Excluir minha conta para sempre
          </Button>
          <button type="button" className="w-full text-center text-sm font-semibold text-muted" onClick={sendCode} disabled={busy}>
            Enviar outro código
          </button>
        </form>
      )}
    </Sheet>
  );
}

function UpdateRow() {
  const { status, check, apply } = useUpdate();
  const [result, setResult] = useState<null | 'latest' | 'available' | 'error' | 'unsupported'>(null);
  const checking = status === 'checking';
  return (
    <div>
      <Row
        icon={checking ? <Loader2 className="size-5 animate-spin text-brand-2" /> : <RefreshCw className="size-5 text-muted" />}
        label="Verificar atualizações"
        onClick={async () => {
          if (checking) return;
          setResult(null);
          setResult(await check());
        }}
        right={<span className="text-xs text-muted">v{APP_VERSION}</span>}
      />
      {(result || status === 'available') && !checking && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden px-4 pb-4">
          {status === 'available' || result === 'available' ? (
            <div className="flex items-center gap-3 rounded-2xl border border-brand/40 bg-brand/10 p-3">
              <Sparkles className="size-5 shrink-0 text-brand-2" />
              <p className="flex-1 text-sm font-semibold">Nova versão disponível!</p>
              <Button size="sm" onClick={apply}>
                Atualizar agora
              </Button>
            </div>
          ) : result === 'latest' ? (
            <p className="flex items-center gap-2 rounded-2xl bg-ok/10 p-3 text-sm font-semibold text-ok">
              <CheckCircle2 className="size-5" /> Você já está na versão mais recente ({APP_VERSION}).
            </p>
          ) : result === 'unsupported' ? (
            <p className="rounded-2xl bg-surface-2 p-3 text-sm text-muted">Este navegador atualiza o app sozinho ao recarregar a página.</p>
          ) : (
            <p className="rounded-2xl bg-bad/10 p-3 text-sm text-bad">Não foi possível verificar agora. Confira sua internet.</p>
          )}
        </motion.div>
      )}
    </div>
  );
}

function NotificationsSection({ onInstall }: { onInstall: () => void }) {
  const toast = useApp((s) => s.toast);
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    pushStatus().then(setStatus);
  }, []);
  if (!status) return null;
  const on = status === 'on';

  async function toggle() {
    if (status === 'needs-install') return onInstall();
    if (status === 'denied') return toast('As notificações estão bloqueadas. Libere nas configurações do navegador para este site.', 'bad');
    if (status === 'unsupported') return toast('Este navegador não suporta notificações.', 'bad');
    setBusy(true);
    try {
      const next = on ? await disablePush() : await enablePush();
      setStatus(next);
      if (next === 'on') {
        toast('Notificações ativadas 🔔', 'ok');
        testPush().catch(() => {});
      } else if (next === 'denied') toast('Você bloqueou as notificações. Dá para liberar nas configurações do navegador.', 'bad');
      else if (next === 'server-off') toast('Notificações indisponíveis no momento.', 'bad');
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Não foi possível ativar as notificações.', 'bad');
    } finally {
      setBusy(false);
    }
  }

  const hint: Partial<Record<PushStatus, string>> = {
    'needs-install': 'No iPhone, instale o app na tela de início para receber notificações.',
    denied: 'Bloqueadas no navegador. Libere nas configurações do site.',
    unsupported: 'Este navegador não oferece notificações.',
    on: 'Avisamos às 8h quando uma conta vence hoje, amanhã, em 3 dias ou está atrasada.',
    off: 'Receba um aviso no celular antes de cada vencimento.',
  };

  return (
    <section>
      <h2 className="mb-2 text-lg font-bold">Notificações</h2>
      <div className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
        <Row
          icon={busy ? <Loader2 className="size-5 animate-spin text-brand-2" /> : on ? <Bell className="size-5 text-brand-2" /> : <BellOff className="size-5 text-muted" />}
          label="Lembretes de vencimento"
          onClick={toggle}
          right={status === 'needs-install' ? <span className="text-xs font-semibold text-brand-2">Instalar</span> : <Toggle on={on} />}
        />
        {hint[status] && <p className="px-4 py-3 text-xs text-muted">{hint[status]}</p>}
        {on && (
          <Row
            icon={<Send className="size-5 text-muted" />}
            label="Enviar notificação de teste"
            onClick={async () => {
              const r = await testPush().catch((e) => (toast(e instanceof ApiError ? e.message : 'Falhou.', 'bad'), null));
              if (r) toast(r.sent ? 'Enviada! Deve chegar em instantes.' : 'Nenhum aparelho recebeu. Desative e ative de novo.', r.sent ? 'ok' : 'bad');
            }}
          />
        )}
      </div>
    </section>
  );
}
