import { type P, dist, even, inside } from './geom.ts'

/** One mark of the cone. `part` says which part of the hand it lies on, `letter` which hidden letter it belongs to. */
export type Mark =
  | { k: 'line'; p: P[]; w: number; part: Part; letter?: number }
  | { k: 'dot'; c: P; r: number; part: Part; letter?: number }
  | { k: 'fill'; p: P[][]; part: Part; letter?: number }

export type Part = 'palm' | 'f0' | 'f1' | 'f2' | 'f3' | 'f4'

const STEP = 5

/** The sheet the engine draws on. */
export class Art {
  marks: Mark[] = []
  part: Part = 'palm'
  letter: number | undefined

  line(p: P[], w = 4) {
    if (p.length < 2) return
    this.marks.push({ k: 'line', p: even(p, STEP), w, part: this.part, letter: this.letter })
  }
  loop(p: P[], w = 4) {
    this.line([...p, p[0]], w)
  }
  dot(c: P, r = 4) {
    this.marks.push({ k: 'dot', c, r, part: this.part, letter: this.letter })
  }
  fill(...p: P[][]) {
    this.marks.push({ k: 'fill', p, part: this.part, letter: this.letter })
  }

  /** Keeps only what lies inside (or, with keep = false, outside) a shape. Used to lay one motif over another. */
  cut(poly: P[], keep: boolean, from = 0, to = this.marks.length) {
    const ok = (p: P) => inside(poly, p) === keep
    const out: Mark[] = this.marks.slice(0, from)
    for (const m of this.marks.slice(from, to)) {
      if (m.k === 'dot') {
        if (ok(m.c)) out.push(m)
      } else if (m.k === 'fill') {
        const edge = m.p[0]
        if (edge.filter(ok).length >= edge.length * 0.995) out.push(m)
      } else {
        let run: P[] = []
        const flush = () => {
          if (run.length > 1 && dist(run[0], run[run.length - 1]) + run.length > 4) out.push({ ...m, p: run })
          run = []
        }
        for (const p of m.p) ok(p) ? run.push(p) : flush()
        flush()
      }
    }
    out.push(...this.marks.slice(to))
    this.marks = out
  }
  clear(poly: P[]) {
    this.cut(poly, false)
  }
}
