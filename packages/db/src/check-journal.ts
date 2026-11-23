import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const journalPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../drizzle/meta/_journal.json',
)
const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as {
  entries: Array<{ when: number; tag: string }>
}

const entries = journal.entries
// The migrator applies a file only when its `when` is newer than the newest
// applied one, so every entry must be strictly newer than the one before it.
for (let i = 1; i < entries.length; i++) {
  if (entries[i].when <= entries[i - 1].when) {
    console.error(
      `Migration ${entries[i].tag} when ${entries[i].when} is not greater than ${entries[i - 1].tag} (${entries[i - 1].when})`,
    )
    process.exit(1)
  }
}
const newest = entries[entries.length - 1]
console.log(`Journal ok: ${entries.length} entries, newest ${newest?.tag} (${newest?.when})`)
