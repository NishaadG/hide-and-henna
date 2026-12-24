import * as hb from 'harfbuzzjs'
import { type P, bezier } from '../shared/geom.ts'
import type { Glyph } from '../shared/design.ts'
import { FONTS } from './fonts.gen.ts'

const fonts = new Map<string, { font: hb.Font; em: number }>()
function font(script: string) {
  let f = fonts.get(script)
  if (!f) {
    const raw = Buffer.from(FONTS[script], 'base64')
    const face = new hb.Face(new hb.Blob(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length) as ArrayBuffer))
    fonts.set(script, (f = { font: new hb.Font(face), em: face.upem }))
  }
  return f
}

const BLOCKS: [RegExp, string][] = [
  [/\p{Script=Devanagari}/u, 'devanagari'],
  [/\p{Script=Gujarati}/u, 'gujarati'],
  [/\p{Script=Gurmukhi}/u, 'gurmukhi'],
  [/\p{Script=Tamil}/u, 'tamil'],
  [/\p{Script=Bengali}/u, 'bengali'],
  [/\p{Script=Arabic}/u, 'arabic'],
  [/\p{Script=Kannada}/u, 'kannada'],
  [/\p{Script=Telugu}/u, 'telugu'],
  [/\p{Script=Malayalam}/u, 'malayalam'],
  [/\p{Script=Latin}/u, 'latin'],
]

const cut = new Intl.Segmenter('hi', { granularity: 'grapheme' })

/** Splits a name into the letters a person would count: ni-shaa-d is three in Hindi, not five. */
export function split(name: string): string[] {
  return [...cut.segment(name.normalize('NFC'))].map((s) => s.segment).filter((s) => /[\p{L}\p{N}]/u.test(s))
}

function shapeOf(text: string): Glyph | null {
  const found = BLOCKS.find(([re]) => re.test(text))?.[1] ?? (/\d/.test(text) ? 'latin' : null)
  if (!found) return null
  for (const name of found === 'latin' ? ['latin', 'latin-ext'] : [found]) {
    const { font: f } = font(name)
    const buffer = new hb.Buffer()
    buffer.addText(text)
    buffer.guessSegmentProperties()
    hb.shape(f, buffer)
    const infos = buffer.getGlyphInfos(), places = buffer.getGlyphPositions()
    if (infos.some((g) => g.codepoint === 0)) continue
    const shape: P[][] = []
    let x = 0, y = 0
    infos.forEach((g, i) => {
      const dx = x + places[i].xOffset, dy = y + places[i].yOffset
      let line: P[] = [], pen: P = [0, 0]
      const p = (a: number, b: number): P => [a + dx, b + dy]
      for (const c of f.glyphToJson(g.codepoint)) {
        const v = c.values
        if (c.type === 'M') line = [(pen = p(v[0], v[1]))]
        else if (c.type === 'L') line.push((pen = p(v[0], v[1])))
        else if (c.type === 'Q') {
          const q = p(v[0], v[1]), e = p(v[2], v[3])
          const k1: P = [pen[0] + (2 / 3) * (q[0] - pen[0]), pen[1] + (2 / 3) * (q[1] - pen[1])]
          const k2: P = [e[0] + (2 / 3) * (q[0] - e[0]), e[1] + (2 / 3) * (q[1] - e[1])]
          line.push(...bezier(pen, k1, k2, e, 4).slice(1))
          pen = e
        } else if (c.type === 'C') {
          const e = p(v[4], v[5])
          line.push(...bezier(pen, p(v[0], v[1]), p(v[2], v[3]), e, 6).slice(1))
          pen = e
        } else if (c.type === 'Z' && line.length > 2) shape.push(line)
      }
      x += places[i].xAdvance
      y += places[i].yAdvance
    })
    if (!shape.length) return null
    const all = shape.flat()
    const x0 = Math.min(...all.map((q) => q[0])), x1 = Math.max(...all.map((q) => q[0]))
    const y0 = Math.min(...all.map((q) => q[1])), y1 = Math.max(...all.map((q) => q[1]))
    const h = Math.max(y1 - y0, (x1 - x0) * 0.4)
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
    return { text, wide: (x1 - x0) / h, shape: shape.map((c) => c.map(([a, b]) => [(a - cx) / h, (b - cy) / h] as P)) }
  }
  return null
}

const kept = new Map<string, Glyph | null>()

/** The drawn outline of every letter in a name, or null when a letter is in a script we have no font for. */
export function glyphs(name: string): Glyph[] | null {
  const out: Glyph[] = []
  for (const text of split(name)) {
    // capitals are easier to tell apart from curls than small letters
    const t = /\p{Script=Latin}/u.test(text) ? text.toLocaleUpperCase('en') : text
    if (!kept.has(t)) {
      if (kept.size > 3000) kept.clear()
      kept.set(t, shapeOf(t))
    }
    const g = kept.get(t)
    if (!g) return null
    out.push(g)
  }
  return out
}
