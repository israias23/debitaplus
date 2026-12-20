// Entrada alternativa: serve o app a partir de arquivos embutidos no Worker
// (ver scripts/embed-assets.mjs). A API é exatamente a mesma de index.ts.
import api from './index';
import type { Env } from './env';
import { ASSETS } from './embedded-assets.gen';

const decoded = new Map<string, Uint8Array>();
function bytes(path: string) {
  let b = decoded.get(path);
  if (!b) {
    b = Uint8Array.from(atob(ASSETS[path].b64), (c) => c.charCodeAt(0));
    decoded.set(path, b);
  }
  return b;
}

function serve(path: string) {
  const a = ASSETS[path];
  const immutable = path.startsWith('/assets/');
  const noCache = path === '/index.html' || path === '/sw.js' || path === '/registerSW.js' || path.endsWith('.webmanifest');
  return new Response(bytes(path), {
    headers: {
      'Content-Type': a.type,
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : noCache ? 'no-cache' : 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...(a.type.startsWith('text/html') ? { 'X-Frame-Options': 'DENY' } : {}),
    },
  });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/') || url.pathname === '/api') return api.fetch(req, env, ctx);
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405 });
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    if (ASSETS[path]) return serve(path);
    // Rotas do app (SPA) caem no index.html; arquivos inexistentes dão 404
    if (!/\.[a-z0-9]+$/i.test(path)) return serve('/index.html');
    return new Response('Not found', { status: 404 });
  },
  scheduled: api.scheduled,
} satisfies ExportedHandler<Env>;
