/**
 * scripts/cleanup-auth-tables.ts
 *
 * Periodic maintenance for the two transient auth-state tables:
 *
 *   - revoked_tokens  — JWT denylist. Soft-archives rows whose `expires_at_UTC`
 *                       is more than 7 days in the past (the token is long
 *                       past its natural expiry — keeping the denylist entry
 *                       around any longer serves no purpose).
 *   - auth_attempts   — login rate limit windows. Soft-archives rows whose
 *                       `window_start_UTC` is more than 1 day old (the 15-min
 *                       rate-limit window expired long ago).
 *
 * Archive-only: rows are never hard-deleted. Run from cron / systemd timer:
 *
 *   podman exec kaizen-api bun run scripts/cleanup-auth-tables.ts
 *
 * Exit code is non-zero only on a real error (connection failure, etc.).
 */

import { drizzle } from 'drizzle-orm/mysql2'
import mysql from 'mysql2/promise'
import { revokedTokens, authAttempts } from '@kaizen/db'
import { and, isNull, lt } from 'drizzle-orm'

const REVOKED_GRACE_DAYS  = 7
const ATTEMPTS_GRACE_DAYS = 1

async function main(): Promise<void> {
  // App user (UPDATE only is enough: rows are archived, never deleted).
  // UTC on both sides so the cutoffs compare against UTC column values.
  const url = process.env.DATABASE_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  const connection = await mysql.createConnection({ uri: url, timezone: 'Z' })
  await connection.query("SET time_zone = '+00:00'")
  const db = drizzle(connection)

  const now = new Date()
  const revokedCutoff  = new Date(now.getTime() - REVOKED_GRACE_DAYS  * 24 * 60 * 60 * 1000)
  const attemptsCutoff = new Date(now.getTime() - ATTEMPTS_GRACE_DAYS * 24 * 60 * 60 * 1000)

  const revokedResult = await db.update(revokedTokens)
    .set({ archivedAt: now })
    .where(and(
      isNull(revokedTokens.archivedAt),
      lt(revokedTokens.expiresAt, revokedCutoff),
    ))
    .execute() as unknown as { affectedRows?: number }[]

  const attemptsResult = await db.update(authAttempts)
    .set({ archivedAt: now })
    .where(and(
      isNull(authAttempts.archivedAt),
      lt(authAttempts.windowStartAt, attemptsCutoff),
    ))
    .execute() as unknown as { affectedRows?: number }[]

  const revokedArchived  = (revokedResult  as any)?.[0]?.affectedRows ?? 0
  const attemptsArchived = (attemptsResult as any)?.[0]?.affectedRows ?? 0

  console.log(`[cleanup-auth-tables] revoked_tokens archived: ${revokedArchived} (cutoff ${revokedCutoff.toISOString()})`)
  console.log(`[cleanup-auth-tables] auth_attempts archived:  ${attemptsArchived} (cutoff ${attemptsCutoff.toISOString()})`)

  await connection.end()
}

main().catch((err) => {
  console.error('[cleanup-auth-tables] failed:', err)
  process.exit(1)
})
