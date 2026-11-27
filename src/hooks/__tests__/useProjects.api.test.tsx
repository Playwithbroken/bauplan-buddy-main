import { renderHook, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useProjects, useProject, useProjectStats, useCreateProject, useUpdateProject, useDeleteProject, useInvalidateProjectHours, useWriteProjectTask, projectKeys } from '@/hooks/api/useProjects'
import { writeProjectTask } from '@/services/api/projectTasks.api'
import type { Project } from '@/services/api/projects.api'
import { toast } from '@/hooks/use-toast'

const mockGetAll = jest.fn()
const mockCreate = jest.fn()
const mockGetById = jest.fn()
const mockGetStats = jest.fn()
const mockUpdate = jest.fn()
const mockDelete = jest.fn()
let mockAuth = { isAuthenticated: true, isLoading: false, user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' } }
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }))
jest.mock('@/services/api/projectTasks.api', () => ({ getProjectTasks: jest.fn(), writeProjectTask: jest.fn() }))
jest.mock('@/services/api/projectCapacity.api', () => ({ getProjectCapacity: jest.fn(), writeUserCapacity: jest.fn() }))
const accountKey = () => JSON.stringify([mockAuth.user?.organizationId, mockAuth.user?.id, mockAuth.user?.role])

jest.mock('@/services/api/projects.api', () => ({
  projectsApi: {
    getAll: (...args: unknown[]) => mockGetAll(...args),
    getById: (...args: unknown[]) => mockGetById(...args),
    getStats: (...args: unknown[]) => mockGetStats(...args),
    create: (...args: unknown[]) => mockCreate(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
    delete: (...args: unknown[]) => mockDelete(...args),
  },
}))

jest.mock('@/hooks/use-toast', () => ({
  toast: jest.fn(),
}))

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Infinity, gcTime: 0 },
      mutations: { retry: false },
    },
  })

  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )

  return { wrapper, queryClient }
}

