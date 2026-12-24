/** Repeatable random numbers: the same seed always gives the same drawing, in the browser and on the server. */
export class Rng {
  private s: number
  constructor(seed: number | string) {
    let h = 2166136261
    for (const ch of String(seed)) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619)
    this.s = h >>> 0
  }
  next() {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  range(a: number, b: number) {
    return a + (b - a) * this.next()
  }
  int(a: number, b: number) {
    return Math.floor(this.range(a, b + 1))
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)]
  }
  chance(p: number) {
    return this.next() < p
  }
  shuffle<T>(list: readonly T[]): T[] {
    const a = list.slice()
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
}

/** Smooth noise in the plane, used for the slight unevenness of a line squeezed from a cone. */
export function noise2(seed: number) {
  const h = (x: number, y: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1
  }
  const f = (t: number) => t * t * (3 - 2 * t)
  return (x: number, y: number) => {
    const X = Math.floor(x), Y = Math.floor(y)
    const u = f(x - X), v = f(y - Y)
    const a = h(X, Y), b = h(X + 1, Y), c = h(X, Y + 1), d = h(X + 1, Y + 1)
    return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v
  }
}
