import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const gateDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(gateDir, '../..');

Object.assign(process.env, {
  NODE_ENV: 'production',
  VITE_APP_URL: process.env.VITE_APP_URL || 'https://app.bauplanbuddy.com',
  VITE_USE_API: process.env.VITE_USE_API || 'true',
  VITE_AUTH_MODE: process.env.VITE_AUTH_MODE || 'supabase',
  VITE_API_URL: process.env.VITE_API_URL || 'https://api.bauplanbuddy.com/api',
  VITE_USE_AUTH: 'true',
  VITE_USE_MOCK_BACKEND: 'false',
  VITE_MOCK_API: 'false',
  VITE_DEV_MODE: 'false',
  VITE_DEBUG: 'false',
});

await build({
  root: rootDir,
  configFile: path.join(rootDir, 'vite.config.ts'),
  mode: 'production',
  envDir: false,
  base: '/',
  build: {
    outDir: path.join(gateDir, '.build'),
    emptyOutDir: true,
    sourcemap: false,
  },
});

console.log('[cloudflare-gate] Build complete -> infra/cloudflare-gate/.build');
