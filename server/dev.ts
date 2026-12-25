/** The whole site on this computer, with the database in memory: npm run build, then npm run dev:api. */
import { readFileSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { createHunt, makeApp } from './app.ts'
import { localDb } from './db.ts'
import { DEMO } from './demo.ts'
import { makePages } from './pages.ts'

const db = localDb().then(async (d) => (await createHunt(d, DEMO, { id: 'demo' }), d))
const app = new Hono().route('/', makeApp(() => db))
app.get('/h/:id', (c) => makePages(readFileSync('dist/index.html', 'utf8'), () => db).fetch(c.req.raw))
app.get('/m/:id', (c) => makePages(readFileSync('dist/index.html', 'utf8'), () => db).fetch(c.req.raw))
app.use('*', serveStatic({ root: './dist' }))
serve({ fetch: app.fetch, port: 8787 }, () => console.log('http://localhost:8787'))
