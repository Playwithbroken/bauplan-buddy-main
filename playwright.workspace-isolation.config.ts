import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './e2e', testMatch: 'workspace-isolation.spec.ts', workers: 1, retries: 0,
  timeout: 30000, reporter: [['list'], ['json', { outputFile: 'output/workspace-isolation-browser-2026-10-28.json' }]],
  outputDir: 'test-results/workspace-isolation',
  use: { browserName: 'chromium', headless: true, baseURL: 'http://127.0.0.1:4196', serviceWorkers: 'block' },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4196 --strictPort', url: 'http://127.0.0.1:4196/src/contexts/AccountWorkspace.tsx', reuseExistingServer: false, timeout: 120_000,
    env: { VITE_USE_API: 'true', VITE_AUTH_MODE: 'api', VITE_API_URL: '/api', VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
  },
});
