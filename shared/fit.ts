import type { Mark, Part } from './art.ts'
import { type P, add, dist, lerp, mul, norm, sub } from './geom.ts'
import { FINGERS, JOINTS } from './hand.ts'

/**
 * Bends a design from the standard hand onto a real one.
 *
 * Both hands get the same set of guide points, built from the 21 tracked joints. Every point of the drawing is then
 * written, once, as a weighted sum of the guide points of its own finger (or of the palm). After that, moving the
 * drawing to a new hand position is plain multiplication, which is fast enough for a live camera.
 */

const HALF = FINGERS.map((f) => f.half)
const PALM_WIDTH = dist(JOINTS[5], JOINTS[17])

const right = (u: P): P => [-u[1], u[0]]

/** Which way round the hand is: the standard hand gives +1, its mirror image -1. */
export function handed(j: P[]) {
  const a = sub(j[5], j[0]), b = sub(j[17], j[0])
  return a[0] * b[1] - a[1] * b[0] < 0 ? 1 : -1
}

interface Guides {
  part: Part[]
  at: P[]
}

export function guides(j: P[], widths: number[] = HALF, side = 1, wrist = 148): Guides {
  const at: P[] = [], part: Part[] = []
  const put = (p: P, on: Part) => (at.push(p), part.push(on))
  const unit = dist(j[5], j[17]) / PALM_WIDTH
  for (let i = 0; i < 5; i++) {
    const [a, b, c, d] = [1, 2, 3, 4].map((k) => j[i * 4 + k])
    const w = widths[i] * unit * side
    const tip = add(d, mul(norm(sub(d, c)), widths[i] * unit * 0.72))
    const chain: P[] = i === 0 ? [lerp(b, c, -0.35), b, lerp(b, c, 0.5), c, d, tip] : [lerp(a, b, 0.2), lerp(a, b, 0.62), b, lerp(b, c, 0.5), c, d, tip]
    chain.forEach((p, k) => {
      const u = norm(sub(chain[Math.min(chain.length - 1, k + 1)], chain[Math.max(0, k - 1)]))
      const r = mul(right(u), k === chain.length - 1 ? w * 0.5 : w)
      put(p, `f${i}` as Part)
      put(add(p, r), `f${i}` as Part)
      put(sub(p, r), `f${i}` as Part)
    })
  }
  const palm = (p: P) => put(p, 'palm')
  ;[0, 1, 2, 5, 9, 13, 17].forEach((k) => palm(j[k]))
  for (const [a, b] of [[5, 6], [9, 10], [13, 14], [17, 18]]) palm(lerp(j[a], j[b], 0.38))
  // the outer edge of the palm and the forearm, which the tracker does not mark
  const across = mul(sub(j[5], j[17]), 1 / PALM_WIDTH)
  const down = mul(sub(j[0], j[9]), 1 / dist(JOINTS[0], JOINTS[9]))
  const from = (p: P, x: number, y: number): P => add(p, add(mul(across, x), mul(down, y)))
  palm(from(j[17], -48, 20))
  palm(from(lerp(j[17], j[0], 0.45), -92, 0))
  palm(from(j[5], 48, 20))
  palm(from(j[0], -wrist, 0))
  palm(from(j[0], wrist, 0))
  palm(from(j[0], -wrist, 270))
  palm(from(j[0], wrist, 270))
  palm(from(j[0], 0, 270))
  return { at, part }
}

const HOME = guides(JOINTS)
const PARTS: Part[] = ['palm', 'f0', 'f1', 'f2', 'f3', 'f4']
const OWN = Object.fromEntries(PARTS.map((p) => [p, HOME.part.flatMap((q, i) => (q === p ? [i] : []))])) as Record<Part, number[]>

/** The share each guide point has in the place of p. */
function shares(p: P, own: number[]): number[] {
  const w = own.map((i) => 1 / Math.pow((p[0] - HOME.at[i][0]) ** 2 + (p[1] - HOME.at[i][1]) ** 2 + 12, 1.6))
  const sum = w.reduce((a, b) => a + b, 0)
  let cx = 0, cy = 0
  own.forEach((i, k) => ((cx += w[k] * HOME.at[i][0]), (cy += w[k] * HOME.at[i][1])))
  cx /= sum
  cy /= sum
  let a = 0, b = 0, d = 0
  own.forEach((i, k) => {
    const x = HOME.at[i][0] - cx, y = HOME.at[i][1] - cy
    a += w[k] * x * x
    b += w[k] * x * y
    d += w[k] * y * y
  })
  const det = a * d - b * b || 1e-9
  const vx = p[0] - cx, vy = p[1] - cy
  const mx = (vx * d - vy * b) / det, my = (vy * a - vx * b) / det
  return own.map((i, k) => w[k] / sum + w[k] * (mx * (HOME.at[i][0] - cx) + my * (HOME.at[i][1] - cy)))
}

/** A design tied to the guide points, ready to be placed on any hand. */
export class Fit {
  private runs: { m: Mark; own: number[]; w: Float32Array; n: number }[]
  /** thumbLeft designs are stored mirrored; the ties are always made on the standard hand */
  constructor(marks: Mark[], thumbLeft: boolean) {
    this.runs = marks.map((m) => {
      const pts = m.k === 'line' ? m.p : m.k === 'dot' ? [m.c] : m.p.flat()
      const own = OWN[m.part]
      const w = new Float32Array(pts.length * own.length)
      pts.forEach((p, i) => w.set(shares(thumbLeft ? [1000 - p[0], p[1]] : p, own), i * own.length))
      return { m, own, w, n: pts.length }
    })
  }

  /** The same marks on another hand. `width` widens or narrows the fingers, `wrist` is half the wrist in hand units. */
  on(joints: P[], width = 1, wrist = 148): { marks: Mark[]; unit: number } {
    const side = handed(joints)
    const g = guides(joints, HALF.map((h) => h * width), side, wrist).at
    const unit = dist(joints[5], joints[17]) / PALM_WIDTH
    const marks = this.runs.map(({ m, own, w, n }) => {
      const pts: P[] = new Array(n)
      const k = own.length
      for (let i = 0; i < n; i++) {
        let x = 0, y = 0
        for (let q = 0; q < k; q++) {
          const s = w[i * k + q], t = g[own[q]]
          x += s * t[0]
          y += s * t[1]
        }
        pts[i] = [x, y]
      }
      if (m.k === 'line') return { ...m, p: pts, w: m.w * unit }
      if (m.k === 'dot') return { ...m, c: pts[0], r: m.r * unit }
      let at = 0
      return { ...m, p: m.p.map((c) => pts.slice(at, (at += c.length))) }
    })
    return { marks, unit }
  }
}
