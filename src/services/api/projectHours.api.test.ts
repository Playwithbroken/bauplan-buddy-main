import { apiClient } from '@/services/apiClient';
import { getProjectHours, isProjectHoursReport, type ProjectHoursReport } from './projectHours.api';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn() } }));
const valid = (): ProjectHoursReport => ({ schemaVersion: 1, source: 'central_project_hours', organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-a', scope: 'PROJECT',
  generatedAt: '2026-10-15T10:00:00Z', asOfDate: '2026-10-15', planBasis: 'CURRENT_NON_CANCELLED_TASK_ESTIMATES', actualBasis: 'APPROVED_PROJECT_LABOR_ENTRIES', attribution: 'PROJECT_ONLY_NO_TASK_MATCH',
  plan: { taskCount: 2, estimatedTasks: 2, missingTasks: 0, cancelledTasks: 1, knownMinutes: 300, budgetMinutes: 300 },
  actual: { approved: { entries: 1, minutes: 60 }, pending: { entries: 1, minutes: 30 }, cancelled: { entries: 1, minutes: 90 } },
  comparison: { deltaMinutes: -240, remainingMinutes: 240, consumedBasisPoints: 2000 },
  months: [{ month: '2026-10', approvedMinutes: 60, pendingMinutes: 30, approvedEntries: 1, pendingEntries: 1 }] });
const check = (value: unknown) => isProjectHoursReport(value, 'p1', 'org-a', 'actor-a', 'PROJECT');
beforeEach(() => jest.resetAllMocks());
it('validates exact budget/time/monthly invariants without deriving task attribution or progress', () => {
  expect(check(valid())).toBe(true);
  const missing = valid(); missing.plan.missingTasks = 1; missing.plan.estimatedTasks = 1; missing.plan.budgetMinutes = null;
  missing.comparison = { deltaMinutes: null, remainingMinutes: null, consumedBasisPoints: null }; expect(check(missing)).toBe(true);
  const empty = valid(); empty.plan = { taskCount: 0, estimatedTasks: 0, missingTasks: 0, cancelledTasks: 0, knownMinutes: 0, budgetMinutes: null };
  empty.comparison = { deltaMinutes: null, remainingMinutes: null, consumedBasisPoints: null }; expect(check(empty)).toBe(true);
});
it('allows explicit zero and over-budget values but no undefined percentage or negative remaining minutes', () => {
  const report = valid(); report.plan.knownMinutes = 0; report.plan.budgetMinutes = 0; report.comparison = { deltaMinutes: 60, remainingMinutes: 0, consumedBasisPoints: null }; expect(check(report)).toBe(true);
  report.plan.knownMinutes = 30; report.plan.budgetMinutes = 30; report.comparison = { deltaMinutes: 30, remainingMinutes: 0, consumedBasisPoints: 20000 }; expect(check(report)).toBe(true);
});
it.each(['firm', 'project', 'viewer', 'scope', 'version', 'source', 'attribution', 'extra-finance', 'missing-plan-field', 'negative-plan', 'task-count', 'false-budget', 'false-remaining', 'false-percent', 'duplicate-month', 'future-month', 'invalid-month', 'false-total', 'fractional-time', 'huge-source', 'bad-date'])('rejects contradictory or unsafe report: %s', condition => {
  const report: any = valid();
  if (condition === 'firm') report.organizationId = 'other'; if (condition === 'project') report.projectId = 'other'; if (condition === 'viewer') report.viewerId = 'other'; if (condition === 'scope') report.scope = 'SELF';
  if (condition === 'version') report.schemaVersion = 2; if (condition === 'source') report.source = 'local'; if (condition === 'attribution') report.attribution = 'AUTO_TASK_MATCH';
  if (condition === 'extra-finance') report.actual.hourlyCostRate = '99.00'; if (condition === 'missing-plan-field') delete report.plan.missingTasks; if (condition === 'negative-plan') report.plan.knownMinutes = -1;
  if (condition === 'task-count') report.plan.estimatedTasks = 3; if (condition === 'false-budget') report.plan.budgetMinutes = 301;
  if (condition === 'false-remaining') report.comparison.remainingMinutes = -240; if (condition === 'false-percent') report.comparison.consumedBasisPoints = 50;
  if (condition === 'duplicate-month') report.months.push(report.months[0]); if (condition === 'future-month') report.months[0].month = '2026-11'; if (condition === 'invalid-month') report.months[0].month = '2026-13';
  if (condition === 'false-total') report.months[0].approvedMinutes = 61; if (condition === 'fractional-time') report.actual.pending.minutes = 1.5;
  if (condition === 'huge-source') report.actual.cancelled.entries = 10001; if (condition === 'bad-date') report.asOfDate = '2026-02-30';
  expect(check(report)).toBe(false);
});
it('uses one scoped read, encodes project IDs, disables retries, and rejects mismatched responses', async () => {
  const get = jest.mocked(apiClient.get); const signal = new AbortController().signal; get.mockResolvedValue({ data: valid() });
  await expect(getProjectHours('p1', 'org-a', 'actor-a', 'PROJECT', { signal })).resolves.toEqual(valid());
  expect(get).toHaveBeenCalledWith('/projects/p1/hours-comparison', { signal, retries: 0 });
  await expect(getProjectHours('p1/other', 'org-a', 'actor-a', 'PROJECT')).rejects.toThrow('project_hours_report_invalid');
  expect(get).toHaveBeenLastCalledWith('/projects/p1%2Fother/hours-comparison', { retries: 0 });
  await expect(getProjectHours('p1', 'org-a', 'actor-a', 'SELF')).rejects.toThrow('project_hours_report_invalid');
});
