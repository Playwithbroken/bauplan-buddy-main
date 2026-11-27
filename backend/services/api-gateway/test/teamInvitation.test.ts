import assert from 'node:assert/strict';
import test from 'node:test';
import { parseTeamInvitation, parseTeamRoleChange, parseTeamStatusChange, splitPersonName } from '../src/domain/teamInvitation';

test('parses a confirmed team invitation without accepting privileged roles', () => {
  assert.deepEqual(parseTeamInvitation({ email: ' BAU@EXAMPLE.DE ', name: '  Erika Muster  ', role: 'manager', confirmation: 'INVITE_TEAM_MEMBER' }), { email: 'bau@example.de', name: 'Erika Muster', role: 'MANAGER' });
  assert.equal(parseTeamInvitation({ email: 'admin@example.de', name: 'Admin Zwei', role: 'ADMIN', confirmation: 'INVITE_TEAM_MEMBER' }), null);
  assert.equal(parseTeamInvitation({ email: 'team@example.de', name: 'Team User', role: 'USER', confirmation: 'INVITE_TEAM_MEMBER', organizationId: 'fremd' }), null);
});

test('splits a display name for the mirrored user profile', () => {
  assert.deepEqual(splitPersonName('Erika von Muster'), { firstName: 'Erika', lastName: 'von Muster' });
});

test('accepts only confirmed non-admin role and account status changes', () => {
  assert.equal(parseTeamRoleChange({ role: 'MANAGER', confirmation: 'CHANGE_TEAM_MEMBER_ROLE' }), 'MANAGER');
  assert.equal(parseTeamRoleChange({ role: 'ADMIN', confirmation: 'CHANGE_TEAM_MEMBER_ROLE' }), null);
  assert.equal(parseTeamRoleChange({ role: 'USER', confirmation: 'CHANGE_TEAM_MEMBER_ROLE', organizationId: 'other' }), null);
  assert.equal(parseTeamStatusChange({ status: 'INACTIVE', confirmation: 'CHANGE_TEAM_MEMBER_STATUS' }), 'INACTIVE');
  assert.equal(parseTeamStatusChange({ status: 'DELETED', confirmation: 'CHANGE_TEAM_MEMBER_STATUS' }), null);
});
