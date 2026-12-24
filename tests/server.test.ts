import { beforeAll, describe, expect, it } from 'vitest'
import { createHunt, LIMITS, makeApp } from '../server/app.ts'
import { localDb, type Db } from '../server/db.ts'
import { DEMO } from '../server/demo.ts'

let db: Db
let app: ReturnType<typeof makeApp>
let n = 0
const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const res = await app.request(`/api${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${n++ % 250}`, ...headers } })
  return { status: res.status, body: (await res.json()) as any }
}
const good = { name: 'Aanya', seed: 'abc', style: 'mandala', level: 1, thumbLeft: false, tone: 2, sender: 'Meera', note: 'Took you long enough.' }
const spotsOf = async (id: string) => (await db.query<any>('select spots from hunts where id = $1', [id]))[0].spots as { letter: number; c: [number, number]; r: number }[]

beforeAll(async () => {
  db = await localDb()
  app = makeApp(async () => db)
}, 60_000)

describe('making a hunt', () => {
  it('returns a link id and a private key', async () => {
    const r = await call('POST', '/hunts', good)
    expect(r.status).toBe(201)
    expect(r.body.id).toMatch(/^[a-z0-9]{8}$/)
    expect(r.body.key.length).toBeGreaterThan(20)
  })
  it.each([
    [{ ...good, name: 'A' }, /two letters/],
    [{ ...good, name: 'x'.repeat(30) }, /most a hand can hide/],
    [{ ...good, name: '王小明' }, /script/],
    [{ ...good, name: 42 }, /two letters/],
    [{ ...good, style: 'evil' }, /design/],
    [{ ...good, level: 9 }, /design/],
    [{ ...good, seed: "'; drop table hunts;--" }, /design/],
  ])('refuses %#', async (body, why) => {
    const r = await call('POST', '/hunts', body)
    expect(r.status).toBe(400)
    expect(r.body.error).toMatch(why)
  })
  it('keeps notes within bounds and stores quotes as they are', async () => {
    const r = await call('POST', '/hunts', { ...good, note: `Robert'); drop table hunts;-- ${'é'.repeat(900)}`, sender: '<b>Me</b>' })
    const [row] = await db.query<any>('select note, sender from hunts where id = $1', [r.body.id])
    expect([...row.note]).toHaveLength(LIMITS.note)
    expect(row.sender).toBe('<b>Me</b>')
  })
})

describe('looking for the name', () => {
  it('never sends the answer, in any form', async () => {
    const { body: made } = await call('POST', '/hunts', good)
    const r = await call('GET', `/hunts/${made.id}`)
    expect(Object.keys(r.body).sort()).toEqual(['count', 'drawing', 'hasNote', 'id', 'level', 'sender', 'style', 'thumbLeft', 'tone'])
    expect(Object.keys(r.body.drawing).sort()).toEqual(['dots', 'fill', 'lines'])
    const text = JSON.stringify(r.body)
    for (const secret of ['Aanya', 'Took you', 'letter', 'spots', 'key', 'seed', 'abc']) expect(text).not.toContain(secret)
    const p = await call('POST', `/hunts/${made.id}/plays`)
    expect(p.body).toMatchObject({ count: 5, found: [], done: false })
    expect(p.body.note).toBeUndefined()
    expect(p.body.name).toBeUndefined()
  })
  it('gives the letters in a different order every time', async () => {
    const a = await call('POST', '/hunts', good), b = await call('POST', '/hunts', good)
    const [x, y] = await Promise.all([a, b].map((r) => call('GET', `/hunts/${r.body.id}`)))
    expect(x.body.drawing.fill).not.toBe(y.body.drawing.fill)
    expect(x.body.drawing.fill.length).toBe(y.body.drawing.fill.length)
  })
  it('plays through to the note', async () => {
    const { body: made } = await call('POST', '/hunts', good)
    const spots = await spotsOf(made.id)
    const { body: p } = await call('POST', `/hunts/${made.id}/plays`)
    let last: any
    for (const s of spots) {
      last = (await call('POST', `/plays/${p.play}/taps`, { x: s.c[0] + s.r * 0.6, y: s.c[1] })).body
      expect(last.hit).toBe(s.letter)
      if (s !== spots.at(-1)) expect(last.note).toBeUndefined()
    }
    expect(last).toMatchObject({ done: true, note: good.note, name: 'Aanya', misses: 0 })
    const after = await call('POST', `/plays/${p.play}/taps`, { x: 0, y: 0 })
    expect(after.body.misses).toBe(0)
  })
  it('stops wild tapping', async () => {
    const { body: made } = await call('POST', '/hunts', good)
    const [spot] = await spotsOf(made.id)
    const { body: p } = await call('POST', `/hunts/${made.id}/plays`)
    for (let i = 1; i <= 3; i++) expect((await call('POST', `/plays/${p.play}/taps`, { x: -500, y: -500 })).body).toMatchObject({ hit: false, misses: i })
    const blocked = await call('POST', `/plays/${p.play}/taps`, { x: spot.c[0], y: spot.c[1] })
    expect(blocked.body.hit).toBeNull()
    expect(blocked.body.wait).toBeGreaterThan(0)
    expect(blocked.body.found).toEqual([])
    await db.query("update plays set locked_until = now() - interval '1 second' where id = $1", [p.play])
    expect((await call('POST', `/plays/${p.play}/taps`, { x: spot.c[0], y: spot.c[1] })).body.hit).toBe(spot.letter)
  })
  it('counts quick double taps once', async () => {
    const { body: made } = await call('POST', '/hunts', good)
    const spots = await spotsOf(made.id)
    const { body: p } = await call('POST', `/hunts/${made.id}/plays`)
    await Promise.all([...spots.slice(0, 4), ...spots.slice(0, 4)].map((s) => call('POST', `/plays/${p.play}/taps`, { x: s.c[0], y: s.c[1] })))
    const now = (await call('GET', `/plays/${p.play}`)).body
    expect(now.found).toHaveLength(4)
    expect(now.done).toBe(false)
  })
  it('gives hints that name a part of the hand and cost time', async () => {
    const { body: made } = await call('POST', '/hunts', good)
    const { body: p } = await call('POST', `/hunts/${made.id}/plays`)
    const h = (await call('POST', `/plays/${p.play}/hints`)).body
    expect(h.hint.place).toMatch(/palm|wrist|thumb|finger/)
    expect(h.seconds).toBeGreaterThanOrEqual(LIMITS.hintSeconds)
  })
  it.each([{ x: 'a', y: 1 }, {}, { x: null, y: undefined }, { x: 1e999, y: 2 }])('ignores a broken tap %#', async (b) => {
    const { body: p } = await call('POST', '/hunts/demo/plays').then(async (r) => (r.status === 404 ? (await createHunt(db, DEMO, { id: 'demo' }), call('POST', '/hunts/demo/plays')) : r))
    const r = await call('POST', `/plays/${p.play}/taps`, b)
    expect([400, 200]).toContain(r.status)
    expect((await call('GET', `/plays/${p.play}`)).body.found).toEqual([])
  })
})

