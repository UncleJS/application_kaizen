import { like, type Column, type SQL } from 'drizzle-orm'

/** Parameterized LIKE. Caps length and escapes `%`, `_`, and `\`. */
export function likeContains(column: Column, raw: string): SQL {
  const safe = raw.slice(0, 50).replace(/[\\%_]/g, '\\$&')
  return like(column, `%${safe}%`)
}
