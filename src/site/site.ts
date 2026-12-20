// Interações do site público (sem framework: carrega rápido e funciona bem para SEO).
// O CSS entra pelo <link> do HTML (sem piscar sem estilo)

// Aberto pelo ícone do app instalado: vai direto para o app
if (window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone) {
  if (location.pathname === '/') location.replace('/app');
}

const $ = (s: string, root: ParentNode = document) => root.querySelector<HTMLElement>(s);
const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));

// Ano no rodapé
$$('[data-year]').forEach((el) => (el.textContent = String(new Date().getFullYear())));

// Menu do celular
const menuBtn = $('[data-menu]');
const menu = $('#menu-mobile');
menuBtn?.addEventListener('click', () => {
  const open = menu?.classList.toggle('hidden') === false;
  menuBtn.setAttribute('aria-expanded', String(open));
});
menu?.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => menu.classList.add('hidden')));

// Revelação ao rolar
const io =
  'IntersectionObserver' in window
    ? new IntersectionObserver(
        (entries) =>
          entries.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add('in');
              io?.unobserve(e.target);
            }
          }),
        { rootMargin: '0px 0px -8% 0px' },
      )
    : null;
$$('.reveal').forEach((el) => (io ? io.observe(el) : el.classList.add('in')));

// ── Instalação ────────────────────────────────────────────────────────────
interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}
let deferred: BIPEvent | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as BIPEvent;
});
const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
const inApp = /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly|Snapchat|Twitter|LinkedInApp|WhatsApp|Telegram|; wv\)/i.test(ua);
const iosOther = isIOS && /CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
const dialog = $('#install-dialog');
const body = $('[data-install-body]');
const steps = (items: string[]) => `<ol class="list-decimal space-y-2 pl-5">${items.map((i) => `<li>${i}</li>`).join('')}</ol>`;

function openDialog(html: string) {
  if (!dialog || !body) return;
  body.innerHTML = html;
  dialog.classList.remove('hidden');
  dialog.classList.add('flex');
  $('[data-close]', dialog)?.focus();
}
function closeDialog() {
  dialog?.classList.add('hidden');
  dialog?.classList.remove('flex');
}
dialog?.addEventListener('click', (e) => {
  if (e.target === dialog || (e.target as HTMLElement).closest('[data-close]')) closeDialog();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeDialog();
});

$$('[data-install]').forEach((btn) =>
  btn.addEventListener('click', async () => {
    if (deferred) {
      await deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      return;
    }
    const b = (t: string) => `<b class="text-fg">${t}</b>`;
    if (inApp)
      openDialog(
        `<p>Você está no navegador de outro app (Instagram, WhatsApp…), que não permite instalar.</p>${steps([`Toque em ${b('⋮')} ou ${b('…')}`, `Escolha ${b('Abrir no navegador')} (Chrome ou Safari)`, `Toque em ${b('Instalar o app')} de novo`])}`,
      );
    else if (iosOther)
      openDialog(`<p>No iPhone, a instalação é feita pelo ${b('Safari')}.</p>${steps([`Abra ${b(location.host)} no Safari`, `Toque em ${b('Compartilhar')} (quadrado com seta)`, `Escolha ${b('Adicionar à Tela de Início')}`])}`);
    else if (isIOS) openDialog(steps([`Toque em ${b('Compartilhar')} (quadrado com seta) na barra do Safari`, `Role e escolha ${b('Adicionar à Tela de Início')}`, `Toque em ${b('Adicionar')}. Pronto!`]));
    else if (/Android/.test(ua))
      openDialog(steps([`Toque no menu ${b('⋮')} do navegador`, `Escolha ${b('Instalar app')} ou ${b('Adicionar à tela inicial')}`, `Não aparece? Abra ${b(location.host)} no ${b('Google Chrome')}`]));
    else openDialog(steps(['No Chrome ou Edge, clique no ícone de instalar na barra de endereço', `Ou abra o menu ${b('⋮')} → ${b('Instalar Débita+')}`, `No Safari do Mac: Arquivo → ${b('Adicionar ao Dock')}`]));
  }),
);

// ── Calculadora de dívidas ───────────────────────────────────────────────
const form = document.querySelector<HTMLFormElement>('#calc');
const out = $('#calc-out');
const num = (v: string) => {
  const s = v.replace(/[^\d,.-]/g, '');
  // "5.000,50" → 5000.50 ; "5000.5" → 5000.5
  const n = s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s);
  return Number.isFinite(n) ? n : 0;
};
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const set = (k: string, v: string) => {
  const el = out?.querySelector<HTMLElement>(`[data-out="${k}"]`);
  if (el) el.textContent = v;
};

function simulate(saldo: number, taxa: number, parcela: number) {
  let s = saldo;
  let juros = 0;
  let meses = 0;
  while (s > 0.005 && meses < 600) {
    const j = s * taxa;
    if (parcela <= j) return null; // nunca quita
    juros += j;
    s = s + j - parcela;
    meses++;
  }
  return { meses, juros, total: saldo + juros };
}

function calc() {
  if (!form) return;
  const d = new FormData(form);
  const saldo = num(String(d.get('saldo')));
  const taxa = num(String(d.get('juros'))) / 100;
  const parcela = num(String(d.get('parcela')));
  if (saldo <= 0 || parcela <= 0) {
    set('meses', '—');
    set('data', 'Preencha os valores.');
    return;
  }
  const r = simulate(saldo, taxa, parcela);
  if (!r) {
    set('meses', 'Nunca 😬');
    set('data', `Os juros do mês (${brl(saldo * taxa)}) são maiores que a parcela.`);
    set('total', '—');
    set('juros', '—');
    set('dica', `Pague mais de ${brl(saldo * taxa)} por mês ou negocie uma taxa menor. O plano do Débita+ ajuda a decidir.`);
    return;
  }
  const end = new Date();
  end.setMonth(end.getMonth() + r.meses);
  set('meses', r.meses === 1 ? '1 mês' : `${r.meses} meses`);
  set('data', `Livre em ${end.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}${r.meses >= 24 ? ` (${(r.meses / 12).toFixed(1).replace('.', ',')} anos)` : ''}`);
  set('total', brl(r.total));
  set('juros', brl(r.juros));
  const extra = Math.max(50, Math.round((parcela * 0.2) / 50) * 50);
  const r2 = simulate(saldo, taxa, parcela + extra);
  if (r2 && r2.meses < r.meses) {
    const ganho = r.meses - r2.meses;
    set('dica', `💡 Pagando ${brl(extra)} a mais por mês, você termina ${ganho} ${ganho === 1 ? 'mês' : 'meses'} antes e economiza ${brl(r.juros - r2.juros)} em juros.`);
  } else set('dica', '💡 Ótimo ritmo! Cadastre no app para receber lembretes e não atrasar nenhuma parcela.');
}
form?.addEventListener('input', calc);
calc();
