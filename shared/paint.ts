import type { Mark } from './art.ts'
import { type P, TAU, arc, bezier, offset } from './geom.ts'
import { FINGERS, JOINTS, OUTLINE, SIZE } from './hand.ts'

type Ctx = CanvasRenderingContext2D

export interface Tone {
  name: string
  skin: string
  light: string
  shade: string
  line: string
}
export const TONES: Tone[] = [
  { name: 'Almond', skin: '#edc4a0', light: '#f8dcc2', shade: '#b9764f', line: '#c98a66' },
  { name: 'Wheat', skin: '#dca67c', light: '#edc3a0', shade: '#9c5c36', line: '#b4754d' },
  { name: 'Honey', skin: '#c58a5e', light: '#dca981', shade: '#7f4524', line: '#99603b' },
  { name: 'Cinnamon', skin: '#a06a45', light: '#bd8a64', shade: '#5b3018', line: '#77482b' },
  { name: 'Cocoa', skin: '#74482f', light: '#94654a', shade: '#3a1f12', line: '#532f1c' },
]

/** How the henna looks: wet paste straight from the cone, or the colour it leaves behind. */
export const INKS = {
  paste: { colour: '#2f2413', shine: 'rgba(214,196,140,.5)', deep: 'rgba(30,14,4,.45)' },
  stain: { colour: '#7c2410', shine: '', deep: '' },
} as const
export type Ink = keyof typeof INKS

const trace = (x: Ctx, p: P[], close = false) => {
  p.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])))
  if (close) x.closePath()
}

/** The bare hand. The page behind it stays see-through. */
export function paintHand(x: Ctx, tone: Tone, thumbLeft: boolean, scale: number) {
  x.save()
  if (thumbLeft) (x.translate(SIZE.w, 0), x.scale(-1, 1))
  x.beginPath()
  trace(x, OUTLINE, true)
  x.fillStyle = tone.skin
  x.fill()
  x.clip()

  const glow = (c: P, rx: number, ry: number, turn: number, colour: string, strength: number) => {
    x.save()
    x.translate(c[0], c[1])
    x.rotate(turn)
    x.scale(1, ry / rx)
    const g = x.createRadialGradient(0, 0, 0, 0, 0, rx)
    g.addColorStop(0, colour)
    g.addColorStop(1, colour + '00')
    x.globalAlpha = strength
    x.fillStyle = g
    x.fillRect(-rx, -rx, rx * 2, rx * 2)
    x.restore()
  }
  // light on the soft parts, shade in the hollow
  glow([706, 1060], 130, 165, 0.6, tone.light, 0.85)
  glow([345, 1010], 85, 215, 0.12, tone.light, 0.75)
  glow([470, 760], 230, 60, -0.1, tone.light, 0.6)
  glow([498, 960], 120, 150, 0, tone.shade, 0.17)
  glow([500, 1420], 120, 210, 0, tone.light, 0.35)
  FINGERS.forEach((f) => {
    const cuts = [0, ...f.joints, 1]
    for (let i = 0; i < cuts.length - 1; i++) {
      const t = (cuts[i] + cuts[i + 1]) / 2
      const d = f.dir(t)
      glow(f.at(t, -0.08, 0), f.hw(t) * 0.92, (cuts[i + 1] - cuts[i]) * f.len * 0.52, Math.atan2(d[1], d[0]) + Math.PI / 2, tone.light, 0.8)
    }
  })

  // rounded edges
  const rim = (w: number, blur: number, a: number, dx = 0, dy = 0) => {
    x.save()
    x.shadowColor = tone.shade
    x.shadowBlur = blur * scale
    x.shadowOffsetX = 4000 * scale + dx * scale * (thumbLeft ? -1 : 1)
    x.shadowOffsetY = dy * scale
    x.globalAlpha = a
    x.lineWidth = w
    x.strokeStyle = tone.shade
    x.translate(thumbLeft ? 4000 : -4000, 0)
    x.beginPath()
    trace(x, OUTLINE, true)
    x.stroke()
    x.restore()
  }
  rim(16, 46, 0.75, -10, -6)
  rim(8, 16, 0.6)

  // creases
  x.lineCap = 'round'
  const crease = (p: P[], w: number, a: number) => {
    x.globalAlpha = a
    x.strokeStyle = tone.line
    x.lineWidth = w
    x.beginPath()
    trace(x, p)
    x.stroke()
  }
  FINGERS.forEach((f, i) => {
    const row = (t: number, a: number) => crease(Array.from({ length: 9 }, (_, k) => f.at(t, -0.84 + (k * 1.68) / 8, -0.16)), 2.6, a)
    f.joints.forEach((t) => (row(t - 4 / f.len, 0.6), row(t + 6 / f.len, 0.32)))
    if (i) row(0.03, 0.55)
  })
  crease(bezier([292, 872], [420, 868], [560, 800], [592, 712], 24), 3.4, 0.55)
  crease(bezier([668, 822], [560, 830], [420, 930], [318, 1034], 24), 3.4, 0.5)
  crease(bezier([664, 838], [560, 880], [520, 1010], [556, 1168], 24), 3.8, 0.6)
  crease(bezier([360, 1206], [440, 1222], [560, 1222], [650, 1204], 16), 3, 0.5)
  crease(bezier([366, 1222], [440, 1236], [560, 1236], [646, 1220], 16), 2.4, 0.3)
  x.restore()
}

export function paintMark(x: Ctx, m: Mark, grow = 0) {
  x.beginPath()
  if (m.k === 'line') {
    trace(x, m.p)
    x.lineWidth = m.w + grow
    x.stroke()
    // the blob where the cone first touched the skin
    x.beginPath()
    x.arc(m.p[0][0], m.p[0][1], m.w * 0.62 + grow / 2, 0, TAU)
    x.fill()
  } else if (m.k === 'dot') {
    x.arc(m.c[0], m.c[1], m.r + grow / 2, 0, TAU)
    x.fill()
  } else {
    for (const c of m.p) trace(x, c, true)
    x.fill()
    if (m.letter !== undefined) (x.lineWidth = 0.9 + grow), x.stroke()
  }
}

/** The pattern itself. Pass a context that is already in hand units. */
export function paintMarks(x: Ctx, marks: Mark[], ink: Ink, o: { show?: boolean; scale?: number } = {}) {
  const { colour, shine, deep } = INKS[ink]
  x.save()
  x.lineCap = x.lineJoin = 'round'
  if (ink === 'paste') {
    // paste stands proud of the skin: a soft shadow under it, a thread of light on it
    x.save()
    x.translate(1.3, 1.9)
    x.fillStyle = x.strokeStyle = deep
    for (const m of marks) paintMark(x, m, 0.8)
    x.restore()
  } else {
    x.save()
    x.globalAlpha = 0.16
    x.fillStyle = x.strokeStyle = colour
    for (const m of marks) paintMark(x, m, 3.4)
    x.restore()
  }
  if (ink === 'stain') x.globalAlpha = 0.93
  for (const m of marks) {
    x.fillStyle = x.strokeStyle = o.show && m.letter !== undefined ? '#e0115f' : colour
    paintMark(x, m, o.show && m.letter !== undefined ? 1.6 : 0)
  }
  if (ink === 'paste' && (o.scale ?? 1) > 0.42) {
    x.translate(-0.7, -0.9)
    x.strokeStyle = shine
    x.lineWidth = 0.9
    for (const m of marks) {
      if (m.k !== 'line' || m.w < 3.3) continue
      x.beginPath()
      trace(x, m.p)
      x.stroke()
    }
  }
  x.restore()
}

export { arc, offset, JOINTS }
