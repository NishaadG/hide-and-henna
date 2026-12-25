import { useState } from 'react'
import type { Style } from '../../shared/design.ts'
import { api, mine } from './api.ts'
import { Dialog } from './Dialog.tsx'

interface Props { name: string; seed: string; style: Style; level: number; thumbLeft: boolean; tone: number; count: number; onClose: () => void }

export function SendDialog({ onClose, count, ...hunt }: Props) {
  const [sender, setSender] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [id, setId] = useState('')
  const [copied, setCopied] = useState(false)
  const link = `${location.origin}/h/${id}`
  const words = `${sender.trim() || 'Someone'} hid a name in this mehndi. ${count} letters. Can you find them all?`

  const make = async () => {
    setBusy(true)
    setError('')
    try {
      const made = await api.createHunt({ ...hunt, sender, note })
      mine.add({ id: made.id, key: made.key, name: hunt.name, made: Date.now() })
      setId(made.id)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setError('Your browser would not copy it. Press and hold the link instead.')
    }
  }

  if (id)
    return (
      <Dialog title="It is hidden." onClose={onClose}>
        <p>Send this to the person who has to find it. They will see the mehndi and {count} empty places.</p>
        <p className="link"><a href={link} target="_blank" rel="noreferrer">{link.replace(/^https?:\/\//, '')}</a></p>
        <div className="go">
          <button type="button" className="button" onClick={copy}>{copied ? 'Copied' : 'Copy the link'}</button>
          <a className="plain" href={`https://wa.me/?text=${encodeURIComponent(`${words} ${link}`)}`} target="_blank" rel="noreferrer">Send on WhatsApp</a>
          {'share' in navigator && <button type="button" className="plain" onClick={() => navigator.share({ text: words, url: link }).catch(() => {})}>More ways</button>}
        </div>
        {error && <p className="note bad" role="alert">{error}</p>}
        <p className="note"><a href={`/m/${id}`}>See how they are doing</a>. This page is kept in this browser only.</p>
      </Dialog>
    )

  return (
    <Dialog title={`Hide “${hunt.name}”`} onClose={onClose}>
      <form onSubmit={(e) => (e.preventDefault(), void make())}>
        <label htmlFor="sender">Your name <i>if you want them to know who hid it</i></label>
        <input id="sender" value={sender} onChange={(e) => setSender(e.target.value)} maxLength={40} autoComplete="given-name" />
        <label htmlFor="note">A note that opens when they find every letter</label>
        <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} rows={3} placeholder="Took you long enough." />
        <p className="count" aria-hidden="true">{[...note].length} of 280</p>
        {error && <p className="note bad" role="alert">{error}</p>}
        <div className="go"><button className="button" disabled={busy}>{busy ? 'Hiding it…' : 'Make the link'}</button></div>
        <p className="note">Anyone with the link can look. It is deleted after 60 days, or sooner if you say so.</p>
      </form>
    </Dialog>
  )
}
