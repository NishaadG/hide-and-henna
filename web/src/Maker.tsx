import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { draw, STYLES, type Glyph, type Style } from '../../shared/design.ts'
import { TONES, type Ink } from '../../shared/paint.ts'
import { toDrawing } from '../../shared/paths.ts'
import { Rng } from '../../shared/random.ts'
import { split } from '../../shared/split.ts'
import { letterShapes, mine } from './api.ts'
import { HandCanvas } from './HandCanvas.tsx'
import { Ornament } from './ornament.tsx'
import { SendDialog } from './Send.tsx'

const OnHand = lazy(() => import('./OnHand.tsx'))
const Stencil = lazy(() => import('./Stencil.tsx'))

export const STYLE_NAMES: Record<Style, string> = { mandala: 'Gol tikki', bel: 'Arabic bel', jaal: 'Jaal' }
const STYLE_NOTES: Record<Style, string> = { mandala: 'a wheel in the palm', bel: 'a vine to one finger', jaal: 'a net over everything' }
export const LEVELS = ['Easy', 'Tricky', 'Cruel']
export const MAX_LETTERS = 14

export function Maker() {
  const [name, setName] = useState('')
  const [letters, setLetters] = useState<Glyph[]>([])
  const [problem, setProblem] = useState('')
  const [style, setStyle] = useState<Style>('mandala')
  const [number, setNumber] = useState(() => 100 + Math.floor(Math.random() * 900))
  const [level, setLevel] = useState<0 | 1 | 2>(1)
  const [thumbLeft, setThumbLeft] = useState(false)
  const [tone, setTone] = useState(1)
  const [ink, setInk] = useState<Ink>('paste')
  const [show, setShow] = useState(false)
  const [open, setOpen] = useState<'send' | 'hand' | 'print' | null>(null)
  const box = useRef<HTMLInputElement>(null)
  const count = split(name).length
  const seed = `n${number}`

  useEffect(() => {
    if (!count) return setLetters([]), setProblem('')
    if (count > MAX_LETTERS) return setProblem(`That is ${count} letters. The most a hand can hide is ${MAX_LETTERS}.`)
    let current = true
    const wait = setTimeout(() => {
      letterShapes(name).then(
        (l) => current && (setLetters(l), setProblem('')),
        (e: Error) => current && setProblem(e.message),
      )
    }, /[^\u0000-\u024f]/.test(name) ? 280 : 0)
    return () => ((current = false), clearTimeout(wait))
  }, [name, count])

  const design = useMemo(() => draw({ seed, style, level, thumbLeft }, letters), [seed, style, level, thumbLeft, letters])
  const quiet = useDeferredValue(design)
  const sent = useMemo(() => {
    const r = new Rng(seed)
    return toDrawing(quiet.marks.filter((m) => m.k === 'fill'), (l) => r.shuffle(l)).fill.slice(0, 2600)
  }, [quiet, seed])
  const ready = letters.length >= 2 && letters.length === count && !problem
  const ask = (what: 'send' | 'hand' | 'print') => {
    if (what !== 'send' || ready) return setOpen(what)
    setProblem(count ? 'A name needs at least two letters.' : 'Type a name first.')
    box.current?.focus()
  }
  const shelf = useMemo(() => mine.all(), [open])

  return (
    <>
      <main>
      <div className="maker">
        <section className="desk">
          <header>
            <p className="mark">Hide &amp; Henna</p>
            <h1>Hide a name in mehndi.</h1>
            <p className="lead">A bride’s mehndi often hides the groom’s name, and he has to find it. Hide any name here, send the link, and see how long they take.</p>
          </header>

          <div className="ask">
            <label htmlFor="name">Whose name?</label>
            <input id="name" ref={box} value={name} onChange={(e) => setName(e.target.value)} placeholder="Type it here" autoComplete="off" autoCapitalize="words" spellCheck={false} maxLength={60} aria-describedby="name-note" aria-invalid={!!problem} />
            <p id="name-note" className={problem ? 'note bad' : 'note'} role="status">
              {problem || (count ? `${count} ${count === 1 ? 'letter is' : 'letters are'} somewhere on this hand.` : 'English, हिन्दी, ગુજરાતી, தமிழ், বাংলা, اردو and five more scripts.')}
            </p>
            <label className="tick"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show me where they are</label>
          </div>

          <div className="go">
            <button type="button" className="button" onClick={() => ask('send')}>Send it to be found</button>
            <button type="button" className="plain" onClick={() => ask('hand')}>Try it on my hand</button>
            <button type="button" className="plain" onClick={() => ask('print')}>Print it to draw</button>
          </div>

          <div className="set">
            <fieldset className="styles">
              <legend>Pattern</legend>
              {STYLES.map((s) => (
                <label key={s} className={s === style ? 'on' : ''}>
                  <input type="radio" name="style" checked={s === style} onChange={() => setStyle(s)} />
                  <Thumb style={s} seed={seed} tone={tone} thumbLeft={thumbLeft} />
                  <b>{STYLE_NAMES[s]}</b>
                  <span>{STYLE_NOTES[s]}</span>
                </label>
              ))}
            </fieldset>
            <button type="button" className="plain again" onClick={() => setNumber(100 + ((number * 7 + 131) % 900))}>Another pattern <span>No. {number}</span></button>

            <div className="row">
              <Pick legend="How hard" options={LEVELS} value={level} onChange={(v) => setLevel(v as 0 | 1 | 2)} />
              <Pick legend="Hand" options={['Left', 'Right']} value={thumbLeft ? 0 : 1} onChange={(v) => setThumbLeft(v === 0)} />
              <Pick legend="Henna" options={['Wet', 'Stained']} value={ink === 'paste' ? 0 : 1} onChange={(v) => setInk(v ? 'stain' : 'paste')} />
              <fieldset className="tones">
                <legend>Skin</legend>
                {TONES.map((t, i) => (
                  <label key={t.name} title={t.name} className={i === tone ? 'on' : ''} style={{ background: t.skin }}>
                    <input type="radio" name="tone" checked={i === tone} onChange={() => setTone(i)} aria-label={t.name} />
                  </label>
                ))}
              </fieldset>
            </div>
          </div>
        </section>

        <div className="stage">
          <HandCanvas design={design} tone={tone} ink={ink} thumbLeft={thumbLeft} show={show} redraw={`${seed}${style}${level}${thumbLeft}`}
            label={`An open ${thumbLeft ? 'left' : 'right'} hand covered in ${STYLE_NAMES[style]} mehndi${count ? `, with ${count} letters hidden in it` : ''}.`} />
        </div>
      </div>

      <section className="try">
        <Ornament kind="crown" />
        <div>
          <h2>Try to find one first.</h2>
          <p>Aanya has hidden a five letter name. Most of what looks like a letter is only a curl.</p>
          <a className="button haldi" href="/h/demo">Look for it</a>
        </div>
        {shelf.length > 0 && (
          <div className="shelf">
            <h3>Names you have hidden</h3>
            <ul>{shelf.slice(0, 8).map((m) => <li key={m.id}><a href={`/m/${m.id}`}>{m.name}</a></li>)}</ul>
          </div>
        )}
      </section>

      <section className="secret">
        <div>
          <h2>The link does not know the answer.</h2>
          <p>Whoever opens your link gets one drawing. Leaves, dots and letters are melted into the same few lines and shuffled, so there is nothing to peek at.</p>
          <p>Only the server knows where the letters are, and it answers one question at a time: is there a letter where you just tapped?</p>
        </div>
        <figure>
          <pre aria-hidden="true">{sent}</pre>
          <figcaption>A piece of what their browser receives. Nothing in it says which shapes are letters.</figcaption>
        </figure>
      </section>
      <section className="facts">
        <div>
          <h2>Your photo stays with you.</h2>
          <p>When you try a pattern on your own hand, your phone finds your fingers on its own. No picture is ever sent anywhere.</p>
        </div>
        <div>
          <h2>It can go on a real hand.</h2>
          <p>Print the pattern at the true size of your hand and trace it with a cone. The letters stay where they are, so the hunt works on skin too.</p>
        </div>
      </section>
      </main>
      <footer>
        <Ornament kind="vine" />
        <p>Hidden names are deleted after 60 days. There are no accounts and no trackers.</p>
      </footer>

      {open === 'send' && <SendDialog name={name.trim()} seed={seed} style={style} level={level} thumbLeft={thumbLeft} tone={tone} count={count} onClose={() => setOpen(null)} />}
      <Suspense fallback={null}>
        {open === 'hand' && <OnHand recipe={{ seed, style, level }} letters={letters} onClose={() => setOpen(null)} />}
        {open === 'print' && <Stencil recipe={{ seed, style, level, thumbLeft }} letters={letters} name={name.trim()} onClose={() => setOpen(null)} />}
      </Suspense>
    </>
  )
}

function Thumb({ style, seed, tone, thumbLeft }: { style: Style; seed: string; tone: number; thumbLeft: boolean }) {
  const s = useDeferredValue(seed)
  const design = useMemo(() => draw({ seed: s, style, level: 0, thumbLeft }, []), [s, style, thumbLeft])
  return <HandCanvas design={design} tone={tone} ink="stain" thumbLeft={thumbLeft} show={false} redraw="" label="" />
}

function Pick({ legend, options, value, onChange }: { legend: string; options: string[]; value: number; onChange: (v: number) => void }) {
  return (
    <fieldset className="pick">
      <legend>{legend}</legend>
      <div>
        {options.map((o, i) => (
          <label key={o} className={i === value ? 'on' : ''}>
            <input type="radio" name={legend} checked={i === value} onChange={() => onChange(i)} />{o}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
