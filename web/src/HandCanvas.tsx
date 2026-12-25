import { useEffect, useMemo, useRef } from 'react'
import type { Mark } from '../../shared/art.ts'
import type { Design } from '../../shared/design.ts'
import { paintHand, paintMark, paintMarks, TONES, type Ink } from '../../shared/paint.ts'

/** The part of the standard sheet that is shown: the hand with a little air around it. */
export const VIEW = { x: 130, y: 205, w: 850, h: 1295 }

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** From the middle of the palm outwards, the way it is really drawn, then finger by finger. */
function inOrder(marks: Mark[]) {
  const at = (m: Mark) => (m.k === 'line' ? m.p[0] : m.k === 'dot' ? m.c : m.p[0][0])
  const rank = (m: Mark) => {
    const [x, y] = at(m)
    return m.part === 'palm' ? Math.hypot(x - 500, (y - 945) * 0.9) : 420 + Number(m.part[1]) * 90 + (900 - y) * 0.12
  }
  return marks.map((m) => [rank(m), m] as const).sort((a, b) => a[0] - b[0]).map(([, m]) => m)
}

export interface HandProps {
  design: Design | null
  tone: number
  ink: Ink
  thumbLeft: boolean
  /** letters stay marked in pink */
  show: boolean
  /** changes when the whole pattern is new, which makes it draw itself again */
  redraw: string
  label: string
}

export function HandCanvas({ design, tone, ink, thumbLeft, show, redraw, label }: HandProps) {
  const base = useRef<HTMLCanvasElement>(null)
  const over = useRef<HTMLCanvasElement>(null)
  const last = useRef({ redraw: '', letters: 0 })
  const sorted = useMemo(() => (design ? inOrder(design.marks) : []), [design])

  useEffect(() => {
    const canvas = base.current!, top = over.current!
    let frame = 0, stop = false
    const start = () => {
      cancelAnimationFrame(frame)
      const box = canvas.getBoundingClientRect()
      if (box.width < 10) return
      const dpr = Math.min(2.5, devicePixelRatio || 1)
      const scale = (box.width * dpr) / VIEW.w
      for (const c of [canvas, top]) (c.width = Math.round(box.width * dpr)), (c.height = Math.round(box.height * dpr))
      const x = canvas.getContext('2d')!, t = top.getContext('2d')!
      for (const c of [x, t]) c.setTransform(scale, 0, 0, scale, (thumbLeft ? -(1000 - VIEW.x - VIEW.w) : -VIEW.x) * scale, -VIEW.y * scale)
      paintHand(x, TONES[tone], thumbLeft, scale)
      const letters = sorted.filter((m) => m.letter !== undefined)
      const count = design?.spots.length ?? 0
      const fresh = last.current.redraw !== redraw
      const added = !fresh && count > last.current.letters ? count - 1 : -1
      last.current = { redraw, letters: count }

      const pink = (alpha: number, list: Mark[]) => {
        t.save()
        t.setTransform(1, 0, 0, 1, 0, 0)
        t.clearRect(0, 0, top.width, top.height)
        t.restore()
        if (alpha <= 0) return
        t.save()
        t.globalAlpha = alpha
        t.lineCap = t.lineJoin = 'round'
        t.fillStyle = t.strokeStyle = '#e0115f'
        for (const m of list) paintMark(t, m, 2)
        t.restore()
      }
      const finish = () => {
        if (show) return pink(1, letters)
        if (added < 0 || calm()) return pink(0, [])
        // a new letter shows itself for a moment, then sinks into the pattern
        const one = letters.filter((m) => m.letter === added), from = performance.now()
        const fade = (now: number) => {
          if (stop) return
          const q = (now - from) / 1700
          pink(q < 0.35 ? 1 : 1 - (q - 0.35) / 0.65, one)
          if (q < 1) frame = requestAnimationFrame(fade)
        }
        frame = requestAnimationFrame(fade)
      }
      if (!fresh || calm()) {
        paintMarks(x, sorted, ink, { scale: scale / dpr * 1.2 })
        return finish()
      }
      pink(0, [])
      let done = 0
      const from = performance.now(), time = 2300
      const step = (now: number) => {
        if (stop) return
        const q = Math.min(1, (now - from) / time)
        const upTo = Math.round(sorted.length * (q < 1 ? 1 - Math.pow(1 - q, 1.7) : 1))
        if (upTo > done) paintMarks(x, sorted.slice(done, upTo), ink, { scale: scale / dpr * 1.2 })
        done = upTo
        if (q < 1) frame = requestAnimationFrame(step)
        else finish()
      }
      frame = requestAnimationFrame(step)
    }
    start()
    let width = canvas.clientWidth
    const watch = new ResizeObserver(() => {
      if (Math.abs(canvas.clientWidth - width) < 1) return
      width = canvas.clientWidth
      start()
    })
    watch.observe(canvas)
    return () => ((stop = true), cancelAnimationFrame(frame), watch.disconnect())
  }, [sorted, design, tone, ink, thumbLeft, show, redraw])

  return (
    <div className="hand" {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <canvas ref={base} />
      <canvas ref={over} />
    </div>
  )
}
