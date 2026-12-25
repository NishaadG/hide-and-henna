import { useEffect, useMemo, useState } from 'react'
import { api, clock, mine, type Results as Data } from './api.ts'
import { ZoomHand } from './ZoomHand.tsx'

const day = (d: string) => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export default function Results({ id }: { id: string }) {
  const key = useMemo(() => mine.all().find((m) => m.id === id)?.key, [id])
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState(key ? '' : 'This page only opens in the browser that hid the name.')
  const [sure, setSure] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!key) return
    let on = true
    const get = () => api.results(id, key).then((d) => on && setData(d), (e: Error) => on && setError(e.message))
    void get()
    const t = setInterval(() => document.visibilityState === 'visible' && void get(), 5000)
    return () => ((on = false), clearInterval(t))
  }, [id, key])

  if (error)
    return (
      <main className="alone">
        <h1>Nothing to show here.</h1>
        <p>{error}</p>
        <p><a className="button" href="/">Hide a name</a></p>
      </main>
    )
  if (!data) return <p className="alone" role="status">Looking…</p>
  const link = `${location.origin}/h/${id}`
  const remove = async () => {
    if (!sure) return setSure(true)
    await api.remove(id, key!).then(() => (mine.drop(id), location.assign('/')), (e: Error) => setError(e.message))
  }
  return (
    <main className="results">
      <section className="desk">
        <a className="mark" href="/">Hide &amp; Henna</a>
        <h1>{data.letters.join('')}</h1>
        <p className="lead">{data.plays.length ? '' : 'Nobody has started looking yet. This page updates by itself.'}</p>
        <ul className="plays">
          {data.plays.map((p, i) => (
            <li key={i} className={p.done ? 'done' : ''}>
              <b>{p.done ? `Found it in ${clock(p.seconds)}` : `${p.found.length} of ${data.letters.length} letters so far`}</b>
              <span className="slots small" aria-hidden="true">{data.letters.map((l, k) => <i key={k} className={p.found.includes(k) ? 'got' : ''}>{l.toLocaleUpperCase()}</i>)}</span>
              <span>{p.misses} wrong {p.misses === 1 ? 'tap' : 'taps'}{p.hints ? `, ${p.hints} ${p.hints === 1 ? 'hint' : 'hints'}` : ''}. Started {day(p.started)}.</span>
            </li>
          ))}
        </ul>
        <p className="link"><a href={link}>{link.replace(/^https?:\/\//, '')}</a></p>
        <div className="go">
          <button type="button" className="button" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy the link'}</button>
          <button type="button" className="plain" onClick={remove}>{sure ? 'Yes, delete it for everyone' : 'Delete this hunt'}</button>
        </div>
        {data.expires && <p className="note">It deletes itself on {new Date(data.expires).toLocaleDateString(undefined, { day: 'numeric', month: 'long' })}.</p>}
      </section>
      <ZoomHand drawing={data.drawing} tone={data.tone} thumbLeft={data.thumbLeft} rings={data.spots} label={`The hand with all ${data.letters.length} letters ringed.`} />
    </main>
  )
}
