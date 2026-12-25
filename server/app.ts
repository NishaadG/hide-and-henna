import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { Hono, type Context } from 'hono'
import { compress } from 'hono/compress'
import { bodyLimit } from 'hono/body-limit'
import { draw, STYLES, type Spot, type Style } from '../shared/design.ts'
import type { Part } from '../shared/art.ts'
import { toDrawing } from '../shared/paths.ts'
import type { Db } from './db.ts'
import { split } from '../shared/split.ts'
import { glyphs } from './glyphs.ts'

export const LIMITS = { letters: 14, note: 280, sender: 40, days: 60, wrongInARow: 3, waitSeconds: 5, hintSeconds: 30 }

interface HiddenSpot extends Spot {
  part: Part
}
interface HuntRow {
  id: string
  key_hash: string
  letters: string[]
  spots: HiddenSpot[]
  drawing: unknown
  style: Style
  level: number
  thumb_left: boolean
  tone: number
  sender: string
  note: string
  created_at: Date
  expires_at: Date | null
}
interface PlayRow {
  id: string
  hunt_id: string
  found: number[]
  misses: number
  streak: number
  hints: number
  locked_until: Date | null
  started_at: Date
  finished_at: Date | null
}

const ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz'
const code = (n: number) => Array.from({ length: n }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const tidy = (v: unknown, max: number) => (typeof v === 'string' ? [...v.normalize('NFC').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim()].slice(0, max).join('') : '')

function shuffled<T>(list: T[]): T[] {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Counts recent requests per visitor, in memory only. Enough to stop a runaway script. */
function limiter(max: number, minutes: number) {
  const seen = new Map<string, number[]>()
  return (who: string) => {
    const now = Date.now(), from = now - minutes * 60_000
    if (seen.size > 5000) seen.clear()
    const list = (seen.get(who) ?? []).filter((t) => t > from)
    list.push(now)
    seen.set(who, list)
    return list.length <= max
  }
}

const PLACES: Record<Part, string> = {
  palm: 'the palm', f0: 'the thumb', f1: 'the first finger', f2: 'the middle finger', f3: 'the ring finger', f4: 'the little finger',
}

const seconds = (p: PlayRow) => Math.max(1, Math.round((+new Date(p.finished_at ?? Date.now()) - +new Date(p.started_at)) / 1000) + p.hints * LIMITS.hintSeconds)

export interface NewHunt {
  name: string
  seed: string
  style: Style
  level: 0 | 1 | 2
  thumbLeft: boolean
  tone: number
  sender: string
  note: string
}

export function createHunt(db: Db, h: NewHunt, fixed?: { id: string }) {
  const letters = glyphs(h.name)!
  const d = draw({ seed: h.seed, style: h.style, level: h.level, thumbLeft: h.thumbLeft }, letters)
  const spots: HiddenSpot[] = d.spots.map((s) => ({
    letter: s.letter, c: [Math.round(s.c[0]), Math.round(s.c[1])], r: Math.max(25, Math.round(s.r)),
    part: d.marks.find((m) => m.letter === s.letter)!.part,
  }))
  const id = fixed?.id ?? code(8), key = randomBytes(18).toString('base64url')
  const row = [id, hash(key), split(h.name), JSON.stringify(spots), JSON.stringify(toDrawing(d.marks, shuffled)), h.style, h.level, h.thumbLeft, h.tone, h.sender, h.note, fixed ? null : new Date(Date.now() + LIMITS.days * 86_400_000)]
  return db
    .query(
      `insert into hunts (id, key_hash, letters, spots, drawing, style, level, thumb_left, tone, sender, note, expires_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) on conflict (id) do nothing`,
      row,
    )
    .then(() => ({ id, key }))
}

export function makeApp(getDb: () => Promise<Db>) {
  const app = new Hono().basePath('/api')
  const mayCreate = limiter(30, 60), mayLook = limiter(400, 10), mayDraw = limiter(240, 10)
  const visitor = (c: Context) => c.req.header('x-forwarded-for')?.split(',')[0].trim() || 'local'
  const fail = (c: Context, status: 400 | 403 | 404 | 409 | 410 | 429, error: string) => c.json({ error }, status)

  app.use('*', compress())
  app.use('*', bodyLimit({ maxSize: 8 * 1024 }))
  app.use('*', async (c, next) => {
    await next()
    c.header('Cache-Control', 'no-store')
    c.header('X-Content-Type-Options', 'nosniff')
  })
  app.onError((e, c) => {
    console.error(c.req.method, new URL(c.req.url).pathname, e.message)
    return c.json({ error: 'The server could not do that just now. Please try again in a moment.' }, 500)
  })
  app.notFound((c) => c.json({ error: 'Nothing here.' }, 404))

  const body = async (c: Context) => ((await c.req.json().catch(() => null)) ?? {}) as Record<string, unknown>

  const checkName = (v: unknown): { name: string } | { error: string } => {
    const name = tidy(v, 80)
    const letters = split(name)
    if (letters.length < 2) return { error: 'A name needs at least two letters.' }
    if (letters.length > LIMITS.letters) return { error: `That is ${letters.length} letters. The most a hand can hide is ${LIMITS.letters}.` }
    if (!glyphs(name)) return { error: 'That script is not one we can draw yet. English, Hindi, Marathi, Gujarati, Punjabi, Bengali, Tamil, Telugu, Kannada, Malayalam and Urdu work.' }
    return { name }
  }

  app.get('/health', async (c) => {
    const db = await getDb()
    await db.query('delete from hunts where expires_at < now()')
    return c.json({ ok: true })
  })

  /** The outlines of a name's letters, so the maker can see the design while choosing. Nothing is stored. */
  app.post('/letters', async (c) => {
    if (!mayDraw(visitor(c))) return fail(c, 429, 'That was a lot of names. Please wait a few minutes.')
    const n = checkName((await body(c)).name)
    if ('error' in n) return fail(c, 400, n.error)
    return c.json({ letters: glyphs(n.name)!.map((g) => ({ ...g, shape: g.shape.map((s) => s.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000])) })) })
  })

  app.post('/hunts', async (c) => {
    if (!mayCreate(visitor(c))) return fail(c, 429, 'That was a lot of hunts. Please try again in an hour.')
    const b = await body(c)
    const n = checkName(b.name)
    if ('error' in n) return fail(c, 400, n.error)
    if (!STYLES.includes(b.style as Style) || ![0, 1, 2].includes(b.level as number) || typeof b.seed !== 'string' || !/^[\w-]{1,24}$/.test(b.seed)) return fail(c, 400, 'That design could not be read.')
    const tone = Number.isInteger(b.tone) && (b.tone as number) >= 0 && (b.tone as number) < 5 ? (b.tone as number) : 1
    const made = await createHunt(await getDb(), {
      name: n.name, seed: b.seed, style: b.style as Style, level: b.level as 0 | 1 | 2, thumbLeft: b.thumbLeft === true, tone,
      sender: tidy(b.sender, LIMITS.sender), note: tidy(b.note, LIMITS.note),
    })
    return c.json(made, 201)
  })

  const findHunt = async (id: string) => {
    if (!/^[a-z0-9-]{4,24}$/.test(id)) return null
    const db = await getDb()
    const [h] = await db.query<HuntRow & Record<string, unknown>>('select * from hunts where id = $1 and (expires_at is null or expires_at > now())', [id])
    return h ?? null
  }
  const gone = 'This hunt is not here any more. Hunts are deleted after 60 days, or when their maker removes them.'

  /** What the person looking gets: the drawing, and how many letters there are. */
  app.get('/hunts/:id', async (c) => {
    if (!mayLook(visitor(c))) return fail(c, 429, 'Please wait a few minutes and try again.')
    const h = await findHunt(c.req.param('id'))
    if (!h) return fail(c, 404, gone)
    return c.json({ id: h.id, count: h.letters.length, style: h.style, level: h.level, thumbLeft: h.thumb_left, tone: h.tone, sender: h.sender, hasNote: h.note !== '', drawing: h.drawing })
  })

  const state = (h: HuntRow, p: PlayRow) => ({
    play: p.id,
    count: h.letters.length,
    found: p.found.map((i) => ({ letter: i, text: h.letters[i], c: h.spots[i].c, r: h.spots[i].r })),
    misses: p.misses,
    hints: p.hints,
    seconds: seconds(p),
    wait: p.locked_until ? Math.max(0, Math.ceil((+new Date(p.locked_until) - Date.now()) / 1000)) : 0,
    ...(p.finished_at ? { done: true, note: h.note, name: h.letters.join('') } : { done: false }),
  })

  app.post('/hunts/:id/plays', async (c) => {
    if (!mayLook(visitor(c))) return fail(c, 429, 'Please wait a few minutes and try again.')
    const h = await findHunt(c.req.param('id'))
    if (!h) return fail(c, 404, gone)
    const db = await getDb()
    const [p] = await db.query<PlayRow & Record<string, unknown>>('insert into plays (id, hunt_id) values ($1, $2) returning *', [randomBytes(15).toString('base64url'), h.id])
    return c.json(state(h, p), 201)
  })

  const findPlay = async (c: Context) => {
    const db = await getDb()
    const [p] = await db.query<PlayRow & Record<string, unknown>>('select * from plays where id = $1', [c.req.param('play')])
    const h = p && (await findHunt(p.hunt_id))
    return p && h ? { db, p, h } : null
  }

  app.get('/plays/:play', async (c) => {
    const f = await findPlay(c)
    return f ? c.json(state(f.h, f.p)) : fail(c, 404, gone)
  })

  /** One tap. The answer says only whether there is a letter there. */
  app.post('/plays/:play/taps', async (c) => {
    const f = await findPlay(c)
    if (!f) return fail(c, 404, gone)
    const { db, p, h } = f
    const b = await body(c)
    const x = Number(b.x), y = Number(b.y)
    if (!Number.isFinite(x) || !Number.isFinite(y)) return fail(c, 400, 'That tap could not be read.')
    if (p.finished_at || (p.locked_until && +new Date(p.locked_until) > Date.now())) return c.json({ ...state(h, p), hit: null })
    const spot = h.spots.find((s) => Math.hypot(s.c[0] - x, s.c[1] - y) <= s.r)
    if (spot && p.found.includes(spot.letter)) return c.json({ ...state(h, p), hit: null })
    // the row is changed in one step, so two quick taps cannot undo each other
    const [q] = spot
      ? await db.query<PlayRow & Record<string, unknown>>(
          `update plays set found = case when $2::smallint = any(found) then found else found || $2::smallint end, streak = 0,
             finished_at = case when cardinality(found) + 1 >= $3::int and not $2::smallint = any(found) then coalesce(finished_at, now()) else finished_at end
           where id = $1 returning *`,
          [p.id, spot.letter, h.letters.length],
        )
      : await db.query<PlayRow & Record<string, unknown>>(
          `update plays set misses = misses + 1, streak = case when streak + 1 >= $2::int then 0 else streak + 1 end,
             locked_until = case when streak + 1 >= $2::int then now() + make_interval(secs => $3::int) else null end
           where id = $1 returning *`,
          [p.id, LIMITS.wrongInARow, LIMITS.waitSeconds],
        )
    return c.json({ ...state(h, q), hit: spot ? spot.letter : false })
  })

  /** Names the part of the hand the next letter is on, for half a minute on the clock. */
  app.post('/plays/:play/hints', async (c) => {
    const f = await findPlay(c)
    if (!f) return fail(c, 404, gone)
    const left = f.h.spots.filter((s) => !f.p.found.includes(s.letter))
    if (f.p.finished_at || !left.length) return c.json(state(f.h, f.p))
    const [q] = await f.db.query<PlayRow & Record<string, unknown>>('update plays set hints = hints + 1 where id = $1 returning *', [f.p.id])
    const s = left[f.p.hints % left.length]
    const wrist = s.part === 'palm' && s.c[1] > 1185
    return c.json({ ...state(f.h, q), hint: { text: f.h.letters[s.letter], place: wrist ? 'the wrist' : PLACES[s.part] } })
  })

  const owned = async (c: Context) => {
    const h = await findHunt(c.req.param('id')!)
    return h && same(hash(c.req.header('x-hunt-key') ?? ''), h.key_hash) ? h : null
  }

  /** For the maker, with the key only their browser has. */
  app.get('/hunts/:id/results', async (c) => {
    const h = await owned(c)
    if (!h) return fail(c, 404, gone)
    const db = await getDb()
    const plays = await db.query<PlayRow & Record<string, unknown>>('select * from plays where hunt_id = $1 order by started_at desc limit 50', [h.id])
    return c.json({
      id: h.id, letters: h.letters, spots: h.spots.map(({ letter, c, r }) => ({ letter, c, r })), drawing: h.drawing, thumbLeft: h.thumb_left, tone: h.tone, style: h.style, level: h.level, note: h.note, sender: h.sender,
      created: h.created_at, expires: h.expires_at,
      plays: plays.map((p) => ({ found: p.found, misses: p.misses, hints: p.hints, seconds: seconds(p), done: !!p.finished_at, started: p.started_at })),
    })
  })
  app.delete('/hunts/:id', async (c) => {
    const h = await owned(c)
    if (!h) return fail(c, 404, gone)
    await (await getDb()).query('delete from hunts where id = $1', [h.id])
    return c.json({ ok: true })
  })

  return app
}
