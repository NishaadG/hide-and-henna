/** Bundles the server into one file, with the text-shaping engine inside it, so there is nothing to locate at run time. */
import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'

await build({
  entryPoints: ['server/index.ts'],
  outfile: 'server-dist/index.mjs',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: ['pg', '@aws-amplifygen3/db-js', '@electric-sql/pglite'],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  loader: { '.wasm': 'binary', '.html': 'text' },
  logLevel: 'info',
  plugins: [{
    name: 'harfbuzz-inside',
    setup(b) {
      b.onLoad({ filter: /harfbuzzjs[\\/]dist[\\/]index\.mjs$/ }, async ({ path }) => {
        const code = await readFile(path, 'utf8')
        if (!code.includes('await createHarfBuzz()')) throw new Error('harfbuzzjs has changed how it starts')
        return { contents: `import wasm from './harfbuzz.wasm'\n${code.replace('await createHarfBuzz()', 'await createHarfBuzz({ wasmBinary: wasm })')}`, loader: 'js' }
      })
    },
  }],
})
