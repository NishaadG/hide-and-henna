import { Art, type Mark, type Part } from './art.ts'
import { type P, Frame, TAU, arc, bezier, dist, even, inside, join, lerp, norm, offset, polar, sub, through } from './geom.ts'
import { FINGERS, OUTLINE, PALM, WRIST, type Finger } from './hand.ts'
import { Bands, Mandala, curl, dotsOut, flower, keri, leaf, petal, shading, spiral, vine } from './motifs.ts'
import { Rng, noise2 } from './random.ts'

/** The outline of one letter, centred on 0,0 with y pointing up, one unit tall. */
export interface Glyph {
  text: string
  shape: P[][]
  /** width divided by height */
  wide: number
}

export type Style = 'mandala' | 'bel' | 'jaal'
export const STYLES: Style[] = ['mandala', 'bel', 'jaal']

export interface Recipe {
  seed: string
  style: Style
  /** 0 gentle, 1 tricky, 2 fiendish */
  level: 0 | 1 | 2
  /** true for a hand whose thumb points left */
  thumbLeft: boolean
}

/** Where a letter really is. This never leaves the server in a hunt. */
export interface Spot {
  letter: number
  c: P
  r: number
}

export interface Design {
  marks: Mark[]
  spots: Spot[]
  /** places that hold a small motif: letters go in some of them */
  places: number
}

/** A gap left in the pattern for something small. */
interface Slot {
  f: Frame
  h: number
  w: number
  part: Part
}

const up = -Math.PI / 2

const EDGE = offset(OUTLINE, -5, true)
const roomy = (p: P, r: number) => [0, 1, 2, 3, 4, 5, 6, 7].every((k) => inside(EDGE, polar(p, r, (k * TAU) / 8)))

function trimmed(marks: Mark[]) {
  const t = new Art()
  t.marks = marks
  t.cut(EDGE, true)
  return t.marks
}

class Sheet {
  a = new Art()
  slots: Slot[] = []
  constructor(public r: Rng) {}
  slot(f: Frame, h: number, w = h) {
    if (this.a.part !== 'palm' || roomy(f.o, h * 0.55)) this.slots.push({ f, h, w, part: this.a.part })
  }
  /** Runs a drawing step and trims what falls outside a shape. */
  within(poly: P[], fn: () => void) {
    const from = this.a.marks.length
    fn()
    this.a.cut(poly, true, from)
  }
}

/* ------------------------------------------------------------------ fingers */

function fingerStrip(f: Finger) {
  return { len: f.len, hw: f.hw, at: (t: number, v: number) => f.at(t, v) }
}

function tip(s: Sheet, b: Bands, f: Finger, kind: number, from: number) {
  const a = s.a
  const cap = (t: number) => {
    const rise = Array.from({ length: 16 }, (_, i) => t + (1 - t) * Math.pow(i / 15, 0.6))
    a.fill([
      ...Array.from({ length: 19 }, (_, i) => f.at(t, (-1 + i / 9) * 0.93)),
      ...rise.map((q) => f.at(q, 0.93, 0)),
      ...rise.slice().reverse().map((q) => f.at(q, -0.93, 0)),
    ])
  }
  if (kind === 0) {
    cap(from + b.u(15))
    b.scallops(from + b.u(14), -b.u(12), 17, { solid: true })
    b.dots(from - b.u(5), 13, 3)
  } else if (kind === 1) {
    cap(from + b.u(20))
    b.line(from + b.u(13), 3.4)
    b.arches(from + b.u(12), -b.u(22), 21, 'inner')
  } else {
    cap(from + b.u(26))
    b.zigzag(from + b.u(20), from + b.u(5), 15)
    b.line(from + b.u(2), 3.6)
    b.line(from + b.u(23), 3)
  }
}

