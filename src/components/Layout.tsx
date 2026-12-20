import { Suspense } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Home, ListChecks, Plus, LineChart, Gauge } from 'lucide-react';
import { cx, Skeleton } from './ui';
import { haptic } from '../lib/device';

const tabs = [
  { to: '/', icon: Home, label: 'Início' },
  { to: '/dividas', icon: ListChecks, label: 'Dívidas' },
  null,
  { to: '/plano', icon: LineChart, label: 'Plano' },
  { to: '/score', icon: Gauge, label: 'Score' },
] as const;

export function Layout() {
  const loc = useLocation();
  const nav = useNavigate();
  return (
    <div className="mx-auto min-h-dvh max-w-lg">
      {/* Só animação de entrada: sem estado de saída, a troca de aba é imediata e nunca trava */}
      <motion.main
          key={loc.pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="px-5 pb-32"
        >
          <Suspense
            fallback={
              <div className="pt-safe space-y-3">
                <Skeleton className="h-9 w-40" />
                <Skeleton className="h-40" />
                <Skeleton className="h-28" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
      </motion.main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 backdrop-blur-xl">
        <div className="pb-safe mx-auto grid max-w-lg grid-cols-5 items-center px-2 pt-1.5">
          {tabs.map((t) =>
            t === null ? (
              <div key="add" className="flex justify-center">
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={() => {
                    haptic(8);
                    nav('/dividas?nova=1');
                  }}
                  className="-mt-6 grid size-14 place-items-center rounded-2xl bg-brand text-white shadow-[0_10px_30px_-8px_rgba(255,106,0,.8)]"
                  aria-label="Nova dívida"
                >
                  <Plus className="size-7" strokeWidth={2.4} />
                </motion.button>
              </div>
            ) : (
              <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => cx('flex flex-col items-center gap-0.5 py-1.5 text-[11px] font-semibold transition-colors', isActive ? 'text-fg' : 'text-muted')}>
                {({ isActive }) => (
                  <>
                    <t.icon className={cx('size-6 transition-transform', isActive && 'scale-110 text-brand')} strokeWidth={isActive ? 2.3 : 1.8} />
                    {t.label}
                  </>
                )}
              </NavLink>
            ),
          )}
        </div>
      </nav>
    </div>
  );
}
