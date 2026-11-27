import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseProcurementRolloutAction,
  parseProcurementWriteAction,
  procurementRolloutActive,
  procurementWriteActive,
} from '../src/domain/procurementRollout';

test('rollout authorization and revocation require exact confirmations and revisions', () => {
  assert.equal(parseProcurementRolloutAction({
    source: {}, expectedRevision: 0,
    confirmation: 'AUTHORIZE_PROCUREMENT_SERVER_ROLLOUT',
  }, 'authorize').ok, true);
  assert.equal(parseProcurementRolloutAction({
    expectedRevision: 1,
    confirmation: 'REVOKE_PROCUREMENT_SERVER_ROLLOUT',
  }, 'revoke').ok, true);
  assert.equal(parseProcurementRolloutAction({
    expectedRevision: 0, confirmation: 'yes', extra: true,
  }, 'authorize').ok, false);
});

test('write authorization uses separate confirmations and revisions', () => {
  assert.equal(parseProcurementWriteAction({
    source: {}, expectedRevision: 0,
    confirmation: 'AUTHORIZE_PROCUREMENT_SERVER_WRITES',
  }, 'authorize').ok, true);
  assert.equal(parseProcurementWriteAction({
    expectedRevision: 1,
    confirmation: 'REVOKE_PROCUREMENT_SERVER_WRITES',
  }, 'revoke').ok, true);
  assert.equal(parseProcurementWriteAction({
    expectedRevision: 1, confirmation: 'AUTHORIZE_PROCUREMENT_SERVER_ROLLOUT',
  }, 'authorize').ok, false);
});

test('writes require both rollout levels to remain active', () => {
  const active = {
    rolloutAuthorizedAt: new Date(), rolloutRevokedAt: null,
    writeAuthorizedAt: new Date(), writeRevokedAt: null,
  };
  assert.equal(procurementWriteActive(active), true);
  assert.equal(procurementWriteActive({ ...active, rolloutRevokedAt: new Date() }), false);
  assert.equal(procurementWriteActive({ ...active, writeRevokedAt: new Date() }), false);
});

test('rollout stays inactive before authorization and after explicit revocation', () => {
  assert.equal(procurementRolloutActive({ rolloutAuthorizedAt: null, rolloutRevokedAt: null }), false);
  assert.equal(procurementRolloutActive({ rolloutAuthorizedAt: new Date(), rolloutRevokedAt: null }), true);
  assert.equal(procurementRolloutActive({ rolloutAuthorizedAt: new Date(), rolloutRevokedAt: new Date() }), false);
});