/** Fills a stretch of finger with one of several bands and returns where it ended. */
type Band = [height: number, draw: (b: Bands, t: number, s: Sheet, f: Finger) => void]
const BANDS: Record<string, Band> = {
  dots: [9, (b, t) => b.dots(t + b.u(4.5), 11, 3)],
  net: [27, (b, t) => (b.line(t, 3.6), b.net(t + b.u(1), t + b.u(26), 13), b.line(t + b.u(27), 3.6))],
  arches: [27, (b, t) => (b.line(t, 3.8), b.arches(t + b.u(1), b.u(25), 23))],
  zigzag: [19, (b, t) => (b.line(t, 3.6), b.zigzag(t + b.u(2), t + b.u(17), 17), b.line(t + b.u(19), 3.6))],
  leaves: [21, (b, t) => (b.line(t, 3.6), b.leaves(t + b.u(3), b.u(16), 16), b.line(t + b.u(21), 3.6))],
  scallops: [15, (b, t) => (b.line(t, 3.8), b.scallops(t, b.u(13), 18))],
  waves: [20, (b, t) => (b.waves(t, b.u(15), 23), b.line(t + b.u(20), 3.2))],
  solid: [8, (b, t) => b.solid(t, t + b.u(7))],
}

/** A cell across the finger that can hold a letter. */
function cell(s: Sheet, b: Bands, f: Finger, t: number, h: number) {
  const w = f.hw(t + b.u(h / 2)) * 2 * 0.93
  b.line(t, 3.8)
  b.line(t + b.u(h), 3.8)
  const mid = b.frame(t + b.u(h / 2), 0)
  s.slot(mid, h - 11, w * 0.62)
  for (const v of [-1, 1]) {
    s.a.dot(b.frame(t + b.u(h * 0.22), v * 0.82).o, 2.8)
    s.a.dot(b.frame(t + b.u(h * 0.5), v * 0.86).o, 3.6)
    s.a.dot(b.frame(t + b.u(h * 0.78), v * 0.82).o, 2.8)
  }
}

function spine(s: Sheet, b: Bands, f: Finger, t0: number, t1: number, style: 'solid' | 'vein' | 'half') {
  const n = Math.max(2, Math.round(((t1 - t0) * f.len) / 19))
  s.a.line(Array.from({ length: 13 }, (_, i) => f.at(t0 + ((t1 - t0) * i) / 12, 0, 0)), 3.6)
  for (let i = 0; i < n; i++) {
    const t = t0 + ((t1 - t0) * (i + 0.1)) / n
    const d = f.dir(t)
    const ang = Math.atan2(d[1], d[0])
    const half = f.hw(t)
    for (const v of [-1, 1]) leaf(s.a, new Frame(f.at(t, 0, 0), ang + v * 0.95), half * 0.92, 7.2, style, 3)
  }
}

function dressFinger(s: Sheet, i: number, plan: { tip: number; bands: string[]; spine: boolean; cells: number }) {
  const f = FINGERS[i]
  const a = s.a
  a.part = `f${i}` as Part
  const b = new Bands(a, fingerStrip(f))
  const tipAt = 1 - (f.half * 2.05) / f.len
  tip(s, b, f, plan.tip, tipAt)
  let t = i === 0 ? 0.2 : 0.02
  const end = tipAt - b.u(plan.tip === 1 ? 14 : 10)
  // a fan at the root of the finger, pointing back at the palm
  b.arches(t + b.u(2), -b.u(26), 27, 'shade')
  b.line(t + b.u(3), 4.2)
  t += b.u(8)
  const need = plan.cells * 51
  let room = (end - t) * f.len - need
  const chosen: string[] = []
  for (const name of plan.bands) {
    const h = BANDS[name][0] + 6
    if (room - h < (plan.spine ? 44 : 0)) continue
    chosen.push(name)
    room -= h
  }
  const spineLen = plan.spine ? room : 0
  const extra = plan.spine ? 0 : room / (chosen.length + plan.cells + 1)
  const order: ('cell' | 'spine' | string)[] = []
  chosen.forEach((c, k) => {
    order.push(c)
    if (k < plan.cells) order.push('cell')
  })
  for (let k = chosen.length; k < plan.cells; k++) order.push('cell')
  if (plan.spine) order.splice(Math.min(order.length, 2), 0, 'spine')
  for (const what of order) {
    t += b.u(extra)
    if (what === 'cell') {
      cell(s, b, f, t, 45)
      t += b.u(51)
    } else if (what === 'spine') {
      if (spineLen > 34) spine(s, b, f, t, t + b.u(spineLen - 12), 'solid')
      t += b.u(spineLen)
    } else {
      BANDS[what][1](b, t, s, f)
      t += b.u(BANDS[what][0] + 6)
    }
  }
}

