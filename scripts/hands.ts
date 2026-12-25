/** Bare hands to test the hand fitting with, so no photo of a real person is needed. */
import { createCanvas } from '@napi-rs/canvas'
import { mkdirSync, writeFileSync } from 'node:fs'
import { paintHand, TONES } from '../shared/paint.ts'

mkdirSync('out/hands', { recursive: true })
const cases = [
  { name: 'light-upright', tone: 0, left: false, turn: 0, size: 0.72 },
  { name: 'middle-turned', tone: 2, left: false, turn: 28, size: 0.6 },
  { name: 'dark-left', tone: 4, left: true, turn: -20, size: 0.65 },
  { name: 'sideways-left', tone: 1, left: true, turn: 90, size: 0.6 },
]
for (const c of cases) {
  const k = createCanvas(1200, 1300), x = k.getContext('2d') as unknown as CanvasRenderingContext2D
  const g = x.createLinearGradient(0, 0, 1200, 1300)
  g.addColorStop(0, '#d8d5cf')
  g.addColorStop(1, '#a9a59d')
  x.fillStyle = g
  x.fillRect(0, 0, 1200, 1300)
  x.translate(600, 660)
  x.rotate((c.turn * Math.PI) / 180)
  x.scale(c.size, c.size)
  x.translate(-500, -800)
  paintHand(x, TONES[c.tone], c.left, c.size)
  writeFileSync(`out/hands/${c.name}.png`, k.toBuffer('image/png'))
}
