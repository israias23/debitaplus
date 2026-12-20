import { AnimatePresence, motion } from 'motion/react';
import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { useApp } from '../lib/store';
import { Button } from './ui';
import { haptic } from '../lib/device';

export function burst(origin?: { x: number; y: number }) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  confetti({
    particleCount: 90,
    spread: 75,
    startVelocity: 38,
    origin: origin ?? { x: 0.5, y: 0.7 },
    colors: ['#FF6A00', '#FF9A2E', '#FFD29E', '#22C55E', '#FFFFFF'],
    disableForReducedMotion: true,
  });
}

/** Celebra subida de nível e conquistas novas. */
export function RewardOverlay() {
  const reward = useApp((s) => s.rewards[0]);
  const shift = useApp((s) => s.shiftReward);
  useEffect(() => {
    if (!reward) return;
    haptic([12, 40, 18]);
    burst({ x: 0.5, y: 0.45 });
  }, [reward]);
  return (
    <AnimatePresence>
      {reward && (
        <motion.div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={shift}>
          <motion.div
            className="w-full max-w-xs rounded-[28px] border border-line bg-surface p-6 text-center"
            initial={{ scale: 0.7, y: 30 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ type: 'spring', damping: 16, stiffness: 260 }}
            onClick={(e) => e.stopPropagation()}
          >
            {reward.levelUp ? (
              <>
                <motion.div
                  className="mx-auto grid size-24 place-items-center rounded-full bg-gradient-to-br from-brand-2 to-brand text-4xl font-black text-white shadow-[0_0_60px_-10px_#FF6A00]"
                  initial={{ rotate: -20, scale: 0.4 }}
                  animate={{ rotate: 0, scale: 1 }}
                  transition={{ type: 'spring', damping: 10, stiffness: 200, delay: 0.1 }}
                >
                  {reward.levelUp.index}
                </motion.div>
                <p className="mt-4 text-sm font-semibold uppercase tracking-widest text-brand-2">Subiu de nível</p>
                <p className="mt-1 text-2xl font-extrabold">{reward.levelUp.name}</p>
              </>
            ) : (
              <p className="text-sm font-semibold uppercase tracking-widest text-brand-2">Conquista desbloqueada</p>
            )}
            <div className="mt-4 space-y-2">
              {reward.achievements.map((a, i) => (
                <motion.div
                  key={a.code}
                  className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3 text-left"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.25 + i * 0.1 }}
                >
                  <span className="text-2xl">{a.icon}</span>
                  <span className="font-semibold">{a.title}</span>
                </motion.div>
              ))}
            </div>
            <p className="mt-4 text-sm text-muted">+{reward.xp} XP</p>
            <Button className="mt-5 w-full" onClick={shift}>
              Continuar
            </Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
