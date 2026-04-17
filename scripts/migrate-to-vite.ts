/**
 * One-shot migration script: Next.js → Vite + React Router v7
 *
 * Run with: bun scripts/migrate-to-vite.ts
 *
 * Transforms every .ts/.tsx file under apps/web/src/:
 *   - Remove 'use client' directive
 *   - Rewrite next/navigation imports → react-router-dom
 *   - Rewrite `import Link from 'next/link'` → merged into react-router-dom
 *   - Rename useRouter() → useNavigate()
 *   - Rename router.push/replace/back calls
 *   - Replace const pathname = usePathname() → const { pathname } = useLocation()
 *   - Strip generic from useParams<{...}>()
 *   - Replace <Link href= → <Link to=
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

const ROOT = process.cwd()
const SRC  = join(ROOT, 'apps/web/src')

// ── next/navigation hook → react-router-dom equivalent ───────────────────────
const HOOK_MAP: Record<string, string> = {
  useRouter:       'useNavigate',
  useParams:       'useParams',
  usePathname:     'useLocation',
  useSearchParams: 'useSearchParams',
}

// ── helpers ──────────────────────────────────────────────────────────────────

function walkFiles(dir: string, exts = ['.ts', '.tsx']): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walkFiles(full, exts))
    else if (exts.some(e => entry.name.endsWith(e))) out.push(full)
  }
  return out
}

/** Return the index of the last line that starts with `import ` */
function lastImportLineIdx(lines: string[]): number {
  let idx = -1
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('import ') || lines[i].startsWith("import{")) idx = i
  }
  return idx
}

// ── per-file migration ───────────────────────────────────────────────────────

function migrate(filePath: string): boolean {
  let content = readFileSync(filePath, 'utf-8')
  const original = content

  // 1. Remove 'use client' + optional blank line that follows
  content = content.replace(/^'use client'\n(\n)?/, '')

  // 2. Collect next/navigation named imports (handles combined: { useRouter, useParams })
  const nextNavRegex = /^import\s*\{([^}]+)\}\s*from\s*'next\/navigation'\s*\n/gm
  const nextNavNames: string[] = []
  let m: RegExpExecArray | null
  while ((m = nextNavRegex.exec(content)) !== null) {
    nextNavNames.push(...m[1].split(',').map(n => n.trim()).filter(Boolean))
  }

  // 3. Detect next/link
  const hasNextLink = /^import\s+Link\s+from\s*'next\/link'\s*\n/m.test(content)

  // 4. Collect existing react-router-dom named imports
  const rrRegex = /^import\s*\{([^}]+)\}\s*from\s*'react-router-dom'\s*\n/gm
  const rrNames: string[] = []
  while ((m = rrRegex.exec(content)) !== null) {
    rrNames.push(...m[1].split(',').map(n => n.trim()).filter(Boolean))
  }

  // 5. Remove those import lines
  content = content.replace(/^import\s*\{[^}]+\}\s*from\s*'next\/navigation'\s*\n/gm, '')
  content = content.replace(/^import\s+Link\s+from\s*'next\/link'\s*\n/gm, '')
  content = content.replace(/^import\s*\{[^}]+\}\s*from\s*'react-router-dom'\s*\n/gm, '')

  // 6. Build merged react-router-dom import set
  const merged = new Set<string>(rrNames)
  for (const name of nextNavNames) {
    merged.add(HOOK_MAP[name] ?? name)
  }
  if (hasNextLink) merged.add('Link')

  // 7. Insert merged import after the last remaining import line
  if (merged.size > 0) {
    const sortedNames = Array.from(merged).sort()
    const importLine = `import { ${sortedNames.join(', ')} } from 'react-router-dom'\n`
    const lines = content.split('\n')
    const insertAfter = lastImportLineIdx(lines)
    if (insertAfter >= 0) {
      lines.splice(insertAfter + 1, 0, importLine.trimEnd())
      content = lines.join('\n')
    } else {
      // No imports at all — prepend
      content = importLine + content
    }
  }

  // ── Hook / JSX usage rewrites ─────────────────────────────────────────────

  // useRouter() → useNavigate()
  content = content.replace(/\buseRouter\(\)/g, 'useNavigate()')

  // router.replace(x) → router(x, { replace: true })
  //   arg is a simple string or template literal — no ) in arg value
  content = content.replace(/\brouter\.replace\(([^)]+)\)/g, (_match, arg) =>
    `router(${arg}, { replace: true })`
  )

  // router.push(x) → router(x)
  content = content.replace(/\brouter\.push\(([^)]+)\)/g, (_match, arg) =>
    `router(${arg})`
  )

  // router.back() → router(-1)
  content = content.replace(/\brouter\.back\(\)/g, 'router(-1)')

  // const pathname = usePathname() [?? ''] → const { pathname } = useLocation()
  content = content.replace(
    /const \w+ = usePathname\(\)(\s*\?\?\s*'[^']*')?/g,
    'const { pathname } = useLocation()'
  )

  // useParams<{...}>()?.x → useParams().x   and   useParams<{...}>().x → useParams().x
  content = content.replace(/useParams<[^>]+>\(\)\??/g, 'useParams()')

  // <Link href= → <Link to=
  content = content.replace(/<Link href=/g, '<Link to=')

  if (content !== original) {
    writeFileSync(filePath, content)
    return true
  }
  return false
}

// ── main ─────────────────────────────────────────────────────────────────────

const files = walkFiles(SRC)
let changed = 0
for (const f of files) {
  if (migrate(f)) {
    console.log('  migrated:', f.replace(ROOT + '/', ''))
    changed++
  }
}
console.log(`\nDone — ${changed} of ${files.length} files updated.`)
