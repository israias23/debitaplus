import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Fingerprint, KeyRound, ScanFace } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useApp } from '../lib/store';
import { passkeyUnlock, cancelPasskey } from '../lib/passkey';
import { bioLabel, haptic, isIOS } from '../lib/device';
import { Button, Input } from '../components/ui';
import { LogoMark } from '../components/Logo';
import type { Unlock } from '../lib/types';

/** Tela exibida sempre que o app é aberto/retomado: exige Face ID / digital (ou senha). */
export function LockScreen() {
  const { firstName, hasPasskey, unlocked, logout } = useApp();
  const [mode, setMode] = useState<'bio' | 'password'>(hasPasskey ? 'bio' : 'password');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const tried = useRef(false);
  const BioIcon = isIOS ? ScanFace : Fingerprint;

  async function bio() {
    setError('');
    setBusy(true);
    try {
      const u = await passkeyUnlock();
      haptic(15);
      await unlocked(u);
    } catch (err) {
      if (err instanceof ApiError && err.code !== 'CANCELLED') setError(err.message);
      setBusy(false);
    }
  }

  // Dispara a biometria automaticamente ao abrir (quando o navegador permite sem toque).
  useEffect(() => {
    if (hasPasskey && !tried.current) {
      tried.current = true;
      bio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPasskey]);

  async function withPassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await api<{ unlock: Unlock }>('/auth/unlock/password', { body: { password } });
      await unlocked(r.unlock);
    } catch (err) {
      haptic([30, 40, 30]);
      setError(err instanceof ApiError ? err.message : 'Algo deu errado.');
      setBusy(false);
    }
  }

  return (
    <div className="pt-safe pb-safe relative mx-auto flex min-h-dvh max-w-md flex-col items-center px-6">
      <div className="pointer-events-none absolute left-1/2 top-24 size-72 -translate-x-1/2 rounded-full bg-brand/20 blur-[90px]" />
      <motion.div className="relative mt-[14vh]" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 18 }}>
        <LogoMark size={76} />
      </motion.div>
      <h1 className="relative mt-6 text-2xl font-extrabold">{firstName ? `Olá, ${firstName}` : 'Débita+ bloqueado'}</h1>
      <p className="relative mt-1 text-muted">{mode === 'bio' ? `Use ${bioLabel} para entrar` : 'Digite sua senha para entrar'}</p>

      {mode === 'bio' ? (
        <motion.button
          onClick={bio}
          disabled={busy}
          className="relative mt-12 grid size-28 place-items-center rounded-full border border-line bg-surface text-brand-2"
          whileTap={{ scale: 0.92 }}
          aria-label={`Desbloquear com ${bioLabel}`}
        >
          <motion.span
            className="absolute inset-0 rounded-full border-2 border-brand/50"
            animate={busy ? { scale: [1, 1.18, 1], opacity: [0.8, 0, 0.8] } : { scale: 1, opacity: 0.4 }}
            transition={busy ? { repeat: Infinity, duration: 1.4 } : {}}
          />
          <BioIcon className="size-12" strokeWidth={1.6} />
        </motion.button>
      ) : (
        <form onSubmit={withPassword} className="relative mt-10 w-full space-y-3">
          <Input type="password" autoComplete="current-password" autoFocus placeholder="Senha" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Senha" />
          <Button type="submit" size="lg" className="w-full" loading={busy} disabled={!password}>
            Desbloquear
          </Button>
        </form>
      )}

      {error && (
        <p className="relative mt-4 text-center text-sm text-bad" role="alert">
          {error}
        </p>
      )}

      <div className="relative mt-auto flex w-full flex-col gap-1 pt-10">
        {hasPasskey && (
          <Button variant="ghost" icon={mode === 'bio' ? <KeyRound className="size-4" /> : <BioIcon className="size-4" />} onClick={() => { cancelPasskey(); setBusy(false); setMode(mode === 'bio' ? 'password' : 'bio'); setError(''); }}>
            {mode === 'bio' ? 'Usar senha' : `Usar ${bioLabel}`}
          </Button>
        )}
        <Button variant="ghost" className="text-muted" onClick={() => { cancelPasskey(); logout(); }}>
          Sair desta conta
        </Button>
      </div>
    </div>
  );
}
