import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { configureImageApi } from './server/local'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    { name: 'tinify-api', configureServer: configureImageApi, configurePreviewServer: configureImageApi },
  ],
  define: { __CLOUD_DEPLOYMENT__: process.env.VERCEL === '1' || process.env.NETLIFY === 'true' },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  clearScreen: false,
  server: {
    host: '127.0.0.1',
    port: 1420,
    strictPort: true,
  },
  build: { target: ['es2022', 'safari16.4'] },
})
