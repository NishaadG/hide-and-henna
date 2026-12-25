import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { P } from '../../shared/geom.ts'
import { INKS, paintHand, TONES } from '../../shared/paint.ts'
import type { Drawing } from '../../shared/paths.ts'
import { VIEW } from './HandCanvas.tsx'

interface Paths { fill: Path2D; lines: [number, Path2D][]; dots: Path2D }
function read(d: Drawing): Paths {
  const dots = new Path2D()
  for (let i = 0; i < d.dots.length; i += 3) (dots.moveTo(d.dots[i] + d.dots[i + 2], d.dots[i + 1]), dots.arc(d.dots[i], d.dots[i + 1], d.dots[i + 2], 0, Math.PI * 2))
  return { fill: new Path2D(d.fill), lines: d.lines.map(([w, p]) => [w, new Path2D(p)]), dots }
}
function lay(x: CanvasRenderingContext2D, p: Paths, colour: string, grow = 0) {
  x.lineCap = x.lineJoin = 'round'
  x.fillStyle = x.strokeStyle = colour
  x.fill(p.fill)
  x.fill(p.dots)
  if (grow) (x.lineWidth = grow), x.stroke(p.fill), x.stroke(p.dots)
  for (const [w, q] of p.lines) (x.lineWidth = w + grow), x.stroke(q)
}
function henna(x: CanvasRenderingContext2D, p: Paths, close: boolean) {
  const ink = INKS.paste
  x.save()
  x.translate(1.3, 1.9)
  lay(x, p, ink.deep, 0.8)
  x.restore()
  lay(x, p, ink.colour)
  if (!close) return
  x.save()
  x.translate(-0.7, -0.9)
  x.strokeStyle = ink.shine
  x.lineWidth = 0.9
  for (const [w, q] of p.lines) if (w >= 3.5) x.stroke(q)
  x.restore()
}

export interface Ring { c: P; r: number }
interface Props {
  drawing: Drawing
  tone: number
  thumbLeft: boolean
  rings: Ring[]
  onTap?: (p: P) => void
  /** the last wrong tap, to put a cross on it */
  miss?: { p: P; n: number } | null
  label: string
}
interface Look { s: number; x: number; y: number }