describe('useProjects hook integration', () => {
  beforeEach(() => {
    mockAuth = { isAuthenticated: true, isLoading: false, user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' } }
    mockGetAll.mockReset()
    mockCreate.mockReset()
    mockGetById.mockReset(); mockGetStats.mockReset(); mockUpdate.mockReset(); mockDelete.mockReset()
    ;(toast as jest.Mock).mockReset()
  })

  it('fetches projects with provided filters', async () => {
    const projectList: Project[] = [
      {
        id: '1',
        name: 'Test Project',
        customerId: 'cust-1',
        customerName: 'Acme GmbH',
        status: 'active',
        progress: 42,
        budget: 1000,
        spent: 400,
        startDate: '2024-01-01',
        endDate: '2024-06-30',
        createdAt: '2024-01-01T00:00:00Z',
        updatedAt: '2024-01-02T00:00:00Z',
        description: 'Test',
        address: 'Berlin',
      },
    ]

    mockGetAll.mockResolvedValue(projectList)

    const { wrapper } = createWrapper()
    const { result } = renderHook(() => useProjects({ status: 'active', search: 'acme' }), {
      wrapper,
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(mockGetAll).toHaveBeenCalledWith({ status: 'active', search: 'acme' })
    expect(result.current.data).toEqual(projectList)
  })

  it('creates project and invalidates queries on success', async () => {
    const newProject = {
      name: 'New Project',
      customerId: 'cust-2',
      customerName: 'Beta GmbH',
      budget: 5000,
      startDate: '2024-02-01',
      endDate: '2024-07-31',
    }

    mockCreate.mockResolvedValue({ id: 'new-id', ...newProject })

    const { wrapper, queryClient } = createWrapper()
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries')

    const { result } = renderHook(() => useCreateProject(), { wrapper })

    await act(async () => {
      await result.current.mutateAsync(newProject)
    })

    expect(mockCreate).toHaveBeenCalledWith(newProject)
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: projectKeys.lists(accountKey()) })
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Projekt erstellt',
      }),
    )
  })

  it('shows toast on create error', async () => {
    const error = new Error('Cannot create')
    mockCreate.mockRejectedValue(error)

    const { wrapper } = createWrapper()
    const { result } = renderHook(() => useCreateProject(), { wrapper })

    await act(async () => {
      await expect(result.current.mutateAsync({} as never)).rejects.toEqual(error)
    })

    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'destructive',
      }),
    )
  })

  it.each(['organizationId', 'id', 'role'] as const)('isolates a warm project list when %s changes', async field => {
    mockGetAll.mockResolvedValueOnce([{ id: 'a', name: 'Private A' }]);
    let finishB!: (rows: unknown[]) => void;
    mockGetAll.mockImplementationOnce(() => new Promise(resolve => { finishB = resolve; }));
    const { wrapper, queryClient } = createWrapper();
    queryClient.setQueryData(projectKeys.list(), [{ id: 'legacy', name: 'Unscoped cache' }]);
    const { result, rerender } = renderHook(() => useProjects(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: 'a', name: 'Private A' }]));
    mockAuth.user = { ...mockAuth.user, [field]: field === 'role' ? 'USER' : `${field}-b` }; rerender();
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(mockGetAll).toHaveBeenCalledTimes(2));
    await act(async () => finishB([{ id: 'b', name: 'Private B' }]));
    await waitFor(() => expect(result.current.data).toEqual([{ id: 'b', name: 'Private B' }]));
  });

  it('a delayed previous-account response cannot overwrite the active list, detail or stats', async () => {
    let finishA!: (rows: unknown[]) => void;
    mockGetAll.mockImplementationOnce(() => new Promise(resolve => { finishA = resolve; })).mockResolvedValueOnce([{ id: 'b' }]);
    mockGetById.mockResolvedValue({ id: 'same-id', name: 'A' }); mockGetStats.mockResolvedValue({ progress: 11 });
    const { wrapper } = createWrapper();
    const { result, rerender } = renderHook(() => ({ list: useProjects(), detail: useProject('same-id'), stats: useProjectStats('same-id') }), { wrapper });
    await waitFor(() => expect(result.current.detail.data).toMatchObject({ name: 'A' }));
    mockAuth.user = { ...mockAuth.user, organizationId: 'org-b' }; mockGetById.mockResolvedValue({ id: 'same-id', name: 'B' }); mockGetStats.mockResolvedValue({ progress: 22 }); rerender();
    expect(result.current.list.data).toBeUndefined(); expect(result.current.detail.data).toBeUndefined(); expect(result.current.stats.data).toBeUndefined();
    await waitFor(() => expect(result.current.detail.data).toMatchObject({ name: 'B' }));
    await act(async () => finishA([{ id: 'private-a' }]));
    await waitFor(() => expect(result.current.list.data).toEqual([{ id: 'b' }])); expect(result.current.stats.data).toMatchObject({ progress: 22 });
  });

  it.each(['loading', 'signed-out', 'no-firm', 'no-user', 'inactive', 'guest'])('does not load or display project data for %s', async mode => {
    const { wrapper } = createWrapper();
    mockGetAll.mockResolvedValue([{ id: 'a' }]); mockGetById.mockResolvedValue({ id: 'a' }); mockGetStats.mockResolvedValue({ progress: 10 });
    const { result, rerender } = renderHook(() => ({ list: useProjects(), detail: useProject('p1'), stats: useProjectStats('p1') }), { wrapper });
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    mockGetAll.mockClear(); mockGetById.mockClear(); mockGetStats.mockClear();
    if (mode === 'loading') mockAuth.isLoading = true;
    if (mode === 'signed-out') mockAuth.isAuthenticated = false;
    if (mode === 'no-firm') mockAuth.user.organizationId = '';
    if (mode === 'no-user') mockAuth.user.id = '';
    if (mode === 'inactive') mockAuth.user.status = 'SUSPENDED';
    if (mode === 'guest') mockAuth.user.role = 'GUEST';
    rerender();
    expect(result.current.list.data).toBeUndefined(); expect(result.current.detail.data).toBeUndefined(); expect(result.current.stats.data).toBeUndefined();
    expect(mockGetAll).not.toHaveBeenCalled(); expect(mockGetById).not.toHaveBeenCalled(); expect(mockGetStats).not.toHaveBeenCalled();
  });

  it.each(['USER', 'GUEST'])('does not send project mutations for the read-only role %s', async role => {
    mockAuth.user.role = role;
    const { wrapper } = createWrapper();
    const { result } = renderHook(() => ({ create: useCreateProject(), update: useUpdateProject(), remove: useDeleteProject() }), { wrapper });
    await act(async () => {
      await expect(result.current.create.mutateAsync({} as never)).rejects.toThrow('Projektberechtigung');
      await expect(result.current.update.mutateAsync({ id: 'p1', data: {} })).rejects.toThrow('Projektberechtigung');
      await expect(result.current.remove.mutateAsync('p1')).rejects.toThrow('Projektberechtigung');
    });
    expect(mockCreate).not.toHaveBeenCalled(); expect(mockUpdate).not.toHaveBeenCalled(); expect(mockDelete).not.toHaveBeenCalled();
  });

  it('invalidates and removes only the originating account project keys after update/delete', async () => {
    mockUpdate.mockResolvedValue({ id: 'p1' }); mockDelete.mockResolvedValue(undefined);
    const { wrapper, queryClient } = createWrapper(); const invalidate = jest.spyOn(queryClient, 'invalidateQueries'); const remove = jest.spyOn(queryClient, 'removeQueries');
    const { result } = renderHook(() => ({ update: useUpdateProject(), remove: useDeleteProject() }), { wrapper });
    await act(async () => { await result.current.update.mutateAsync({ id: 'p1', data: { name: 'Revised' } }); await result.current.remove.mutateAsync('p1'); });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: projectKeys.detail('p1', accountKey()) }); expect(remove).toHaveBeenCalledWith({ queryKey: projectKeys.detail('p1', accountKey()) });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: projectKeys.lists() });
  });

  it('refreshes the same-account hours comparison after a confirmed task write', async () => {
    jest.mocked(writeProjectTask).mockResolvedValueOnce({ taskId: 't1', version: 2 });
    const { wrapper, queryClient } = createWrapper(); const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderHook(() => useWriteProjectTask(), { wrapper });
    await act(async () => { await result.current.mutateAsync({ projectId: 'p1', kind: 'update', taskId: 't1', data: { version: 1, reason: 'Completed', status: 'DONE' } }); });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: projectKeys.hours('p1', accountKey()) });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: projectKeys.taskHours('p1', accountKey()) });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: projectKeys.personalLabor('p1', accountKey()) });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: projectKeys.stats('p1', accountKey()) });
  });

  it.each(['switch', 'unmount'])('an old labor callback cannot refresh another account after %s', async mode => {
    const { wrapper, queryClient } = createWrapper(); const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result, rerender, unmount } = renderHook(() => useInvalidateProjectHours(), { wrapper }); const saved = result.current;
    act(() => saved('p1')); expect(invalidate).toHaveBeenCalledWith({ queryKey: projectKeys.hours('p1', accountKey()) });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: projectKeys.taskHours('p1', accountKey()) });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: projectKeys.stats('p1', accountKey()) }); invalidate.mockClear();
    if (mode === 'switch') { mockAuth.user = { ...mockAuth.user, organizationId: 'org-b' }; rerender(); } else unmount();
    act(() => saved('p1')); expect(invalidate).not.toHaveBeenCalled();
  });

  it.each(['switch', 'unmount'])('does not announce or refresh a previous-account mutation after %s', async mode => {
    let finish!: (row: unknown) => void; mockCreate.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { wrapper, queryClient } = createWrapper(); const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
    const { result, rerender, unmount } = renderHook(() => useCreateProject(), { wrapper });
    let pending!: Promise<unknown>; act(() => { pending = result.current.mutateAsync({} as never); });
    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    if (mode === 'switch') { mockAuth.user = { ...mockAuth.user, organizationId: 'org-b' }; rerender(); } else unmount();
    await act(async () => { finish({ id: 'saved-a' }); await pending; });
    expect(toast).not.toHaveBeenCalled(); expect(invalidate).not.toHaveBeenCalled();
  });
})
