/**
 * Playwright global teardown.
 *
 * Playwright runs globalTeardown after every run, passed or failed, so this
 * must not assume success. It always removes the ephemeral storageState
 * (it holds a session cookie). It removes the test-results and HTML report
 * only when the run left no failure artefacts: screenshots are taken only on
 * failure and traces only on retry, so any such file means something failed
 * and the folders are kept for debugging.
 */

import { FullConfig } from '@playwright/test'
import fs from 'fs'
import path from 'path'

const E2E_DIR      = path.join(__dirname, '..')
const RESULTS_DIR  = path.join(E2E_DIR, 'test-results')
const REPORT_DIR   = path.join(E2E_DIR, 'playwright-report')
const AUTH_STATE   = path.join(E2E_DIR, '.auth', 'user.json')

const FAILURE_ARTEFACT = /\.(png|jpe?g|webm|zip)$|error-context\.md$/i

function hasFailureArtefacts(dir: string): boolean {
  if (!fs.existsSync(dir)) return false
  const stack = [dir]
  while (stack.length > 0) {
    const current = stack.pop() as string
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) stack.push(full)
      else if (FAILURE_ARTEFACT.test(entry.name)) return true
    }
  }
  // Playwright's own run summary, when present, is authoritative.
  const lastRun = path.join(dir, '.last-run.json')
  if (fs.existsSync(lastRun)) {
    try {
      const { status } = JSON.parse(fs.readFileSync(lastRun, 'utf8')) as { status?: string }
      if (status && status !== 'passed') return true
    } catch {
      // Unreadable summary: fall through to the artefact check above.
    }
  }
  return false
}

function remove(target: string): void {
  if (fs.existsSync(target)) {
    fs.rmSync(target, { recursive: true, force: true })
    console.log(`✓ Playwright teardown: removed ${path.relative(process.cwd(), target)}`)
  }
}

export default async function globalTeardown(_config: FullConfig): Promise<void> {
  remove(AUTH_STATE)

  if (hasFailureArtefacts(RESULTS_DIR)) {
    console.log('✗ Playwright teardown: failure artefacts found; keeping e2e/test-results and e2e/playwright-report')
    return
  }
  remove(RESULTS_DIR)
  remove(REPORT_DIR)
}
