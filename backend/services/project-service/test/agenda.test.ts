import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agendaDay, agendaDate, agendaTimes, assigneeIds, agendaBody, presentAppointment } from '../src/domain/agenda';
test('today uses Berlin at both sides of UTC midnight and winter/summer', () => {
  assert.equal(agendaDay(new Date('2026-10-03T22:30:00Z')), '2026-10-04');
  assert.equal(agendaDay(new Date('2026-01-03T23:30:00Z')), '2026-01-04');
});
test('real dates including future planning dates and leap days, not rollover dates', () => {
  assert.equal(agendaDate('2028-02-29').toISOString().slice(0, 10), '2028-02-29');
  for (const value of ['2026-02-30', '2026-04-31', '2026-00-01', '2026-13-01', '04.10.2026', null, ['2026-10-04']]) assert.throws(() => agendaDate(value));
});
test('local clock ranges or explicit all day; no overnight guessing', () => {
  assert.deepEqual(agendaTimes('08:30', '09:15'), { startMinute: 510, endMinute: 555 });
  assert.deepEqual(agendaTimes(null, null), { startMinute: null, endMinute: null });
  for (const pair of [['24:00', '25:00'], ['09:00', '08:00'], ['09:00', '09:00'], [null, '09:00'], ['9:00', '10:00']]) assert.throws(() => agendaTimes(pair[0], pair[1]));
});
test('assignments are exact central IDs, unique and bounded', () => {
  assert.deepEqual(assigneeIds(['b', 'a']), ['a', 'b']);
  for (const value of [[], ['a', 'a'], ['../../a'], Array.from({ length: 51 }, (_, index) => String(index)), 'a']) assert.throws(() => assigneeIds(value));
  assert.throws(() => agendaBody({ organizationId: 'forged' }, ['title']));
});
test('projection has explicit management rights but no creator, request key or financial values', () => {
  const row = { id: 'a', title: 'Montage', description: '', location: '', date: new Date('2026-10-04'), startMinute: 510, endMinute: 555,
    status: 'SCHEDULED' as const, version: 1, createdAt: new Date('2026-10-04'), updatedAt: new Date('2026-10-04'), creatorId: 'creator', requestKey: 'secret',
    assignees: [{ userId: 'assigned', name: 'Monteur' }], project: null, changeReason: null };
  const own = presentAppointment(row, 'assigned', false); assert.equal(own.canManage, false); assert.equal(own.startTime, '08:30');
  for (const key of ['creatorId', 'requestKey', 'hourlyCostRate', 'budget']) assert(!(key in own));
  assert.equal(presentAppointment(row, 'creator', false).canManage, true); assert.equal(presentAppointment(row, 'assigned', true).canManage, true);
});
