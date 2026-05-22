import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import type { MySqlTable } from 'drizzle-orm/mysql-core'
import * as schema from '@kaizen/db'

// ─── Singleton connection pool ────────────────────────────────────────────────
// Exported as `db` — import this everywhere in the API layer.
// Never create a new drizzle instance outside this file.

let _pool: mysql.Pool | undefined
let _db: ReturnType<typeof drizzle<typeof schema>> | undefined

function getPool(): mysql.Pool {
  if (!_pool) {
    const {
      DB_HOST     = 'localhost',
      DB_PORT     = '14852',
      DB_USER     = 'kaizen',
      DB_PASSWORD = '',
      DB_NAME     = 'kaizen',
      DB_POOL_MIN = '2',
      DB_POOL_MAX = '10',
    } = process.env

    _pool = mysql.createPool({
      host:               DB_HOST,
      port:               Number(DB_PORT),
      user:               DB_USER,
      password:           DB_PASSWORD,
      database:           DB_NAME,
      waitForConnections: true,
      connectionLimit:    Number(DB_POOL_MAX),
      queueLimit:         0,
      decimalNumbers:     true,
    })
  }
  return _pool
}

export function getDb() {
  if (!_db) {
    _db = drizzle(getPool(), { schema, mode: 'default' })
  }
  return _db
}

// Convenience alias — the default export most code will use
export const db = new Proxy({} as ReturnType<typeof drizzle<typeof schema>>, {
  get(_target, prop) {
    return (getDb() as any)[prop]
  },
})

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
