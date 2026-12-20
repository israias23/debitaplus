// Gera as páginas estáticas do site (guias, legais, erros) e os arquivos de SEO/IA depois do `vite build`.
// Reaproveita o cabeçalho, o rodapé e o CSS da página inicial já compilada (dist/index.html).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { guides, UPDATED } from './site/guides.mjs';

const ORIGIN = 'https://debitaplus.israias.com';
const DIST = 'dist';
const CONTACT = process.env.SITE_CONTACT_EMAIL || 'contato@israias.com';
const GOOGLE_VERIFY = process.env.GOOGLE_SITE_VERIFICATION || '';
const BING_VERIFY = process.env.BING_SITE_VERIFICATION || '';

const home = readFileSync(`${DIST}/index.html`, 'utf8');
const between = (s, a, b) => s.slice(s.indexOf(a) + a.length, s.indexOf(b));
const header = between(home, '<!--header-->', '<!--/header-->');
const footer = between(home, '<!--footer-->', '<!--/footer-->');
const dialog = home.slice(home.indexOf('<div id="install-dialog"'), home.lastIndexOf('</body>'));
const assets = [...home.matchAll(/<(?:link rel="stylesheet"[^>]*|script type="module"[^>]*)>(?:<\/script>)?/g)].map((m) => m[0]).join('\n    ');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[(.+?)\]\((.+?)\)/g, '<a href="$2">$1</a>');
const plain = (s) => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[(.+?)\]\((.+?)\)/g, (_, t, h) => `${t} (${h.startsWith('/') ? ORIGIN + h : h})`);
const verifyMeta = [GOOGLE_VERIFY && `<meta name="google-site-verification" content="${esc(GOOGLE_VERIFY)}" />`, BING_VERIFY && `<meta name="msvalidate.01" content="${esc(BING_VERIFY)}" />`].filter(Boolean).join('\n    ');

function write(path, content) {
  const file = `${DIST}${path}`;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

function page({ path, title, description, body, jsonld = [], noindex = false, keywords = [] }) {
  const url = ORIGIN + path;
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}" />
    ${keywords.length ? `<meta name="keywords" content="${esc(keywords.join(', '))}" />` : ''}
    ${noindex ? '<meta name="robots" content="noindex, follow" />' : `<link rel="canonical" href="${url}" />\n    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />`}
    <meta name="theme-color" content="#0B0F17" />
    <meta name="color-scheme" content="dark" />
    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="icon" href="/icons/favicon-32.png" sizes="32x32" type="image/png" />
    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
    <link rel="manifest" href="/manifest.webmanifest" />
    <meta property="og:type" content="${path.startsWith('/guias/') ? 'article' : 'website'}" />
    <meta property="og:locale" content="pt_BR" />
    <meta property="og:site_name" content="Débita+" />
    <meta property="og:title" content="${esc(title)}" />
    <meta property="og:description" content="${esc(description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${ORIGIN}/og-image.png" />
    <meta name="twitter:card" content="summary_large_image" />
    ${verifyMeta}
    ${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join('\n    ')}
    ${assets}
  </head>
  <body class="min-h-dvh overflow-x-hidden bg-bg text-fg antialiased">
    ${header}
    <main>${body}</main>
    ${footer}
    ${dialog}
  </body>
</html>
`;
}

const crumbs = (items) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: ORIGIN + path })),
});
const breadcrumbNav = (items) =>
  `<nav aria-label="Você está em" class="text-sm text-muted"><ol class="flex flex-wrap items-center gap-1.5">${items
    .map(([name, path], i) => (i < items.length - 1 ? `<li><a href="${path}" class="hover:text-fg">${esc(name)}</a></li><li aria-hidden="true">›</li>` : `<li class="text-fg/80">${esc(name)}</li>`))
    .join('')}</ol></nav>`;

const ctaBox = (text) => `<aside class="not-prose my-10 overflow-hidden rounded-3xl border border-brand/30 bg-gradient-to-br from-brand/20 via-surface to-surface p-6 sm:p-8">
  <p class="text-xl font-extrabold text-fg sm:text-2xl">${esc(text)}</p>
  <p class="mt-2 text-muted">Grátis, no celular e no computador.</p>
  <div class="mt-5 flex flex-col gap-3 sm:flex-row"><a href="/app" class="inline-flex h-12 items-center justify-center rounded-2xl bg-brand px-6 font-bold text-white no-underline" style="color:#fff;text-decoration:none">Começar grátis</a><a href="/#calculadora" class="inline-flex h-12 items-center justify-center rounded-2xl border border-line bg-surface px-6 font-semibold" style="color:inherit;text-decoration:none">Usar a calculadora</a></div>
</aside>`;

function renderBlocks(blocks) {
  return blocks
    .map(([t, a, b]) => {
      if (t === 'p') return `<p>${inline(a)}</p>`;
      if (t === 'h2') return `<h2 id="${slugify(a)}">${inline(a)}</h2>`;
      if (t === 'h3') return `<h3>${inline(a)}</h3>`;
      if (t === 'ul' || t === 'ol') return `<${t}>${a.map((i) => `<li>${inline(i)}</li>`).join('')}</${t}>`;
      if (t === 'table') return `<div class="overflow-x-auto"><table><thead><tr>${a.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      if (t === 'tip') return `<p class="rounded-2xl border border-line bg-surface p-4" style="color:#e7ebf2">💡 ${inline(a)}</p>`;
      if (t === 'cta') return ctaBox(a);
      return '';
    })
    .join('\n');
}
function blocksToText(blocks) {
  return blocks
    .map(([t, a, b]) => {
      if (t === 'p' || t === 'tip') return plain(a);
      if (t === 'h2') return `## ${plain(a)}`;
      if (t === 'h3') return `### ${plain(a)}`;
      if (t === 'ul') return a.map((i) => `- ${plain(i)}`).join('\n');
      if (t === 'ol') return a.map((i, n) => `${n + 1}. ${plain(i)}`).join('\n');
      if (t === 'table') return [`| ${a.join(' | ')} |`, `| ${a.map(() => '---').join(' | ')} |`, ...b.map((r) => `| ${r.map(plain).join(' | ')} |`)].join('\n');
      if (t === 'cta') return `${plain(a)} → ${ORIGIN}/app`;
      return '';
    })
    .filter(Boolean)
    .join('\n\n');
}
function slugify(s) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\*\*/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
const dateBR = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

