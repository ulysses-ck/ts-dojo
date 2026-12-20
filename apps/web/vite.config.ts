import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { tanstackRouter } from '@tanstack/router-plugin/vite'

const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url))

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repositoryRoot, '')
  const apiPort = env.PORT || '5000'

  return {
    envDir: repositoryRoot,
    plugins: [
      tanstackRouter({
        target: 'react',
        autoCodeSplitting: true,
      }),
      react(),
    ],
    server: {
      proxy: {
        '/api': `http://127.0.0.1:${apiPort}`,
        '/openapi': `http://127.0.0.1:${apiPort}`,
      },
    },
    build: {
      // Monaco and the TypeScript compiler are heavy by nature.
      chunkSizeWarningLimit: 6000,
    },
  }
})
