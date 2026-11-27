import { ProjectService } from './projectService';
import { projectsApi } from './api/projects.api';

let mockCentral = true;
let mockProduction = false;
const mockStorageLoaded = jest.fn();
const mockQueueLoaded = jest.fn();
const mockRows = jest.fn();
const mockTable = { get: jest.fn(), put: jest.fn(), delete: jest.fn(), toCollection: jest.fn(() => ({ toArray: mockRows })), where: jest.fn(() => ({ equals: jest.fn(() => ({ toArray: mockRows })) })) };
const mockQueue = jest.fn();
jest.mock('@/utils/env', () => ({ getEnvVar: () => mockCentral ? 'true' : 'false', isProduction: () => mockProduction }));
jest.mock('./api/projects.api', () => ({ projectsApi: { getAll: jest.fn(), getById: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn(), getStats: jest.fn(), archive: jest.fn(), restore: jest.fn() } }));
jest.mock('./localDatabaseService', () => { mockStorageLoaded(); return { db: { projects: mockTable } }; });
jest.mock('./offlineSyncService', () => { mockQueueLoaded(); return { offlineSync: { queueAction: mockQueue } }; });
const api = jest.mocked(projectsApi);
const input = { name: 'Synthetic project', customerId: 'customer-a', customerName: 'Fixture customer', budget: 100, startDate: '2026-10-12', endDate: '' };
const project = { id: 'p1', ...input, status: 'planning' as const, progress: 0, spent: 0, createdAt: '2026-10-12', updatedAt: '2026-10-12' };
const operations = [
  ['list', () => ProjectService.getAll({ search: 'Fixture' }), 'getAll', { search: 'Fixture' }],
  ['detail', () => ProjectService.getById('p1'), 'getById', 'p1'],
  ['create', () => ProjectService.create(input), 'create', input],
  ['update', () => ProjectService.update('p1', { name: 'Renamed' }), 'update', 'p1'],
  ['delete', () => ProjectService.delete('p1'), 'delete', 'p1'],
  ['stats', () => ProjectService.getStats('p1'), 'getStats', 'p1'],
  ['archive', () => ProjectService.archive('p1'), 'archive', 'p1'],
  ['restore', () => ProjectService.restore('p1'), 'restore', 'p1'],
] as const;
beforeEach(() => {
  jest.clearAllMocks(); mockCentral = true; mockProduction = false;
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  api.getAll.mockResolvedValue([project]); api.getById.mockResolvedValue(project); api.create.mockResolvedValue(project); api.update.mockResolvedValue(project); api.delete.mockResolvedValue(undefined);
  api.archive.mockResolvedValue({ ...project, archivedAt: '2026-10-12T12:00:00Z' }); api.restore.mockResolvedValue({ ...project, archivedAt: null });
  api.getStats.mockResolvedValue({ schemaVersion: 3, source: 'central_project_records', organizationId: 'org-a', projectId: 'p1', scope: 'PROJECT', totalTasks: 0, completedTasks: 0, overdueTasks: 0, cancelledTasks: 0, taskCompletionPercent: null, taskCompletionBasis: 'COUNT_OF_NON_CANCELLED_TASKS', teamMembers: 0, progress: null, appointments: { scheduled: 1, completed: 0, cancelled: 0 }, laborEntries: { pending: 2, approved: 1, cancelled: 0 } });
  mockTable.put.mockResolvedValue('p1'); mockTable.get.mockResolvedValue(project); mockTable.delete.mockResolvedValue(undefined); mockRows.mockResolvedValue([project]); mockQueue.mockResolvedValue(undefined);
});
afterEach(() => { expect(mockStorageLoaded).not.toHaveBeenCalled(); expect(mockQueueLoaded).not.toHaveBeenCalled(); });

