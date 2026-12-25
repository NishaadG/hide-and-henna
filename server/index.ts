import { serve } from '@hono/node-server'
import { Hono } from 'hono'
// @ts-ignore the finished page, put into the server when it is bundled
import html from '../dist/index.html'
import { createHunt, makeApp } from './app.ts'
import { cloudDb, type Db } from './db.ts'
import { DEMO } from './demo.ts'
import { makePages } from './pages.ts'

let db: Promise<Db> | undefined
/** Connects on the first request, and tries again on the next one if that failed. */
const getDb = () => (db ??= cloudDb().then(async (d) => (await createHunt(d, DEMO, { id: 'demo' }), d)).catch((e) => ((db = undefined), Promise.reject(e))))

const app = new Hono().route('/', makeApp(getDb)).route('/', makePages(html, getDb))
const port = Number(process.env.PORT ?? 3000)
serve({ fetch: app.fetch, port, hostname: process.env.HOST ?? '0.0.0.0' }, () => console.log(`listening on ${port}`))
