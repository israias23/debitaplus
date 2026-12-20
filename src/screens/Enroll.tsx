import { useState } from 'react';
import { motion } from 'motion/react';
import { Fingerprint, ScanFace, ShieldCheck } from 'lucide-react';
import { ApiError } from '../lib/api';
import { useApp } from '../lib/store';
import { passkeyRegister } from '../lib/passkey';
import { bioLabel, bioLabelLong, isIOS } from '../lib/device';
import { Button } from '../components/ui';

/** Ativação da biometria logo após o primeiro login no aparelho. */
export function EnrollScreen() {
  const { finishEnroll, celebrate, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const BioIcon = isIOS ? ScanFace : Fingerprint;

  async function enable() {
    setBusy(true);
    setError('');
    try {
      const reward = await passkeyRegister();
      useApp.setState({ hasPasskey: true });
      await useApp.getState().reload();
      finishEnroll();
      toast(`${bioLabel} ativado`, 'ok');
      celebrate(reward);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível ativar.');
      setBusy(false);
    }
  }

  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-md flex-col px-6">
      <motion.div className="mt-[16vh] grid size-24 place-items-center self-center rounded-[28px] bg-brand/15 text-brand-2" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 14 }}>
        <BioIcon className="size-12" strokeWidth={1.6} />
      </motion.div>
      <h1 className="mt-8 text-center text-[28px] font-extrabold leading-tight">Entre com {bioLabel}</h1>
      <p className="mt-3 text-center text-muted">Toda vez que abrir o app, ele pede {bioLabelLong}. Rápido para você, impossível para outros.</p>
      <div className="mt-8 flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
        <ShieldCheck className="size-6 shrink-0 text-ok" />
        <p className="text-sm text-muted">Sua biometria nunca sai do aparelho. O Débita+ recebe só uma confirmação criptográfica.</p>
      </div>
      {error && <p className="mt-4 text-center text-sm text-bad">{error}</p>}
      <div className="mt-auto space-y-2 pt-8">
        <Button size="lg" className="w-full" loading={busy} onClick={enable} icon={<BioIcon className="size-5" />}>
          Ativar {bioLabel}
        </Button>
        <Button variant="ghost" className="w-full text-muted" onClick={finishEnroll} disabled={busy}>
          Agora não (usar senha ao abrir)
        </Button>
      </div>
    </div>
  );
}