/* -------------------------------------------------------------------- wrist */

function cuff(s: Sheet, grand: boolean) {
  const a = s.a
  a.part = 'palm'
  const strip = { len: WRIST.len, hw: WRIST.hw, at: (t: number, v: number) => WRIST.at(t, v) }
  const b = new Bands(a, strip, 0.965)
  const u = (n: number) => b.u(n)
  // crown of arches that points up at the palm
  let t = u(34)
  b.arches(t, -u(36), 40, 'shade')
  b.cells(t, t - u(36), 40, (f) => dotsOut(a, f, 42, 2, 3.8, 9))
  b.line(t, 4.6)
  b.line(t + u(7), 3.4)
  t += u(13)
  b.dots(t, 12, 3.4)
  t += u(6)
  if (s.r.chance(0.5)) (b.line(t, 3.6), b.net(t + u(1), t + u(27), 14), b.line(t + u(28), 3.6), (t += u(34)))
  else (b.line(t, 3.6), b.leaves(t + u(3), u(20), 19), b.line(t + u(26), 3.6), (t += u(32)))
  // a row of medallions, each with something small inside
  const h = 54
  b.line(t, 4.4)
  b.cells(t + u(h / 2), t + u(h), 60, (f, half) => {
    const g = new Frame(f.o, up + (f.a - Math.PI / 2))
    const ring = arc(f.o, 25, 0, TAU)
    a.loop(ring.slice(0, -1), 3.8)
    s.slot(g, 34, 34)
    for (const v of [-1, 1]) for (const y of [-1, 1]) a.dot(g.at(v * half * 0.9, y * 17), 3.1)
    for (const v of [-1, 1]) a.dot(g.at(v * half * 0.98, 0), 3.8)
  })
  t += u(h)
  b.line(t, 4.4)
  b.scallops(t, u(16), 21)
  t += u(22)
  if (grand) {
    b.line(t, 3.4)
    b.zigzag(t + u(2), t + u(20), 20)
    b.line(t + u(22), 3.8)
    t += u(28)
    b.arches(t, u(38), 40, 'shade')
    b.line(t, 4.4)
    b.cells(t, t + u(38), 40, (f) => dotsOut(a, f, 44, 3, 4, 10))
  } else {
    b.cells(t - u(4), t + u(20), 42, (f) => dotsOut(a, f, 4, 3, 4.4, 11))
  }
}

/* ------------------------------------------------------------------ centres */

function wheel(s: Sheet, c: P, R: number, turn: number) {
  const { a, r } = s
  a.part = 'palm'
  const m = new Mandala(a, c, turn)
  const k = R / 178
  const n = r.pick([8, 8, 10])
  a.clear(arc(c, R * 0.93, 0, TAU))
  a.dot(c, 6.5 * k)
  m.dots(14 * k, 8, 2.8 * k)
  m.circle(21 * k, 3.6)
  m.petals(n, 22 * k, 50 * k, 'round', { fill: 'shade', w: 3.8 })
  m.circle(54 * k, 4)
  if (r.chance(0.5)) m.scallops(n * 2, 55 * k, 15 * k, { dot: true })
  else m.petals(n * 3, 55 * k, 71 * k, 'point', { fill: 'solid', tight: 0.8 })
  m.circle(75 * k, 3.4)
  m.circle(81 * k, 3.4)
  const band = r.int(0, 2)
  if (band === 0) m.net(82 * k, 97 * k, 30)
  if (band === 1) m.petals(30, 82 * k, 97 * k, 'point', { fill: 'solid', tight: 0.78 })
  if (band === 2) m.dots(89.5 * k, 34, 3.4 * k)
  m.circle(98 * k, 4)
  // the big petals: this is where most of the small motifs sit
  const r0 = 99 * k, r1 = 163 * k
  m.petals(n, r0, r1, 'ogee', { fill: 'none', w: 4.6, tight: 0.99 })
  m.each(n, r0, (f) => {
    const half = ((r0 + r1) / 2) * (Math.PI / n)
    a.line(f.map(petal('ogee', (r1 - r0) * 0.86, half * 0.85)), 2.8)
    s.slot(f.sub(0, (r1 - r0) * 0.41), (r1 - r0) * (n === 10 ? 0.56 : 0.6), half * 1.3)
  })
  m.each(n, r1 - 19 * k, (f) => {
    leaf(a, f, 32 * k, 7.5 * k, 'solid')
    leaf(a, f.sub(0, 4, 0.55), 22 * k, 5 * k, 'solid')
    leaf(a, f.sub(0, 4, -0.55), 22 * k, 5 * k, 'solid')
  }, 0.5)
  m.each(n, r1, (f) => dotsOut(a, f, 8, 3, 4.4 * k, 10))
}

