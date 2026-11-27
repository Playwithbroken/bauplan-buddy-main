import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceWorkingDays, calendarBody, calendarPlan, calendarWarnings, nextPlanningDay, planningBufferEnd, workingDay } from '../src/domain/projectWorkCalendar';

const plan = { workingWeekdays: [1, 2, 3, 4, 5], exceptions: [] };
test('calendar weekdays and exceptions are exact, unique, bounded and canonical', () => {
  assert.deepEqual(calendarPlan({ ...plan, workingWeekdays: [5, 1] }).workingWeekdays, [1, 5]);
  for (const value of [{ ...plan, workingWeekdays: [] }, { ...plan, workingWeekdays: [1.5] }, { ...plan, workingWeekdays: [7, 7] }, { ...plan, workingWeekdays: ['1'] },
    { ...plan, exceptions: [{ date: '2026-10-14', working: 'false', label: 'Bad' }] }, { ...plan, exceptions: [{ date: '2026-10-14', working: false, label: 'Bad\nText' }] },
    { ...plan, exceptions: [{ date: '2026-02-30', working: false, label: 'Bad' }] }, { ...plan, exceptions: Array.from({ length: 367 }, () => ({ date: '2026-10-14', working: false, label: 'Frei' })) }]) assert.throws(() => calendarPlan(value));
  const exception = { date: '2026-10-14', working: false, label: 'Frei' }; assert.throws(() => calendarPlan({ ...plan, exceptions: [exception, exception] }));
  assert.throws(() => calendarBody({ ...plan, version: 0, reason: 'Setup', forged: true })); assert.throws(() => calendarBody({ ...plan, version: 0, reason: '' }));
});
test('work buffers skip weekends across DST and the end day is not counted', () => {
  assert.equal(advanceWorkingDays(new Date('2026-10-23'), 2, plan)?.toISOString().slice(0, 10), '2026-10-27');
  assert.equal(advanceWorkingDays(new Date('2026-10-23'), 0, plan)?.toISOString().slice(0, 10), '2026-10-23');
  assert.equal(advanceWorkingDays(new Date('2028-02-28'), 1, plan)?.toISOString().slice(0, 10), '2028-02-29');
});
test('explicit closed and additional work dates override the weekly pattern', () => {
  const calendar = calendarPlan({ ...plan, exceptions: [{ date: '2026-10-24', working: true, label: 'Samstagsschicht' }, { date: '2026-10-26', working: false, label: 'Betriebsfrei' }] });
  assert.equal(workingDay(new Date('2026-10-24'), calendar), true); assert.equal(workingDay(new Date('2026-10-26'), calendar), false);
  assert.equal(advanceWorkingDays(new Date('2026-10-23'), 2, calendar)?.toISOString().slice(0, 10), '2026-10-27');
});
test('calendar mode stays unchanged, work mode requires a calendar and calendar overflow is explicit', () => {
  assert.equal(planningBufferEnd(new Date('2026-10-23'), 2).toISOString().slice(0, 10), '2026-10-25');
  assert.throws(() => planningBufferEnd(new Date('2026-10-23'), 2, 'WORKING_DAYS'));
  assert.equal(nextPlanningDay(new Date('2026-10-23'), 'WORKING_DAYS', plan)?.toISOString().slice(0, 10), '2026-10-26');
  assert.equal(advanceWorkingDays(new Date('9999-12-31'), 1, plan), null); assert.equal(nextPlanningDay(new Date('9999-12-31'), 'CALENDAR_DAYS'), null);
});
test('non-working endpoints are warnings, not inferred date shifts or personal capacity', () => {
  const task = { startDate: new Date('2026-10-24'), endDate: new Date('2026-10-25'), calendarMode: 'WORKING_DAYS' };
  assert.deepEqual(calendarWarnings(task, plan), { nonWorkingStart: true, nonWorkingEnd: true });
  assert.deepEqual(calendarWarnings({ ...task, calendarMode: 'CALENDAR_DAYS' }, plan), { nonWorkingStart: false, nonWorkingEnd: false });
});
