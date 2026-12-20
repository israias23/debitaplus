import { lazy, useEffect } from 'react';
import { BrowserRouter, Route, Routes, Navigate } from 'react-router';
import { MotionConfig } from 'motion/react';
import { useApp } from './lib/store';
import { AuthScreen } from './screens/Auth';
import { LockScreen } from './screens/Lock';
import { EnrollScreen } from './screens/Enroll';
import { Layout } from './components/Layout';
import { Toasts } from './components/Toasts';
import { RewardOverlay } from './components/RewardOverlay';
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

export default function App() {
  const phase = useApp((s) => s.phase);
  const boot = useApp((s) => s.boot);
  useEffect(() => {
    boot();
  }, [boot]);
  useEffect(() => {
    if (phase === 'ready') preload();
  }, [phase]);

  return (
    <MotionConfig reducedMotion="user">
      <Toasts />
      <RewardOverlay />
      {phase === 'boot' && <Splash />}
      {phase === 'auth' && <AuthScreen />}
      {phase === 'locked' && <LockScreen />}
      {phase === 'enroll' && <EnrollScreen />}
      {phase === 'ready' && (
        <BrowserRouter>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Home />} />
                <Route path="dividas" element={<Debts />} />
                <Route path="plano" element={<Plan />} />
                <Route path="score" element={<Score />} />
                <Route path="perfil" element={<Profile />} />
                <Route path="assistente" element={<Assistant />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
        </BrowserRouter>
      )}
    </MotionConfig>
  );
}