/** Sprays that carry the pattern from the centre to the roots of the fingers. */
function sprays(s: Sheet, c: P, R: number) {
  const a = s.a
  a.part = 'palm'
  const roots = [FINGERS[4], FINGERS[3], FINGERS[2], FINGERS[1]].map((f) => f.at(0, 0, 0))
  const gaps = [lerp(roots[0], roots[1], 0.5), lerp(roots[1], roots[2], 0.5), lerp(roots[2], roots[3], 0.5)]
  gaps.forEach((g) => {
    const d = norm(sub(g, c))
    const ang = Math.atan2(d[1], d[0])
    const len = dist(c, g) - R - 16
    if (len < 26) return
    const f = new Frame(polar(c, R + 14, ang), ang)
    leaf(a, f, Math.min(48, len), 11, 'half', 3.6)
    for (const v of [-1, 1]) curl(a, new Frame(f.at(v * 2, 2), ang + v * 0.62, 1, v), Math.min(30, len * 0.7), 3.4)
  })
}

/* ------------------------------------------------------------------- styles */

function mandala(s: Sheet) {
  const c: P = [486, 940]
  const R = 192
  const { a, r } = s
  cuff(s, true)
  a.part = 'palm'
  sprays(s, c, R)
  // a keri on the mound of the thumb, its tip leading into the thumb
  const k = new Frame([662, 1106], up + 0.62)
  keri(a, k, 37, { rows: 2 })
  s.slot(new Frame(k.at(0, 0), up + 0.3), 36, 36)
  const spray = (p: P, ang: number, k: number) => {
    const f = new Frame(p, ang)
    leaf(a, f, 38 * k, 9 * k, 'half')
    for (const v of [-1, 1]) (leaf(a, f.sub(v * 3, -2, v * 0.7), 28 * k, 7.5 * k, 'solid'), leaf(a, f.sub(v * 4, -5, v * 1.35), 20 * k, 6 * k, 'solid'))
    dotsOut(a, f, 46 * k, 3, 4, 10)
  }
  spray([388, 1142], up - 2.25, 0.9)
  spray([704, 968], up + 0.72, 0.85)
  wheel(s, c, R, up)
  const bands = r.shuffle(['net', 'arches', 'leaves', 'zigzag', 'waves', 'scallops', 'dots'])
  const tipKind = r.int(0, 2)
  for (let i = 0; i < 5; i++) {
    const odd = i === 1 || i === 3
    dressFinger(s, i, { tip: tipKind, cells: i === 0 || i === 4 ? 1 : 2, spine: odd, bands: odd ? bands.slice(0, 2) : bands.slice(1, 6) })
  }
}

