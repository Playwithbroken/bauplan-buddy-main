import { projectsApi, type CreateProjectInput } from './projects.api';
import { apiClient } from '@/services/apiClient';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), delete: jest.fn(), put: jest.fn() } }));
const client = jest.mocked(apiClient);
const input: CreateProjectInput = { name: 'Fixture', customerId: 'c1', customerName: 'Fixture customer', budget: 0, startDate: '2026-10-12', endDate: '' };
beforeEach(() => jest.resetAllMocks());
it('unwraps both supported list/detail envelopes without changing the stored response', async () => {
  client.get.mockResolvedValueOnce({ data: [input] }).mockResolvedValueOnce(input);
  await expect(projectsApi.getAll({ search: 'Fixture' })).resolves.toEqual([input]); expect(client.get).toHaveBeenCalledWith('/projects', { params: { search: 'Fixture' } });
  await expect(projectsApi.getById('p1')).resolves.toBe(input);
});
it('creates once at the client transport boundary, with zero automatic retries', async () => {
  client.post.mockResolvedValue({ data: input }); await expect(projectsApi.create(input)).resolves.toBe(input);
  expect(client.post).toHaveBeenCalledWith('/projects', input, { retries: 0 });
});
it('does not automatically retry update or delete', async () => {
  client.patch.mockResolvedValue({ data: input }); client.delete.mockResolvedValue(undefined);
  await projectsApi.update('p1', { name: 'Revised' }); await projectsApi.delete('p1');
  expect(client.patch).toHaveBeenCalledWith('/projects/p1', { name: 'Revised' }, { retries: 0 }); expect(client.delete).toHaveBeenCalledWith('/projects/p1', { retries: 0 });
});
it('propagates an uncertain write instead of retrying or inventing a saved project', async () => {
  const error = new Error('request outcome unknown'); client.post.mockRejectedValue(error);
  await expect(projectsApi.create(input)).rejects.toBe(error); expect(client.post).toHaveBeenCalledTimes(1);
});

it('archive and restore preserve status and explicitly disable transport retries', async () => {
  client.post.mockResolvedValue({ data: { ...input, status: 'cancelled', archivedAt: '2026-10-12T12:00:00Z' } });
  await expect(projectsApi.archive('p1')).resolves.toMatchObject({ status: 'cancelled' });
  expect(client.post).toHaveBeenCalledWith('/projects/p1/archive', {}, { retries: 0 });
  await projectsApi.restore('p1'); expect(client.post).toHaveBeenLastCalledWith('/projects/p1/restore', {}, { retries: 0 });
  client.post.mockRejectedValue(new Error('outcome unknown')); await expect(projectsApi.archive('p1')).rejects.toThrow('outcome unknown');
});
const stats = { schemaVersion: 3, source: 'central_project_records', organizationId: 'org-a', projectId: 'p1', scope: 'SELF', totalTasks: 2, completedTasks: 1, overdueTasks: 1, cancelledTasks: 1, taskCompletionPercent: 50, taskCompletionBasis: 'COUNT_OF_NON_CANCELLED_TASKS', teamMembers: 0, progress: null,
  appointments: { scheduled: 0, completed: 2, cancelled: 1 }, laborEntries: { pending: 1, approved: 0, cancelled: 0 } };
it('keeps real zero counts separate from unavailable task/team/progress metrics', async () => {
  client.get.mockResolvedValue({ data: stats }); await expect(projectsApi.getStats('p1')).resolves.toEqual(stats);
  expect(client.get).toHaveBeenCalledWith('/projects/p1/stats');
  await projectsApi.getAll({ archive: 'only' }); expect(client.get).toHaveBeenLastCalledWith('/projects', { params: { archive: 'only' } });
});
it.each([{}, { ...stats, projectId: 'other' }, { ...stats, schemaVersion: 2 }, { ...stats, appointments: undefined }, { ...stats, progress: 0 }, { ...stats, teamMembers: null }, { ...stats, teamMembers: 2 }, { ...stats, laborEntries: { ...stats.laborEntries, approved: -1 } }, { ...stats, taskCompletionPercent: 60 }, { ...stats, overdueTasks: 2 }, { ...stats, totalTasks: null }])('rejects incomplete, cross-project and invented statistics: %j', async data => {
  client.get.mockResolvedValue({ data }); await expect(projectsApi.getStats('p1')).rejects.toThrow('Projektstatistik');
});

const team = { schemaVersion: 1, source: 'central_project_team', projectId: 'p1', organizationId: 'org-a', viewerId: 'actor-a', scope: 'PROJECT', canManage: true, members: [], people: [{ id: 'u1', name: 'Monteur' }] };
it('reads central team metadata and writes exact optimistic versions with no retries', async () => {
  client.get.mockResolvedValue({ data: team }); await expect(projectsApi.getTeam('p1')).resolves.toEqual(team);
  expect(client.get).toHaveBeenCalledWith('/projects/p1/team');
  const populated = { ...team, members: [{ userId: 'u1', name: 'Monteur', version: 2, isActive: true, joinedAt: '2026-10-14T09:00:00Z', removedAt: '2026-10-14T10:00:00Z',
    changes: [{ version: 2, active: false, createdAt: '2026-10-14T10:00:00Z' }, { version: 1, active: true, createdAt: '2026-10-14T09:00:00Z' }] }] };
  client.get.mockResolvedValue({ data: populated }); await expect(projectsApi.getTeam('p1')).resolves.toEqual(populated);
  client.get.mockResolvedValue({ data: { ...populated, members: [{ ...populated.members[0], changes: [] }] } });
  await expect(projectsApi.getTeam('p1')).rejects.toThrow('Teamzuordnung');
  client.put.mockResolvedValue({ data: { userId: 'u1', active: true, version: 1 } });
  await expect(projectsApi.setTeamMember({ projectId: 'p1', userId: 'u1', active: true, version: null })).resolves.toEqual({ userId: 'u1', active: true, version: 1 });
  expect(client.put).toHaveBeenCalledWith('/projects/p1/team/u1', { version: null, active: true }, { retries: 0 });
  client.put.mockResolvedValue({ data: { userId: 'other', active: true, version: 1 } });
  await expect(projectsApi.setTeamMember({ projectId: 'p1', userId: 'u1', active: true, version: null })).rejects.toThrow('nicht bestätigt');
  client.put.mockResolvedValue({ data: { userId: 'u1', active: true, version: 99 } });
  await expect(projectsApi.setTeamMember({ projectId: 'p1', userId: 'u1', active: true, version: 1 })).rejects.toThrow('nicht bestätigt');
});
it.each([{}, { ...team, projectId: 'other' }, { ...team, source: 'local' }, { ...team, members: [null] }, { ...team, scope: 'SELF' },
  { ...team, people: [{ id: 'u1', name: 'A' }, { id: 'u1', name: 'B' }] }])('rejects incomplete, duplicate or mismatched team snapshots: %j', async data => {
  client.get.mockResolvedValue({ data }); await expect(projectsApi.getTeam('p1')).rejects.toThrow('Teamzuordnung');
});
