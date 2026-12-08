import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

const BG = '#0B0B10';

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version)
  },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/icon.svg', 'icons/favicon-32.png', 'icons/apple-touch-icon.png', 'robots.txt'],
      manifest: {
        id: '/',
        name: 'Loopy',
        short_name: 'Loopy',
        description: 'Rotina pessoal: comida, treino, água, agenda e notas.',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: BG,
        theme_color: BG,
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ],
        shortcuts: [
          { name: '+ Refeição', short_name: 'Refeição', url: '/comida?novo=1', icons: [{ src: '/icons/shortcut-meal.png', sizes: '96x96', type: 'image/png' }] },
          { name: '+ Água', short_name: 'Água', url: '/?add=agua250', icons: [{ src: '/icons/shortcut-water.png', sizes: '96x96', type: 'image/png' }] },
          { name: '+ Treino', short_name: 'Treino', url: '/treino?novo=1', icons: [{ src: '/icons/shortcut-workout.png', sizes: '96x96', type: 'image/png' }] },
          { name: '+ Compromisso', short_name: 'Compromisso', url: '/agenda/novo', icons: [{ src: '/icons/shortcut-event.png', sizes: '96x96', type: 'image/png' }] }
        ]
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,ico,webmanifest,woff2}']
      },
      devOptions: {
        enabled: true,
        type: 'module',
        navigateFallback: 'index.html'
      }
    })
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          supabase: ['@supabase/supabase-js'],
          data: ['dexie', 'dexie-react-hooks', 'date-fns']
        }
      }
    }
  },
  server: { host: true, port: 5173 },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/tests/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // testes sempre no modo só local, mesmo com .env preenchido
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' }
  }
});
