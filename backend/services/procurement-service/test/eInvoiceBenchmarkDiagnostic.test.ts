import assert from 'node:assert/strict';
import test from 'node:test';
import { hasExpectedMustangError } from '../src/domain/eInvoiceBenchmarkDiagnostic';

test('requires the exact diagnostic inside an error element', () => {
  const code = 'FX-SCH-A-000571';
  assert.equal(hasExpectedMustangError(Buffer.from(`<error type="4">Invalid scheme. [ID ${code}]</error>`), code), true);
  for (const report of [
    `<notice>[ID ${code}]</notice>`,
    `<warning>[ID ${code}]</warning>`,
    '<error>[ID FX-SCH-A-000572]</error>',
    `<error>[ID ${code}-EXTRA]</error>`,
    '<summary status="valid"/>',
  ]) assert.equal(hasExpectedMustangError(Buffer.from(report), code), false);
  assert.equal(hasExpectedMustangError(Buffer.from('<error>[ID .*]</error>'), '.*'), false);
});
