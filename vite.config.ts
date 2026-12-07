import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

/** in development the same /api routes (sign-in token, AI assistant) run inside the Vite server */
const api = (mode: string) => ({
  name: 'integritus-api',
  async configureServer(server: { middlewares: { use: (path: string, fn: (req: never, res: never) => void) => void } }) {
    const env = loadEnv(mode, process.cwd(), '')
    for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v
    const { handle } = await import('./server/api.mjs')
    server.middlewares.use('/api', (req, res) => { void handle(req as never, res as never) })
  },
})

export default defineConfig(({ mode }) => ({
  plugins: [react(), api(mode)],
  // allow the Render hostname (and any host) when served with `vite preview`
  preview: { allowedHosts: true },
}))
