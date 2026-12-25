/** Unpacks the open fonts used for hidden letters into one file the server can bundle. Runs before every build. */
import { readFileSync, writeFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'

const FONTS: [script: string, pkg: string, file: string][] = [
  ['latin', 'kalam', 'kalam-latin-400-normal'],
  ['latin-ext', 'kalam', 'kalam-latin-ext-400-normal'],
  ['devanagari', 'kalam', 'kalam-devanagari-400-normal'],
  ['gujarati', 'mukta-vaani', 'mukta-vaani-gujarati-400-normal'],
  ['gurmukhi', 'mukta-mahee', 'mukta-mahee-gurmukhi-400-normal'],
  ['tamil', 'mukta-malar', 'mukta-malar-tamil-400-normal'],
  ['bengali', 'atma', 'atma-bengali-400-normal'],
  ['arabic', 'vazirmatn', 'vazirmatn-arabic-400-normal'],
  ['kannada', 'noto-sans-kannada', 'noto-sans-kannada-kannada-400-normal'],
  ['telugu', 'noto-sans-telugu', 'noto-sans-telugu-telugu-400-normal'],
  ['malayalam', 'manjari', 'manjari-malayalam-400-normal'],
]

/** WOFF is a normal font file with each table squeezed; this puts it back together. */
function unwoff(woff: Buffer): Buffer {
  const count = woff.readUInt16BE(12)
  const head = Buffer.alloc(12 + count * 16)
  woff.copy(head, 0, 4, 8)
  const log = Math.floor(Math.log2(count))
  head.writeUInt16BE(count, 4)
  head.writeUInt16BE(16 << log, 6)
  head.writeUInt16BE(log, 8)
  head.writeUInt16BE(count * 16 - (16 << log), 10)
  const body: Buffer[] = []
  let at = head.length
  for (let i = 0; i < count; i++) {
    const e = 44 + i * 20
    const [from, packed, size] = [4, 8, 12].map((k) => woff.readUInt32BE(e + k))
    const raw = woff.subarray(from, from + packed)
    const table = packed < size ? inflateSync(raw) : raw
    if (table.length !== size) throw new Error('bad table size')
    woff.copy(head, 12 + i * 16, e, e + 4)
    head.writeUInt32BE(woff.readUInt32BE(e + 16), 16 + i * 16)
    head.writeUInt32BE(at, 20 + i * 16)
    head.writeUInt32BE(size, 24 + i * 16)
    const pad = Buffer.alloc((4 - (size % 4)) % 4)
    body.push(table, pad)
    at += size + pad.length
  }
  return Buffer.concat([head, ...body])
}

const out = FONTS.map(([script, pkg, file]) => {
  const font = unwoff(readFileSync(`node_modules/@fontsource/${pkg}/files/${file}.woff`))
  console.log(script.padEnd(11), Math.round(font.length / 1024), 'KB')
  return `  ${JSON.stringify(script)}: '${font.toString('base64')}',`
})
writeFileSync('server/fonts.gen.ts', `// Made by scripts/pack-fonts.ts\nexport const FONTS: Record<string, string> = {\n${out.join('\n')}\n}\n`)

// English letters also travel with the page, so typing never waits for the server
const { glyphs } = await import('../server/glyphs.ts')
const latin = glyphs('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789')!
const short = latin.map((g) => ({ text: g.text, wide: +g.wide.toFixed(3), shape: g.shape.map((c) => c.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)])) }))
writeFileSync('web/src/latin.gen.ts', `// Made by scripts/pack-fonts.ts\nimport type { Glyph } from '../../shared/design.ts'\nexport const LATIN = ${JSON.stringify(short)} as unknown as Glyph[]\n`)

// the hand tracker runs from our own address, so no other company sees a visitor
const { copyFileSync, mkdirSync } = await import('node:fs')
mkdirSync('web/public/tracker', { recursive: true })
const from = 'node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal'
copyFileSync(`${from}.js`, 'web/public/tracker/vision_wasm_internal.js')
// the host does not compress .wasm files, so it is done here: a third of the wait on a phone
const { gzipSync } = await import('node:zlib')
writeFileSync('web/public/tracker/vision_wasm_internal.bin', gzipSync(readFileSync(`${from}.wasm`), { level: 9 }))
