import type { QueryResultRow } from 'pg'

export interface Db {
  query<T extends QueryResultRow>(sql: string, values?: unknown[]): Promise<T[]>
}

/** The app's Postgres on Amplify. The connection signs itself in, so there is no password anywhere. */
export async function cloudDb(): Promise<Db> {
  const { default: pg } = await import('pg')
  const { createDatabaseConnector } = await import('@aws-amplifygen3/db-js')
  const pool = new pg.Pool({ ...(await createDatabaseConnector().pgConfig()), max: 4, idleTimeoutMillis: 20_000, connectionTimeoutMillis: 12_000 })
  pool.on('error', (e) => console.error('database connection dropped:', e.message))
  return { query: async (sql, values) => (await pool.query(sql, values)).rows as never }
}

/** The same Postgres in memory, for tests and for working without the cloud. */
export async function localDb(folder?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite')
  const { readFileSync, readdirSync } = await import('node:fs')
  const db = new PGlite(folder)
  const made = await db.query<{ n: number }>("select count(*)::int as n from pg_tables where schemaname = 'public' and tablename = 'hunts'")
  if (!made.rows[0].n) {
    await db.exec('create role anon; create role authenticated;')
    for (const f of readdirSync('migrations').sort()) await db.exec(readFileSync(`migrations/${f}`, 'utf8'))
  }
  return { query: async (sql, values) => (await db.query(sql, values as unknown[])).rows as never }
}
