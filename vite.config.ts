import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'web',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  server: { port: 5199, proxy: { '/api': 'http://localhost:8787' }, fs: { allow: ['..'] } },
})
