import { apiClient } from '@/services/apiClient';
import { capacityPlanValid, formatPlanMinutes, getProjectCapacity, parsePlanMinutes, writeUserCapacity, type CapacityReport } from './projectCapacity.api';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), put: jest.fn() } }));
const api = jest.mocked(apiClient);
function fixture(): CapacityReport {
  const profile = { version: 1, weeklyMinutes: [480, 480, 480, 480, 480, 0, 0], exceptions: [{ date: '2026-10-19', minutes: 420 }], changes: [{ version: 1, reason: 'Budget', createdAt: '2026-10-14T08:00:00Z' }] };
  const daily = Array.from({ length: 14 }, (_, index) => { const date = new Date(Date.parse('2026-10-19') + index * 86400000).toISOString().slice(0, 10); const availableMinutes = index === 0 ? 420 : profile.weeklyMinutes[(new Date(date).getUTCDay() || 7) - 1];
    return { date, plannedMinutes: index === 0 ? 840 : 0, projectMinutes: index === 0 ? 600 : 0, availableMinutes, overloadMinutes: index === 0 ? 420 : 0 }; });
  return { schemaVersion: 1, source: 'central_project_capacity', organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-a', scope: 'PROJECT', canManage: true, start: '2026-10-19', end: '2026-11-01', days: 14,
    allocationBasis: 'EVEN_ELIGIBLE_DAYS_IN_TASK_SPAN', loadScope: 'ALL_OPEN_NON_ARCHIVED_COMPANY_PROJECTS', unassignedTasks: 1,
    members: [{ userId: 'u1', name: 'Monteur A', memberActive: true, accountActive: true, canManage: true, profile, missingPlans: 1, unallocatedTasks: 0, unallocatedMinutes: 0, complete: false,
      plannedMinutes: 840, projectMinutes: 600, availableMinutes: 4740, overloadMinutes: 420, daily }] };
}
beforeEach(() => jest.resetAllMocks());
it('validates daily and total company/project load with explicit partial planning and source scope', async () => {
  const data = fixture(); api.get.mockResolvedValue({ data }); await expect(getProjectCapacity('p1', '2026-10-19')).resolves.toEqual(data);
  expect(api.get).toHaveBeenCalledWith('/projects/p1/capacity?days=14&start=2026-10-19');
});
it('keeps absent capacity unknown, not zero, while preserving known planned minutes', async () => {
  const data = fixture(), row = data.members[0]; row.profile = null; row.availableMinutes = null; row.overloadMinutes = null; row.daily.forEach(day => { day.availableMinutes = null; day.overloadMinutes = null; });
  api.get.mockResolvedValue({ data }); await expect(getProjectCapacity('p1')).resolves.toEqual(data);
});
it('accepts a company closure at zero available hours and keeps the planned load', async () => {
  const data = fixture(), row = data.members[0];
  Object.assign(row.daily[0], { closed: true, availableMinutes: 0, overloadMinutes: 840 });
  row.availableMinutes -= 420;
  row.overloadMinutes = 840;
  api.get.mockResolvedValue({ data });
  await expect(getProjectCapacity('p1')).resolves.toEqual(data);
  delete row.daily[0].closed;
  await expect(getProjectCapacity('p1')).rejects.toThrow('Kapazitätsstand');
});
it('parses exact hour inputs into whole minutes and distinguishes blank/zero/invalid values', () => {
  expect(parsePlanMinutes('')).toBeNull(); expect(parsePlanMinutes('0:00')).toBe(0); expect(parsePlanMinutes('2:30')).toBe(150); expect(parsePlanMinutes('2,5')).toBe(150); expect(parsePlanMinutes('0.25')).toBe(15);
  for (const value of ['-1', '1:60', '0.01', 'Infinity', '1e3', '10001', '1,234']) expect(parsePlanMinutes(value)).toBeUndefined();
  expect(formatPlanMinutes(null)).toBe('Nicht erfasst'); expect(formatPlanMinutes(150)).toBe('2:30 h');
});
it.each(['source', 'project', 'range', 'summary', 'daily-overload', 'missing-day', 'duplicate-member', 'false-complete', 'invalid-profile', 'false-capacity', 'unallocated', 'load-scope'])('rejects an inconsistent capacity snapshot: %s', async condition => {
  const data = fixture(), row = data.members[0];
  if (condition === 'source') data.source = 'local' as any;
  if (condition === 'project') data.projectId = 'other';
  if (condition === 'range') data.end = '2026-11-02';
  if (condition === 'summary') row.plannedMinutes = 0;
  if (condition === 'daily-overload') row.daily[0].overloadMinutes = 0;
  if (condition === 'missing-day') row.daily.pop();
  if (condition === 'duplicate-member') data.members.push(row);
  if (condition === 'false-complete') row.complete = true;
  if (condition === 'invalid-profile') row.profile!.weeklyMinutes = [];
  if (condition === 'false-capacity') row.daily[0].availableMinutes = 480;
  if (condition === 'unallocated') row.unallocatedMinutes = 60;
  if (condition === 'load-scope') data.loadScope = 'CURRENT_PROJECT_ONLY' as any;
  api.get.mockResolvedValue({ data }); await expect(getProjectCapacity('p1')).rejects.toThrow('Kapazitätsstand');
});
it('personal source contains no management history or other staff and no forged writable profile', async () => {
  const data = fixture(); data.scope = 'SELF'; data.canManage = false; data.unassignedTasks = null; data.members[0].canManage = false; data.members[0].profile!.changes = [];
  api.get.mockResolvedValue({ data }); await expect(getProjectCapacity('p1')).resolves.toEqual(data);
  data.members[0].profile!.changes = [{ version: 1, reason: 'Private management note', createdAt: '2026-10-14T08:00:00Z' }];
  api.get.mockResolvedValue({ data }); await expect(getProjectCapacity('p1')).rejects.toThrow('Kapazitätsstand');
});
it('writes exact scoped versioned capacity without retries and rejects unconfirmed or malformed writes', async () => {
  const profile = fixture().members[0].profile!, data = { weeklyMinutes: profile.weeklyMinutes, exceptions: profile.exceptions, version: 0, reason: 'Budget' };
  api.put.mockResolvedValue({ data: { userId: 'u1', version: 1 } }); await writeUserCapacity({ projectId: 'p1', userId: 'u1', data });
  expect(api.put).toHaveBeenCalledWith('/projects/p1/capacity/u1', data, { retries: 0 });
  api.put.mockResolvedValue({ data: { userId: 'other', version: 1 } }); await expect(writeUserCapacity({ projectId: 'p1', userId: 'u1', data })).rejects.toThrow('nicht bestätigt');
  expect(capacityPlanValid({ ...data, exceptions: [{ date: '2026-02-30', minutes: 0 }] })).toBe(false);
  await expect(writeUserCapacity({ projectId: 'p1', userId: 'u1', data: { ...data, weeklyMinutes: [] } })).rejects.toThrow('ungültig'); expect(api.put).toHaveBeenCalledTimes(2);
});
it('rejects impossible or excessive windows before a network call', async () => {
  await expect(getProjectCapacity('p1', '2026-02-30')).rejects.toThrow('Kapazitätszeitraum'); await expect(getProjectCapacity('p1', undefined, 365 as any)).rejects.toThrow('Kapazitätszeitraum'); expect(api.get).not.toHaveBeenCalled();
});
