import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  // allow the Render hostname (and any host) when served with `vite preview`
  preview: { allowedHosts: true },
})
