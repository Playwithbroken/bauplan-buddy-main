import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// An in-process Vite server has explicit HTTP cleanup and needs no Windows
// shell process tree termination. This tests local workflows, not cloud auth.
// Spread base into one config: defineConfig(base, overrides) concatenates
// webServer entries even when overrides.webServer is undefined.
export default defineConfig({
  ...base,
  testMatch: [
    'company-storage.spec.ts',
    'project-planning.spec.ts',
    'workforce-capacity.spec.ts',
    'quote-project-conversion.spec.ts',
  ],
  globalSetup: './scripts/planning-browser-setup.mjs',
  globalTimeout: 180_000,
  outputDir: 'test-results/planning',
  reporter: [
    ['list'],
    ['json', { outputFile: 'playwright-report/planning/results.json' }],
  ],
  use: { ...base.use, baseURL: 'http://127.0.0.1:4187' },
  webServer: undefined,
});