function bel(s: Sheet) {
  const { a, r } = s
  a.part = 'palm'
  // one flowing line from the wrist, across the palm, to the first finger
  const path = through([[398, 1492], [430, 1400], [500, 1290], [512, 1190], [452, 1080], [428, 985], [488, 890], [580, 826], [634, 742], [650, 660]], false, 14)
  vine(a, path, { gap: 27, len: 36, half: 9.5, style: 'solid', curls: true, w: 4.6 })
  const side = (p: P, ang: number, len: number, flip: number, big = 1) => {
    const f = new Frame(p, ang, 1, flip)
    const end = f.at(len * 0.25, len)
    const line = bezier(p, f.at(-len * 0.3, len * 0.35), f.at(len * 0.1, len * 0.7), end, 16)
    vine(a, line, { gap: 24, len: 27 * big, half: 8, style: 'solid', w: 3.8 })
    curl(a, new Frame(end, ang - flip * 0.2, 1, flip), 34, 3.8)
  }
  side([436, 1040], Math.PI + 0.5, 92, -1)
  side([540, 850], up - 0.75, 96, 1)
  side([470, 1130], 0.05 - 0.25, 128, 1)
  side([440, 1400], 0.35, 130, 1)
  side([500, 1230], up - 0.95, 92, -1)
  side([612, 840], 0.72, 100, 1)
  const big = (c: P, R: number, n: number, places: number, turn: number) => {
    // big leaves around a flower, each with room for something small
    for (let i = 0; i < places; i++) {
      const ang = turn + (i * TAU) / places
      const f = new Frame(polar(c, R * 0.86, ang), ang)
      const shape = f.map(petal('ogee', 74, 31))
      a.clear(shape)
      a.loop(shape, 4.6)
      a.loop(f.map(petal('ogee', 65, 26)), 2.7)
      s.slot(f.sub(0, 33), 36, 34)
      dotsOut(a, f, 82, 3, 4.6, 11)
    }
    for (let i = 0; i < places; i++) {
      const ang = turn + ((i + 0.5) * TAU) / places
      const f = new Frame(polar(c, R * 0.9, ang), ang)
      if (places < 6) (leaf(a, f, 46, 11, 'vein'), leaf(a, f.sub(2, 2, 0.55), 32, 8, 'solid'), leaf(a, f.sub(-2, 2, -0.55), 32, 8, 'solid'))
      else leaf(a, f, 34, 8, 'solid')
    }
    flower(a, new Frame(c, up), R, n, r)
  }
  big([456, 1000], 66, 5, 6, up + 0.26)
  big([588, 792], 42, 5, 3, up - 0.1)
  big([486, 1336], 50, 5, 5, up + 0.1)
  // first finger carries the vine to the tip, the others stay light
  const index = FINGERS[1]
  a.part = 'f1'
  const climb = Array.from({ length: 24 }, (_, i) => index.at(0.02 + (i / 23) * 0.68, Math.sin(i * 0.62) * 0.3, 0))
  vine(a, climb, { gap: 23, len: 26, half: 8, style: 'solid', w: 4 })
  for (const i of [0, 1, 2, 3, 4]) {
    const f = FINGERS[i]
    a.part = `f${i}` as Part
    const b = new Bands(a, fingerStrip(f))
    const at = 1 - (f.half * 2.05) / f.len
    tip(s, b, f, 0, at)
    if (i === 1) continue
    const t = at - b.u(70)
    cell(s, b, f, t, 45)
    b.scallops(t, -b.u(13), 18)
    b.dots(t + b.u(53), 13, 3)
    const g = b.frame(t - b.u(14), 0, -1)
    leaf(a, g, 34, 9, 'half')
    for (const v of [-1, 1]) leaf(a, g.sub(v * 5, 0, v * 0.62), 25, 7, 'solid')
    dotsOut(a, g, 42, 4, 4.6, 12)
  }
}

