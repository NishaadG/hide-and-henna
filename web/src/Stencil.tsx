import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { draw, type Glyph, type Recipe } from '../../shared/design.ts'
import type { P } from '../../shared/geom.ts'
import { OUTLINE } from '../../shared/hand.ts'
import { toDrawing } from '../../shared/paths.ts'
import { Dialog } from './Dialog.tsx'

/** Width of the standard hand across the four knuckles, in hand units. */
const KNUCKLES = 412
/** What fits on A4 above the ruler, in mm. The band around the wrist starts at WRIST; on large hands it gets its own page. */
const PAGE = 272
const TOP = 228, WRIST = 1172, END = 1500

export default function Stencil({ recipe, letters, name, onClose }: { recipe: Recipe; letters: Glyph[]; name: string; onClose: () => void }) {
  const [cm, setCm] = useState(8)
  const [flip, setFlip] = useState(false)
  const [answer, setAnswer] = useState(false)
  const design = useMemo(() => draw(recipe, letters), [recipe.seed, recipe.style, recipe.level, recipe.thumbLeft, letters])
  const mm = (cm * 10) / KNUCKLES
  const across = recipe.thumbLeft !== flip
  const pages: [number, number][] = (END - TOP) * mm > PAGE ? [[TOP, WRIST], [WRIST, END]] : [[TOP, END]]

  const sheet = useMemo(() => {
    const d = toDrawing(design.marks)
    const edge = OUTLINE.map(([x, y]): P => [recipe.thumbLeft ? 1000 - x : x, y])
    return (
      <g transform={flip ? 'translate(1000 0) scale(-1 1)' : undefined}>
        <path d={`M${edge.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}`} fill="none" stroke="#777" strokeWidth={2} strokeDasharray="7 7" />
        <path d={d.fill} />
        {d.lines.map(([w, p]) => <path key={w} d={p} fill="none" stroke="#000" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />)}
        {Array.from({ length: d.dots.length / 3 }, (_, i) => <circle key={i} cx={d.dots[i * 3]} cy={d.dots[i * 3 + 1]} r={d.dots[i * 3 + 2]} />)}
        {answer && design.spots.map((s) => <circle key={s.letter} cx={s.c[0]} cy={s.c[1]} r={s.r} fill="none" stroke="#c20f52" strokeWidth={4} />)}
      </g>
    )
  }, [design, flip, answer, recipe.thumbLeft])

  const x0 = across ? 60 : 165
  const art = (style: React.CSSProperties, [from, to] = [TOP, END]) => <svg viewBox={`${x0} ${from} 775 ${to - from}`} style={style} role="img" aria-label="The pattern as black lines on white">{sheet}</svg>

  return (
    <Dialog title="Print it to draw" onClose={onClose} wide>
      <div className="stencil">
        <div className="paper">{art({ width: '100%' })}</div>
        <div>
          <p>This prints at the real size of your hand. Trace it with a cone, or lay the paper over your skin and copy it part by part.</p>
          <label className="slide" htmlFor="cm">Your hand across the four knuckles: <b>{cm.toFixed(1)} cm</b></label>
          <input id="cm" type="range" min="5" max="10" step="0.1" value={cm} onChange={(e) => setCm(+e.target.value)} />
          <label className="tick"><input type="checkbox" checked={flip} onChange={(e) => setFlip(e.target.checked)} /> Mirror it, for transfer paper</label>
          {letters.length > 0 && <label className="tick"><input type="checkbox" checked={answer} onChange={(e) => setAnswer(e.target.checked)} /> Ring the hidden letters</label>}
          <div className="go"><button type="button" className="button" onClick={() => window.print()}>Print</button></div>
          <p className="note">In the print window, set the scale to 100%. The small ruler on the page should measure 5 cm.</p>
          <p className="note">Use natural henna. “Black henna” can contain PPD, a hair dye that blisters some people’s skin.</p>
        </div>
      </div>
      {createPortal(
        <div className="print">
          {pages.map((part, i) => (
            <section key={i}>
              {art({ width: `${775 * mm}mm`, height: `${(part[1] - part[0]) * mm}mm` }, part)}
              <div className="ruler"><i />5 cm. {pages.length > 1 ? `Page ${i + 1} of 2, ${i ? 'the wrist' : 'the hand'}. ` : ''}Hand: {cm.toFixed(1)} cm across the knuckles.{answer && name ? ` Hidden: ${name}` : ''}</div>
            </section>
          ))}
        </div>,
        document.body,
      )}
    </Dialog>
  )
}
