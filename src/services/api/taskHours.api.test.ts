import { apiClient } from '@/services/apiClient';
import { getTaskHours, isTaskHoursReport, type TaskHoursReport } from './taskHours.api';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn() } }));
const actual = (approved = 0, pending = 0, cancelled = 0) => ({ approved: { entries: approved ? 1 : 0, minutes: approved }, pending: { entries: pending ? 1 : 0, minutes: pending }, cancelled: { entries: cancelled ? 1 : 0, minutes: cancelled } });
const report = (): TaskHoursReport => ({ schemaVersion: 1, source: 'central_task_hours', organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-a', scope: 'PROJECT',
  generatedAt: '2026-10-15T10:00:00Z', asOfDate: '2026-10-15', attribution: 'EXPLICIT_IMMUTABLE_TASK_ID', total: { ...actual(90, 30), approved: { entries: 2, minutes: 90 } }, unassigned: actual(30), outsideView: actual(),
  tasks: [{ taskId: 'task-a', title: 'Werkstatt', status: 'TODO', plannedMinutes: 120, actual: actual(60, 30), comparison: { deltaMinutes: -60, remainingMinutes: 60, consumedBasisPoints: 5000 } }] });
const check = (value: unknown) => isTaskHoursReport(value, 'p1', 'org-a', 'actor-a', 'PROJECT');
it('reconciles explicit, unassigned and outside-view time without double-counting', () => {
  const data = report(); expect(check(data)).toBe(true);
  data.scope = 'SELF'; data.outsideView = data.unassigned; data.unassigned = actual(); expect(isTaskHoursReport(data, 'p1', 'org-a', 'actor-a', 'SELF')).toBe(true);
});
it('keeps missing/cancelled plan unknown and allows explicit zero without undefined percentages', () => {
  for (const status of ['TODO', 'CANCELLED'] as const) { const data = report(); data.tasks[0].status = status; data.tasks[0].plannedMinutes = null; data.tasks[0].comparison = { deltaMinutes: null, remainingMinutes: null, consumedBasisPoints: null }; expect(check(data)).toBe(true); }
  const zero = report(); zero.tasks[0].plannedMinutes = 0; zero.tasks[0].comparison = { deltaMinutes: 60, remainingMinutes: 0, consumedBasisPoints: null }; expect(check(zero)).toBe(true);
});
it.each(['firm', 'viewer', 'project', 'scope', 'version', 'source', 'automatic', 'finance', 'duplicate', 'negative-plan', 'fractional', 'total', 'count', 'remaining', 'percent', 'cancelled-plan', 'outside-management', 'date', 'too-many'])('rejects invalid task-hour snapshots: %s', condition => {
  const data: any = report();
  if (condition === 'firm') data.organizationId = 'org-b'; if (condition === 'viewer') data.viewerId = 'actor-b'; if (condition === 'project') data.projectId = 'p2'; if (condition === 'scope') data.scope = 'SELF'; if (condition === 'version') data.schemaVersion = 2;
  if (condition === 'source') data.source = 'local'; if (condition === 'automatic') data.attribution = 'AUTO'; if (condition === 'finance') data.tasks[0].hourlyCostRate = '99.00'; if (condition === 'duplicate') data.tasks.push(data.tasks[0]);
  if (condition === 'negative-plan') data.tasks[0].plannedMinutes = -1; if (condition === 'fractional') data.tasks[0].actual.pending.minutes = 0.5; if (condition === 'total') data.total.approved.minutes++;
  if (condition === 'count') data.total.approved.entries++; if (condition === 'remaining') data.tasks[0].comparison.remainingMinutes = -60; if (condition === 'percent') data.tasks[0].comparison.consumedBasisPoints = 90;
  if (condition === 'cancelled-plan') data.tasks[0].status = 'CANCELLED'; if (condition === 'outside-management') data.outsideView = actual(30); if (condition === 'date') data.asOfDate = '2026-02-30'; if (condition === 'too-many') data.tasks = Array(1001).fill(data.tasks[0]);
  expect(check(data)).toBe(false);
});
it('uses scoped abortable reads without retries and rejects an unexpected task view', async () => {
  const get = jest.mocked(apiClient.get), signal = new AbortController().signal; get.mockResolvedValue({ data: report() });
  await expect(getTaskHours('p1', 'org-a', 'actor-a', 'PROJECT', { signal })).resolves.toEqual(report()); expect(get).toHaveBeenLastCalledWith('/projects/p1/task-hours', { signal, retries: 0 });
  await expect(getTaskHours('p/2', 'org-a', 'actor-a', 'PROJECT')).rejects.toThrow('task_hours_report_invalid'); expect(get).toHaveBeenLastCalledWith('/projects/p%2F2/task-hours', { retries: 0 });
});