function jaal(s: Sheet) {
  const { a, r } = s
  cuff(s, true)
  a.part = 'palm'
  const c: P = [487, 946]
  const step = 68
  const cells: P[] = []
  const knots: P[] = []
  s.within(PALM, () => {
    // a net of curved cells
    for (let i = -9; i <= 9; i++) {
      for (const d of [1, -1]) {
        const pts: P[] = []
        for (let q = -9; q <= 9; q += 0.125) {
          const bend = Math.sin(q * TAU) * 0.055 * d
          const x = (i + bend + q * d) * (step / 2) * (d === 1 ? 1 : 1)
          const y = (q - (i + bend) * d) * (step / 2)
          pts.push([c[0] + x, c[1] + y * 1.12])
        }
        a.line(pts, 3.8)
      }
    }
  })
  for (let i = -8; i <= 8; i++)
    for (let j = -10; j <= 10; j++) {
      const p: P = [c[0] + ((i * step) / 2), c[1] + ((j * step) / 2) * 1.12]
      if (!inside(PALM, p)) continue
      ;((i + j) % 2 ? cells : knots).push(p)
    }
  // where the lines cross: a dot; in the middle of each cell: something small
  const room = (p: P) => [0, 1, 2, 3, 4, 5, 6, 7].every((k) => inside(PALM, polar(p, 25, (k * TAU) / 8)))
  const rim = PALM
  a.loop(rim, 5)
  const inner = even([...PALM, PALM[0]], 21)
  for (let i = 0; i < inner.length - 1; i++) {
    const p = inner[i], q = inner[i + 1]
    const d = norm(sub(q, p)), out: P = [d[1], -d[0]]
    const h = 15
    a.line(bezier(p, [p[0] + out[0] * h, p[1] + out[1] * h], [q[0] + out[0] * h, q[1] + out[1] * h], q, 7), 3.4)
    a.dot([(p[0] + q[0]) / 2 + out[0] * 5, (p[1] + q[1]) / 2 + out[1] * 5], 2.8)
  }
  for (const p of cells) if (room(p)) s.slot(new Frame(p, up), 36, 36)
  for (const p of knots) {
    if (![0, 1, 2, 3].every((k) => inside(PALM, polar(p, 11, (k * TAU) / 4)))) continue
    for (let k = 0; k < 4; k++) a.fill(new Frame(p, up + (k * TAU) / 4).map(petal('round', 10.5, 3.8)))
  }
  const bands = r.shuffle(['net', 'arches', 'leaves', 'zigzag', 'waves', 'scallops', 'dots'])
  const tipKind = r.int(0, 2)
  for (let i = 0; i < 5; i++) dressFinger(s, i, { tip: tipKind, cells: i === 0 || i === 4 ? 1 : 2, spine: i === 2 || i === 0, bands: i % 2 ? bands.slice(0, 5) : bands.slice(2, 5) })
}

/* ------------------------------------------------------------- small motifs */

/** Small fillings made with the same strokes as a letter. `like` lists the letters each could be mistaken for. */
const SMALL: { like: string; draw: (a: Art, f: Frame) => void }[] = [
  { like: 'SZ25', draw: (a, f) => (a.line(f.map(join(bezier([0.34, 0.36], [0.2, 0.6], [-0.42, 0.52], [-0.24, 0.14], 9), bezier([-0.24, 0.14], [-0.1, -0.12], [0.44, -0.08], [0.26, -0.42], 9), bezier([0.26, -0.42], [0.1, -0.62], [-0.3, -0.5], [-0.34, -0.3], 6))), 4), a.dot(f.at(0.34, 0.33), 4.4), a.dot(f.at(-0.34, -0.28), 4.4)) },
  { like: 'COGQ069e@', draw: (a, f) => (a.line(spiral(f, 0.42, 1.9, 0.1), 3.9), a.dot(f.at(0.42, 0.42), 3), a.dot(f.at(-0.44, -0.4), 3)) },
  { like: 'TYIl', draw: (a, f) => { a.line(f.map([[0, -0.5], [0, 0.2]]), 3.8); leaf(a, f.sub(0, 0.12), 0.42, 0.13, 'solid'); for (const v of [-1, 1]) { leaf(a, f.sub(0, -0.12, v * 0.8), 0.46, 0.12, 'solid'); leaf(a, f.sub(0, -0.36, v * 1.0), 0.4, 0.1, 'solid') } } },
  { like: '', draw: (a, f) => { for (let i = 0; i < 5; i++) { const g = f.sub(0, 0, (i * TAU) / 5); a.loop(g.map(petal('round', 0.48, 0.21)), 3.4); a.line(g.map([[0, 0.16], [0, 0.3]]), 2.6) } a.dot(f.o, 4.2) } },
  { like: 'VW', draw: (a, f) => { for (const v of [-1, 0, 1]) a.loop(f.sub(0, -0.44, v * 0.52).map(petal('point', v ? 0.72 : 0.94, 0.15)), 3.5); a.dot(f.at(0, -0.5), 4) } },
  { like: 'J9', draw: (a, f) => { curl(a, f.sub(0.05, -0.5, 0, 0.86), 0.92, 3.9); leaf(a, f.sub(-0.02, -0.3, -0.75), 0.5, 0.12, 'solid'); a.dot(f.at(-0.34, 0.34), 3.2) } },
  { like: '', draw: (a, f) => { const k = f.sub(-0.08, -0.16, 0, 0.32); keriTiny(a, k) } },
  { like: 'X+', draw: (a, f) => { for (let i = 0; i < 4; i++) { leaf(a, f.sub(0, 0, (i * TAU) / 4), 0.5, 0.14, 'solid'); a.dot(f.sub(0, 0, ((i + 0.5) * TAU) / 4).at(0, 0.34), 3.2) } } },
  { like: 'mMwW3', draw: (a, f) => { for (const y of [-0.3, 0.02, 0.34]) a.line(f.map([...bezier([-0.44, y - 0.1], [-0.3, y + 0.24], [-0.1, y + 0.24], [0, y - 0.06], 6), ...bezier([0, y - 0.06], [0.1, y + 0.24], [0.3, y + 0.24], [0.44, y - 0.1], 6).slice(1)]), 3.4); a.dot(f.at(0, -0.48), 3.2) } },
  { like: 'U', draw: (a, f) => { for (const v of [-1, 1]) curl(a, f.sub(0, -0.46, v * 0.12, 1, v), 0.66, 3.7); a.dot(f.at(0, 0.42), 3.4); a.dot(f.at(0, 0.22), 2.6) } },
]