describe('the maker', () => {
  it('sees results only with the key', async () => {
    const { body: made } = await call('POST', '/hunts', good)
    await call('POST', `/hunts/${made.id}/plays`)
    expect((await call('GET', `/hunts/${made.id}/results`)).status).toBe(404)
    expect((await call('GET', `/hunts/${made.id}/results`, undefined, { 'x-hunt-key': 'wrong' })).status).toBe(404)
    const r = await call('GET', `/hunts/${made.id}/results`, undefined, { 'x-hunt-key': made.key })
    expect(r.body.letters.join('')).toBe('Aanya')
    expect(r.body.plays).toHaveLength(1)
  })
  it('can delete a hunt, and everything about it goes', async () => {
    const { body: made } = await call('POST', '/hunts', good)
    const { body: p } = await call('POST', `/hunts/${made.id}/plays`)
    expect((await call('DELETE', `/hunts/${made.id}`)).status).toBe(404)
    expect((await call('DELETE', `/hunts/${made.id}`, undefined, { 'x-hunt-key': made.key })).status).toBe(200)
    expect((await call('GET', `/hunts/${made.id}`)).status).toBe(404)
    expect((await call('GET', `/plays/${p.play}`)).status).toBe(404)
    expect(await db.query('select 1 from plays where id = $1', [p.play])).toEqual([])
  })
  it('hunts disappear when their time is up', async () => {
    const { body: made } = await call('POST', '/hunts', good)
    await db.query("update hunts set expires_at = now() - interval '1 minute' where id = $1", [made.id])
    expect((await call('GET', `/hunts/${made.id}`)).status).toBe(404)
    await call('GET', '/health')
    expect(await db.query('select 1 from hunts where id = $1', [made.id])).toEqual([])
  })
})

describe('the database itself', () => {
  it('shows browsers nothing, even if they ask it directly', async () => {
    for (const role of ['anon', 'authenticated'])
      for (const table of ['hunts', 'plays']) {
        await db.query(`set role ${role}`)
        await expect(db.query(`select * from ${table}`)).rejects.toThrow(/permission denied/)
        await db.query('reset role')
      }
    const rls = await db.query<any>("select relname, relrowsecurity from pg_class where relname in ('hunts','plays') order by 1")
    expect(rls.map((r) => r.relrowsecurity)).toEqual([true, true])
  })
})

it('slows down a script that makes hunts without end', async () => {
  const from = { 'x-forwarded-for': '99.9.9.9' }
  const codes: number[] = []
  for (let i = 0; i < 32; i++) codes.push((await call('POST', '/hunts', { ...good, name: 'x' }, from)).status)
  expect(codes.filter((s) => s === 429)).toHaveLength(2)
})
