import { useCallback, useEffect, useRef, useState } from 'react'
import type { P } from '../../shared/geom.ts'
import { api, ApiError, clock, type HuntInfo, type PlayState } from './api.ts'
import { Ornament } from './ornament.tsx'
import { ZoomHand } from './ZoomHand.tsx'

const shelf = (id: string) => `hide-and-henna:play:${id}`
const read = (id: string) => { try { return localStorage.getItem(shelf(id)) } catch { return null } }
const write = (id: string, v: string | null) => { try { v ? localStorage.setItem(shelf(id), v) : localStorage.removeItem(shelf(id)) } catch { /* private window */ } }

export default function Hunt({ id }: { id: string }) {
  const [hunt, setHunt] = useState<HuntInfo | null>(null)
  const [game, setGame] = useState<PlayState | null>(null)
  const [error, setError] = useState('')
  const [say, setSay] = useState('')
  const [time, setTime] = useState(0)
  const [wait, setWait] = useState(0)
  const [miss, setMiss] = useState<{ p: P; n: number } | null>(null)
  const [reveal, setReveal] = useState(false)
  const [busy, setBusy] = useState(false)
  const synced = useRef({ at: 0, seconds: 0, wait: 0 })
  const sending = useRef(false)

  const take = useCallback((s: PlayState) => {
    synced.current = { at: Date.now(), seconds: s.seconds, wait: s.wait }
    setGame(s)
    setTime(s.seconds)
    setWait(s.wait)
  }, [])

  useEffect(() => {
    api.hunt(id).then(setHunt, (e: ApiError) => setError(e.message))
    const old = read(id)
    if (old) api.play(old).then((s) => (take(s), s.done && setReveal(true)), () => write(id, null))
  }, [id, take])

  useEffect(() => {
    if (!game || game.done) return
    const t = setInterval(() => {
      const gone = Math.floor((Date.now() - synced.current.at) / 1000)
      setTime(synced.current.seconds + gone)
      setWait(Math.max(0, synced.current.wait - gone))
    }, 250)
    return () => clearInterval(t)
  }, [game])

  const start = async () => {
    setBusy(true)
    try {
      const s = await api.start(id)
      write(id, s.play)
      setReveal(false)
      setSay('Tap a letter when you see one.')
      take(s)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  const tap = async (p: P) => {
    if (!game || game.done || sending.current) return
    if (wait > 0) return setSay(`Too many wrong taps. Look for ${wait} more ${wait === 1 ? 'second' : 'seconds'}.`)
    sending.current = true
    try {
      const s = await api.tap(game.play, p[0], p[1])
      take(s)
      if (typeof s.hit === 'number') {
        const f = s.found.find((x) => x.letter === s.hit)!
        setSay(s.done ? 'That was the last one.' : `Yes, ${f.text.toLocaleUpperCase()}. ${s.count - s.found.length} to go.`)
        navigator.vibrate?.(30)
        if (s.done) setTimeout(() => setReveal(true), 1500)
      } else if (s.hit === false) {
        setMiss({ p, n: s.misses })
        setSay(s.wait ? `That is three wrong. Just look for ${s.wait} seconds.` : 'Only a curl. Keep looking.')
      }
    } catch (e) {
      setSay((e as Error).message)
    }
    sending.current = false
  }
  const hint = async () => {
    if (!game) return
    try {
      const s = await api.hint(game.play)
      take(s)
      if (s.hint) setSay(`There is ${/^[aefhilmnorsx]/i.test(s.hint.text) ? 'an' : 'a'} ${s.hint.text.toLocaleUpperCase()} on ${s.hint.place}.`)
    } catch (e) {
      setSay((e as Error).message)
    }
  }

  if (error)
    return (
      <main className="alone">
        <h1>Nothing is hidden here.</h1>
        <p>{error}</p>
        <p><a className="button" href="/">Hide a name yourself</a></p>
      </main>
    )
  if (!hunt) return <p className="alone" role="status">Unwrapping the hand…</p>

  const who = hunt.sender || 'Someone'
  const slots = Array.from({ length: hunt.count }, (_, i) => game?.found.find((f) => f.letter === i))
  const started = !!game
  return (
    <main className={`hunt ${started ? '' : 'waiting'}`}>
      <header>
        <a className="mark" href="/">Hide &amp; Henna</a>
        {started && <p className="time" aria-label={`Time ${clock(time)}`}>{clock(time)}</p>}
      </header>

      <ZoomHand drawing={hunt.drawing} tone={hunt.tone} thumbLeft={hunt.thumbLeft} rings={game?.found ?? []} miss={miss} onTap={started ? tap : undefined}
        label="The hand. Drag to move, pinch or scroll to zoom, tap a letter to catch it. With a keyboard, use the arrow keys to move and Enter to tap." />

      {!started && (
        <section className="invite">
          <Ornament kind="crown" />
          <div>
            <h1>{who} hid a name in this mehndi.</h1>
            <p>{hunt.count} letters are lost in the pattern. Find every one{hunt.hasNote ? ' and their note will open' : ''}.</p>
            <button type="button" className="button" onClick={start} disabled={busy}>{busy ? 'One moment…' : 'Start looking'}</button>
            <p className="note">Zoom in as much as you like. Three wrong taps in a row and you have to sit still for five seconds.</p>
          </div>
        </section>
      )}

      {started && !reveal && (
        <section className="tray">
          <h1 className="hidden">Find the {hunt.count} letters</h1>
          <p className="say" role="status">{wait > 0 ? `Hands off for ${wait} ${wait === 1 ? 'second' : 'seconds'}. Just look.` : say || 'Tap a letter when you see one.'}</p>
          <ol className="slots" aria-label={`${game!.found.length} of ${hunt.count} letters found`}>
            {slots.map((f, i) => <li key={i} className={f ? 'got' : ''}>{f ? f.text.toLocaleUpperCase() : ''}</li>)}
          </ol>
          <button type="button" className="plain" onClick={hint}>Give me a hint <span>adds 30 s</span></button>
        </section>
      )}

      {started && reveal && game!.done && <End game={game!} hunt={hunt} who={who} again={start} />}
    </main>
  )
}

function End({ game, hunt, who, again }: { game: PlayState; hunt: HuntInfo; who: string; again: () => void }) {
  const [told, setTold] = useState('')
  const tell = async () => {
    const words = `I found all ${game.count} letters in ${clock(game.seconds)}${game.misses ? `, with ${game.misses} wrong ${game.misses === 1 ? 'tap' : 'taps'}` : ' without one wrong tap'}. ${location.href}`
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text: words })
      else (await navigator.clipboard.writeText(words), setTold('Copied. Paste it to them.'))
    } catch { /* they closed the share sheet */ }
  }
  return (
    <section className="end" aria-live="polite">
      <Ornament kind="crown" />
      <div>
        <h1>{game.name}</h1>
        <p>Found in {clock(game.seconds)}{game.misses ? `, with ${game.misses} wrong ${game.misses === 1 ? 'tap' : 'taps'}` : ', without one wrong tap'}{game.hints ? ` and ${game.hints} ${game.hints === 1 ? 'hint' : 'hints'}` : ''}.</p>
        {game.note && <blockquote><p>{game.note}</p><cite>{who}</cite></blockquote>}
        <div className="go">
          <a className="button" href="/">Hide one back</a>
          <button type="button" className="plain" onClick={tell}>{hunt.sender ? `Tell ${hunt.sender}` : 'Tell them'}</button>
          <button type="button" className="plain" onClick={again}>Look again</button>
        </div>
        {told && <p className="note" role="status">{told}</p>}
      </div>
    </section>
  )
}
