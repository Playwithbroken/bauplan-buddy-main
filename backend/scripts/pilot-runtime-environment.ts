import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const parseEnvironmentFile = (content: string) => Object.fromEntries(
  content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const separator = line.indexOf('=');
      const key = line.slice(0, separator).trim();
      const raw = line.slice(separator + 1).trim();
      const value = raw.replace(/^(['"])(.*)\1$/, '$2');
      return [key, value];
    }),
);

export function pilotRuntimeEnvironment(
  base: NodeJS.ProcessEnv = process.env,
  frontendEnvironmentPath = resolve(process.cwd(), '..', '.env.local'),
): NodeJS.ProcessEnv {
  const environment = { ...base };
  let frontend: Record<string, string> = {};
  try {
    frontend = parseEnvironmentFile(readFileSync(frontendEnvironmentPath, 'utf8'));
  } catch {
    // The explicit backend environment remains authoritative and sufficient.
  }

  if (!environment.SUPABASE_URL?.trim()) {
    environment.SUPABASE_URL = frontend.VITE_SUPABASE_URL;
  }
  if (!environment.SUPABASE_SERVICE_ROLE_KEY?.trim() && !environment.SUPABASE_KEY?.trim()) {
    environment.SUPABASE_KEY = frontend.VITE_SUPABASE_ANON_KEY;
  }
  return environment;
}
