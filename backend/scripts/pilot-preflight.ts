import 'dotenv/config';
import process from 'node:process';
import { inspectPilotEnvironment } from './pilot-preflight-core';
import { pilotRuntimeEnvironment } from './pilot-runtime-environment';

const result = inspectPilotEnvironment(pilotRuntimeEnvironment());

console.log(JSON.stringify(result, null, 2));

if (!result.ready) {
  console.error('[pilot-preflight] BLOCKED: Complete the missing or invalid environment settings before starting the central pilot.');
  process.exitCode = 1;
} else {
  console.log('[pilot-preflight] READY: The central pilot configuration is complete.');
}
