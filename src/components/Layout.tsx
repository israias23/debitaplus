import { Suspense } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { Home, ListChecks, Plus, LineChart, Gauge, Sparkles } from 'lucide-react';
import { cx, Skeleton } from './ui';
import { LogoMark, Wordmark } from './Logo';
import { haptic } from '../lib/device';
import { useApp } from '../lib/store';
import { initials } from '../pages/Home';

const tabs = [
  { to: '/', icon: Home, label: 'Início' },
  { to: '/dividas', icon: ListChecks, label: 'Dívidas' },
  null,
  { to: '/plano', icon: LineChart, label: 'Plano' },
  { to: '/score', icon: Gauge, label: 'Score' },
] as const;
const side = [
  { to: '/', icon: Home, label: 'Início' },
  { to: '/dividas', icon: ListChecks, label: 'Dívidas' },
  { to: '/plano', icon: LineChart, label: 'Plano' },
  { to: '/score', icon: Gauge, label: 'Score' },
  { to: '/assistente', icon: Sparkles, label: 'Assistente' },
] as const;

/** Telas com conteúdo em colunas usam a largura toda; as demais ficam numa coluna confortável de ler. */
const WIDE = new Set(['/', '/dividas']);

export function Layout() {
  const loc = useLocation();
  const nav = useNavigate();
  const user = useApp((s) => s.data?.user);
  const wide = WIDE.has(loc.pathname);
  const newDebt = () => {
    haptic(8);
    nav('/dividas?nova=1');
  };

  return (
    <div className="min-h-dvh md:pl-24 lg:pl-64">
      {/* Tablet: trilho de ícones · Computador: barra lateral completa */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-24 flex-col border-r border-line bg-surface/60 px-3 py-6 backdrop-blur-xl md:flex lg:w-64 lg:px-4">
        <NavLink to="/" className="mb-8 flex items-center justify-center gap-2.5 lg:justify-start lg:px-2">
          <LogoMark size={40} />
          <Wordmark className="hidden text-2xl lg:inline" />
        </NavLink>
        <button
          onClick={newDebt}
          className="mb-6 flex h-12 items-center justify-center gap-2 rounded-2xl bg-brand font-semibold text-white shadow-[0_10px_30px_-10px_rgba(255,106,0,.8)] transition-transform active:scale-95"
          aria-label="Nova dívida"
        >
          <Plus className="size-6" strokeWidth={2.4} />
          <span className="hidden lg:inline">Nova dívida</span>
        </button>
        <nav className="flex flex-1 flex-col gap-1">
          {side.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.to === '/'}
              title={t.label}
              className={({ isActive }) =>
                cx(
                  'relative flex flex-col items-center gap-1 rounded-2xl px-2 py-2.5 text-[11px] font-semibold transition-colors lg:flex-row lg:gap-3 lg:px-3 lg:text-[15px]',
                  isActive ? 'bg-brand/12 text-fg' : 'text-muted hover:bg-surface-2 hover:text-fg',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <t.icon className={cx('size-6 lg:size-5', isActive && 'text-brand')} strokeWidth={isActive ? 2.3 : 1.8} />
                  {t.label}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        {user && (
          <NavLink
            to="/perfil"
            className={({ isActive }) => cx('flex items-center justify-center gap-3 rounded-2xl p-2 transition-colors lg:justify-start', isActive ? 'bg-brand/12' : 'hover:bg-surface-2')}
            title="Perfil e configurações"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-2 to-brand text-sm font-black text-white">{initials(user.name)}</span>
            <span className="hidden min-w-0 lg:block">
              <span className="block truncate text-sm font-semibold">{user.name}</span>
              <span className="block text-xs text-muted">Nível {user.level.index} · {user.level.name}</span>
            </span>
          </NavLink>
        )}
      </aside>

      {/* Só animação de entrada: sem estado de saída, a troca de aba é imediata e nunca trava */}
      <motion.main
        key={loc.pathname}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className={cx(
          'mx-auto w-full px-5 pb-32 sm:px-6 md:px-8 md:pb-14 lg:px-10',
          wide ? 'max-w-lg sm:max-w-2xl md:max-w-3xl lg:max-w-6xl' : 'max-w-lg sm:max-w-2xl md:max-w-3xl',
        )}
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

      {/* Celular: barra inferior */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 backdrop-blur-xl md:hidden">
        <div className="pb-safe mx-auto grid max-w-lg grid-cols-5 items-center px-2 pt-1.5 sm:max-w-2xl">
          {tabs.map((t) =>
            t === null ? (
              <div key="add" className="flex justify-center">
                <motion.button
                  whileTap={{ scale: 0.9 }}
                  onClick={newDebt}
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