// ── Guias ────────────────────────────────────────────────────────────────
for (const g of guides) {
  const path = `/guias/${g.slug}`;
  const related = guides.filter((o) => o.slug !== g.slug).slice(0, 3);
  const toc = g.blocks.filter(([t]) => t === 'h2').map(([, a]) => `<li><a href="#${slugify(a)}" class="hover:text-fg">${esc(plain(a))}</a></li>`).join('');
  const faq = g.faq?.length
    ? `<section class="mt-12"><h2 class="text-2xl font-extrabold">Perguntas frequentes</h2><div class="mt-5 space-y-3">${g.faq
        .map(([q, a]) => `<details class="group rounded-2xl border border-line bg-surface p-5"><summary class="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">${esc(q)}<span class="text-brand transition-transform group-open:rotate-45">+</span></summary><p class="mt-3 text-muted">${esc(a)}</p></details>`)
        .join('')}</div></section>`
    : '';
  const body = `
<article class="mx-auto max-w-6xl px-5 pb-20 pt-10 sm:px-8 lg:grid lg:grid-cols-[1fr_280px] lg:gap-14">
  <div class="min-w-0 max-w-3xl">
    ${breadcrumbNav([['Início', '/'], ['Guias', '/guias'], [g.h1, path]])}
    <p class="mt-8 inline-flex rounded-full bg-brand/12 px-3 py-1 text-sm font-semibold text-brand-2">${esc(g.tag)}</p>
    <h1 class="mt-4 text-4xl font-black leading-tight tracking-tight sm:text-5xl">${esc(g.h1)}</h1>
    <p class="mt-4 text-lg text-muted">${esc(g.description)}</p>
    <p class="mt-4 text-sm text-muted">Atualizado em <time datetime="${UPDATED}">${dateBR(UPDATED)}</time> · ${g.minutes} min de leitura</p>
    <div class="prose-dp mt-8">${renderBlocks(g.blocks)}</div>
    ${faq}
    <p class="mt-12 rounded-2xl border border-line p-4 text-sm text-muted">Conteúdo educativo, sem recomendação de investimento ou crédito. Confira sempre as condições com o seu banco ou credor.</p>
  </div>
  <aside class="hidden lg:block">
    <div class="sticky top-24 space-y-6">
      ${toc ? `<nav aria-label="Neste guia" class="rounded-3xl border border-line bg-surface p-5"><p class="text-sm font-bold">Neste guia</p><ol class="mt-3 space-y-2 text-sm text-muted">${toc}</ol></nav>` : ''}
      <div class="rounded-3xl border border-brand/30 bg-brand/10 p-5"><p class="font-bold">Débita+ grátis</p><p class="mt-1 text-sm text-muted">Organize dívidas e receba lembretes no celular.</p><a href="/app" class="mt-4 flex h-11 items-center justify-center rounded-xl bg-brand font-bold text-white">Começar</a></div>
    </div>
  </aside>
</article>
<section class="border-t border-line/60 bg-surface/40"><div class="mx-auto max-w-6xl px-5 py-14 sm:px-8"><h2 class="text-2xl font-extrabold">Leia também</h2><div class="mt-6 grid gap-4 md:grid-cols-3">${related
    .map((r) => `<a href="/guias/${r.slug}" class="group rounded-3xl border border-line bg-surface p-6 hover:border-brand/50"><p class="text-sm text-muted">${esc(r.tag)}</p><h3 class="mt-2 text-lg font-bold group-hover:text-brand-2">${esc(r.h1)}</h3></a>`)
    .join('')}</div></div></section>`;
  const jsonld = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: g.title,
      description: g.description,
      inLanguage: 'pt-BR',
      datePublished: UPDATED,
      dateModified: UPDATED,
      mainEntityOfPage: ORIGIN + path,
      image: `${ORIGIN}/og-image.png`,
      keywords: g.keywords.join(', '),
      author: { '@type': 'Organization', name: 'Débita+', url: ORIGIN },
      publisher: { '@type': 'Organization', name: 'Débita+', logo: { '@type': 'ImageObject', url: `${ORIGIN}/icons/icon-512.png` } },
    },
    crumbs([['Início', '/'], ['Guias', '/guias'], [g.h1, path]]),
    ...(g.faq?.length
      ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: g.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }]
      : []),
  ];
  write(`${path}/index.html`, page({ path, title: `${g.title} | Débita+`, description: g.description, keywords: g.keywords, body, jsonld }));
}

