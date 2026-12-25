import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Asks for the headline fonts right away, so the invitation never appears in a stand-in font first. */
const fontsFirst: Plugin = {
  name: 'fonts-first',
  transformIndexHtml: {
    order: 'post',
    handler: (_, { bundle }) =>
      Object.keys(bundle ?? {})
        .filter((f) => /(rozha-one-latin-400|mukta-latin-(400|600)).*\.woff2$/.test(f))
        .map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: true, href: `/${f}` }, injectTo: 'head' as const })),
  },
}

export default defineConfig({
  root: 'web',
  plugins: [react(), fontsFirst],
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  server: { port: 5199, proxy: { '/api': 'http://localhost:8787' }, fs: { allow: ['..'] } },
})