function keriTiny(a: Art, f: Frame) {
  const line = join(bezier([0.78, 1.92], [-0.05, 2.12], [-1.02, 1.05], [-1, 0], 9), bezier([-1, 0], [-1, -0.56], [-0.55, -1], [0, -1], 6), bezier([0, -1], [0.55, -1], [1, -0.56], [1, 0], 6), bezier([1, 0], [1, 0.72], [0.22, 0.86], [0.28, 1.34], 6), bezier([0.28, 1.34], [0.32, 1.66], [0.52, 1.84], [0.78, 1.92], 4))
  a.loop(f.map(line), 3.6)
  a.fill(arc(f.at(0, 0), 0.42 * f.s, 0, TAU))
  a.dot(f.at(-0.2, 1.0), 2.8)
}

/** Dots and tiny leaves that sit in the corners of every filled place, letter or not. */
function corners(a: Art, slot: Slot, r: Rng, level: number) {
  const x = slot.w * 0.5, y = slot.h * 0.5
  const spots = r.shuffle<P>([[-x, y * 0.86], [x, y * 0.86], [-x, -y * 0.86], [x, -y * 0.86]]).slice(0, 1 + level)
  for (const p of spots) {
    if (r.chance(0.5)) a.dot(slot.f.at(p[0] * 0.98, p[1]), 2.9)
    else leaf(a, new Frame(slot.f.at(p[0] * 0.78, p[1] * 0.78), slot.f.a - Math.atan2(p[0], p[1]) * -1), 11, 3.4, 'solid')
  }
}

const plain = (g: Glyph) => /[\p{Script=Latin}\p{N}]/u.test(g.text)
const roomOf = (slot: Slot) => Math.min(slot.h, slot.w * 0.9)

function spread(slots: Slot[], letters: Glyph[], r: Rng): number[] {
  const n = letters.length
  const need = letters.some((g) => !plain(g)) ? 2.4 : 0
  // far apart from each other, and not all on the palm
  const order = r.shuffle(slots.map((_, i) => i))
  const chosen: number[] = []
  while (chosen.length < n && chosen.length < slots.length) {
    let best = -1, score = -1
    for (const i of order) {
      if (chosen.includes(i)) continue
      const near = Math.min(1e6, ...chosen.map((k) => dist(slots[i].f.o, slots[k].f.o)))
      const same = chosen.filter((k) => slots[k].part === slots[i].part).length
      const v = (chosen.length ? Math.min(near, 260) : 1) * r.range(0.72, 1) * Math.pow(roomOf(slots[i]) / 40, need) / (1 + same * (slots[i].part === 'palm' ? 0.22 : 0.7))
      if (v > score) (score = v), (best = i)
    }
    chosen.push(best)
  }
  if (!need) return r.shuffle(chosen)
  // the busiest letters get the biggest places
  const busy = (g: Glyph) => g.shape.reduce((sum, c) => sum + c.length, 0)
  const order2 = letters.map((_, i) => i).sort((x, y) => busy(letters[y]) - busy(letters[x]))
  const bySize = chosen.slice().sort((x, y) => roomOf(slots[y]) - roomOf(slots[x]))
  const out: number[] = []
  order2.forEach((letter, k) => (out[letter] = bySize[k]))
  return out
}

