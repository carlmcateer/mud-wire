import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { mkdirSync, writeFileSync } from 'node:fs'
import type { Plugin } from 'vite'

/** Dev only: clips.html posts each rendered help clip here, and it is saved to public/help/clips/. */
function saveHelpClips(): Plugin {
  return {
    name: 'save-help-clips',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__clips/', (req, res) => {
        const name = decodeURIComponent((req.url ?? '').replace(/^\//, ''))
        if (req.method !== 'POST' || !/^[\w.-]+\.(mp4|jpg)$/.test(name)) {
          res.statusCode = 400
          return res.end()
        }
        const chunks: Buffer[] = []
        req.on('data', (c: Buffer) => chunks.push(c))
        req.on('end', () => {
          mkdirSync('public/help/clips', { recursive: true })
          writeFileSync(`public/help/clips/${name}`, Buffer.concat(chunks))
          res.end('ok')
        })
      })
    },
  }
}

// BASE_PATH is set by the GitHub Pages workflow (e.g. /mud_wire/). Locally it is "/".
// Shown in the About card: the date this build was made.
const BUILD_DATE = new Date().toISOString().slice(0, 10)
// The preview of the next version, published at <base>/preview/: own saved design, a badge, and kept out of search.
const PREVIEW = (process.env.BASE_PATH ?? '').endsWith('/preview/')

function previewHtml(): Plugin {
  return {
    name: 'preview-html',
    transformIndexHtml: (html) => (PREVIEW ? html.replace('<head>', '<head>\n    <meta name="robots" content="noindex" />') : html),
  }
}

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  // The editor and the calibration kit (clips.html stays dev-only).
  build: { rollupOptions: { input: { main: 'index.html', calibrate: 'calibrate.html' } } },
  define: { __BUILD_DATE__: JSON.stringify(BUILD_DATE), __PREVIEW__: JSON.stringify(PREVIEW) },
  plugins: [
    saveHelpClips(),
    previewHtml(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Mud Wire — clay vase designer',
        short_name: 'Mud Wire',
        description: 'Design vases for clay printing and generate G-code for the WASP 40100.',
        theme_color: '#c2410c',
        background_color: '#0f0f10',
        display: 'standalone',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,wasm}'],
        // The docs site lives at docs/, and the preview build of the next version at preview/, on the same origin:
        // keep the app's service worker off both.
        globIgnores: ['docs/**', 'help/**', 'preview/**'],
        navigateFallbackDenylist: [/\/docs(\/|$)/, /\/preview(\/|$)/],
        // The STEP importer (OpenCascade WASM) is ~7.6 MB; cache it so STEP import works offline.
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
      },
    }),
  ],
  test: { environment: 'node' },
} as any)
