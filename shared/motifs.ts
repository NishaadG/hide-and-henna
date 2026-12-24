import { type Art } from './art.ts'
import { type P, Frame, TAU, arc, bezier, even, join, lerp, offset, polar, scaleAbout, sub, norm, dist } from './geom.ts'
import { type Rng } from './random.ts'

/** Closed shapes, base at 0,0 and pointing up. */
export function petal(kind: 'round' | 'point' | 'ogee', len: number, half: number): P[] {
  const right = (pts: P[]): P[] => pts.map(([x, y]) => [-x, y] as P).reverse()
  let left: P[]
  if (kind === 'round') left = bezier([0, 0], [-half * 1.2, len * 0.22], [-half * 1.42, len], [0, len], 14)
  else if (kind === 'point') left = bezier([0, 0], [-half * 1.5, len * 0.3], [-half * 1.05, len * 0.72], [0, len], 14)
  else
    left = join(
      bezier([-half * 0.66, 0], [-half * 1.16, len * 0.3], [-half * 1.12, len * 0.68], [-half * 0.36, len * 0.83], 10),
      bezier([-half * 0.36, len * 0.83], [-half * 0.16, len * 0.87], [-half * 0.05, len * 0.93], [0, len], 5),
    )
  return join(left, right(left))
}

export function paisley(): P[] {
  return join(
    bezier([0.78, 1.92], [-0.05, 2.12], [-1.02, 1.05], [-1, 0], 16),
    bezier([-1, 0], [-1, -0.56], [-0.55, -1], [0, -1], 9),
    bezier([0, -1], [0.55, -1], [1, -0.56], [1, 0], 9),
    bezier([1, 0], [1, 0.72], [0.22, 0.86], [0.28, 1.34], 10),
    bezier([0.28, 1.34], [0.32, 1.66], [0.52, 1.84], [0.78, 1.92], 7),
  )
}

export function spiral(f: Frame, r: number, turns: number, from = 0.12): P[] {
  const n = Math.ceil(turns * 22)
  return f.map(
    Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n
      return polar([0, 0], r * (from + (1 - from) * Math.pow(t, 0.85)), t * turns * TAU)
    }),
  )
}

/** Short shading strokes that fan up from the base of a petal, the most common filling in mehndi. */
export function shading(a: Art, f: Frame, len: number, half: number, n: number, w = 2.8) {
  for (let i = 0; i < n; i++) {
    const v = n === 1 ? 0 : (i / (n - 1)) * 2 - 1
    const l = len * (1 - 0.42 * v * v)
    a.line(f.map(bezier([v * half * 0.35, 0], [v * half * 0.7, l * 0.4], [v * half * 0.85, l * 0.7], [v * half * 0.72, l], 6)), w)
  }
}

export function leaf(a: Art, f: Frame, len: number, half: number, style: 'vein' | 'half' | 'solid' | 'line' = 'vein', w = 3.4) {
  const shape = f.map(petal('point', len, half))
  if (style === 'solid') {
    a.fill(shape)
    return
  }
  a.loop(shape, w)
  const n = shape.length
  if (style === 'line') a.line(f.map([[0, len * 0.12], [0, len * 0.72]]), w * 0.75)
  if (style === 'half') a.fill([...shape.slice(0, Math.floor(n / 2) + 1), f.at(half * 0.12, len * 0.5)])
  if (style === 'vein') {
    a.line(f.map([[0, 0], [0, len * 0.84]]), w * 0.75)
    const k = Math.max(2, Math.round(len / 13))
    for (let i = 1; i <= k; i++) {
      const y = (len * i) / (k + 1.6)
      const reach = half * 0.86 * Math.sin(Math.PI * Math.min(0.97, y / len + 0.16))
      for (const s of [-1, 1]) a.line(f.map([[0, y], [s * reach * 0.9, y + len * 0.13]]), w * 0.62)
    }
  }
}

export function flower(a: Art, f: Frame, r: number, n: number, rng: Rng) {
  const turn = rng.range(0, TAU)
  const c = f.o, s = f.s
  a.clear(arc(c, r * s * 1.03, 0, TAU))
  const ring = (r0: number, r1: number, count: number, spin: number, fill: number, w: number) => {
    for (let i = 0; i < count; i++) {
      const ang = spin + (i * TAU) / count
      const g = new Frame(polar(c, r0 * s, ang), ang, s)
      const half = ((r0 * 0.45 + r1 * 0.55) * Math.PI) / count
      const shape = petal('round', r1 - r0, half * 0.98)
      a.loop(g.map(shape), w)
      shading(a, g.sub(0, (r1 - r0) * 0.06), (r1 - r0) * 0.55, half * 0.9, fill, 2.6)
    }
  }
  ring(r * 0.56, r, n + 3, turn, r > 60 ? 5 : 3, 4.4)
  ring(r * 0.26, r * 0.6, n, turn + 0.3, 3, 3.8)
  a.loop(arc(c, r * s * 0.26, 0, TAU), 3.6)
  a.line(spiral(new Frame(c, turn, s), r * 0.17, 1.6), 3.4)
}

