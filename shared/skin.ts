import { type P, add, dist, lerp, mul, norm, sub } from './geom.ts'
import { FINGERS, JOINTS } from './hand.ts'

/**
 * Finds where the skin ends in a small copy of the picture. The joints tell us places that are certainly skin, so the
 * colours there are the measure for everything around them. No fixed idea of what colour skin is.
 */
export interface Skin {
  /** 0 to 255 for every pixel: how far the pattern may show */
  alpha: Uint8ClampedArray
  /** sideways correction of the wrist joint, in pixels */
  wrist: P | null
  /** half the wrist, in units of the standard hand */
  wristHalf: number | null
  /** how wide the fingers are, compared to the standard hand */
  fingers: number | null
}

const PALM_WIDTH = dist(JOINTS[5], JOINTS[17])
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [5, 6], [6, 7], [7, 8], [9, 10], [10, 11], [11, 12], [13, 14], [14, 15], [15, 16], [17, 18], [18, 19], [19, 20], [0, 5], [0, 9], [0, 13], [0, 17], [5, 9], [9, 13], [13, 17]]
const middle = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1]

export function readSkin(rgba: Uint8ClampedArray, w: number, h: number, j: P[]): Skin | null {
  const unit = dist(j[5], j[17]) / PALM_WIDTH
  const look = (x: number, y: number) => {
    const i = (Math.round(y) * w + Math.round(x)) * 4
    const r = rgba[i] + 1, g = rgba[i + 1] + 1, b = rgba[i + 2] + 1, s = r + g + b
    return [r / s, g / s, Math.log(s)]
  }
  const inside = (p: P) => p[0] >= 0 && p[1] >= 0 && p[0] <= w - 1 && p[1] <= h - 1
  const seen: number[][] = []
  for (const [a, b] of BONES) for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) {
    const p = lerp(j[a], j[b], t)
    if (inside(p)) seen.push(look(p[0], p[1]))
  }
  if (seen.length < 40) return null
  const mid = [0, 1, 2].map((k) => middle(seen.map((s) => s[k])))
  // the spread is taken from the middle of the samples, so a ring or a shadow does not widen it
  const floor = [0.012, 0.007, 0.16]
  const wide = [0, 1, 2].map((k) => Math.max(floor[k], Math.min(floor[k] * 3, 1.5 * middle(seen.map((s) => Math.abs(s[k] - mid[k]))))))
  const raw = new Float32Array(w * h)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const c = look(x, y)
    const d = Math.hypot((c[0] - mid[0]) / wide[0], (c[1] - mid[1]) / wide[1], ((c[2] - mid[2]) / wide[2]) * 0.6)
    raw[i] = Math.max(0, Math.min(1, (3.6 - d) / 1.2))
  }
  const soft = new Float32Array(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0, n = 0
    for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) (s += raw[v * w + u]), n++
    soft[y * w + x] = s / n
  }
  const skin = (p: P) => inside(p) && soft[Math.round(p[1]) * w + Math.round(p[0])] > 0.5

  /** Walks outwards from p until the skin stops. */
  const edge = (p: P, dir: P, far: number) => {
    const step = Math.max(0.5, unit * 3)
    for (let s = 0; s <= far; s += step) if (!skin(add(p, mul(dir, s))) && !skin(add(p, mul(dir, s + step)))) return s
    return null
  }
  const down = norm(sub(j[0], lerp(j[5], j[17], 0.5)))
  const side: P = [-down[1], down[0]]
  const shifts: number[] = [], halves: number[] = []
  for (const y of [0, 40, 80, 120, 160]) {
    const p = add(j[0], mul(down, y * unit))
    const a = edge(p, side, 230 * unit), b = edge(p, mul(side, -1), 230 * unit)
    if (a === null || b === null) continue
    const half = (a + b) / 2 / unit
    if (half > 85 && half < 190) (shifts.push((a - b) / 2), halves.push(half))
  }
  const wide5: number[] = []
  FINGERS.forEach((f, i) => {
    for (const [a, b] of i === 0 ? [[2, 3], [3, 4]] : [[i * 4 + 2, i * 4 + 3], [i * 4 + 3, i * 4 + 4]]) {
      const p = lerp(j[a], j[b], 0.5), u = norm(sub(j[b], j[a])), r: P = [-u[1], u[0]]
      const x = edge(p, r, f.half * 2 * unit), y = edge(p, mul(r, -1), f.half * 2 * unit)
      if (x !== null && y !== null) wide5.push((x + y) / 2 / unit / f.half)
    }
  })

  // the middle of the hand always counts as skin, so a shadow or a highlight never tears a hole in the pattern
  const alpha = new Uint8ClampedArray(w * h)
  const solid = BONES.map(([a, b]) => {
    const finger = a > 0 && Math.floor((a - 1) / 4) === Math.floor((b - 1) / 4) ? Math.floor((a - 1) / 4) : -1
    return { a: j[a], b: j[b], r: (finger >= 0 ? FINGERS[finger].half * 0.68 : 58) * unit }
  })
  const reach = 420 * unit
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    let v = soft[i]
    if (v < 1 && Math.abs(x - j[9][0]) < reach * 2 && Math.abs(y - j[9][1]) < reach * 2) for (const { a, b, r } of solid) {
      const dx = b[0] - a[0], dy = b[1] - a[1]
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)))
      const d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)
      if (d < r + 1) v = Math.max(v, Math.min(1, r + 1 - d))
    }
    alpha[i] = Math.min(1, Math.max(0, (v - 0.4) / 0.45)) * 255
  }
  return {
    alpha,
    wrist: shifts.length >= 2 ? mul(side, middle(shifts)) : null,
    wristHalf: halves.length >= 2 ? middle(halves) : null,
    fingers: wide5.length >= 4 ? Math.max(0.75, Math.min(1.4, middle(wide5))) : null,
  }
}
