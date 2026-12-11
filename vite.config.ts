import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

/**
 * Amplify sets these at build time (and `aws amplifygen3 local run` sets them for
 * local development). They are inlined into the browser bundle. The publishable
 * key only grants the anon role; row level security protects every row.
 */
const backendUrl = process.env.AMPLIFY_BACKEND_URL ?? ''
const publishableKey = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? ''

function originOf(url: string): string {
  try {
    return new URL(url).origin
  } catch {
    return ''
  }
}

/**
 * A strict Content Security Policy for the production build. A static SPA on
 * Amplify Hosting cannot set response headers from code, so the policy goes in a
 * meta tag. connect-src allows the app's own Amplify backend and nothing else.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'kasuwa-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const connect = ["'self'", originOf(backendUrl)].filter(Boolean).join(' ')
      const policy = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        `connect-src ${connect}`,
        "worker-src 'self'",
        "manifest-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
      ].join('; ')
      return html.replace('<!--csp-->', `<meta http-equiv="Content-Security-Policy" content="${policy}" />`)
    },
  }
}

export default defineConfig({
  define: {
    'import.meta.env.AMPLIFY_BACKEND_URL': JSON.stringify(backendUrl),
    'import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY': JSON.stringify(publishableKey),
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    contentSecurityPolicy(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'favicon-32.png', 'apple-touch-icon-180.png'],
      manifest: {
        name: 'Kasuwa: credit book for traders',
        short_name: 'Kasuwa',
        description: 'Say a credit sale in English or Pidgin and Kasuwa keeps the book: who owes what, who is late, and polite reminders. Works offline.',
        lang: 'en',
        theme_color: '#0a4a2f',
        background_color: '#fbf8f2',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        categories: ['business', 'finance', 'productivity'],
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Record a sale', short_name: 'Add', url: '/add?voice=1', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
          { name: 'Send reminders', short_name: 'Remind', url: '/remind', icons: [{ src: 'pwa-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: false,
  },
})
