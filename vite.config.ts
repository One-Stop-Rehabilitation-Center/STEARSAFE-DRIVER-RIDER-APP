import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'icon.svg', 'apple-touch-icon.png', 'billboard-stearsafe.png', 'tears-logo-512.png'],
        manifest: {
          id: 'com.stearsafe.rider.driver.portal',
          name: 'S.T.E.A.R.S.afe Rider & Driver Portal',
          short_name: 'STEARSafe',
          description: 'Hands-free safe mobility, FICO Drive Score safety telemetry, SOS protection, Smart TV & Alexa support, plus T.E.A.R.S. TV & TEA Radio options.',
          theme_color: '#050811',
          background_color: '#050811',
          display: 'standalone',
          orientation: 'portrait-primary',
          start_url: '/',
          scope: '/',
          lang: 'en',
          categories: ['entertainment', 'music', 'news', 'navigation', 'travel'],
          shortcuts: [
            {
              name: 'Watch T.E.A.R.S. Channel 24/7 TV',
              short_name: 'TEARS TV',
              description: 'Watch Detroit Live Community News & 70/30 Cinema OTT',
              url: '/?view=tv',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
            },
            {
              name: 'Listen to TEA Radio Network',
              short_name: 'TEA Radio',
              description: 'Detroit Motown Soul, Jazz & Community Voices',
              url: '/?view=radio',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
            },
            {
              name: 'My Channel Broadcaster Studio',
              short_name: 'My Channel',
              description: 'Live Broadcaster Console & 70/30 Revenue Hub for Jeanell Detroit',
              url: '/?view=mychannel',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
            },
            {
              name: 'STEARSafe Mobility Portal',
              short_name: 'STEARSafe',
              description: 'Anti-Drunk, Anti-Sleepy, Zero-Fraud Safe Ride Booking',
              url: '/?view=mobility',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192' }],
            },
          ],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff,woff2}'],
        },
        devOptions: {
          enabled: true,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      chunkSizeWarningLimit: 2000,
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/three')) return 'vendor-three';
            if (id.includes('node_modules/jspdf') || id.includes('node_modules/jszip')) return 'vendor-docs';
            if (id.includes('node_modules/lucide-react')) return 'vendor-icons';
            if (id.includes('node_modules/motion')) return 'vendor-motion';
            if (id.includes('node_modules/firebase')) return 'vendor-firebase';
            if (id.includes('node_modules/d3') || id.includes('node_modules/recharts')) return 'vendor-charts';
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) return 'vendor-react';
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      hmr: false,
    },
  };
});