it.each(operations)('central %s uses the API, never shared storage or an offline queue', async (_name, run, method, argument) => {
  const result = await run(); expect(api[method]).toHaveBeenCalledWith(argument, ...(_name === 'update' ? [{ name: 'Renamed' }] : []));
  expect(result).toBe(_name === 'delete' ? true : await (api[method].mock.results[0].value as Promise<unknown>));
  expect(mockTable.get).not.toHaveBeenCalled(); expect(mockTable.put).not.toHaveBeenCalled(); expect(mockTable.delete).not.toHaveBeenCalled(); expect(mockQueue).not.toHaveBeenCalled();
});
it.each(operations)('central %s propagates API rejection without fallback, fabricated stats or local writes', async (_name, run, method) => {
  const error = new Error('synthetic API rejection'); (api[method] as jest.Mock).mockRejectedValue(error);
  await expect(run()).rejects.toBe(error);
  expect(mockTable.get).not.toHaveBeenCalled(); expect(mockTable.put).not.toHaveBeenCalled(); expect(mockTable.delete).not.toHaveBeenCalled(); expect(mockRows).not.toHaveBeenCalled(); expect(mockQueue).not.toHaveBeenCalled();
});
it.each(operations)('central %s refuses offline access rather than reporting a queued success', async (_name, run) => {
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
  await expect(run()).rejects.toThrow('Online-Verbindung');
  for (const method of Object.values(api)) expect(method).not.toHaveBeenCalled(); expect(mockQueue).not.toHaveBeenCalled();
});
it('production also forbids fallback when the API flag is not set', async () => {
  mockCentral = false; mockProduction = true; api.getAll.mockRejectedValue(new Error('503'));
  await expect(ProjectService.getAll()).rejects.toThrow('503'); expect(mockRows).not.toHaveBeenCalled();
});
it('archiving uses a dedicated operation and never silently cancels a project', async () => {
  await expect(ProjectService.archive('p1')).resolves.toMatchObject({ status: 'planning', archivedAt: expect.any(String) });
  expect(api.update).not.toHaveBeenCalled(); expect(mockTable.put).not.toHaveBeenCalled(); expect(mockQueue).not.toHaveBeenCalled();
});
it('a successful central create cannot be turned into a failure by a shared-cache write', async () => {
  mockTable.put.mockRejectedValue(new Error('disk full'));
  await expect(ProjectService.create(input)).resolves.toBe(project); expect(api.create).toHaveBeenCalledTimes(1); expect(mockTable.put).not.toHaveBeenCalled();
});

// Local compatibility is tested explicitly at the end; it is not multi-tenant approval.
describe('explicit local compatibility', () => {
  afterEach(() => { mockStorageLoaded.mockClear(); mockQueueLoaded.mockClear(); });
  it('keeps local create/read/update/archive/delete and the existing queue contract', async () => {
    mockCentral = false;
    const created = await ProjectService.create(input); expect(created.id).toMatch(/^PRJ-/);
    expect(mockQueue).toHaveBeenCalledWith('projects', 'create', expect.objectContaining({ name: input.name }));
    expect(await ProjectService.getAll()).toEqual([expect.objectContaining({ customer: input.customerName })]);
    await expect(ProjectService.getById('p1')).resolves.toEqual(project);
    await expect(ProjectService.update('p1', { name: 'Local rename' })).resolves.toMatchObject({ name: 'Local rename' });
    await expect(ProjectService.archive('p1')).resolves.toMatchObject({ status: 'archived' });
    await expect(ProjectService.delete('p1')).resolves.toBe(true);
    for (const method of Object.values(api)) expect(method).not.toHaveBeenCalled();
  });
  it('does not queue mutations when the local row is missing or the local write fails', async () => {
    mockCentral = false; mockTable.get.mockResolvedValue(undefined);
    await expect(ProjectService.update('missing', {})).resolves.toBeNull(); await expect(ProjectService.archive('missing')).resolves.toBeNull(); await expect(ProjectService.delete('missing')).resolves.toBe(false);
    mockTable.put.mockRejectedValue(new Error('storage failed'));
    await expect(ProjectService.create(input)).rejects.toThrow('storage failed'); expect(mockQueue).not.toHaveBeenCalled();
  });
});
