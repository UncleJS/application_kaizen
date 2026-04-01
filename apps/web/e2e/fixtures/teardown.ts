/**
 * Playwright global teardown — runs ONLY after a fully passing test suite.
 * Playwright calls globalTeardown only when all tests pass; on failure it
 * is skipped, so screenshots and storageState are preserved for debugging.
 *
 * Deletes:
 *  - e2e/test-results/    (screenshots / traces captured during the run)
 *  - e2e/.auth/user.json  (ephemeral storageState — re-created on next run)
 *  - e2e/playwright-report/ (HTML report — regenerated each run)
 */

import { FullConfig } from '@playwright/test'
import fs from 'fs'
import path from 'path'

const E2E_DIR = path.join(__dirname, '..')

export default async function globalTeardown(_config: FullConfig): Promise<void> {
  const toRemove = [
    path.join(E2E_DIR, 'test-results'),
    path.join(E2E_DIR, '.auth', 'user.json'),
    path.join(E2E_DIR, 'playwright-report'),
  ]

  for (const target of toRemove) {
    if (fs.existsSync(target)) {
      fs.rmSync(target, { recursive: true, force: true })
      console.log(`✓ Playwright teardown: removed ${path.relative(process.cwd(), target)}`)
    }
  }
}
