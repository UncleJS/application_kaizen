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
const newest = entries[entries.length - 1]
const maxOlder = Math.max(...entries.slice(0, -1).map((entry) => entry.when))
if (!newest || newest.when <= maxOlder) {
  console.error(`Newest migration ${newest?.tag} when ${newest?.when} is not greater than ${maxOlder}`)
  process.exit(1)
}
console.log(`Journal ok: ${newest.tag} (${newest.when}) is newer than ${maxOlder}`)
