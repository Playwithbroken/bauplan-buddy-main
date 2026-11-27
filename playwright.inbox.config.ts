import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// Isolated UI-contract suite: all procurement responses are intercepted by tests.
export default defineConfig({
  ...base,
  testMatch: 'document-inbox.spec.ts',
  use: { ...base.use, baseURL: 'http://127.0.0.1:4187', serviceWorkers: 'block' },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4187 --strictPort',
    url: 'http://127.0.0.1:4187', reuseExistingServer: false, timeout: 120_000,
    env: { VITE_PROCUREMENT_MIGRATION_PILOT: 'true', VITE_API_URL: '/api',
      VITE_AUTH_MODE: 'offline', VITE_USE_API: 'false', VITE_PROCUREMENT_SERVER_REQUIRED: 'false' },
  },
});
