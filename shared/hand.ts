import { type P, add, dist, lerp, mul, norm, sub, through } from './geom.ts'

/**
 * The standard hand every design is drawn on: a right hand, palm towards you, fingers up, thumb on the right.
 * The 21 points are in the order used by the hand tracker, so a tracked hand and this one can be matched point to point.
 */
export const JOINTS: P[] = [
  [500, 1190],
  [642, 1110], [752, 990], [835, 868], [893, 768],
  [622, 748], [662, 566], [683, 455], [699, 352],
  [521, 718], [527, 510], [530, 388], [532, 276],
  [420, 746], [391, 556], [374, 440], [361, 336],
  [327, 806], [273, 678], [241, 594], [216, 516],
]

export const SIZE = { w: 1000, h: 1500 }

/** Half widths of thumb, index, middle, ring and little finger. */
const HALF = [47, 41, 42.5, 40, 35]

export interface Finger {
  /** middle line from the web of the hand to the very tip */
  axis: P[]
  half: number
  len: number
  /** t runs 0 (web) to 1 (tip), v runs -1 to 1 across; bands bow towards the tip like rings on a round finger */
  at(t: number, v: number, bow?: number): P
  /** half width at t */
  hw(t: number): number
  dir(t: number): P
  joints: number[]
}

function makeFinger(i: number): Finger {
  const j = i === 0 ? [1, 2, 3, 4] : [1, 2, 3, 4].map((k) => i * 4 + k)
  const [a, b, c, d] = j.map((k) => JOINTS[k])
  const half = HALF[i]
  const base = i === 0 ? lerp(b, c, -0.02) : lerp(a, b, 0.4)
  const tip = add(d, mul(norm(sub(d, c)), half * 0.72))
  const mid = i === 0 ? [base, c, d, tip] : [base, b, c, d, tip]
  const axis = through(mid as P[], false, 16)
  const cum = [0]
  for (let k = 1; k < axis.length; k++) cum.push(cum[k - 1] + dist(axis[k - 1], axis[k]))
  const len = cum[cum.length - 1]
  const place = (t: number): [P, P] => {
    const s = Math.max(0, Math.min(1, t)) * len
    let k = 1
    while (k < cum.length - 1 && cum[k] < s) k++
    const p = lerp(axis[k - 1], axis[k], (s - cum[k - 1]) / (cum[k] - cum[k - 1] || 1))
    const p0 = axis[Math.max(0, k - 3)], p1 = axis[Math.min(axis.length - 1, k + 2)]
    return [p, norm(sub(p1, p0))]
  }
  const hw = (t: number) => {
    const s = t * len, round = half * 1.05
    const taper = half * (1.03 - 0.13 * t)
    if (s <= len - round) return taper
    const q = Math.min(1, (s - (len - round)) / round)
    return taper * Math.sqrt(Math.max(0, 1 - q * q))
  }
  return {
    axis, half, len, hw,
    dir: (t) => place(t)[1],
    at(t, v, bow = 0.16) {
      const lift = (bow * half * (1 - v * v)) / len
      const [p, u] = place(t + lift)
      const w = hw(t) * v
      return [p[0] - u[1] * w, p[1] + u[0] * w]
    },
    joints: i === 0 ? [dist(base, c) / len] : [dist(base, b) / len, (dist(base, b) + dist(b, c)) / len],
  }
}

export const FINGERS = [0, 1, 2, 3, 4].map(makeFinger)

/** The wrist and forearm, as a strip that starts at the heel of the hand (t = 0) and runs down the arm (t = 1). */
export const WRIST = {
  len: 290,
  hw: (t: number) => 150 + 8 * Math.cos(t * 2.2),
  at(t: number, v: number, bow = 1): P {
    return [503 + v * (150 + 8 * Math.cos(t * 2.2)), 1200 + t * 290 + bow * 16 * (1 - v * v)]
  },
}

function outline(): P[] {
  const side = (i: number, v: number, from: number, to: number, n: number): P[] =>
    Array.from({ length: n }, (_, k) => FINGERS[i].at(from + ((to - from) * k) / (n - 1), v, 0))
  const finger = (i: number, from = 0.06, to = 0.06): P[] => [
    ...side(i, -1, from, 0.86, 5),
    ...[0.93, 0.975].map((t) => FINGERS[i].at(t, -1, 0)),
    FINGERS[i].at(1, 0, 0),
    ...[0.975, 0.93].map((t) => FINGERS[i].at(t, 1, 0)),
    ...side(i, 1, 0.86, to, 5),
  ]
  const web = (a: number, b: number): P => {
    const p = FINGERS[a].at(0, 1, 0), q = FINGERS[b].at(0, -1, 0)
    return add(lerp(p, q, 0.5), [0, 6])
  }
  const pts: P[] = [
    [352, 1500], [350, 1380], [345, 1270], [333, 1190], [305, 1090], [284, 985], [272, 890],
    ...finger(4, 0.02), web(4, 3), ...finger(3), web(3, 2), ...finger(2), web(2, 1), ...finger(1, 0.06, -0.1),
    [676, 800], [688, 862], [706, 902],
    ...finger(0, 0.16, 0.05),
    [778, 1050], [722, 1118], [676, 1188], [656, 1270], [652, 1380], [650, 1500],
  ]
  return through(pts, false, 6)
}

export const OUTLINE = outline()

/** The palm on its own, a little inside the edge of the hand, for patterns that fill it. */
export const PALM: P[] = through(
  [
    [352, 1172], [326, 1090], [306, 990], [294, 890], [300, 815], [345, 772], [400, 724], [460, 690], [525, 676], [590, 690],
    [648, 730], [664, 800], [676, 880], [712, 944], [742, 996], [718, 1064], [676, 1112], [648, 1172], [500, 1190],
  ],
  true, 6,
)
