import { sql } from 'drizzle-orm'

// Column defaults for *_UTC timestamps. Drizzle emits these as
// `DEFAULT (UTC_TIMESTAMP())`, a MariaDB expression default (migration 0016
// moved existing databases over from now()).
// Like every other write, this relies on the session time zone being '+00:00'
// (connection.ts, apps/api/src/lib/db.ts): a TIMESTAMP column reads the
// UTC_TIMESTAMP() value as session-local time.
// ON UPDATE cannot use this: MariaDB accepts only CURRENT_TIMESTAMP there, so
// updated_at_UTC keeps `.onUpdateNow()`. On the UTC sessions both are equal.
export const utcNow = sql`(UTC_TIMESTAMP())`
/** For fsp: 3 columns: millisecond precision. */
export const utcNowMs = sql`(UTC_TIMESTAMP(3))`
