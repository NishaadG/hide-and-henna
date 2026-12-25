import type { Glyph, Style } from '../../shared/design.ts'
import type { P } from '../../shared/geom.ts'
import type { Drawing } from '../../shared/paths.ts'
import { split } from '../../shared/split.ts'

export interface Found { letter: number; text: string; c: P; r: number }
export interface PlayState {
  play: string; count: number; found: Found[]; misses: number; hints: number; seconds: number; wait: number
  done: boolean; note?: string; name?: string; hit?: number | false | null; hint?: { text: string; place: string }
}
export interface HuntInfo { id: string; count: number; style: Style; level: number; thumbLeft: boolean; tone: number; sender: string; hasNote: boolean; drawing: Drawing }
export interface Results {
  id: string; letters: string[]; spots: { letter: number; c: P; r: number }[]; drawing: Drawing; thumbLeft: boolean; tone: number; style: Style; level: number; note: string; sender: string
  created: string; expires: string | null; plays: { found: number[]; misses: number; hints: number; seconds: number; done: boolean; started: string }[]
}

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message) }
}

async function call<T>(method: string, path: string, body?: unknown, key?: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(key ? { 'x-hunt-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined })
  } catch {
    throw new ApiError('No connection. Check your internet and try again.', 0)
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(data?.error ?? 'The server could not do that just now. Please try again in a moment.', res.status)
  return data as T
}

export const api = {
  createHunt: (b: { name: string; seed: string; style: Style; level: number; thumbLeft: boolean; tone: number; sender: string; note: string }) => call<{ id: string; key: string }>('POST', '/hunts', b),
  hunt: (id: string) => call<HuntInfo>('GET', `/hunts/${id}`),
  start: (id: string) => call<PlayState>('POST', `/hunts/${id}/plays`),
  play: (play: string) => call<PlayState>('GET', `/plays/${play}`),
  tap: (play: string, x: number, y: number) => call<PlayState>('POST', `/plays/${play}/taps`, { x, y }),
  hint: (play: string) => call<PlayState>('POST', `/plays/${play}/hints`),
  results: (id: string, key: string) => call<Results>('GET', `/hunts/${id}/results`, undefined, key),
  remove: (id: string, key: string) => call<{ ok: true }>('DELETE', `/hunts/${id}`, undefined, key),
}

/** Letter outlines: English ones are already here, the rest come from the server and are remembered. */
const known = new Map<string, Glyph>()
let latin: Promise<void> | undefined
export async function letterShapes(name: string): Promise<Glyph[]> {
  await (latin ??= import('./latin.gen.ts').then(({ LATIN }) => LATIN.forEach((g) => known.set(g.text, g))))
  const want = split(name).map((t) => (/\p{Script=Latin}/u.test(t) ? t.toLocaleUpperCase('en') : t))
  if (want.some((t) => !known.has(t))) {
    const { letters } = await call<{ letters: Glyph[] }>('POST', '/letters', { name: want.length < 2 ? want[0] + want[0] : want.join('') })
    letters.forEach((g) => known.set(g.text, g))
  }
  return want.map((t) => known.get(t)!).filter(Boolean)
}

export interface Mine { id: string; key: string; name: string; made: number }
const SHELF = 'hide-and-henna:mine'
export const mine = {
  all(): Mine[] {
    try { return JSON.parse(localStorage.getItem(SHELF) ?? '[]') } catch { return [] }
  },
  add(m: Mine) {
    try { localStorage.setItem(SHELF, JSON.stringify([m, ...mine.all()].slice(0, 40))) } catch { /* private window: the link still works */ }
  },
  drop(id: string) {
    try { localStorage.setItem(SHELF, JSON.stringify(mine.all().filter((m) => m.id !== id))) } catch { /* same */ }
  },
}

export function clock(s: number) {
  const m = Math.floor(s / 60)
  return m ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`
}