export function ZoomHand({ drawing, tone, thumbLeft, rings, onTap, miss, label }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const main = useRef<HTMLCanvasElement>(null)
  const marks = useRef<HTMLCanvasElement>(null)
  const look = useRef<Look>({ s: 1, x: 0, y: 0 })
  const cache = useRef<HTMLCanvasElement | null>(null)
  const settle = useRef(0)
  const frame = useRef(0)
  const [zoom, setZoom] = useState(1)
  const [cross, setCross] = useState<P | null>(null)
  const paths = useMemo(() => read(drawing), [drawing])
  const view = useMemo(() => ({ ...VIEW, x: thumbLeft ? 1000 - VIEW.x - VIEW.w : VIEW.x }), [thumbLeft])

  /** hand units to screen: k is pixels per unit */
  const place = useCallback(() => {
    const b = box.current!, W = b.clientWidth, H = b.clientHeight
    const fit = Math.min(W / view.w, H / view.h)
    const l = look.current, k = fit * l.s
    return { W, H, k, ox: W / 2 + l.x - (view.x + view.w / 2) * k, oy: H / 2 + l.y - (view.y + view.h / 2) * k, fit }
  }, [view])

  const keep = useCallback(() => {
    const l = look.current, { W, H, k } = place()
    const mx = Math.max(0, (view.w * k - W) / 2 + 30 * (l.s - 1)), my = Math.max(0, (view.h * k - H) / 2 + 30 * (l.s - 1))
    l.x = Math.max(-mx, Math.min(mx, l.x))
    l.y = Math.max(-my, Math.min(my, l.y))
  }, [place, view])

  const paintRings = useCallback(() => {
    const c = marks.current!, { k, ox, oy, W } = place()
    const dpr = c.width / W || 1
    const x = c.getContext('2d')!
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.clearRect(0, 0, c.width, c.height)
    x.setTransform(k * dpr, 0, 0, k * dpr, ox * dpr, oy * dpr)
    for (const ring of rings) {
      x.save()
      x.beginPath()
      x.arc(ring.c[0], ring.c[1], ring.r * 0.8, 0, 7)
      x.clip()
      lay(x, paths, '#e0115f', 1.2)
      x.restore()
      x.beginPath()
      x.lineWidth = 3
      x.strokeStyle = '#e0115f'
      for (let i = 0; i <= 40; i++) {
        const a = -1.9 + (i / 40) * 6.7, r = ring.r * (0.99 + 0.045 * Math.sin(a * 2 + ring.c[0]) + i * 0.0014)
        x.lineTo(ring.c[0] + Math.cos(a) * r, ring.c[1] + Math.sin(a) * r)
      }
      x.stroke()
    }
    if (cross) {
      x.strokeStyle = '#1f4a2c'
      x.lineWidth = 2 / k
      x.beginPath()
      x.arc(cross[0], cross[1], 18 / k, 0, 7)
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) (x.moveTo(cross[0] + (a * 8) / k, cross[1] + (b * 8) / k), x.lineTo(cross[0] + (a * 27) / k, cross[1] + (b * 27) / k))
      x.stroke()
    }
  }, [rings, paths, place, cross])

  const paint = useCallback((crisp: boolean) => {
    const c = main.current!, x = c.getContext('2d')!
    const { k, ox, oy, fit, W } = place()
    // taken from the canvas and not from the screen, which can change when a window moves to another monitor
    const dpr = c.width / W || 1
    x.setTransform(1, 0, 0, 1, 0, 0)
    x.clearRect(0, 0, c.width, c.height)
    if (crisp) {
      x.setTransform(k * dpr, 0, 0, k * dpr, ox * dpr, oy * dpr)
      paintHand(x, TONES[tone], thumbLeft, k * dpr)
      henna(x, paths, k > 0.5)
    } else {
      if (!cache.current) {
        const o = document.createElement('canvas'), q = fit * dpr * 1.6
        o.width = Math.ceil(view.w * q)
        o.height = Math.ceil(view.h * q)
        const ox2 = o.getContext('2d')!
        ox2.setTransform(q, 0, 0, q, -view.x * q, -view.y * q)
        paintHand(ox2, TONES[tone], thumbLeft, q)
        henna(ox2, paths, true)
        cache.current = o
      }
      x.setTransform(dpr, 0, 0, dpr, 0, 0)
      x.drawImage(cache.current, view.x * k + ox, view.y * k + oy, view.w * k, view.h * k)
    }
    paintRings()
  }, [paths, place, tone, thumbLeft, view, paintRings])

  /** Draws straight away from a picture kept in memory, then sharply once the fingers are still. */
  const move = useCallback(() => {
    keep()
    setZoom(look.current.s)
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => paint(false))
    clearTimeout(settle.current)
    settle.current = window.setTimeout(() => paint(true), 140)
  }, [keep, paint])

  useEffect(() => {
    const size = () => {
      const b = box.current!, dpr = Math.min(2.5, devicePixelRatio || 1)
      for (const c of [main.current!, marks.current!]) (c.width = Math.round(b.clientWidth * dpr)), (c.height = Math.round(b.clientHeight * dpr))
      cache.current = null
      keep()
      paint(true)
    }
    size()
    const watch = new ResizeObserver(size)
    watch.observe(box.current!)
    return () => (watch.disconnect(), clearTimeout(settle.current), cancelAnimationFrame(frame.current))
  }, [paint, keep])

  const zoomAt = useCallback((factor: number, px?: number, py?: number) => {
    const l = look.current, { W, H } = place()
    const s = Math.max(1, Math.min(6, l.s * factor)), f = s / l.s
    const cx = (px ?? W / 2) - W / 2, cy = (py ?? H / 2) - H / 2
    look.current = { s, x: cx - (cx - l.x) * f, y: cy - (cy - l.y) * f }
    move()
  }, [move, place])

  // the page must not scroll while the wheel zooms, which needs a listener that may say no
  useEffect(() => {
    const b = box.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = b.getBoundingClientRect()
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0022)), e.clientX - r.left, e.clientY - r.top)
    }
    b.addEventListener('wheel', wheel, { passive: false })
    return () => b.removeEventListener('wheel', wheel)
  }, [zoomAt])

  const fingers = useRef(new Map<number, P>())
  const press = useRef<{ at: P; t: number; moved: boolean } | null>(null)
  const here = (e: React.PointerEvent): P => {
    const r = box.current!.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    fingers.current.set(e.pointerId, here(e))
    press.current = fingers.current.size === 1 ? { at: here(e), t: performance.now(), moved: false } : null
    setCross(null)
  }
  const drag = (e: React.PointerEvent) => {
    const old = fingers.current.get(e.pointerId)
    if (!old) return
    const now = here(e), others = [...fingers.current].filter(([id]) => id !== e.pointerId)
    if (others.length) {
      const o = others[0][1]
      const before = Math.hypot(old[0] - o[0], old[1] - o[1]) || 1, after = Math.hypot(now[0] - o[0], now[1] - o[1])
      look.current.x += (now[0] - old[0]) / 2
      look.current.y += (now[1] - old[1]) / 2
      zoomAt(after / before, (now[0] + o[0]) / 2, (now[1] + o[1]) / 2)
    } else {
      const p = press.current
      if (p && !p.moved && Math.hypot(now[0] - p.at[0], now[1] - p.at[1]) < 9) return
      if (p) p.moved = true
      look.current.x += now[0] - old[0]
      look.current.y += now[1] - old[1]
      move()
    }
    fingers.current.set(e.pointerId, now)
  }
  const lift = (e: React.PointerEvent) => {
    const p = press.current
    fingers.current.delete(e.pointerId)
    if (p && !p.moved && performance.now() - p.t < 700 && onTap) {
      const { k, ox, oy } = place()
      onTap([(p.at[0] - ox) / k, (p.at[1] - oy) / k])
    }
    press.current = null
  }

  const keys = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 45 : 14
    const go: Record<string, P> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (go[e.key]) {
      e.preventDefault()
      const from = cross ?? [500, 940]
      const to: P = [Math.max(view.x, Math.min(view.x + view.w, from[0] + go[e.key][0])), Math.max(view.y, Math.min(view.y + view.h, from[1] + go[e.key][1]))]
      setCross(to)
      // follow the crosshair when it nears the edge
      const { k, ox, oy, W, H } = place()
      const sx = to[0] * k + ox, sy = to[1] * k + oy
      if (sx < 60 || sx > W - 60 || sy < 60 || sy > H - 60) ((look.current.x += W / 2 - sx), (look.current.y += H / 2 - sy), move())
    } else if (e.key === 'Enter' || e.key === ' ') {
      if ((e.target as HTMLElement).closest('button')) return
      e.preventDefault()
      if (cross && onTap) onTap(cross)
    } else if (e.key === '+' || e.key === '=') zoomAt(1.4)
    else if (e.key === '-') zoomAt(1 / 1.4)
  }

  const at = miss && box.current ? (({ k, ox, oy }) => ({ left: miss.p[0] * k + ox, top: miss.p[1] * k + oy }))(place()) : null
  return (
    <div ref={box} className="zoom" onPointerDown={down} onPointerMove={drag} onPointerUp={lift} onPointerCancel={(e) => (fingers.current.delete(e.pointerId), (press.current = null))} onKeyDown={keys}
      tabIndex={0} role="application" aria-label={label}>
      <canvas ref={main} />
      <canvas ref={marks} />
      {at && <span key={miss!.n} className="miss" style={at} aria-hidden="true">×</span>}
      <div className="lens">
        <button type="button" onClick={() => zoomAt(1.5)} aria-label="Closer" disabled={zoom >= 6}>+</button>
        <button type="button" onClick={() => zoomAt(1 / 1.5)} aria-label="Further away" disabled={zoom <= 1}>−</button>
      </div>
    </div>
  )
}
