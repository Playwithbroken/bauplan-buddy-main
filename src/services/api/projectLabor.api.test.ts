import { apiClient } from '@/services/apiClient';
import { getProjectLaborReport, getLaborPeople, createLaborEntry, approveLaborEntry, cancelLaborEntry, assignLaborOfferPosition,
  isProjectLaborReport, type ProjectLaborReport } from './projectLabor.api';
import { laborFixture } from './projectLabor.api.fixture';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));
const get = apiClient.get as jest.Mock, post = apiClient.post as jest.Mock;
beforeEach(() => { get.mockReset(); post.mockReset(); });
it('checks company, project and financial scope and abortable non-retried reads', async () => {
  const data = laborFixture(); get.mockResolvedValue({ data }); const signal = new AbortController().signal;
  expect(await getProjectLaborReport('p1', 'org-a', { signal })).toEqual(data);
  expect(get).toHaveBeenCalledWith('/projects/p1/labor', { signal, retries: 0 });
  expect(isProjectLaborReport(data, 'p2', 'org-a')).toBe(false); expect(isProjectLaborReport(data, 'p1', 'org-b')).toBe(false);
  expect(isProjectLaborReport({ ...data, scope: 'SELF' }, 'p1', 'org-a')).toBe(false);
});
const corruptions: Array<[string, (v: ProjectLaborReport) => void]> = [
  ['approved total', v => { v.approvedLaborCost = '286.97'; }], ['minutes total', v => { v.approvedMinutes++; }],
  ['pending total', v => { v.pendingMinutes++; }], ['wrong rounding', v => { v.entries[0].laborCost = '286.95'; }],
  ['missing rate', v => { v.entries[0].hourlyCostRate = null; }], ['pending priced', v => { v.entries[1].hourlyCostRate = '35.00'; }],
  ['zero rate', v => { v.entries[0].hourlyCostRate = '0.00'; }], ['excessive rate', v => { v.entries[0].hourlyCostRate = '1000.01'; }],
  ['fractional minutes', v => { v.entries[0].minutes = 0.5; }], ['overlong day', v => { v.entries[0].minutes = 1441; }],
  ['wrong currency', v => { Object.assign(v.entries[0], { currency: 'USD' }); }], ['duplicate IDs', v => { v.entries.push(v.entries[0]); }],
  ['future work', v => { v.entries[0].workDate = '2026-10-05'; }], ['impossible date', v => { v.entries[0].workDate = '2026-02-30'; }],
  ['missing approval', v => { v.entries[0].approvedAt = null; }], ['false cancel', v => { v.entries[0].status = 'CANCELLED'; }],
  ['unexpected cancel reason', v => { v.entries[1].cancellationReason = 'Incorrect'; }], ['zero version', v => { v.entries[0].version = 0; }],
];
it.each(corruptions)('rejects %s rather than showing incorrect costs', async (_name, corrupt) => {
  const data = laborFixture(); corrupt(data); get.mockResolvedValue({ data });
  await expect(getProjectLaborReport('p1', 'org-a')).rejects.toThrow('project_labor_report_invalid');
});
it('cancelled snapshots remain visible but never add to approved totals', () => {
  const data = laborFixture(); Object.assign(data.entries[0], { status: 'CANCELLED', cancelledAt: '2026-10-04T10:00:00Z', cancellationReason: 'Korrektur' });
  data.approvedMinutes = 0; data.approvedLaborCost = '0.00'; expect(isProjectLaborReport(data, 'p1', 'org-a')).toBe(true);
});
it('recognizes authoritative empty data but propagates connection failures', async () => {
  const data = laborFixture(); data.entries = []; data.approvedMinutes = data.pendingMinutes = 0; data.approvedLaborCost = '0.00';
  get.mockResolvedValue({ data }); expect(await getProjectLaborReport('p1', 'org-a')).toEqual(data);
  get.mockRejectedValue(new Error('503')); await expect(getProjectLaborReport('p1', 'org-a')).rejects.toThrow('503');
});
it('validates central people and rejects duplicates and invalid projections', async () => {
  get.mockResolvedValue({ data: [{ id: 'e1', name: 'Monteur' }] }); expect(await getLaborPeople('p1')).toHaveLength(1);
  get.mockResolvedValue({ data: [{ id: 'e1', name: 'Monteur' }, { id: 'e1', name: 'Duplicate' }] }); await expect(getLaborPeople('p1')).rejects.toThrow();
});
it('writes explicit rate, reason, version, and idempotency key without automatic retries', async () => {
  const entry = laborFixture().entries[0]; post.mockResolvedValue({ data: entry });
  const body = { employeeId: 'e1', workDate: '2026-10-03', minutes: 485, activity: 'Montage', requestKey: 'key' };
  await createLaborEntry('p1', body); expect(post).toHaveBeenLastCalledWith('/projects/p1/labor', body, { retries: 0 });
  await approveLaborEntry('p1', entry, '35.50'); expect(post).toHaveBeenLastCalledWith('/projects/p1/labor/t1/approve', { expectedVersion: 2, hourlyCostRate: '35.50', currency: 'EUR' }, { retries: 0 });
  await cancelLaborEntry('p1', entry, 'Korrektur'); expect(post).toHaveBeenLastCalledWith('/projects/p1/labor/t1/cancel', { expectedVersion: 2, reason: 'Korrektur' }, { retries: 0 });
});
it('requires an explicit null or bounded task reference in the version-2 management projection', () => {
  const data = laborFixture(); data.entries[0].taskId = 'task-a'; expect(isProjectLaborReport(data, 'p1', 'org-a')).toBe(true);
  for (const taskId of ['', 'a'.repeat(129), 42, undefined]) { Object.assign(data.entries[0], { taskId }); expect(isProjectLaborReport(data, 'p1', 'org-a')).toBe(false); }
  expect(isProjectLaborReport({ ...laborFixture(), schemaVersion: 1 }, 'p1', 'org-a')).toBe(false);
});
it('sends task reference only on creation, never during approval or cancellation', async () => {
  const entry = laborFixture().entries[0]; entry.taskId = 'task-a'; post.mockResolvedValue({ data: entry });
  const body = { employeeId: 'e1', workDate: '2026-10-03', minutes: 485, activity: 'Montage', requestKey: 'key', taskId: 'task-a' };
  await createLaborEntry('p1', body); expect(post).toHaveBeenLastCalledWith('/projects/p1/labor', body, { retries: 0 });
  await cancelLaborEntry('p1', entry, 'Correction'); expect(post.mock.calls.at(-1)[1]).not.toHaveProperty('taskId');
});
it('confirms the assignment revision independently of the unchanged labor ledger version', async () => {
  const entry = laborFixture().entries[0];
  const saved = { ...entry, quoteItemId: 'item-a', quoteAssignmentVersion: 1 };
  post.mockResolvedValueOnce({ data: saved });
  expect(await assignLaborOfferPosition('p1', entry, 'item-a')).toEqual(saved);
  expect(post).toHaveBeenLastCalledWith('/projects/p1/labor/t1/offer-position',
    { expectedVersion: 2, expectedAssignmentVersion: 0, positionId: 'item-a' }, { retries: 0 });
  post.mockResolvedValueOnce({ data: { ...saved, version: 3 } });
  await expect(assignLaborOfferPosition('p1', entry, 'item-a')).rejects.toThrow('project_labor_response_invalid');
  post.mockResolvedValueOnce({ data: { ...saved, quoteItemId: null, quoteAssignmentVersion: 2 } });
  await assignLaborOfferPosition('p1', saved, null);
  expect(post).toHaveBeenLastCalledWith('/projects/p1/labor/t1/offer-position',
    { expectedVersion: 2, expectedAssignmentVersion: 1, positionId: null }, { retries: 0 });
});
