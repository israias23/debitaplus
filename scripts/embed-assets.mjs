// Empacota o build (dist/) dentro do Worker. Usado por `npm run deploy:embedded`,
// para publicar em ambientes onde o upload de assets do Wrangler não é possível.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.webp': 'image/webp',
};
const files = {};
const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else files['/' + relative('dist', p).split('\\').join('/')] = { type: TYPES[extname(p)] ?? 'application/octet-stream', b64: readFileSync(p).toString('base64') };
  }
};
walk('dist');
writeFileSync('worker/src/embedded-assets.gen.ts', `// Gerado por scripts/embed-assets.mjs — não editar.\nexport const ASSETS: Record<string, { type: string; b64: string }> = ${JSON.stringify(files)};\n`);
console.log(`${Object.keys(files).length} arquivos embutidos`);
