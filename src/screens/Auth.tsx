import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, BellRing, CalendarClock, Download, Eye, EyeOff, Fingerprint, KeyRound, Mail, MailCheck, MailWarning, ScanFace, ShieldCheck, Trophy } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useApp } from '../lib/store';
import { passkeyUnlock } from '../lib/passkey';
import { bioLabel, isIOS } from '../lib/device';
import { useInstall } from '../lib/install';
import { Button, Field, Input } from '../components/ui';
import { LogoMark, Wordmark } from '../components/Logo';
import { CodeInput, useCountdown } from '../components/CodeInput';
import { InstallSheet } from '../components/InstallSheet';
import type { Unlock } from '../lib/types';

type Mode = 'login' | 'signup' | 'sent' | 'unverified' | 'forgot' | 'reset' | 'resetDone';

const initialEmail = () => {
  try {
    const e = sessionStorage.getItem('dp-login-email') ?? '';
    sessionStorage.removeItem('dp-login-email');
    return e;
  } catch {
    return '';
  }
};

function webmailFor(email: string) {
  const d = email.split('@')[1]?.toLowerCase() ?? '';
  if (/gmail\.com$/.test(d)) return 'https://mail.google.com/mail/u/0/#inbox';
  if (/(outlook|hotmail|live|msn)\./.test(d)) return 'https://outlook.live.com/mail/0/';
  if (/yahoo\./.test(d)) return 'https://mail.yahoo.com/';
  if (/(icloud|me|mac)\.com$/.test(d)) return 'https://www.icloud.com/mail';
  if (/uol\.com\.br$/.test(d)) return 'https://email.uol.com.br/';
  return null;
}

function PasswordInput({ id, value, onChange, autoComplete }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} className="pr-12" />
      <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1 top-1 grid size-10 place-items-center text-muted" aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>
        {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  );
}

