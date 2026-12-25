import { useMemo } from 'react'
import { Art } from '../../shared/art.ts'
import type { P } from '../../shared/geom.ts'
import { Bands } from '../../shared/motifs.ts'
import { toDrawing } from '../../shared/paths.ts'

const TILE = 240

/** Borders for the page, drawn by the same code that draws on hands. Each repeats sideways without a seam. */
function tile(kind: 'crown' | 'vine' | 'band'): { d: string; lines: [number, string][]; dots: number[]; h: number } {
  const a = new Art()
  const strip = { len: 100, hw: () => TILE / 2, at: (t: number, v: number): P => [TILE / 2 + (v * TILE) / 2, 100 - t * 100] }
  const b = new Bands(a, strip, 1)
  if (kind === 'crown') {
    b.line(0.03, 3.6)
    b.line(0.09, 2.4)
    b.arches(0.09, 0.42, 40, 'shade')
    b.cells(0.1, 0.5, 40, (f) => [48, 57, 64].forEach((y, i) => a.dot(f.at(0, y), 3.6 - i * 0.8)))
  } else if (kind === 'vine') {
    const wave = Array.from({ length: 49 }, (_, i): P => [(i / 48) * TILE, 78 + Math.sin((i / 48) * Math.PI * 4) * 11])
    a.line(wave, 2.8)
    for (let i = 0; i < 16; i++) {
      const x = (i + 0.5) * 15, s = i % 2 ? 1 : -1
      const y = 78 + Math.sin((x / TILE) * Math.PI * 4) * 11
      a.fill(Array.from({ length: 15 }, (_, k): P => {
        const q = k / 14, w = Math.sin(Math.PI * (q < 0.5 ? q * 2 : 2 - q * 2)) * 4.6 * (q < 0.5 ? 1 : -1), l = (q < 0.5 ? q * 2 : 2 - q * 2) * 20
        return [x + l * 0.62 + w * 0.78 * s * 1, y + s * l * 0.78 - w * 0.62]
      }))
    }
  } else {
    b.line(0.04, 3)
    b.zigzag(0.07, 0.27, 20, 2.6)
    b.line(0.3, 3)
  }
  const { fill, lines, dots } = toDrawing(a.marks)
  return { d: fill, lines, dots, h: kind === 'crown' ? 74 : kind === 'vine' ? 58 : 36 }
}

export function Ornament({ kind, className = '' }: { kind: 'crown' | 'vine' | 'band'; className?: string }) {
  const t = useMemo(() => tile(kind), [kind])
  const id = `orn-${kind}`
  return (
    <svg className={`ornament ${className}`} height={t.h * 0.62} width="100%" aria-hidden="true">
      <defs>
        <pattern id={id} width={TILE} height={t.h} patternUnits="userSpaceOnUse" patternTransform="scale(.62)">
          <g transform={`translate(0 ${t.h - 101})`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
            <path d={t.d} fill="currentColor" stroke="none" />
            {t.lines.map(([w, d]) => <path key={w} d={d} strokeWidth={w} />)}
            {Array.from({ length: t.dots.length / 3 }, (_, i) => <circle key={i} cx={t.dots[i * 3]} cy={t.dots[i * 3 + 1]} r={t.dots[i * 3 + 2]} fill="currentColor" stroke="none" />)}
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}
