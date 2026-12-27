import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
export default defineConfig(({ mode }) => {
  const target =
    loadEnv(mode, process.cwd(), 'API_PROXY_TARGET').API_PROXY_TARGET || 'http://localhost:4000'
  return {
    esbuild: { jsx: 'automatic' },
    plugins: [
      react(),
      {
        name: 'offline-shell',
        generateBundle(_, bundle) {
          const urls = [
            '/',
            '/mark.svg',
            '/icon-192.png',
            '/icon-512.png',
            '/manifest.webmanifest',
            ...Object.keys(bundle)
              .filter((n) => n.startsWith('assets/'))
              .map((n) => '/' + n),
          ]
          const template = readFileSync('src/sw.js', 'utf8')
          const hash = createHash('sha256')
            .update(template + JSON.stringify(urls))
            .digest('hex')
            .slice(0, 12)
          this.emitFile({
            type: 'asset',
            fileName: 'sw.js',
            source: template
              .replace('__FILES__', JSON.stringify(urls))
              .replace('__VERSION__', hash),
          })
        },
      },
    ],
    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      proxy: { '/api': { target }, '/ws': { target, ws: true } },
    },
  }
})
