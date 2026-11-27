import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { pilotRuntimeEnvironment } from './pilot-runtime-environment';

test('pilot services reuse existing frontend Supabase settings without overriding backend values', () => {
  const directory = mkdtempSync(join(tmpdir(), 'bauplan-pilot-env-'));
  const path = join(directory, '.env.local');
  try {
    writeFileSync(path, 'VITE_SUPABASE_URL=https://frontend.example\nVITE_SUPABASE_ANON_KEY=frontend-key\n');
    const reused = pilotRuntimeEnvironment({}, path);
    assert.equal(reused.SUPABASE_URL, 'https://frontend.example');
    assert.equal(reused.SUPABASE_KEY, 'frontend-key');

    const explicit = pilotRuntimeEnvironment({ SUPABASE_URL: 'https://backend.example', SUPABASE_KEY: 'backend-key' }, path);
    assert.equal(explicit.SUPABASE_URL, 'https://backend.example');
    assert.equal(explicit.SUPABASE_KEY, 'backend-key');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
