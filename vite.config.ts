import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const pkg = JSON.parse(readFileSync('./package.json', 'utf8'));
const build = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: JSON.stringify(build),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // O usuário decide quando atualizar: o app mostra "Nova versão disponível".
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png', 'theme-init.js'],
      manifest: {
        id: '/',
        name: 'Débita+ · Controle de dívidas',
        short_name: 'Débita+',
        description: 'Controle suas dívidas, receba lembretes de vencimento e acompanhe seu score.',
        lang: 'pt-BR',
        dir: 'ltr',
        start_url: '/app?origem=app',
        scope: '/',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        background_color: '#0B0F17',
        theme_color: '#0B0F17',
        categories: ['finance', 'productivity'],
        prefer_related_applications: false,
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // Capturas: o Android mostra a janela de instalação completa (não só o banner pequeno)
        screenshots: [
          { src: '/screenshots/mobile-inicio.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Painel com o resumo do mês' },
          { src: '/screenshots/mobile-dividas.png', sizes: '780x1688', type: 'image/png', form_factor: 'narrow', label: 'Lista de dívidas e vencimentos' },
          { src: '/screenshots/desktop-inicio.png', sizes: '2560x1600', type: 'image/png', form_factor: 'wide', label: 'Débita+ no computador' },
        ],
        shortcuts: [
          { name: 'Nova dívida', url: '/app/dividas?nova=1', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Meu score', url: '/app/score', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        navigateFallback: '/app/index.html',
        navigateFallbackAllowlist: [/^\/app(\/|$)/],
        navigateFallbackDenylist: [/^\/api\//],
        globPatterns: ['assets/**/*.{js,css,woff2}', 'app/index.html', 'icons/*.png', 'favicon.svg', 'theme-init.js'],
        // Notificações push (evento "push" e clique na notificação)
        importScripts: ['/push-sw.js'],
        cleanupOutdatedCaches: true,
        // Dados financeiros nunca vão para o cache do service worker
        runtimeCaching: [{ urlPattern: /\/api\//, handler: 'NetworkOnly' }],
      },
    }),
  ],
  server: {
    proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: false } },
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      input: { site: resolve(__dirname, 'index.html'), app: resolve(__dirname, 'app/index.html') },
    },
  },
});
