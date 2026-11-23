/**
 * packages/db/src/connection.ts
 *
 * Connection settings shared by migrate, seed and the maintenance scripts.
 * Every connection speaks UTC: mysql2 reads and writes Date values as UTC
 * (`timezone: 'Z'`) and the session time zone is set to +00:00, so
 * ON UPDATE CURRENT_TIMESTAMP and UTC_TIMESTAMP() agree regardless of the
 * server's own zone.
 */

import mysql from 'mysql2/promise'

/** The URL for schema work: MIGRATE_DATABASE_URL if set, else DATABASE_URL. */
export function migrateDatabaseUrl(): string {
  const url = process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL
  if (!url) throw new Error('Set MIGRATE_DATABASE_URL or DATABASE_URL (mysql://user:pass@host:3306/kaizen)')
  return url
}

/** The app URL (DML-only user). */
export function appDatabaseUrl(): string {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('Set DATABASE_URL (mysql://user:pass@host:3306/kaizen)')
  return url
}

/** Open one UTC connection. */
export async function connectUtc(
  url: string,
  extra: Omit<mysql.ConnectionOptions, 'uri'> = {},
): Promise<mysql.Connection> {
  const connection = await mysql.createConnection({ uri: url, timezone: 'Z', ...extra })
  await connection.query("SET time_zone = '+00:00'")
  return connection
}