function ErrorMsg({ text }: { text: string }) {
  if (!text) return null;
  return (
    <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad" role="alert">
      {text}
    </motion.p>
  );
}

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [busy, setBusy] = useState<'form' | 'passkey' | 'resend' | null>(null);
  const [error, setError] = useState('');
  const [installOpen, setInstallOpen] = useState(false);
  const unlocked = useApp((s) => s.unlocked);
  const toast = useApp((s) => s.toast);
  const installed = useInstall((s) => s.installed);
  const countdown = useCountdown(expiresAt);

  const go = (m: Mode) => {
    setMode(m);
    setError('');
    setCode('');
  };
  const fail = (err: unknown) => setError(err instanceof ApiError ? err.message : 'Algo deu errado.');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy('form');
    try {
      if (mode === 'login') {
        const r = await api<{ unlock: Unlock; hasPasskey: boolean }>('/auth/login', { body: { email, password } });
        await unlocked(r.unlock, { hasPasskey: r.hasPasskey, fresh: true });
        return;
      }
      if (mode === 'signup') {
        const r = await api<{ expiresInSec: number }>('/auth/signup', { body: { name, email, password } });
        setExpiresAt(Date.now() + r.expiresInSec * 1000);
        setPassword('');
        go('sent');
      } else if (mode === 'forgot') {
        const r = await api<{ expiresInSec: number }>('/auth/password/forgot', { body: { email } });
        setExpiresAt(Date.now() + r.expiresInSec * 1000);
        go('reset');
      } else if (mode === 'reset') {
        await api('/auth/password/reset', { body: { email, code, password } });
        setPassword('');
        go('resetDone');
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'EMAIL_UNVERIFIED') go('unverified');
      else fail(err);
    } finally {
      setBusy(null);
    }
  }

  async function resend() {
    setBusy('resend');
    setError('');
    try {
      const r = await api<{ expiresInSec: number }>('/auth/verify/resend', { body: { email } });
      setExpiresAt(Date.now() + r.expiresInSec * 1000);
      toast('Novo link enviado. Confira seu e-mail.', 'ok');
      if (mode === 'unverified') go('sent');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(null);
    }
  }

  async function withPasskey() {
    setError('');
    setBusy('passkey');
    try {
      await unlocked(await passkeyUnlock());
    } catch (err) {
      if (!(err instanceof ApiError && err.code === 'CANCELLED')) fail(err);
      setBusy(null);
    }
  }

  const BioIcon = isIOS ? ScanFace : Fingerprint;
  const webmail = webmailFor(email);

  const heading: Record<Mode, [string, string]> = {
    login: ['Bem-vindo de volta.', 'Entre para ver seu painel.'],
    signup: ['Suas dívidas sob controle.', 'Crie sua conta grátis em 30 segundos.'],
    sent: ['', ''],
    unverified: ['', ''],
    forgot: ['Esqueceu a senha?', 'Enviamos um código de 6 dígitos para o seu e-mail.'],
    reset: ['Crie uma nova senha', `Digite o código enviado para ${email}.`],
    resetDone: ['', ''],
  };

  return (
    <div className="relative min-h-dvh overflow-hidden lg:grid lg:grid-cols-[1.1fr_1fr]">
      <BrandPanel />
      <div className="relative">
        <div className="pointer-events-none absolute -right-32 -top-40 size-[420px] rounded-full bg-brand/25 blur-[100px] lg:hidden" />
        <div className="pt-safe pb-safe relative mx-auto flex min-h-dvh max-w-md flex-col px-6 sm:px-8 lg:justify-center">
          <motion.div className="mt-10 flex items-center gap-3 lg:hidden" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <LogoMark size={48} />
            <Wordmark className="text-[28px]" />
          </motion.div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={mode === 'signup' ? 'login' : mode} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }}>
              {/* ── Card: e-mail de confirmação enviado ── */}
              {mode === 'sent' && (
                <StatusCard icon={<MailCheck className="size-9" />} tone="ok" title="Confirme seu e-mail">
                  <p>
                    Enviamos um link de confirmação para <b className="text-fg">{email}</b>. Abra o e-mail e toque em <b className="text-fg">Confirmar meu e-mail</b> antes de entrar.
                  </p>
                  <p className="mt-3 text-sm">
                    {countdown.expired ? 'O link expirou. Peça um novo.' : <>O link expira em <b className="tabular-nums text-fg">{countdown.label}</b>. Não achou? Veja o spam ou promoções.</>}
                  </p>
                  <div className="mt-6 space-y-3">
                    {webmail && (
                      <Button size="lg" className="w-full" icon={<Mail className="size-5" />} onClick={() => window.open(webmail, '_blank', 'noopener')}>
                        Abrir meu e-mail
                      </Button>
                    )}
                    <Button size="lg" variant={webmail ? 'secondary' : 'primary'} className="w-full" onClick={() => go('login')}>
                      Já confirmei, entrar
                    </Button>
                    <Button variant="ghost" className="w-full" loading={busy === 'resend'} disabled={!!busy || (!countdown.expired && countdown.left > 240)} onClick={resend}>
                      {!countdown.expired && countdown.left > 240 ? `Reenviar em ${countdown.left - 240}s` : 'Reenviar link'}
                    </Button>
                  </div>
                </StatusCard>
              )}

              {/* ── Tela de erro: e-mail não confirmado ── */}
              {mode === 'unverified' && (
                <StatusCard icon={<MailWarning className="size-9" />} tone="bad" title="E-mail não confirmado">
                  <p>
                    Para proteger sua conta, você precisa confirmar <b className="text-fg">{email}</b> antes de entrar. Procure o e-mail do Débita+ e toque no link.
                  </p>
                  <p className="mt-3 text-sm">O link vale por 5 minutos. Se expirou, peça outro abaixo.</p>
                  <ErrorMsg text={error} />
                  <div className="mt-6 space-y-3">
                    <Button size="lg" className="w-full" icon={<Mail className="size-5" />} loading={busy === 'resend'} disabled={!!busy} onClick={resend}>
                      Enviar novo link
                    </Button>
                    <Button size="lg" variant="secondary" className="w-full" icon={<ArrowLeft className="size-5" />} onClick={() => go('login')}>
                      Voltar
                    </Button>
                  </div>
                </StatusCard>
              )}

              {mode === 'resetDone' && (
                <StatusCard icon={<ShieldCheck className="size-9" />} tone="ok" title="Senha redefinida">
                  <p>Pronto! Por segurança, desconectamos todos os aparelhos. Entre com a nova senha.</p>
                  <Button size="lg" className="mt-6 w-full" onClick={() => go('login')}>
                    Entrar
                  </Button>
                </StatusCard>
              )}

              {(mode === 'login' || mode === 'signup' || mode === 'forgot' || mode === 'reset') && (
                <>
                  {(mode === 'forgot' || mode === 'reset') && (
                    <button onClick={() => go('login')} className="mt-8 flex items-center gap-1 text-sm font-semibold text-muted lg:mt-0">
                      <ArrowLeft className="size-4" /> Voltar para entrar
                    </button>
                  )}
                  <h1 className="mt-8 text-[32px] font-extrabold leading-tight tracking-tight lg:mt-4 lg:text-4xl">{heading[mode][0]}</h1>
                  <p className="mt-2 text-muted">{heading[mode][1]}</p>

                  <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
                    <AnimatePresence initial={false}>
                      {mode === 'signup' && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                          <Field label="Nome completo" hint="Use o mesmo nome do seu CPF para conectar o score.">
                            {(id) => <Input id={id} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ana Souza" />}
                          </Field>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    {mode !== 'reset' && (
                      <Field label="E-mail" hint={mode === 'signup' ? 'Vamos enviar um link para confirmar que o e-mail é seu.' : undefined}>
                        {(id) => <Input id={id} type="email" inputMode="email" autoComplete={mode === 'login' ? 'username' : 'email'} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />}
                      </Field>
                    )}
                    {mode === 'reset' && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-medium text-muted">Código do e-mail</span>
                          <span className={countdown.expired ? 'font-semibold text-bad' : 'tabular-nums text-muted'}>{countdown.expired ? 'Expirou' : `Expira em ${countdown.label}`}</span>
                        </div>
                        <CodeInput value={code} onChange={setCode} autoFocus />
                      </div>
                    )}
                    {mode !== 'forgot' && (
                      <Field label={mode === 'reset' ? 'Nova senha' : 'Senha'} hint={mode !== 'login' ? 'Mínimo 8 caracteres, com letras e números.' : undefined}>
                        {(id) => <PasswordInput id={id} value={password} onChange={setPassword} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />}
                      </Field>
                    )}
                    {mode === 'login' && (
                      <div className="-mt-1 text-right">
                        <button type="button" onClick={() => go('forgot')} className="text-sm font-semibold text-brand-2">
                          Esqueci minha senha
                        </button>
                      </div>
                    )}
                    <ErrorMsg text={error} />
                    <Button
                      type="submit"
                      size="lg"
                      className="w-full"
                      loading={busy === 'form'}
                      disabled={!!busy || (mode === 'reset' && (code.length !== 6 || countdown.expired))}
                      icon={mode === 'forgot' ? <KeyRound className="size-5" /> : undefined}
                    >
                      {{ login: 'Entrar', signup: 'Cadastrar', forgot: 'Enviar código', reset: 'Salvar nova senha' }[mode]}
                    </Button>
                    {mode === 'reset' && (
                      <button type="button" className="w-full text-center text-sm font-semibold text-muted" onClick={() => go('forgot')}>
                        Não recebeu ou expirou? Pedir novo código
                      </button>
                    )}
                  </form>

                  {mode === 'login' && typeof window.PublicKeyCredential !== 'undefined' && (
                    <Button variant="secondary" size="lg" className="mt-3 w-full" icon={<BioIcon className="size-5" />} loading={busy === 'passkey'} disabled={!!busy} onClick={withPasskey}>
                      Entrar com {bioLabel}
                    </Button>
                  )}
                </>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="mt-auto space-y-4 pt-8 text-center text-sm text-muted lg:mt-10">
            {(mode === 'login' || mode === 'signup') && (
              <p>
                {mode === 'login' ? 'Ainda não tem conta?' : 'Já tem conta?'}{' '}
                <button className="font-semibold text-brand-2" onClick={() => go(mode === 'login' ? 'signup' : 'login')}>
                  {mode === 'login' ? 'Criar conta grátis' : 'Entrar'}
                </button>
              </p>
            )}
            {!installed && (
              <button onClick={() => setInstallOpen(true)} className="inline-flex items-center gap-1.5 font-semibold text-fg/80">
                <Download className="size-4" /> Instalar o app no celular
              </button>
            )}
            {mode === 'signup' && (
              <p className="text-xs">
                Ao cadastrar, você concorda com os <a href="/termos" className="underline">Termos</a> e a <a href="/privacidade" className="underline">Privacidade</a>.
              </p>
            )}
          </div>
        </div>
      </div>
      <InstallSheet open={installOpen} onClose={() => setInstallOpen(false)} />
    </div>
  );
}

function StatusCard({ icon, tone, title, children }: { icon: React.ReactNode; tone: 'ok' | 'bad'; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-10 rounded-3xl border border-line bg-surface p-6 text-center text-muted shadow-[0_24px_60px_-30px_rgba(0,0,0,.6)] lg:mt-0">
      <motion.div
        initial={{ scale: 0, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', damping: 11 }}
        className={`mx-auto mb-5 grid size-20 place-items-center rounded-full ${tone === 'ok' ? 'bg-ok/15 text-ok' : 'bg-bad/12 text-bad'}`}
      >
        {icon}
      </motion.div>
      <h1 className="mb-3 text-2xl font-extrabold text-fg">{title}</h1>
      <div className="space-y-3 text-left sm:text-center">{children}</div>
    </div>
  );
}

/** Painel lateral no computador/tablet deitado. */
function BrandPanel() {
  const items = [
    { icon: CalendarClock, text: 'Todos os vencimentos num só lugar' },
    { icon: BellRing, text: 'Lembrete no celular antes de vencer' },
    { icon: Trophy, text: 'Plano para quitar mais rápido, com conquistas' },
    { icon: ShieldCheck, text: 'Face ID/digital e dados criptografados' },
  ];
  return (
    <aside className="relative hidden overflow-hidden border-r border-line bg-surface lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
      <div className="pointer-events-none absolute -left-40 -top-40 size-[560px] rounded-full bg-brand/25 blur-[120px]" />
      <div className="relative flex items-center gap-3">
        <LogoMark size={48} />
        <Wordmark className="text-3xl" />
      </div>
      <div className="relative max-w-lg">
        <h2 className="text-5xl font-black leading-[1.05] tracking-tight xl:text-6xl">
          Saia do vermelho <span className="text-brand">no seu ritmo.</span>
        </h2>
        <ul className="mt-10 space-y-4">
          {items.map((it, i) => (
            <motion.li key={i} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.07 }} className="flex items-center gap-3 text-lg">
              <span className="grid size-10 place-items-center rounded-xl bg-brand/15 text-brand-2">
                <it.icon className="size-5" />
              </span>
              {it.text}
            </motion.li>
          ))}
        </ul>
      </div>
      <p className="relative text-sm text-muted">Grátis · Feito no Brasil 🇧🇷</p>
    </aside>
  );
}
