/** Small 2D geometry kit. All drawing happens in "hand units": the standard hand is 1000 wide and 1500 tall. */
export type P = [number, number]

export const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]]
export const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]]
export const mul = (a: P, k: number): P => [a[0] * k, a[1] * k]
export const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
export const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const polar = (c: P, r: number, a: number): P => [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]
export const norm = (a: P): P => {
  const l = Math.hypot(a[0], a[1]) || 1
  return [a[0] / l, a[1] / l]
}
export const TAU = Math.PI * 2

export function bezier(a: P, b: P, c: P, d: P, n = 14): P[] {
  const out: P[] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const u = 1 - t
    const k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t
    out.push([a[0] * k0 + b[0] * k1 + c[0] * k2 + d[0] * k3, a[1] * k0 + b[1] * k1 + c[1] * k2 + d[1] * k3])
  }
  return out
}

/** Joins pieces that share end points into one line. */
export function join(...parts: P[][]): P[] {
  const out: P[] = []
  for (const part of parts) for (const p of part) if (!out.length || dist(out[out.length - 1], p) > 1e-6) out.push(p)
  return out
}

/** A smooth curve through every given point. */
export function through(pts: P[], closed = false, n = 8): P[] {
  const at = (i: number) => (closed ? pts[(i + pts.length) % pts.length] : pts[Math.max(0, Math.min(pts.length - 1, i))])
  const out: P[] = []
  const last = closed ? pts.length : pts.length - 1
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2)
    // centripetal spacing keeps the curve from looping where points are uneven
    const d1 = Math.sqrt(dist(p0, p1)) || 1e-3, d2 = Math.sqrt(dist(p1, p2)) || 1e-3, d3 = Math.sqrt(dist(p2, p3)) || 1e-3
    const b1: P = [0, 0], b2: P = [0, 0]
    for (let k = 0; k < 2; k++) {
      const m1 = d1 < 0.01 ? p2[k] - p1[k] : p2[k] - p1[k] + d2 * ((p1[k] - p0[k]) / d1 - (p2[k] - p0[k]) / (d1 + d2))
      const m2 = d3 < 0.01 ? p2[k] - p1[k] : p2[k] - p1[k] + d2 * ((p3[k] - p2[k]) / d3 - (p3[k] - p1[k]) / (d2 + d3))
      b1[k] = p1[k] + m1 / 3
      b2[k] = p2[k] - m2 / 3
    }
    const seg = bezier(p1, b1, b2, p2, n)
    if (i) seg.shift()
    out.push(...seg)
  }
  return out
}

export function lengthOf(pts: P[]) {
  let s = 0
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i])
  return s
}

/** Points at an even spacing along a line, keeping both ends. */
export function even(pts: P[], step: number): P[] {
  const total = lengthOf(pts)
  if (pts.length < 2 || total < 1e-6) return pts.slice()
  const n = Math.max(1, Math.round(total / step))
  const out: P[] = [pts[0]]
  let i = 1, walked = 0
  for (let k = 1; k < n; k++) {
    const want = (total * k) / n
    while (i < pts.length - 1 && walked + dist(pts[i - 1], pts[i]) < want) walked += dist(pts[i - 1], pts[i++])
    const d = dist(pts[i - 1], pts[i]) || 1
    out.push(lerp(pts[i - 1], pts[i], (want - walked) / d))
  }
  out.push(pts[pts.length - 1])
  return out
}

export function arc(c: P, r: number, a0: number, a1: number, n?: number): P[] {
  const k = n ?? Math.max(4, Math.ceil((Math.abs(a1 - a0) * r) / 5))
  return Array.from({ length: k + 1 }, (_, i) => polar(c, r, a0 + ((a1 - a0) * i) / k))
}

export function inside(poly: P[], p: P) {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit
  }
  return hit
}

/** Moves a line sideways by d (to its left when d is positive, with y pointing down). */
export function offset(pts: P[], d: number, closed = false): P[] {
  const n = pts.length
  return pts.map((p, i) => {
    const a = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)]
    const b = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)]
    const t = norm(sub(b, a))
    return [p[0] + t[1] * d, p[1] - t[0] * d] as P
  })
}

export function centre(pts: P[]): P {
  let x = 0, y = 0
  for (const p of pts) (x += p[0]), (y += p[1])
  return [x / pts.length, y / pts.length]
}

/** Shrinks (k < 1) or grows a shape around a point. */
export const scaleAbout = (pts: P[], c: P, k: number): P[] => pts.map((p) => lerp(c, p, k))

/** A place to draw a motif: origin, turn and size. Local x runs to the right, local y runs "up" out of the motif's base. */
export class Frame {
  constructor(public o: P, public a: number, public s = 1, public flip = 1) {}
  /** a is the direction local "up" points to, in page angles. */
  at(x: number, y: number): P {
    const X = x * this.s * this.flip, Y = y * this.s
    const c = Math.cos(this.a), n = Math.sin(this.a)
    return [this.o[0] + c * Y - n * X, this.o[1] + n * Y + c * X]
  }
  map(pts: P[]): P[] {
    return pts.map((p) => this.at(p[0], p[1]))
  }
  sub(x: number, y: number, turn = 0, s = 1, flip = 1) {
    return new Frame(this.at(x, y), this.a + turn * this.flip, this.s * s, this.flip * flip)
  }
}
