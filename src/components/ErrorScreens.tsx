import { Component, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Home, RotateCcw, ShieldAlert, SearchX, WifiOff } from 'lucide-react';
import { Button } from './ui';
import { LogoMark } from './Logo';

type Kind = '404' | '403' | '500' | 'offline';
const COPY: Record<Kind, { code: string; title: string; text: string; icon: typeof SearchX }> = {
  '404': { code: '404', title: 'Ops, não tem nada por aqui', text: 'Esta página não existe ou mudou de endereço. Volte para a tela principal e continue de onde parou.', icon: SearchX },
  '403': { code: '403', title: 'Acesso não permitido', text: 'Você não tem permissão para ver isto. Entre com a sua conta e tente de novo.', icon: ShieldAlert },
  '500': { code: 'Erro', title: 'Algo deu errado', text: 'Tivemos um problema inesperado. Seus dados estão seguros. Tente recarregar a página.', icon: RotateCcw },
  offline: { code: 'Offline', title: 'Sem conexão', text: 'Verifique sua internet e tente de novo.', icon: WifiOff },
};

/** Tela de erro personalizada (404, acesso negado, falha inesperada). */
export function ErrorScreen({ kind = '404', onRetry }: { kind?: Kind; onRetry?: () => void }) {
  const c = COPY[kind];
  return (
    <div className="pt-safe pb-safe relative grid min-h-dvh place-items-center overflow-hidden px-6">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-brand/15 blur-[120px]" />
      <div className="relative w-full max-w-md text-center">
        <motion.div initial={{ scale: 0.6, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: 'spring', damping: 14 }} className="mx-auto w-fit">
          <LogoMark size={64} />
        </motion.div>
        <motion.p
          className="mt-8 bg-gradient-to-br from-brand-2 to-brand bg-clip-text text-[88px] font-black leading-none tracking-tighter text-transparent md:text-[120px]"
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: [0, -6, 0], opacity: 1 }}
          transition={{ y: { duration: 3, repeat: Infinity, ease: 'easeInOut' }, opacity: { duration: 0.4 } }}
        >
          {c.code}
        </motion.p>
        <h1 className="mt-4 text-2xl font-extrabold md:text-3xl">{c.title}</h1>
        <p className="mx-auto mt-2 max-w-sm text-muted">{c.text}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          {onRetry && (
            <Button size="lg" variant="secondary" icon={<RotateCcw className="size-5" />} onClick={onRetry}>
              Tentar de novo
            </Button>
          )}
          <Button size="lg" icon={<Home className="size-5" />} onClick={() => (location.href = '/app')}>
            Voltar para o início
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Captura erros de renderização e mostra a tela "Algo deu errado" em vez de uma página em branco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error(error);
  }
  render() {
    if (this.state.failed) return <ErrorScreen kind="500" onRetry={() => location.reload()} />;
    return this.props.children;
  }
}
