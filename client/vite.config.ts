import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    proxy: {
      '^/api/': {
        target: loadEnv(mode, process.cwd(), 'API_TARGET').API_TARGET ?? 'http://127.0.0.1:3000',
        rewrite: (path) => path.slice('/api'.length),
      },
    },
  },
}))
