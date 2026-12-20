import { lazy, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router';
import { MotionConfig } from 'motion/react';
import { useApp } from './lib/store';
import { AuthScreen } from './screens/Auth';
import { LockScreen } from './screens/Lock';
import { EnrollScreen } from './screens/Enroll';
import { VerifyEmail } from './screens/VerifyEmail';
import { Layout } from './components/Layout';
import { Toasts } from './components/Toasts';
import { RewardOverlay } from './components/RewardOverlay';
import { Updates } from './components/Updates';
import { ErrorBoundary, ErrorScreen } from './components/ErrorScreens';
import { LogoMark } from './components/Logo';
import { Home } from './pages/Home';

const loaders = {
  debts: () => import('./pages/Debts'),
  plan: () => import('./pages/Plan'),
  score: () => import('./pages/Score'),
  profile: () => import('./pages/Profile'),
  assistant: () => import('./pages/Assistant'),
};
const Debts = lazy(loaders.debts);
const Plan = lazy(loaders.plan);
const Score = lazy(loaders.score);
const Profile = lazy(loaders.profile);
const Assistant = lazy(loaders.assistant);

/** Rotas que existem no app (o servidor usa a mesma lista para responder 404). */
const KNOWN = new Set(['/', '/dividas', '/plano', '/score', '/perfil', '/assistente']);

/** Baixa as outras telas em segundo plano assim que o app é desbloqueado: troca de aba instantânea. */
function preload() {
  const run = () => Object.values(loaders).forEach((l) => l());
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 800);
}

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <LogoMark size={72} className="animate-pulse" />
    </div>
  );
}

function Shell() {
  const phase = useApp((s) => s.phase);
  const boot = useApp((s) => s.boot);
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, '') || '/';
  const special = path === '/confirmar' ? 'verify' : KNOWN.has(path) ? null : 'notfound';

  useEffect(() => {
    if (!special) boot();
  }, [boot, special]);
  useEffect(() => {
    if (phase === 'ready') preload();
  }, [phase]);

  if (special === 'verify') return <VerifyEmail />;
  // Endereço inexistente: tela 404 própria, sem revelar se há conta ou sessão
  if (special === 'notfound') return <ErrorScreen kind="404" />;

  return (
    <>
      {phase === 'boot' && <Splash />}
      {phase === 'auth' && <AuthScreen />}
      {phase === 'locked' && <LockScreen />}
      {phase === 'enroll' && <EnrollScreen />}
      {phase === 'ready' && (
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="dividas" element={<Debts />} />
            <Route path="plano" element={<Plan />} />
            <Route path="score" element={<Score />} />
            <Route path="perfil" element={<Profile />} />
            <Route path="assistente" element={<Assistant />} />
          </Route>
          <Route path="*" element={<ErrorScreen kind="404" />} />
        </Routes>
      )}
    </>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <BrowserRouter basename="/app">
          <Toasts />
          <RewardOverlay />
          <Updates />
          <Shell />
        </BrowserRouter>
      </ErrorBoundary>
    </MotionConfig>
  );
}
