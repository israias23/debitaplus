import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Sparkles, X, RefreshCw } from 'lucide-react';
import { LogoMark } from './Logo';
import { useUpdate, consumeUpdatedFlag, APP_VERSION } from '../lib/update';
import { useApp } from '../lib/store';

/** Aviso "Nova versão disponível" + animação de atualização. Fica por cima de qualquer tela. */
export function Updates() {
  const { status, banner, apply, dismiss } = useUpdate();
  useEffect(() => {
    if (consumeUpdatedFlag()) setTimeout(() => useApp.getState().toast(`Débita+ atualizado para a versão ${APP_VERSION} ✨`, 'ok'), 600);
  }, []);
  return (
    <>
      <AnimatePresence>
        {banner && status === 'available' && (
          <motion.div
            className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center px-3 pt-[max(env(safe-area-inset-top),12px)] md:inset-x-auto md:bottom-6 md:right-6 md:top-auto md:px-0 md:pt-0"
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -24, scale: 0.96 }}
            transition={{ type: 'spring', damping: 24, stiffness: 320 }}
          >
            <div role="status" className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-brand/40 bg-surface/95 p-3 pl-3.5 shadow-[0_18px_50px_-12px_rgba(0,0,0,.6)] backdrop-blur-xl">
              <motion.div
                className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/15 text-brand-2"
                animate={{ rotate: [0, -12, 12, 0] }}
                transition={{ duration: 1.2, repeat: Infinity, repeatDelay: 2 }}
              >
                <Sparkles className="size-5" />
              </motion.div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">Nova versão disponível</p>
                <p className="truncate text-xs text-muted">Atualize para ter as últimas melhorias.</p>
              </div>
              <button onClick={apply} className="h-9 shrink-0 rounded-xl bg-brand px-3.5 text-sm font-bold text-white active:scale-95">
                Atualizar
              </button>
              <button onClick={dismiss} className="grid size-8 shrink-0 place-items-center rounded-full text-muted" aria-label="Agora não">
                <X className="size-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{status === 'updating' && <UpdatingOverlay />}</AnimatePresence>
    </>
  );
}

function UpdatingOverlay() {
  return (
    <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-live="assertive">
      <div className="pointer-events-none absolute left-1/2 top-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand/20 blur-[120px]" />
      <div className="relative flex flex-col items-center px-8 text-center">
        <div className="relative grid size-40 place-items-center">
          {/* anel girando */}
          <motion.div
            className="absolute inset-0 rounded-full"
            style={{ background: 'conic-gradient(from 0deg, transparent 0deg, #ff6a00 120deg, #ffb066 200deg, transparent 260deg)', WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px))', mask: 'radial-gradient(farthest-side, transparent calc(100% - 5px), #000 calc(100% - 4px))' }}
            animate={{ rotate: 360 }}
            transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }}
          />
          {/* partículas orbitando */}
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="absolute inset-3"
              animate={{ rotate: -360 }}
              transition={{ duration: 2.4 + i * 0.6, repeat: Infinity, ease: 'linear', delay: i * 0.2 }}
            >
              <span className="absolute left-1/2 top-0 size-2 -translate-x-1/2 rounded-full bg-brand-2 shadow-[0_0_12px_#ff8a2e]" />
            </motion.span>
          ))}
          <motion.div initial={{ scale: 0.6, rotate: -20 }} animate={{ scale: [1, 1.06, 1], rotate: 0 }} transition={{ scale: { duration: 1.4, repeat: Infinity }, rotate: { type: 'spring' } }}>
            <LogoMark size={84} />
          </motion.div>
        </div>
        <motion.h2 className="mt-8 text-2xl font-extrabold" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          Atualizando o Débita+
        </motion.h2>
        <motion.p className="mt-1.5 flex items-center gap-2 text-muted" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}>
          <RefreshCw className="size-4 animate-spin" /> Instalando a versão mais nova…
        </motion.p>
        <div className="mt-7 h-2 w-64 overflow-hidden rounded-full bg-surface-2">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-brand-2 to-brand" initial={{ width: '4%' }} animate={{ width: '100%' }} transition={{ duration: 1.7, ease: [0.4, 0, 0.2, 1] }} />
        </div>
        <p className="mt-4 text-xs text-muted">Seus dados estão seguros. Isso leva só alguns segundos.</p>
      </div>
    </motion.div>
  );
}
