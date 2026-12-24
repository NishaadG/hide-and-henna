/** Draws a contact sheet: npx tsx scripts/preview.ts seeds scale name level inkOrShow */
import { createCanvas } from '@napi-rs/canvas'
import { mkdirSync, writeFileSync } from 'node:fs'
import { draw, STYLES } from '../shared/design.ts'
import { paintHand, paintMarks, TONES, type Ink } from '../shared/paint.ts'
import { glyphs } from '../server/glyphs.ts'

const [seeds = 'a', size = '0.6', name = 'Nishaad', level = '1', mode = 'stain', only] = process.argv.slice(2)
const scale = Number(size)
const styles = only ? STYLES.filter((s) => s === only) : STYLES
const rows = seeds.split(',')
mkdirSync('out', { recursive: true })
const c = createCanvas(1000 * scale * styles.length, 1500 * scale * rows.length)
const x = c.getContext('2d') as unknown as CanvasRenderingContext2D
x.fillStyle = '#e4ecd0'
x.fillRect(0, 0, c.width, c.height)
rows.forEach((seed, row) => styles.forEach((style, col) => {
  x.setTransform(scale, 0, 0, scale, 1000 * scale * col, 1500 * scale * row)
  const thumbLeft = row % 2 === 1
  paintHand(x, TONES[(col + row) % TONES.length], thumbLeft, scale)
  const d = draw({ seed, style, level: Number(level) as 0 | 1 | 2, thumbLeft }, glyphs(name)!)
  paintMarks(x, d.marks, (mode === 'show' ? 'stain' : mode) as Ink, { show: mode === 'show', scale })
}))
writeFileSync('out/preview.png', c.toBuffer('image/png'))
