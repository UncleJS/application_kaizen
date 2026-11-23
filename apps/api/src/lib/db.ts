import { AsyncLocalStorage } from 'node:async_hooks'
import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import type { MySqlTable } from 'drizzle-orm/mysql-core'
import * as schema from '@kaizen/db'

type Tx = any
const txStore = new AsyncLocalStorage<Tx>()

// ─── Singleton connection pool ────────────────────────────────────────────────
// Exported as `db` — import this everywhere in the API layer.
// Never create a new drizzle instance outside this file.

let _pool: mysql.Pool | undefined
let _db: ReturnType<typeof drizzle<typeof schema>> | undefined

function getPool(): mysql.Pool {
  if (!_pool) {
    // The API connects only as the DML-only app user from DATABASE_URL
    // (mysql://user:pass@host:3306/kaizen). It never needs root credentials.
    const { DATABASE_URL, DB_POOL_MAX = '10' } = process.env
    if (!DATABASE_URL) throw new Error('DATABASE_URL is not set')

    _pool = mysql.createPool({
      uri:                DATABASE_URL,
      waitForConnections: true,
      connectionLimit:    Number(DB_POOL_MAX),
      queueLimit:         0,
      decimalNumbers:     true,
      // Dates are read and written as UTC, and every pooled connection runs
      // with a UTC session zone so ON UPDATE CURRENT_TIMESTAMP is UTC too.
      timezone:           'Z',
    })
    // The promise pool wraps a core pool; its 'connection' event fires once per
    // new physical connection, before the connection is handed out.
    ;(_pool as unknown as { pool: { on(e: 'connection', fn: (c: { query(sql: string): unknown }) => void): void } })
      .pool.on('connection', (conn) => { conn.query("SET time_zone = '+00:00'") })
  }
  return _pool
}

export function getDb() {
  if (!_db) {
    _db = drizzle(getPool(), { schema, mode: 'default' })
  }
  return _db
}

function activeDb(): any {
  return txStore.getStore() ?? getDb()
}

// Convenience alias — the default export most code will use.
// Inside withTransaction(), every db.* call uses that transaction.
export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(_target, prop) {
    const target = activeDb()
    const value = target[prop]
    return typeof value === 'function' ? value.bind(target) : value
  },
})

/**
 * Run fn in a DB transaction. Nested db calls (including writeAudit) join it.
 * Do not Promise.all queries inside fn — one connection cannot run them concurrently.
 */
export async function withTransaction<T>(fn: () => Promise<T>): Promise<T> {
  const current = txStore.getStore()
  if (current) return fn()
  return getDb().transaction(async (tx) => txStore.run(tx, fn))
}

export async function closePool(): Promise<void> {
  if (_pool) {
    await _pool.end()
    _pool = undefined
    _db = undefined
  }
}

// ─── insertAndGetId ──────────────────────────────────────────────────────────
// Drizzle's MySQL `.execute()` returns the mysql2 [ResultSetHeader, FieldPacket]
// tuple, which is awkwardly typed and forces `as any` casts at every call site.
// This helper centralises the cast and returns the new row's primary key.
//
// Usage:
//   const id = await insertAndGetId(items, { tenantId, title, ... })
export async function insertAndGetId<TTable extends MySqlTable>(
  table:  TTable,
  values: TTable['$inferInsert'],
): Promise<number> {
  const result = (await db
    .insert(table)
    .values(values as unknown as never)
    .execute()) as unknown as Array<{ insertId?: number }>
  return Number(result[0]?.insertId ?? 0)
}
