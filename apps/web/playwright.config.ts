import { defineConfig, devices } from '@playwright/test'
import path from 'path'

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:14850'

export default defineConfig({
  testDir:     './e2e',
  outputDir:   './e2e/test-results',
  fullyParallel: false,
  forbidOnly:  !!process.env.CI,
  retries:     process.env.CI ? 1 : 0,
  workers:     1,
  timeout:     15_000,
  reporter:    [['list'], ['html', { outputFolder: 'e2e/playwright-report', open: 'never' }]],

  globalSetup:    './e2e/fixtures/auth',
  globalTeardown: './e2e/fixtures/teardown',

  use: {
    baseURL:          BASE_URL,
    // en-US and a non-UTC zone: dates must still show as yyyy-MM-dd HH:mm:ss
    // in local time (see e2e/fixtures/date-format.ts).
    locale:           'en-US',
    timezoneId:       'America/New_York',
    storageState:     path.join(__dirname, 'e2e/.auth/user.json'),
    screenshot:       'only-on-failure',
    video:            'off',
    trace:            'on-first-retry',
    actionTimeout:    10_000,
    navigationTimeout: 20_000,
  },

  projects: [
    {
      name:  'chromium',
      use:   { ...devices['Desktop Chrome'] },
    },
  ],
})
