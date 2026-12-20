// Entrada alternativa: serve o site e o app a partir de arquivos embutidos no Worker
// (ver scripts/embed-assets.mjs). A API e as regras de rota são as mesmas de index.ts.
import { api, scheduled } from './index';
import type { Env } from './env';
import { serveSite, serverError, type Loader } from './site';
import { ASSETS } from './embedded-assets.gen';

const decoded = new Map<string, Uint8Array<ArrayBuffer>>();
function bytes(path: string) {
  let b = decoded.get(path);
  if (!b) {
    b = Uint8Array.from(atob(ASSETS[path].b64), (c) => c.charCodeAt(0));
    decoded.set(path, b);
  }
  return b;
}

const load: Loader = async (path) => {
  const a = ASSETS[path];
  return a ? new Response(bytes(path), { headers: { 'Content-Type': a.type } }) : null;
};

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return api.fetch(req, env, ctx);
    try {
      return await serveSite(req, load);
    } catch (e) {
      console.error(e);
      return serverError(load);
    }
  },
  scheduled,
} satisfies ExportedHandler<Env>;
