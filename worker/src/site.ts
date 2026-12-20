// Entrega das páginas: site público (SEO), app em /app, redirecionamentos e páginas de erro.
// Qualquer endereço desconhecido recebe a página 404 personalizada com status 404 de verdade
// (bom para o Google e não revela nada sobre a estrutura do servidor).

/** Rotas reais do app (React). Qualquer outra coisa em /app/* também mostra o 404 do app. */
const APP_ROUTES = new Set(['', 'dividas', 'plano', 'score', 'perfil', 'assistente', 'confirmar']);
/** Endereços da primeira versão 2.0 (app na raiz) → nova estrutura */
const LEGACY: Record<string, string> = {
  '/dividas': '/app/dividas',
  '/plano': '/app/plano',
  '/score': '/app/score',
  '/perfil': '/app/perfil',
  '/assistente': '/app/assistente',
  '/entrar': '/app',
  '/login': '/app',
  '/cadastro': '/app',
};

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  'upgrade-insecure-requests',
].join('; ');

export type Loader = (path: string) => Promise<Response | null>;

function redirect(to: string, status = 301) {
  return new Response(null, { status, headers: { Location: to, 'Cache-Control': 'public, max-age=3600' } });
}

function decorate(res: Response, path: string, status = 200) {
  const h = new Headers(res.headers);
  const type = h.get('Content-Type') ?? '';
  const isHtml = type.startsWith('text/html');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (isHtml) {
    h.set('Content-Security-Policy', CSP);
    h.set('X-Frame-Options', 'DENY');
    h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
    h.set('Cache-Control', 'no-cache');
    // O app e as páginas de erro não devem aparecer no Google
    if (path.startsWith('/app') || status >= 400) h.set('X-Robots-Tag', 'noindex, nofollow');
  } else if (path.startsWith('/assets/')) {
    h.set('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (/^\/(sw\.js|push-sw\.js|registerSW\.js|workbox-[\w-]+\.js|manifest\.webmanifest)$/.test(path)) {
    h.set('Cache-Control', 'no-cache');
  } else if (/\.(txt|xml)$/.test(path)) {
    h.set('Cache-Control', 'public, max-age=3600');
  } else {
    h.set('Cache-Control', 'public, max-age=86400');
  }
  return new Response(res.body, { status, headers: h });
}

export async function serveSite(req: Request, load: Loader): Promise<Response> {
  const url = new URL(req.url);
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  let path = decodeURIComponent(url.pathname);
  // Bloqueia truques de caminho (../, barras duplas, bytes nulos)
  if (path.includes('..') || path.includes('//') || path.includes('\0')) return notFound(load);

  // Endereços canônicos: sem barra no final e sem /index.html
  if (path.length > 1 && path.endsWith('/')) return redirect(path.replace(/\/+$/, '') + url.search);
  if (path.endsWith('/index.html')) return redirect((path.slice(0, -'index.html'.length).replace(/\/$/, '') || '/') + url.search);
  if (LEGACY[path]) return redirect(LEGACY[path] + url.search);

  if (path === '/') return page(load, '/index.html', '/');
  if (path === '/app' || path.startsWith('/app/')) {
    const segs = path.split('/').slice(2);
    const known = segs.length <= 1 && APP_ROUTES.has(segs[0] ?? '');
    const r = await load('/app/index.html');
    if (!r) return notFound(load);
    return decorate(r, path, known ? 200 : 404);
  }

  const file = await load(path);
  if (file) return decorate(file, path);
  if (!/\.[a-z0-9]+$/i.test(path)) {
    const dir = await load(`${path}/index.html`);
    if (dir) return decorate(dir, path);
  }
  return notFound(load);
}

async function page(load: Loader, file: string, path: string) {
  const r = await load(file);
  return r ? decorate(r, path) : notFound(load);
}

export async function notFound(load: Loader) {
  const r = await load('/404.html');
  if (r) return decorate(r, '/404', 404);
  return new Response('Página não encontrada', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

export async function serverError(load: Loader) {
  const r = await load('/500.html').catch(() => null);
  if (r) return decorate(r, '/500', 500);
  return new Response('Algo deu errado', { status: 500, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
