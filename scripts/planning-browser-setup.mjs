import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'tmp', 'planning-browser-build');

// This is an isolated development fixture. Never build it into dist/release,
// load company .env files, or inherit public production service addresses.
export default async function setup() {
  const previous = Object.fromEntries(Object.entries(process.env)
    .filter(([key]) => key.startsWith('VITE_') || key === 'NODE_ENV'));
  const restore = () => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith('VITE_') || key === 'NODE_ENV') delete process.env[key];
    }
    Object.assign(process.env, previous);
  };
  for (const key of Object.keys(previous)) delete process.env[key];
  Object.assign(process.env, {
    NODE_ENV: 'development',
    VITE_USE_API: 'false',
    VITE_AUTH_MODE: 'offline',
    VITE_USE_AUTH: 'true',
    VITE_USE_MOCK_BACKEND: 'false',
    VITE_MOCK_API: 'false',
  });

  try {
    const { build, preview } = await import('vite');
    const config = {
      root,
      configFile: path.join(root, 'vite.config.ts'),
      envDir: false,
      mode: 'development',
      logLevel: 'warn',
      build: { outDir, emptyOutDir: true, sourcemap: false },
    };
    await build(config);
    const server = await preview({
      ...config,
      preview: { host: '127.0.0.1', port: 4187, strictPort: true, open: false },
    });
    return async () => {
      try {
        await server.close();
        console.log('[planning-browser] Testserver geschlossen.');
      } finally {
        restore();
      }
    };
  } catch (error) {
    restore();
    throw error;
  }
}