/** A curl that ends in a round blob, as when the cone is pressed before lifting. */
export function curl(a: Art, f: Frame, size: number, w = 3.8, turns = 1.15) {
  const line: P[] = []
  const n = 26
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const r = size * (0.5 - 0.36 * t)
    const ang = -Math.PI / 2 - Math.PI / 2 + t * turns * TAU
    line.push([size * 0.5 + Math.cos(ang) * r, size * 0.55 + Math.sin(ang) * r])
  }
  const root = line[0]
  a.line(f.map(join(bezier([0, 0], [root[0] - 0, size * 0.1], [root[0], root[1] - size * 0.25], root, 6), line)), w)
  a.dot(f.at(...line[line.length - 1]), w * 1.05 * Math.min(1, f.s + 0.3))
}

export function dotsOut(a: Art, f: Frame, start: number, n = 3, r = 4.2, gap = 11) {
  let y = start
  for (let i = 0; i < n; i++) {
    a.dot(f.at(0, y), r)
    y += gap * (r / 4.2) + 0.5
    r *= 0.76
  }
}

/** Anything drawn all the way round a centre. */
export class Mandala {
  constructor(private a: Art, public c: P, private spin: number) {}
  circle(r: number, w = 3.8) {
    this.a.loop(arc(this.c, r, 0, TAU).slice(0, -1), w)
  }
  dots(r: number, n: number, size = 3.6, shift = 0) {
    for (let i = 0; i < n; i++) this.a.dot(polar(this.c, r, this.spin + ((i + shift) * TAU) / n), size)
  }
  each(n: number, r: number, fn: (f: Frame, i: number) => void, shift = 0) {
    for (let i = 0; i < n; i++) {
      const ang = this.spin + ((i + shift) * TAU) / n
      fn(new Frame(polar(this.c, r, ang), ang), i)
    }
  }
  petals(n: number, r0: number, r1: number, kind: 'round' | 'point' | 'ogee', o: { shift?: number; fill?: 'shade' | 'inner' | 'solid' | 'none'; w?: number; tight?: number } = {}) {
    const { shift = 0, fill = 'shade', w = 4, tight = 0.97 } = o
    this.each(n, r0, (f) => {
      const len = r1 - r0
      const half = (((r0 * 0.5 + r1 * 0.5) * Math.PI) / n) * tight
      const shape = petal(kind, len, half)
      if (fill === 'solid') this.a.fill(f.map(shape))
      else this.a.loop(f.map(shape), w)
      if (fill === 'shade') shading(this.a, f.sub(0, len * 0.05), len * 0.6, half, half > 12 ? 5 : 3)
      if (fill === 'inner') this.a.fill(f.map(scaleAbout(shape, [0, len * 0.36], 0.52)))
    }, shift)
  }
  scallops(n: number, r: number, h: number, o: { shift?: number; w?: number; dot?: boolean; twice?: boolean } = {}) {
    const { shift = 0, w = 3.8, dot = true, twice = false } = o
    for (let i = 0; i < n; i++) {
      const a0 = this.spin + ((i + shift) * TAU) / n, a1 = a0 + TAU / n, am = (a0 + a1) / 2
      const hump = (k: number) => {
        const p0 = polar(this.c, r, a0 + (1 - k) * 0.25 * (a1 - a0)), p1 = polar(this.c, r, a1 - (1 - k) * 0.25 * (a1 - a0))
        const top = r + h * 1.32 * k
        const q0 = polar(this.c, top, a0 + (a1 - a0) * 0.12), q1 = polar(this.c, top, a1 - (a1 - a0) * 0.12)
        return bezier(p0, q0, q1, p1, 9)
      }
      this.a.line(hump(1), w)
      if (twice) this.a.line(hump(0.6), w * 0.75)
      if (dot) this.a.dot(polar(this.c, r + h * (twice ? 0.26 : 0.42), am), w * (twice ? 0.7 : 0.95))
    }
  }
  net(r0: number, r1: number, n: number, w = 2.8) {
    const mid = TAU / n
    for (let i = 0; i < n; i++) {
      const a0 = this.spin + (i * TAU) / n
      this.a.line([polar(this.c, r0, a0), polar(this.c, (r0 + r1) / 2, a0 + mid * 0.5), polar(this.c, r1, a0 + mid)], w)
      this.a.line([polar(this.c, r0, a0 + mid), polar(this.c, (r0 + r1) / 2, a0 + mid * 0.5), polar(this.c, r1, a0)], w)
    }
  }
}

