import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, EyeOff, Fingerprint, ScanFace } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useApp } from '../lib/store';
import { passkeyUnlock } from '../lib/passkey';
import { bioLabel, isIOS } from '../lib/device';
import { Button, Field, Input } from '../components/ui';
import { LogoMark, Wordmark } from '../components/Logo';
import type { Unlock } from '../lib/types';

type Mode = 'login' | 'signup';

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<'form' | 'passkey' | null>(null);
  const [error, setError] = useState('');
  const unlocked = useApp((s) => s.unlocked);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy('form');
    try {
      const r = await api<{ unlock: Unlock; hasPasskey: boolean }>(mode === 'login' ? '/auth/login' : '/auth/signup', {
        body: mode === 'login' ? { email, password } : { name, email, password },
      });
      await unlocked(r.unlock, { hasPasskey: r.hasPasskey, fresh: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Algo deu errado.');
      setBusy(null);
    }
  }

  async function withPasskey() {
    setError('');
    setBusy('passkey');
    try {
      await unlocked(await passkeyUnlock());
    } catch (err) {
      if (!(err instanceof ApiError && err.code === 'CANCELLED')) setError(err instanceof ApiError ? err.message : 'Algo deu errado.');
      setBusy(null);
    }
  }

  const BioIcon = isIOS ? ScanFace : Fingerprint;

  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute -right-32 -top-40 size-[420px] rounded-full bg-brand/25 blur-[100px]" />
      <div className="pt-safe pb-safe relative mx-auto flex min-h-dvh max-w-md flex-col px-6">
        <motion.div className="mt-10 flex items-center gap-3" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <LogoMark size={48} />
          <Wordmark className="text-[28px]" />
        </motion.div>
        <motion.h1 className="mt-10 text-[32px] font-extrabold leading-tight tracking-tight" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
          {mode === 'login' ? 'Bem-vindo de volta.' : 'Suas dívidas sob controle.'}
        </motion.h1>
        <p className="mt-2 text-muted">{mode === 'login' ? 'Entre para ver seu painel.' : 'Crie sua conta em 30 segundos.'}</p>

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
          <Field label="E-mail">
            {(id) => <Input id={id} type="email" inputMode="email" autoComplete={mode === 'login' ? 'username' : 'email'} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@email.com" />}
          </Field>
          <Field label="Senha" hint={mode === 'signup' ? 'Mínimo 8 caracteres, com letras e números.' : undefined}>
            {(id) => (
              <div className="relative">
                <Input
                  id={id}
                  type={show ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-12"
                />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1 top-1 grid size-10 place-items-center text-muted" aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>
                  {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                </button>
              </div>
            )}
          </Field>
          {error && (
            <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl bg-bad/10 px-3 py-2 text-sm text-bad" role="alert">
              {error}
            </motion.p>
          )}
          <Button type="submit" size="lg" className="w-full" loading={busy === 'form'} disabled={!!busy}>
            {mode === 'login' ? 'Entrar' : 'Criar conta'}
          </Button>
        </form>

        {mode === 'login' && typeof window.PublicKeyCredential !== 'undefined' && (
          <Button variant="secondary" size="lg" className="mt-3 w-full" icon={<BioIcon className="size-5" />} loading={busy === 'passkey'} disabled={!!busy} onClick={withPasskey}>
            Entrar com {bioLabel}
          </Button>
        )}

        <div className="mt-auto pt-8 text-center text-sm text-muted">
          {mode === 'login' ? 'Ainda não tem conta?' : 'Já tem conta?'}{' '}
          <button
            className="font-semibold text-brand-2"
            onClick={() => {
              setMode(mode === 'login' ? 'signup' : 'login');
              setError('');
            }}
          >
            {mode === 'login' ? 'Criar conta' : 'Entrar'}
          </button>
        </div>
      </div>
    </div>
  );
}
