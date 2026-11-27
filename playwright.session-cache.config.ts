import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'session-cache.spec.ts', workers: 1, retries: 0, timeout: 30000,
  reporter: [['list'], ['json', { outputFile: 'playwright-session-cache-report/results.json' }]],
  outputDir: 'test-results-session-cache', use: { browserName: 'chromium', headless: true, serviceWorkers: 'allow' },
});