/** A strip of hand to draw bands on: a finger or the wrist. t runs along it, v across it from -1 to 1. */
export interface Strip {
  at(t: number, v: number): P
  hw(t: number): number
  len: number
}

export class Bands {
  /** ink stops a little before the edge of the finger */
  constructor(private a: Art, private s: Strip, private edge = 0.93, private dirDown = false) {}
  private pt(t: number, v: number) {
    return this.s.at(t, v * this.edge)
  }
  private across(t: number, from = -1, to = 1): P[] {
    return Array.from({ length: 19 }, (_, i) => this.pt(t, from + ((to - from) * i) / 18))
  }
  u(units: number) {
    return units / this.s.len
  }
  count(t: number, size: number) {
    return Math.max(2, Math.round((this.s.hw(t) * 2 * this.edge) / size))
  }
  line(t: number, w = 4) {
    this.a.line(this.across(t), w)
  }
  solid(t0: number, t1: number) {
    this.a.fill([...this.across(t0), ...this.across(t1).reverse()])
  }
  dots(t: number, size = 11, r = 3.2) {
    const n = this.count(t, size)
    for (let i = 0; i < n; i++) this.a.dot(this.pt(t, -1 + (2 * (i + 0.5)) / n), r)
  }
  /** A frame standing on the band at v, pointing along the strip. */
  frame(t: number, v: number, up = 1): Frame {
    const p = this.pt(t, v)
    const q = this.pt(t + 0.02 * up, v)
    const d = norm(sub(q, p))
    return new Frame(p, Math.atan2(d[1], d[0]))
  }
  cells(t0: number, t1: number, size: number, fn: (f: Frame, half: number, len: number, i: number, n: number) => void) {
    const up = t1 >= t0 ? 1 : -1
    const n = this.count(t0, size)
    for (let i = 0; i < n; i++) {
      const v = -1 + (2 * (i + 0.5)) / n
      fn(this.frame(t0, v, up), (this.s.hw(t0) * this.edge) / n, Math.abs(t1 - t0) * this.s.len, i, n)
    }
  }
  scallops(t0: number, h: number, size = 20, o: { dot?: boolean; w?: number; solid?: boolean } = {}) {
    this.cells(t0, t0 + h, size, (f, half, len) => {
      const hump = bezier([-half, 0], [-half * 0.9, len * 1.3], [half * 0.9, len * 1.3], [half, 0], 9)
      if (o.solid) this.a.fill(f.map(hump))
      else this.a.line(f.map(hump), o.w ?? 3.6)
      if (o.dot !== false && !o.solid) this.a.dot(f.at(0, len * 0.4), 2.9)
    })
  }
  arches(t0: number, h: number, size = 26, fill: 'shade' | 'inner' | 'solid' = 'shade') {
    this.cells(t0, t0 + h, size, (f, half, len) => {
      const shape = petal('ogee', len, half * 0.96)
      if (fill === 'solid') this.a.fill(f.map(shape))
      else this.a.line(f.map(shape), 3.6)
      if (fill === 'shade') shading(this.a, f, len * 0.56, half * 0.9, half > 10 ? 5 : 3, 2.5)
      if (fill === 'inner') this.a.fill(f.map(scaleAbout(petal('point', len, half), [0, len * 0.3], 0.5)))
    })
  }
  zigzag(t0: number, t1: number, size = 18, w = 3.4) {
    const n = this.count(t0, size)
    const pts: P[] = []
    for (let i = 0; i <= n * 2; i++) pts.push(this.pt(i % 2 ? t1 : t0, -1 + i / n))
    this.a.line(pts.flatMap((p, i) => (i ? even([pts[i - 1], p], 6).slice(1) : [p])), w)
    for (let i = 0; i < n; i++) {
      this.a.dot(this.pt(t0 + (t1 - t0) * 0.26, -1 + (2 * (i + 0.5)) / n), 2.6)
      if (i) this.a.dot(this.pt(t0 + (t1 - t0) * 0.74, -1 + (2 * i) / n), 2.6)
    }
  }
  net(t0: number, t1: number, size = 15, w = 2.5) {
    const n = this.count(t0, size)
    const rows = Math.max(1, Math.round((Math.abs(t1 - t0) * this.s.len) / size))
    for (let r = 0; r < rows; r++) {
      const a = t0 + ((t1 - t0) * r) / rows, b = t0 + ((t1 - t0) * (r + 1)) / rows
      for (let i = 0; i < n; i++) {
        const v0 = -1 + (2 * i) / n, v1 = v0 + 2 / n
        this.a.line([this.pt(a, v0), this.pt((a + b) / 2, (v0 + v1) / 2), this.pt(b, v1)], w)
        this.a.line([this.pt(a, v1), this.pt((a + b) / 2, (v0 + v1) / 2), this.pt(b, v0)], w)
        this.a.dot(this.pt((a + b) / 2, (v0 + v1) / 2), 0.1)
      }
    }
  }
  leaves(t: number, h: number, size = 17, lean = 0.6) {
    this.cells(t, t + h, size, (f, half, len, i, n) => {
      const s = i < n / 2 ? -1 : 1
      leaf(this.a, new Frame(f.at(-s * half * 0.6, len * 0.02), f.a + s * lean * 0.62), len * 0.98, half * 0.62, 'solid')
    })
  }
  waves(t0: number, h: number, size = 24) {
    this.cells(t0, t0 + h, size, (f, half, len) => {
      const m = len * 0.5
      const line: P[] = [[-half, 0]]
      line.push(...bezier([-half, 0], [-half * 0.2, 0], [-half * 0.5, len], [half * 0.15, len * 0.98], 7).slice(1))
      line.push(...arc([half * 0.18, m * 1.05], m * 0.93, Math.PI / 2, -Math.PI * 1.05, 14).slice(1))
      this.a.line(f.map(line), 3.3)
      this.a.line(f.map([[-half, 0], [half, 0]]), 3)
      this.a.dot(f.at(half * 0.2, m * 1.02), 2.8)
    })
  }
}

