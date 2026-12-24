import type { Mark } from './art.ts'
import type { P } from './geom.ts'

/** A drawing boiled down to a few long paths. It says nothing about what any part of it is. */
export interface Drawing {
  /** everything that is filled, as one path */
  fill: string
  /** every line, grouped only by thickness */
  lines: [width: number, path: string][]
  /** x, y, radius */
  dots: number[]
}

const n = (v: number) => String(Math.round(v * 10) / 10)
const pair = (x: number, y: number) => n(x) + (y < 0 ? '' : ' ') + n(y)

function path(p: P[], close: boolean) {
  let x = Math.round(p[0][0] * 10) / 10, y = Math.round(p[0][1] * 10) / 10
  let d = `M${pair(x, y)}l`
  for (let i = 1; i < p.length; i++) {
    const X = Math.round(p[i][0] * 10) / 10, Y = Math.round(p[i][1] * 10) / 10
    const step = pair(X - x, Y - y)
    d += (i > 1 && !step.startsWith('-') ? ' ' : '') + step
    x = X
    y = Y
  }
  return close ? d + 'z' : d
}

export function toDrawing(marks: Mark[], shuffle: <T>(list: T[]) => T[] = (l) => l): Drawing {
  const byWidth = new Map<number, string[]>()
  const fills: string[] = []
  const dots: [number, number, number][] = []
  for (const m of marks) {
    if (m.k === 'dot') dots.push([m.c[0], m.c[1], m.r])
    else if (m.k === 'fill') fills.push(m.p.map((c) => path(c, true)).join(''))
    else {
      const w = Math.round(m.w * 2) / 2
      const list = byWidth.get(w) ?? []
      byWidth.set(w, list)
      list.push(path(m.p, false))
      dots.push([m.p[0][0], m.p[0][1], w * 0.62])
    }
  }
  return {
    fill: shuffle(fills).join(''),
    lines: [...byWidth].sort((a, b) => a[0] - b[0]).map(([w, list]) => [w, shuffle(list).join('')]),
    dots: shuffle(dots).flatMap(([x, y, r]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(r * 10) / 10]),
  }
}
