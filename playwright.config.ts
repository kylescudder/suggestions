import { defineConfig } from '@playwright/test'

// E2E_EVIDENCE=1 keeps a screenshot and video of every test. Ordinary runs are
// unchanged. The JSON report is always written: e2e/run.ts checks it after a
// full run so failed, skipped, flaky or missing tests fail the suite.
const evidence = process.env.E2E_EVIDENCE === '1'

// The sign-in tests run once, at desktop size, after the other projects: the
// last one signs the shared admin out. Each test has its own client address
// and so its own auth rate-limit budget (see e2e/fixtures.ts). Because of the
// dependency, running only the sign-in tests also runs the other projects;
// add --no-deps to skip them.
const authTests = /auth-session\.spec\.ts/

export default defineConfig({
  globalSetup: './e2e/setup.ts',
  testDir: './e2e',
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'state/e2e/playwright-report', open: 'never' }],
    ['json', { outputFile: 'state/e2e/results.json' }]
  ],
  outputDir: 'state/e2e/test-results',
  use: {
    baseURL: process.env.E2E_BASE_URL,
    storageState: 'state/e2e/auth.json',
    // Traces would record the passwords typed during sign-in.
    trace: 'off',
    screenshot: evidence ? 'on' : 'only-on-failure'
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: authTests,
      use: {
        viewport: { width: 1280, height: 800 },
        ...(evidence
          ? { video: { mode: 'on', size: { width: 1280, height: 800 } } }
          : {})
      }
    },
    {
      name: 'mobile',
      testIgnore: authTests,
      use: {
        viewport: { width: 390, height: 844 },
        ...(evidence
          ? { video: { mode: 'on', size: { width: 390, height: 844 } } }
          : {})
      }
    },
    {
      name: 'auth',
      testMatch: authTests,
      dependencies: ['desktop', 'mobile'],
      use: {
        viewport: { width: 1280, height: 800 },
        // Sign-in steps are never recorded, even in evidence runs.
        video: 'off'
      }
    }
  ],
  webServer: {
    command: 'bun server/index.ts',
    url: process.env.E2E_BASE_URL!,
    reuseExistingServer: false
  }
})
