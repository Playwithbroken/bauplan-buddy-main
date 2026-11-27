import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Exercise the already-built renderer. Never reuse the user's development tab/server.
export default defineConfig(base, {
  testMatch: ['release-startup.spec.ts'],
  outputDir: 'test-results/release',
  reporter: [
    ['list'],
    ['json', { outputFile: 'playwright-report/release/results.json' }],
  ],
  use: { baseURL: 'http://127.0.0.1:4190' },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4190 --strictPort',
    url: 'http://127.0.0.1:4190',
    reuseExistingServer: false,
    timeout: 30000,
  },
});
