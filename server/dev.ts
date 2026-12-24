/** The same server on this computer, with the database in memory. */
import { serve } from '@hono/node-server'
import { createHunt, makeApp } from './app.ts'
import { localDb } from './db.ts'
import { DEMO } from './demo.ts'

const db = localDb().then(async (d) => (await createHunt(d, DEMO, { id: 'demo' }), d))
serve({ fetch: makeApp(() => db).fetch, port: 8787 }, () => console.log('api on http://localhost:8787'))
