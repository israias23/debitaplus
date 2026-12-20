import { Share, PlusSquare, MoreVertical, Download, Compass, Copy, CheckCircle2 } from 'lucide-react';
import { Sheet, Button } from './ui';
import { useInstall } from '../lib/install';
import { useApp } from '../lib/store';

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand/15 text-sm font-bold text-brand-2">{n}</span>
      <span className="pt-0.5 leading-snug">{children}</span>
    </li>
  );
}
const K = ({ children }: { children: React.ReactNode }) => <span className="inline-flex items-center gap-1 rounded-lg bg-surface-2 px-1.5 py-0.5 font-semibold">{children}</span>;

/** Guia de instalação para cada tipo de aparelho/navegador. */
export function InstallSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const how = useInstall((s) => s.how());
  const promptInstall = useInstall((s) => s.promptInstall);
  const toast = useApp((s) => s.toast);

  return (
    <Sheet open={open} onClose={onClose} title="Instalar o Débita+">
      <div className="space-y-5 pb-5">
        <p className="text-sm text-muted">Fica na tela inicial como um app, abre em tela cheia, com Face ID/digital e lembretes de vencimento.</p>

        {how === 'installed' && (
          <p className="flex items-center gap-2 rounded-2xl bg-ok/10 p-3 font-semibold text-ok">
            <CheckCircle2 className="size-5" /> O app já está instalado neste aparelho.
          </p>
        )}

        {how === 'prompt' && (
          <Button
            size="lg"
            className="w-full"
            icon={<Download className="size-5" />}
            onClick={async () => {
              const r = await promptInstall();
              if (r === 'accepted') {
                toast('Pronto! O Débita+ está na sua tela inicial.', 'ok');
                onClose();
              }
            }}
          >
            Instalar agora
          </Button>
        )}

        {how === 'ios-safari' && (
          <ol className="space-y-3.5">
            <Step n={1}>Toque em <K><Share className="size-4" /> Compartilhar</K> na barra do Safari.</Step>
            <Step n={2}>Role e escolha <K><PlusSquare className="size-4" /> Adicionar à Tela de Início</K>.</Step>
            <Step n={3}>Toque em <K>Adicionar</K>. Abra o Débita+ pelo ícone novo.</Step>
          </ol>
        )}

        {how === 'ios-other' && (
          <ol className="space-y-3.5">
            <Step n={1}>No iPhone, a instalação funciona pelo <b>Safari</b>. Copie o endereço abaixo.</Step>
            <Step n={2}>Abra o <K><Compass className="size-4" /> Safari</K>, cole o endereço e siga: Compartilhar → Adicionar à Tela de Início.</Step>
            <CopyLink />
          </ol>
        )}

        {how === 'in-app' && (
          <ol className="space-y-3.5">
            <Step n={1}>Você está no navegador de outro app (Instagram, WhatsApp, Facebook…), que não permite instalar.</Step>
            <Step n={2}>Toque em <K><MoreVertical className="size-4" /></K> ou <K>…</K> e escolha <b>Abrir no navegador</b> (Chrome ou Safari).</Step>
            <Step n={3}>Ou copie o endereço e cole no navegador:</Step>
            <CopyLink />
          </ol>
        )}

        {how === 'android-menu' && (
          <ol className="space-y-3.5">
            <Step n={1}>Toque em <K><MoreVertical className="size-4" /></K> no canto do navegador.</Step>
            <Step n={2}>Escolha <K>Instalar app</K> ou <K>Adicionar à tela inicial</K>.</Step>
            <Step n={3}>Confirme. Não aparece a opção? Abra este endereço no <b>Google Chrome</b>.</Step>
            <CopyLink />
          </ol>
        )}

        {how === 'desktop-menu' && (
          <ol className="space-y-3.5">
            <Step n={1}>No Chrome ou Edge, clique no ícone <K><Download className="size-4" /></K> na barra de endereço.</Step>
            <Step n={2}>Ou abra o menu <K><MoreVertical className="size-4" /></K> → <K>Instalar Débita+</K>.</Step>
            <Step n={3}>No Safari do Mac: Arquivo → <K>Adicionar ao Dock</K>.</Step>
          </ol>
        )}
      </div>
    </Sheet>
  );
}

function CopyLink() {
  const toast = useApp((s) => s.toast);
  const url = `${location.origin}/app`;
  return (
    <button
      className="flex w-full items-center justify-between gap-2 rounded-2xl border border-line bg-surface-2 px-4 py-3 text-left text-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          toast('Endereço copiado', 'ok');
        } catch {
          toast(url, 'info');
        }
      }}
    >
      <span className="truncate font-semibold">{url.replace('https://', '')}</span>
      <Copy className="size-4 shrink-0 text-muted" />
    </button>
  );
}
