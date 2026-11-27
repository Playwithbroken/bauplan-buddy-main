import { defineConfig, devices } from '@playwright/test';

const fullBrowserMatrix = process.env.PLAYWRIGHT_FULL_MATRIX === 'true';
const betaReportDir = 'playwright-beta-report';
const betaResultsDir = 'test-results-beta';

/**
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './e2e',
  /* Run tests in files in parallel */
  fullyParallel: false,
  globalSetup: './scripts/beta-e2e-warmup.mjs',
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: 1,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: [
    ['html', { outputFolder: betaReportDir }],
    ['json', { outputFile: `${betaReportDir}/results.json` }],
    ['junit', { outputFile: `${betaReportDir}/results.xml` }]
  ],
  outputDir: betaResultsDir,
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('/')`. */
    baseURL: 'http://127.0.0.1:4173',

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
    
    /* Screenshot only on failure */
    screenshot: 'only-on-failure',
    
    /* Record video only on failure */
    video: 'retain-on-failure',
  },

  /* Configure projects for major browsers */
  projects: fullBrowserMatrix
    ? [
        {
          name: 'chromium',
          use: { ...devices['Desktop Chrome'] },
        },
        {
          name: 'firefox',
          use: { ...devices['Desktop Firefox'] },
        },
        {
          name: 'webkit',
          use: { ...devices['Desktop Safari'] },
        },
        {
          name: 'Mobile Chrome',
          use: { ...devices['Pixel 5'] },
        },
        {
          name: 'Mobile Safari',
          use: { ...devices['iPhone 12'] },
        },
      ]
    : [
        {
          name: 'chromium',
          use: { ...devices['Desktop Chrome'] },
        },
      ],

  /* Run your local dev server before starting the tests */
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4173',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 120 * 1000,
    env: {
      VITE_USE_API: 'false',
      VITE_AUTH_MODE: 'offline',
      VITE_API_URL: '/api/v1',
      VITE_USE_MOCK_BACKEND: 'false',
      VITE_MOCK_API: 'false',
    },
  },
});
