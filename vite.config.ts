/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { minimal2023Preset } from '@vite-pwa/assets-generator/config'
import pkg from './package.json' with { type: 'json' }

const NAVY = '#0F172A'

/** Headers of the '/*' block in public/_headers (Cloudflare Pages), so 'vite preview' serves the same policy. */
function siteHeaders(): Record<string, string> {
  const lines = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8').split(/\r?\n/)
  const headers: Record<string, string> = {}
  let inBlock = false
  for (const line of lines) {
    if (!line.trim() || line.startsWith('#')) continue
    if (!/^\s/.test(line)) inBlock = line.trim() === '/*'
    else if (inBlock) {
      const i = line.indexOf(':')
      headers[line.slice(0, i).trim()] = line.slice(i + 1).trim()
    }
  }
  return headers
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      pwaAssets: {
        image: 'public/favicon.svg',
        overrideManifestIcons: true,
        preset: {
          ...minimal2023Preset,
          maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: NAVY } },
          apple: { ...minimal2023Preset.apple, resizeOptions: { background: NAVY } },
        },
      },
      manifest: {
        id: '/',
        name: 'BOX TO BOX',
        short_name: 'BOX TO BOX',
        description: 'Football Coaching & Training Platform',
        lang: 'sr-Latn',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: NAVY,
        theme_color: NAVY,
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: '/index.html',
        // PDF fonts: fetched on the first export, then available offline
        runtimeCaching: [{ urlPattern: /\.ttf$/, handler: 'CacheFirst', options: { cacheName: 'fonts', expiration: { maxEntries: 4 } } }],
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // jsPDF's optional helpers, never used (see the stub); dompurify stays real, sanitizeSvg uses it
      ...Object.fromEntries(['html2canvas', 'canvg'].map((m) => [m, fileURLToPath(new URL('./src/features/export/unused.ts', import.meta.url))])),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // modules run in source order across the split files (e.g. zod is configured before it is used)
        strictExecutionOrder: true,
        // libraries in their own files: they rarely change, so after an update phones re-download only the app code
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/](@supabase|iceberg-js)[\\/]/ },
            { name: 'data', test: /node_modules[\\/](zod|@tanstack|dompurify)[\\/]/ },
          ],
        },
      },
    },
  },
  preview: { headers: siteHeaders() },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'supabase/tests/**/*.test.ts'],
    css: false,
    // tests always run in local preview mode, independent of .env.local
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
  },
})
