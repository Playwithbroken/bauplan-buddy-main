import { apiClient } from '@/services/apiClient';
import { getPersonalLabor, createPersonalLabor, cancelPersonalLabor, isPersonalLaborReport, type PersonalLaborReport } from './personalLabor.api';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));
const base = (): PersonalLaborReport => ({ schemaVersion: 1, source: 'central_personal_labor', scope: 'SELF', organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-user', employeeId: 'u1',
  asOfDate: '2026-10-16', generatedAt: '2026-10-16T09:00:00Z', canCreate: true, approvedMinutes: 0, pendingMinutes: 60, tasks: [{ id: 'task-a', title: 'Montage', status: 'TODO' }],
  entries: [{ id: 'e1', projectId: 'p1', employeeId: 'u1', employeeName: 'Worker A', workDate: '2026-10-15', minutes: 60, activity: 'Montage', status: 'PENDING', version: 1,
    createdAt: '2026-10-15T10:00:00Z', approvedAt: null, cancelledAt: null, cancellationReason: null, ownRequestKey: 'old-request', canCancel: true }] });
const check = (v: unknown) => isPersonalLaborReport(v, 'p1', 'org-a', 'actor-user');
beforeEach(() => jest.resetAllMocks());
it('accepts exact own context, sums and request-key projection without a financial field', () => {
  expect(check(base())).toBe(true); const readOnly = base(); readOnly.canCreate = false; readOnly.tasks = []; readOnly.entries[0].ownRequestKey = null; expect(check(readOnly)).toBe(true);
});
it.each(['firm', 'viewer', 'project', 'scope', 'version', 'cost', 'rate', 'currency', 'taskId', 'creator', 'other-employee', 'wrong-total', 'false-cancel', 'fractional', 'future', 'duplicate-id', 'duplicate-key', 'foreign-task-field', 'cancelled-choice', 'read-only-choices', 'bad-date', 'unknown-field'])('rejects unsafe personal projection: %s', condition => {
  const v: any = base();
  if (condition === 'firm') v.organizationId = 'other'; if (condition === 'viewer') v.viewerId = 'other'; if (condition === 'project') v.projectId = 'other'; if (condition === 'scope') v.scope = 'PROJECT'; if (condition === 'version') v.schemaVersion = 2;
  if (condition === 'cost') v.entries[0].laborCost = '99.00'; if (condition === 'rate') v.entries[0].hourlyCostRate = '99.00'; if (condition === 'currency') v.currency = 'EUR'; if (condition === 'taskId') v.entries[0].taskId = 'hidden-task'; if (condition === 'creator') v.entries[0].createdBy = 'manager';
  if (condition === 'other-employee') v.entries[0].employeeId = 'u2'; if (condition === 'wrong-total') v.pendingMinutes++; if (condition === 'false-cancel') v.entries[0].canCancel = false; if (condition === 'fractional') v.entries[0].minutes = 0.5;
  if (condition === 'future') v.entries[0].workDate = '2026-10-17'; if (condition === 'duplicate-id') v.entries.push(v.entries[0]); if (condition === 'duplicate-key') { v.entries.push({ ...v.entries[0], id: 'e2' }); v.pendingMinutes = 120; }
  if (condition === 'foreign-task-field') v.tasks[0].assigneeId = 'u2'; if (condition === 'cancelled-choice') v.tasks[0].status = 'CANCELLED'; if (condition === 'read-only-choices') v.canCreate = false; if (condition === 'bad-date') v.asOfDate = '2026-02-30'; if (condition === 'unknown-field') v.allEmployees = [];
  expect(check(v)).toBe(false);
});
it('binds reads to account/project/viewer and disables automatic retries', async () => {
  const signal = new AbortController().signal; jest.mocked(apiClient.get).mockResolvedValue({ data: base() });
  await expect(getPersonalLabor('p1', 'org-a', 'actor-user', { signal })).resolves.toEqual(base()); expect(apiClient.get).toHaveBeenCalledWith('/projects/p1/my-labor', { signal, retries: 0 });
  await expect(getPersonalLabor('p2', 'org-a', 'actor-user')).rejects.toThrow('personal_labor_report_invalid');
});
it('writes only own input and preserves caller request key, never an employee or price', async () => {
  const { ownRequestKey: _key, canCancel: _cancel, ...entry } = base().entries[0]; jest.mocked(apiClient.post).mockResolvedValue({ data: entry });
  const draft = { workDate: '2026-10-15', minutes: 60, activity: 'Montage', requestKey: 'request-a', taskId: 'task-a' };
  await expect(createPersonalLabor('p1', 'u1', draft)).resolves.toEqual(entry); expect(apiClient.post).toHaveBeenCalledWith('/projects/p1/labor', draft, { retries: 0 });
  await expect(createPersonalLabor('p1', 'u1', { ...draft, employeeId: 'u2' } as never)).rejects.toThrow('personal_labor_input_invalid');
  await expect(createPersonalLabor('p1', 'u2', draft)).rejects.toThrow('personal_labor_response_invalid');
  jest.mocked(apiClient.post).mockResolvedValue({ data: { ...entry, laborCost: '99.00' } }); await expect(createPersonalLabor('p1', 'u1', draft)).rejects.toThrow('personal_labor_response_invalid');
});
it('cancels only own pending versions and rejects confirmed, changed or financial response bodies', async () => {
  const { ownRequestKey: _key, canCancel: _cancel, ...entry } = base().entries[0]; const cancelled = { ...entry, status: 'CANCELLED', version: 2, cancelledAt: '2026-10-16T10:00:00Z', cancellationReason: 'Correction' };
  jest.mocked(apiClient.post).mockResolvedValue({ data: cancelled }); await expect(cancelPersonalLabor('p1', 'u1', entry, 'Correction')).resolves.toEqual(cancelled);
  expect(apiClient.post).toHaveBeenCalledWith('/projects/p1/labor/e1/cancel', { expectedVersion: 1, reason: 'Correction' }, { retries: 0 });
  await expect(cancelPersonalLabor('p1', 'u1', { ...entry, status: 'APPROVED' }, 'Correction')).rejects.toThrow('personal_labor_cancel_invalid');
  await expect(cancelPersonalLabor('p1', 'u2', entry, 'Correction')).rejects.toThrow('personal_labor_cancel_invalid');
  jest.mocked(apiClient.post).mockResolvedValue({ data: { ...cancelled, version: 3 } }); await expect(cancelPersonalLabor('p1', 'u1', entry, 'Correction')).rejects.toThrow('personal_labor_response_invalid');
});