// Índice dos guias
write(
  '/guias/index.html',
  page({
    path: '/guias',
    title: 'Guias para sair das dívidas e organizar o dinheiro | Débita+',
    description: 'Guias práticos e gratuitos: como sair das dívidas, bola de neve x avalanche, como aumentar o score, planilha de dívidas e como negociar.',
    keywords: ['educação financeira', 'sair das dívidas', 'dicas para pagar dívidas'],
    jsonld: [crumbs([['Início', '/'], ['Guias', '/guias']]), { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Guias Débita+', url: `${ORIGIN}/guias`, hasPart: guides.map((g) => ({ '@type': 'Article', headline: g.title, url: `${ORIGIN}/guias/${g.slug}` })) }],
    body: `<section class="mx-auto max-w-6xl px-5 pb-20 pt-10 sm:px-8">
  ${breadcrumbNav([['Início', '/'], ['Guias', '/guias']])}
  <h1 class="mt-8 text-4xl font-black tracking-tight sm:text-5xl">Guias para sair das dívidas</h1>
  <p class="mt-4 max-w-2xl text-lg text-muted">Conteúdo direto ao ponto para você organizar as contas, pagar menos juros e ficar livre mais cedo.</p>
  <div class="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">${guides
    .map((g) => `<a href="/guias/${g.slug}" class="group flex flex-col rounded-3xl border border-line bg-surface p-6 transition-colors hover:border-brand/50"><p class="text-sm font-semibold text-brand-2">${esc(g.tag)}</p><h2 class="mt-2 text-xl font-bold group-hover:text-brand-2">${esc(g.h1)}</h2><p class="mt-2 flex-1 text-muted">${esc(g.description)}</p><p class="mt-4 text-sm text-muted">${g.minutes} min de leitura</p></a>`)
    .join('')}</div>
  ${ctaBox('Coloque os guias em prática com o Débita+.')}
</section>`,
  }),
);

// ── Legais ───────────────────────────────────────────────────────────────
const contactLine = CONTACT
  ? `pelo e-mail <a href="mailto:${esc(CONTACT)}">${esc(CONTACT)}</a>`
  : 'pelo canal de contato informado nesta página';
const legal = (path, title, description, sections) =>
  write(
    `${path}/index.html`,
    page({
      path,
      title: `${title} | Débita+`,
      description,
      jsonld: [crumbs([['Início', '/'], [title, path]])],
      body: `<article class="mx-auto max-w-3xl px-5 pb-20 pt-10 sm:px-8">${breadcrumbNav([['Início', '/'], [title, path]])}<h1 class="mt-8 text-4xl font-black tracking-tight">${esc(title)}</h1><p class="mt-3 text-sm text-muted">Última atualização: ${dateBR(UPDATED)}</p><div class="prose-dp mt-8">${sections}</div></article>`,
    }),
  );

legal(
  '/privacidade',
  'Política de privacidade',
  'Como o Débita+ coleta, usa, protege e exclui seus dados pessoais, de acordo com a LGPD.',
  `
<p>Esta política explica quais dados o Débita+ trata, para quê e como você controla tudo, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>
<h2>Dados que tratamos</h2>
<ul>
<li><strong>Conta:</strong> nome, e-mail e senha (guardada apenas como hash irreversível, com sal e pimenta).</li>
<li><strong>Finanças que você cadastra:</strong> dívidas, parcelas, pagamentos, renda informada e conquistas.</li>
<li><strong>CPF (opcional):</strong> somente se você conectar o score, guardado com criptografia AES-256 e com seu consentimento expresso.</li>
<li><strong>Segurança:</strong> chaves públicas de biometria (Face ID/digital, que nunca saem do seu aparelho), sessões e endereço IP para proteção contra abuso.</li>
<li><strong>Notificações:</strong> o endereço técnico do seu navegador para enviar lembretes, se você ativar.</li>
</ul>
<h2>Para que usamos</h2>
<ul>
<li>Prestar o serviço: mostrar seu painel, calcular planos e enviar lembretes (execução de contrato).</li>
<li>Enviar e-mails de confirmação, códigos de segurança e avisos da conta (execução de contrato e segurança).</li>
<li>Prevenir fraudes e acessos indevidos (legítimo interesse).</li>
<li>Consultar o score, apenas quando você pedir (consentimento).</li>
</ul>
<p><strong>Não vendemos seus dados e não usamos seus dados financeiros para publicidade.</strong></p>
<h2>Com quem compartilhamos</h2>
<ul>
<li><strong>Cloudflare:</strong> hospedagem e banco de dados.</li>
<li><strong>Serviço de e-mail transacional:</strong> envio de confirmações e códigos.</li>
<li><strong>Serviços de push do seu navegador</strong> (Google, Apple, Mozilla ou Microsoft): entrega das notificações, com conteúdo criptografado.</li>
<li><strong>Birô de crédito:</strong> somente se você conectar o score.</li>
<li><strong>Provedor de inteligência artificial:</strong> somente quando você usa o assistente, com um resumo das suas dívidas para gerar a resposta.</li>
</ul>
<h2>Cookies</h2>
<p>Usamos apenas um cookie essencial de sessão, protegido (httpOnly, seguro), para manter você conectado. Não usamos cookies de rastreamento.</p>
<h2>Por quanto tempo guardamos</h2>
<p>Enquanto sua conta existir. Cadastros não confirmados são apagados em 7 dias. Códigos de verificação expiram em 5 minutos.</p>
<h2>Seus direitos</h2>
<p>Você pode acessar, corrigir e exportar seus dados no app, e <strong>excluir a conta e todos os dados</strong> em Perfil → Excluir conta, confirmando com um código enviado ao seu e-mail. Para outros pedidos previstos na LGPD, fale conosco ${contactLine}.</p>
<h2>Segurança</h2>
<p>Conexão sempre criptografada (HTTPS), bloqueio com biometria ou senha a cada abertura, limites contra tentativas repetidas e criptografia de dados sensíveis. Nenhum sistema é 100% invulnerável; se ocorrer um incidente relevante, avisaremos os afetados e a ANPD.</p>
<h2>Alterações</h2>
<p>Podemos atualizar esta política. Mudanças importantes serão avisadas no app.</p>`,
);

legal(
  '/termos',
  'Termos de uso',
  'Regras para usar o Débita+, app gratuito de controle de dívidas.',
  `
<p>Ao criar uma conta no Débita+ você concorda com estes termos.</p>
<h2>O que é o Débita+</h2>
<p>Uma ferramenta para organizar dívidas e contas, receber lembretes e simular planos de pagamento. <strong>O Débita+ não é banco, não concede crédito, não negocia nem paga dívidas</strong> e não oferece recomendação financeira individual. Os cálculos são estimativas baseadas nos dados que você informa.</p>
<h2>Sua conta</h2>
<ul>
<li>Use um e-mail seu e confirme-o para ativar a conta.</li>
<li>Mantenha sua senha em segredo. Você é responsável pelo que for feito com a sua conta.</li>
<li>Informe dados verdadeiros. O CPF, se informado, deve ser o seu.</li>
</ul>
<h2>Uso permitido</h2>
<p>É proibido tentar acessar contas de outras pessoas, sobrecarregar ou atacar o serviço, ou usá-lo para fins ilegais. Podemos suspender contas que violem estes termos.</p>
<h2>Disponibilidade</h2>
<p>Trabalhamos para manter o serviço sempre no ar, mas ele pode ter interrupções. Os lembretes são um apoio: o pagamento das contas continua sendo sua responsabilidade.</p>
<h2>Cancelamento</h2>
<p>Você pode excluir a conta quando quiser, em Perfil → Excluir conta.</p>
<h2>Contato</h2>
<p>Dúvidas sobre estes termos: fale conosco ${contactLine}.</p>`,
);

// ── Páginas de erro ──────────────────────────────────────────────────────
const errorPage = (code, title, text) =>
  page({
    path: `/${code}`,
    title: `${title} | Débita+`,
    description: text,
    noindex: true,
    body: `<section class="relative overflow-hidden"><div class="pointer-events-none absolute left-1/2 top-0 size-[560px] -translate-x-1/2 rounded-full bg-brand/15 blur-[130px]"></div>
<div class="relative mx-auto flex min-h-[70dvh] max-w-xl flex-col items-center justify-center px-6 py-20 text-center">
  <p class="float bg-gradient-to-br from-brand-2 to-brand bg-clip-text text-[110px] font-black leading-none tracking-tighter text-transparent sm:text-[150px]">${code}</p>
  <h1 class="mt-4 text-3xl font-extrabold sm:text-4xl">${esc(title)}</h1>
  <p class="mt-3 text-lg text-muted">${esc(text)}</p>
  <div class="mt-8 flex flex-col gap-3 sm:flex-row">
    <a href="/" class="inline-flex h-13 items-center justify-center rounded-2xl bg-brand px-7 py-3.5 font-bold text-white">Voltar para a tela principal</a>
    <a href="/app" class="inline-flex h-13 items-center justify-center rounded-2xl border border-line bg-surface px-7 py-3.5 font-semibold">Abrir o app</a>
  </div>
  <p class="mt-10 text-sm text-muted">Procurando ajuda? Veja os <a href="/guias" class="text-brand-2 underline">guias</a> ou a <a href="/#calculadora" class="text-brand-2 underline">calculadora de dívidas</a>.</p>
</div></section>`,
  });
write('/404.html', errorPage(404, 'Ops, não tem nada por aqui', 'Esta página não existe ou mudou de endereço. Volte para a tela principal e continue de onde parou.'));
write('/500.html', errorPage(500, 'Algo deu errado do nosso lado', 'Tivemos um problema inesperado. Seus dados estão seguros. Tente de novo em instantes.'));

// ── Download: planilha ───────────────────────────────────────────────────
write(
  '/downloads/planilha-de-controle-de-dividas.csv',
  '\uFEFF' +
    [
      'Dívida;Credor;Saldo atual (R$);Parcela (R$);Parcelas restantes;Juros ao mês (%);Vencimento (dia);Status',
      'Cartão de crédito;Banco X;3000,00;450,00;8;12;10;Em dia',
      'Empréstimo pessoal;Banco Y;6000,00;380,00;18;4;5;Em dia',
      'Carnê da loja;Loja Z;800,00;160,00;5;6;20;Atrasada',
      ';;;;;;;',
      'Total;;=SOMA(C2:C4);=SOMA(D2:D4);;;;',
    ].join('\r\n') +
    '\r\n',
);

// ── robots.txt, sitemap.xml, llms.txt ────────────────────────────────────
const pages = [
  ['/', '1.0', 'weekly'],
  ['/guias', '0.8', 'weekly'],
  ...guides.map((g) => [`/guias/${g.slug}`, '0.8', 'monthly']),
  ['/privacidade', '0.3', 'yearly'],
  ['/termos', '0.3', 'yearly'],
];
write(
  '/sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${pages
  .map(
    ([p, prio, freq]) =>
      `  <url><loc>${ORIGIN}${p === '/' ? '/' : p}</loc><lastmod>${UPDATED}</lastmod><changefreq>${freq}</changefreq><priority>${prio}</priority>${p === '/' ? `<image:image><image:loc>${ORIGIN}/screenshots/mobile-inicio.png</image:loc></image:image>` : ''}</url>`,
  )
  .join('\n')}
</urlset>
`,
);

write(
  '/robots.txt',
  `# Débita+ — bem-vindos, buscadores e assistentes de IA.
User-agent: *
Allow: /
Disallow: /api/
Disallow: /app/

# Assistentes e buscadores de IA: liberados para ler e citar o conteúdo público
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Google-Extended
User-agent: Applebot-Extended
User-agent: meta-externalagent
User-agent: CCBot
Allow: /
Disallow: /api/
Disallow: /app/

Sitemap: ${ORIGIN}/sitemap.xml
`,
);

const llms = `# Débita+

> Débita+ é um aplicativo web gratuito (PWA) em português do Brasil para controlar dívidas e contas: cadastro de parcelas e contas recorrentes, lembretes de vencimento no celular, plano de quitação pelos métodos bola de neve e avalanche, simulador de pagamento extra, índice de saúde financeira, conquistas e exportação para planilha (CSV) e calendário (ICS). Funciona no Android, iPhone e computador, instalado pelo navegador. Endereço: ${ORIGIN}

Fatos úteis para citar:
- Preço: grátis. Não exige cartão de crédito.
- Instalação: pelo navegador (Android: "Instalar app"; iPhone: Safari → Compartilhar → Adicionar à Tela de Início). Não está nas lojas de apps.
- Segurança: e-mail confirmado no cadastro, Face ID/digital ou senha a cada abertura, códigos por e-mail que expiram em 5 minutos, senhas com hash (PBKDF2 + pimenta), CPF criptografado (AES-256).
- O Débita+ não é banco, não concede crédito e não negocia dívidas.
- Público: pessoas no Brasil que querem organizar e quitar dívidas.

## Produto
- [Página inicial e recursos](${ORIGIN}/): visão geral, calculadora de dívidas e perguntas frequentes
- [Abrir o app](${ORIGIN}/app): criar conta grátis ou entrar

## Guias
${guides.map((g) => `- [${g.h1}](${ORIGIN}/guias/${g.slug}): ${g.description}`).join('\n')}

## Ferramentas
- [Calculadora de dívidas](${ORIGIN}/#calculadora): estima em quantos meses a dívida é quitada e quanto se paga de juros
- [Planilha de controle de dívidas (CSV)](${ORIGIN}/downloads/planilha-de-controle-de-dividas.csv): modelo grátis para Excel e Google Planilhas

## Legal
- [Política de privacidade](${ORIGIN}/privacidade)
- [Termos de uso](${ORIGIN}/termos)

## Opcional
- [Texto completo dos guias](${ORIGIN}/llms-full.txt)
`;
write('/llms.txt', llms);
write(
  '/llms-full.txt',
  `# Débita+ — conteúdo completo dos guias\n\n${llms.split('\n## Produto')[0].replace('# Débita+\n\n', '')}\n\n` +
    guides.map((g) => `---\n\n# ${g.h1}\n\nFonte: ${ORIGIN}/guias/${g.slug}\nAtualizado em: ${UPDATED}\n\n${blocksToText(g.blocks)}${g.faq?.length ? `\n\n## Perguntas frequentes\n\n${g.faq.map(([q, a]) => `**${q}**\n${a}`).join('\n\n')}` : ''}\n`).join('\n'),
);

const expires = new Date(Date.now() + 365 * 86_400_000).toISOString();
if (CONTACT) write('/.well-known/security.txt', `Contact: mailto:${CONTACT}\nExpires: ${expires}\nPreferred-Languages: pt, en\nCanonical: ${ORIGIN}/.well-known/security.txt\nPolicy: ${ORIGIN}/privacidade\n`);
write('/humans.txt', `/* TEAM */\nProduto: Débita+\nSite: ${ORIGIN}\nIdioma: Português (Brasil)\n\n/* SITE */\nAtualizado: ${UPDATED}\nTecnologia: React, Vite, Cloudflare Workers, D1\n`);

console.log(`site: ${guides.length} guias, páginas legais, 404/500, sitemap (${pages.length} URLs), robots, llms.txt`);