/** Thickens a letter until its strokes are as heavy as the lines around it, so its weight does not give it away. */
function inked(shape: P[][], plain: boolean): P[][] {
  let area = 0, edge = 0
  for (const c of shape)
    for (let i = 0; i < c.length; i++) {
      const p = c[i], q = c[(i + 1) % c.length]
      area += (p[0] * q[1] - q[0] * p[1]) / 2
      edge += dist(p, q)
    }
  const stem = (2 * Math.abs(area)) / (edge || 1)
  // letters with a lot going on inside would close up, so they get less
  const want = plain ? 4 : Math.min(3.3, stem * 1.28)
  const more = Math.max(0, Math.min(1.15, (want - stem) / 2))
  return shape.map((c) => offset(c, area > 0 ? more : -more, true))
}

/* ------------------------------------------------------------------- engine */

export function draw(recipe: Recipe, letters: Glyph[]): Design {
  const r = new Rng(`${recipe.seed}/${recipe.style}`)
  const s = new Sheet(r)
  ;({ mandala, bel, jaal })[recipe.style](s)
  const a = s.a

  const at = spread(s.slots, letters, r)
  const spots: Spot[] = []
  const used = letters.map((l) => l.text.toUpperCase()).join('') + letters.map((l) => l.text).join('')
  const fair = SMALL.filter((m) => ![...m.like].some((ch) => used.includes(ch)))
  const size = [1, 0.88, 0.76]
  const lean = [0.12, 0.35, 0.75][recipe.level]
  let last = -1
  s.slots.forEach((slot, i) => {
    a.part = slot.part
    const k = at.indexOf(i)
    if (k < 0) {
      let m = r.int(0, fair.length - 1)
      if (m === last) m = (m + 1) % fair.length
      last = m
      fair[m].draw(a, slot.f.sub(0, 0, r.range(-0.12, 0.12), Math.min(slot.h, slot.w) * 0.96, r.chance(0.5) ? 1 : -1))
      corners(a, slot, r, recipe.level)
      return
    }
    const g = letters[k]
    const h = Math.min(slot.h, slot.w / g.wide) * (plain(g) ? size[recipe.level] : 1.06 - recipe.level * 0.06)
    const f = slot.f.sub(0, 0, r.range(-lean, lean), h, recipe.thumbLeft ? -1 : 1)
    a.letter = k
    a.fill(...inked(g.shape.map((c) => f.map(c)), plain(g)))
    a.letter = undefined
    spots.push({ letter: k, c: slot.f.o, r: Math.max(slot.h, slot.w) * 0.62 })
    corners(a, slot, r, recipe.level)
  })

  // nothing is drawn past the edge of the hand
  s.a.marks = [...s.a.marks.filter((m) => m.part !== 'palm'), ...trimmed(s.a.marks.filter((m) => m.part === 'palm'))]

  // the hand is not a machine: lines waver a little, and no two are equally thick
  const nx = noise2(r.int(1, 1e6)), ny = noise2(r.int(1, 1e6))
  const waver = (p: P): P => [p[0] + nx(p[0] / 26, p[1] / 26) * 1.5, p[1] + ny(p[0] / 26, p[1] / 26) * 1.5]
  const mirror = (p: P): P => (recipe.thumbLeft ? [1000 - p[0], p[1]] : p)
  const move = (p: P) => mirror(waver(p))
  const marks: Mark[] = a.marks.map((m) =>
    m.k === 'line' ? { ...m, p: m.p.map(move), w: m.w * r.range(0.9, 1.12) } : m.k === 'dot' ? { ...m, c: move(m.c), r: m.r * r.range(0.86, 1.16) } : { ...m, p: m.p.map((c) => c.map(move)) },
  )
  spots.sort((x, y) => x.letter - y.letter)
  for (const spot of spots) spot.c = move(spot.c)
  return { marks, spots, places: s.slots.length }
}

export { shading }