/** A running vine with leaves on alternate sides. */
export function vine(a: Art, path: P[], o: { gap?: number; len?: number; half?: number; style?: 'vein' | 'half' | 'solid' | 'line'; w?: number; curls?: boolean; from?: number; to?: number } = {}) {
  const { gap = 26, len = 30, half = 9, style = 'solid', w = 4, curls = false, from = 0.06, to = 0.96 } = o
  const line = even(path, 4)
  a.line(line, w)
  const n = Math.max(2, Math.round((line.length * 4) / gap))
  for (let i = 0; i < n; i++) {
    const k = Math.min(line.length - 2, Math.max(1, Math.round((from + ((to - from) * i) / n) * line.length)))
    const d = norm(sub(line[k + 1], line[k - 1]))
    const side = i % 2 ? 1 : -1
    const ang = Math.atan2(d[1], d[0]) + side * 0.85
    if (curls && i % 3 === 1) curl(a, new Frame(line[k], ang - side * 0.2, 1, side), len * 0.95, 3.4)
    else leaf(a, new Frame(line[k], ang), len, half, style, 3.2)
  }
}

/** A paisley with its fillings. Returns where its open belly is, for a small motif. */
export function keri(a: Art, f: Frame, r: number, o: { rows?: number; frill?: boolean; dots?: boolean } = {}) {
  const { rows = 2, frill = true, dots = true } = o
  const base = paisley().map(([x, y]) => [x * r, y * r] as P)
  const world = f.map(base)
  a.clear(f.map(offset(base, -(frill ? 13 : 5), true)))
  a.loop(world, 4.6)
  let inner = base
  for (let i = 1; i < rows; i++) {
    inner = scaleAbout(base, [0, r * 0.06], 1 - i * (8.5 / r))
    a.loop(f.map(inner), 3)
  }
  if (frill) {
    const rim = even(offset(base, -2, true), 15)
    for (let i = 0; i < rim.length - 1; i++) {
      const p = rim[i], q = rim[i + 1]
      const d = norm(sub(q, p))
      const out: P = [-d[1], d[0]]
      const h = 12
      a.line(f.map(bezier(p, [p[0] + out[0] * h, p[1] + out[1] * h], [q[0] + out[0] * h, q[1] + out[1] * h], q, 6)), 3.1)
      if (dots && i % 2 === 0) a.dot(f.at((p[0] + q[0]) / 2 + out[0] * 15.5, (p[1] + q[1]) / 2 + out[1] * 15.5), 2.7)
    }
  }
  for (let i = 0; i < 4; i++) a.dot(f.at(...lerp([-r * 0.28, r * 1.0], [r * 0.2, r * 1.62], i / 3)), 3.5 - i * 0.45)
  return f.sub(0, -r * 0.05)
}

export { dist }
