// Gera todos os ícones e banners a partir dos SVGs em brand/ — rode com `npm run icons`.
import sharp from 'sharp';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';

const out = 'public/icons';
mkdirSync(out, { recursive: true });
const icon = readFileSync('brand/icon.svg');
const maskable = readFileSync('brand/icon-maskable.svg');

const png = (svg, size, file) => sharp(svg, { density: 384 }).resize(size, size).png({ compressionLevel: 9 }).toFile(`${out}/${file}`);

await Promise.all([
  png(icon, 192, 'icon-192.png'),
  png(icon, 512, 'icon-512.png'),
  png(maskable, 192, 'maskable-192.png'),
  png(maskable, 512, 'maskable-512.png'),
  png(maskable, 180, 'apple-touch-icon.png'), // iOS aplica a própria máscara arredondada
  png(icon, 32, 'favicon-32.png'),
  // Ícone pequeno da barra de notificações do Android: branco sobre transparente
  png(Buffer.from(readFileSync('brand/mark-mono.svg', 'utf8').replaceAll('currentColor', '#FFFFFF').replace('viewBox="100 70 380 340"', 'viewBox="70 20 440 440"')), 96, 'badge-96.png'),
]);
copyFileSync('brand/icon.svg', 'public/favicon.svg');

const mark = readFileSync('brand/mark.svg', 'utf8').replace(/<\/?svg[^>]*>/g, '');

// Logo horizontal (wordmark) para uso em materiais
const wordmark = (fg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 200">
  <g transform="translate(0 0) scale(.39)">${readFileSync('brand/icon.svg', 'utf8').replace(/<\/?svg[^>]*>/g, '')}</g>
  <text x="232" y="132" font-family="Inter Display, Inter, sans-serif" font-weight="800" font-size="112" letter-spacing="-4" fill="${fg}">Débita<tspan fill="#FF6A00">+</tspan></text>
</svg>`;
writeFileSync('brand/logo-dark-bg.svg', wordmark('#FFFFFF'));
writeFileSync('brand/logo-light-bg.svg', wordmark('#0B0F17'));

// Banner de compartilhamento (Open Graph 1200x630)
const og = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="glow" cx=".82" cy=".2" r=".75">
      <stop offset="0" stop-color="#FF6A00" stop-opacity=".55"/><stop offset=".55" stop-color="#FF6A00" stop-opacity=".06"/><stop offset="1" stop-color="#0B0F17" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="bar" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#FF6A00"/><stop offset="1" stop-color="#FFB15C"/></linearGradient>
  </defs>
  <rect width="1200" height="630" fill="#0B0F17"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <g transform="translate(84 92) scale(.25)">${readFileSync('brand/icon.svg', 'utf8').replace(/<\/?svg[^>]*>/g, '')}</g>
  <text x="84" y="330" font-family="Inter Display, Inter, sans-serif" font-weight="800" font-size="104" letter-spacing="-4" fill="#fff">Débita<tspan fill="#FF7A1A">+</tspan></text>
  <text x="88" y="404" font-family="Inter, sans-serif" font-weight="500" font-size="40" fill="#A8B0C2">Suas dívidas sob controle.</text>
  <text x="88" y="456" font-family="Inter, sans-serif" font-weight="500" font-size="40" fill="#A8B0C2">Seu score na palma da mão.</text>
  <g transform="translate(790 150)">
    <rect x="0" y="230" width="56" height="110" rx="14" fill="#1C2333"/>
    <rect x="80" y="170" width="56" height="170" rx="14" fill="#1C2333"/>
    <rect x="160" y="120" width="56" height="220" rx="14" fill="#263049"/>
    <rect x="240" y="40" width="56" height="300" rx="14" fill="url(#bar)"/>
    <path d="M28 210 L108 150 L188 100 L268 20" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".9"/>
    <circle cx="268" cy="20" r="14" fill="#fff"/>
  </g>
  <text x="88" y="560" font-family="Inter, sans-serif" font-weight="600" font-size="28" fill="#FF8A2E">debitaplus.israias.com</text>
</svg>`;
await sharp(Buffer.from(og)).png({ compressionLevel: 9 }).toFile('public/og-image.png');
await sharp(Buffer.from(wordmark('#FFFFFF'))).resize({ width: 1520 }).png().toFile('brand/logo-dark-bg.png');
await sharp(Buffer.from(wordmark('#0B0F17'))).resize({ width: 1520 }).png().toFile('brand/logo-light-bg.png');
void mark;
console.log('ícones e banners gerados');
