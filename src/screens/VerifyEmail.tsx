import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Loader2, MailWarning } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { Button, Field, Input } from '../components/ui';
import { LogoMark } from '../components/Logo';
import confetti from 'canvas-confetti';

/** Página aberta pelo link do e-mail: /app/confirmar?t=… */
export function VerifyEmail() {
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [msg, setMsg] = useState('');
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const token = new URLSearchParams(location.search).get('t') ?? '';
    // Tira o token da barra de endereço/histórico
    history.replaceState(null, '', '/app/confirmar');
    api<{ ok: true; email: string }>('/auth/verify', { body: { token } })
      .then((r) => {
        setEmail(r.email);
        setState('ok');
        try {
          sessionStorage.setItem('dp-login-email', r.email);
        } catch {
          /* ignore */
        }
        confetti({ particleCount: 90, spread: 70, origin: { y: 0.35 }, colors: ['#ff6a00', '#ff9a2e', '#22c55e', '#ffffff'] });
      })
      .catch((e) => {
        setMsg(e instanceof ApiError ? e.message : 'Não foi possível confirmar agora.');
        setState('error');
      });
  }, []);

  return (
    <div className="pt-safe pb-safe relative grid min-h-dvh place-items-center overflow-hidden px-6">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-brand/15 blur-[120px]" />
      <div className="relative w-full max-w-md text-center">
        <LogoMark size={56} className="mx-auto" />
        {state === 'loading' && (
          <div className="mt-10 flex flex-col items-center gap-3 text-muted">
            <Loader2 className="size-8 animate-spin text-brand" /> Confirmando seu e-mail…
          </div>
        )}
        {state === 'ok' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', damping: 10, delay: 0.1 }} className="mx-auto mt-10 grid size-20 place-items-center rounded-full bg-ok/15 text-ok">
              <CheckCircle2 className="size-11" />
            </motion.div>
            <h1 className="mt-6 text-2xl font-extrabold">E-mail confirmado!</h1>
            <p className="mt-2 text-muted">
              Sua conta <b className="text-fg">{email}</b> está ativa. Agora é só entrar.
            </p>
            <Button size="lg" className="mt-8 w-full" onClick={() => (location.href = '/app')}>
              Entrar no Débita+
            </Button>
          </motion.div>
        )}
        {state === 'error' && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
            <div className="mx-auto mt-10 grid size-20 place-items-center rounded-full bg-bad/12 text-bad">
              <MailWarning className="size-10" />
            </div>
            <h1 className="mt-6 text-2xl font-extrabold">Link expirado ou inválido</h1>
            <p className="mt-2 text-muted">{msg} Os links valem por 5 minutos.</p>
            {sent ? (
              <p className="mt-6 rounded-2xl bg-ok/10 p-3 text-sm font-semibold text-ok">Se o e-mail tiver cadastro pendente, enviamos um novo link. Confira sua caixa de entrada.</p>
            ) : (
              <form
                className="mt-6 space-y-3 text-left"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  try {
                    await api('/auth/verify/resend', { body: { email } });
                    setSent(true);
                  } catch (err) {
                    setMsg(err instanceof ApiError ? err.message : 'Tente de novo.');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Field label="Seu e-mail">{(id) => <Input id={id} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />}</Field>
                <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!email.includes('@')}>
                  Enviar novo link
                </Button>
              </form>
            )}
            <Button variant="ghost" className="mt-3 w-full" onClick={() => (location.href = '/app')}>
              Voltar para o início
            </Button>
          </motion.div>
        )}
      </div>
    </div>
  );
}
