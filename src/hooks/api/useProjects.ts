import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { projectsApi, type CreateProjectInput, type UpdateProjectInput, type ProjectTeamUpdate } from '@/services/api/projects.api';
import { toast } from '../use-toast';
import { useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getProjectTasks, writeProjectCalendar, writeProjectTask, type CalendarWrite, type TaskWrite } from '@/services/api/projectTasks.api';
import { getProjectCapacity, writeUserCapacity, type CapacityWrite } from '@/services/api/projectCapacity.api';

function useProjectAccount() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const ready = Boolean(isAuthenticated && !isLoading && user?.id && user.organizationId && user.status === 'ACTIVE' && ['ADMIN', 'MANAGER', 'USER'].includes(user.role));
  const key = ready ? JSON.stringify([user.organizationId, user.id, user.role]) : 'unavailable';
  const writable = ready && ['ADMIN', 'MANAGER'].includes(user.role);
  const current = useRef({ key, writable });
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  current.current = { key, writable };
  const isCurrent = (expected: string) => mounted.current && current.current.key === expected;
  const requireWrite = () => {
    if (!writable || !isCurrent(key) || !current.current.writable) throw new Error('Aktives Firmenkonto mit Projektberechtigung erforderlich.');
  };
  return { ready, key, isCurrent, requireWrite };
}

export type ProjectListFilters = {
  status?: string;
  search?: string;
  archive?: 'active' | 'include' | 'only';
};

const getErrorMessage = (error: unknown): string | undefined => {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === 'object' && error !== null && 'message' in error) {
    const { message } = error as { message?: unknown };
    if (typeof message === 'string') {
      return message;
    }
  }

  return undefined;
};

const showErrorToast = (error: unknown, fallbackMessage: string) => {
  const message = getErrorMessage(error) ?? fallbackMessage;
  toast({
    variant: 'destructive',
    title: 'Fehler',
    description: message,
  });
};

/**
 * Query Keys for projects
 */
export const projectKeys = {
  all: ['projects'] as const,
  account: (account?: string) => account === undefined ? projectKeys.all : [...projectKeys.all, 'account', account] as const,
  lists: (account?: string) => [...projectKeys.account(account), 'list'] as const,
  list: (filters?: ProjectListFilters, account?: string) => [...projectKeys.lists(account), filters] as const,
  details: (account?: string) => [...projectKeys.account(account), 'detail'] as const,
  detail: (id: string, account?: string) => [...projectKeys.details(account), id] as const,
  stats: (id: string, account?: string) => [...projectKeys.detail(id, account), 'stats'] as const,
  team: (id: string, account?: string) => [...projectKeys.detail(id, account), 'team'] as const,
  tasks: (id: string, account?: string) => [...projectKeys.detail(id, account), 'tasks'] as const,
  hours: (id: string, account?: string) => [...projectKeys.detail(id, account), 'hours-comparison'] as const,
  taskHours: (id: string, account?: string) => [...projectKeys.detail(id, account), 'task-hours'] as const,
  personalLabor: (id: string, account?: string) => [...projectKeys.detail(id, account), 'personal-labor'] as const,
  capacities: (account?: string) => [...projectKeys.account(account), 'capacity'] as const,
  capacity: (id: string, start: string | undefined, days: number, account?: string) => [...projectKeys.capacities(account), id, start, days] as const,
};

/**
 * Get all projects
 */
export function useProjects(params?: ProjectListFilters) {
  const account = useProjectAccount();
  return useQuery({
    queryKey: projectKeys.list(params, account.key),
    queryFn: () => projectsApi.getAll(params),
    enabled: account.ready,
  });
}

/**
 * Get project by ID
 */
export function useProject(id: string) {
  const account = useProjectAccount();
  return useQuery({
    queryKey: projectKeys.detail(id, account.key),
    queryFn: () => projectsApi.getById(id),
    enabled: account.ready && Boolean(id),
  });
}

/**
 * Get project statistics
 */
export function useProjectStats(id: string) {
  const account = useProjectAccount();
  return useQuery({
    queryKey: projectKeys.stats(id, account.key),
    queryFn: () => projectsApi.getStats(id),
    enabled: account.ready && Boolean(id),
  });
}

export function useProjectTeam(id: string) {
  const account = useProjectAccount();
  return useQuery({ queryKey: projectKeys.team(id, account.key), queryFn: () => projectsApi.getTeam(id), enabled: account.ready && Boolean(id) });
}

export function useProjectTasks(id: string, keepPlanCurrent = false) {
  const account = useProjectAccount();
  return useQuery({ queryKey: projectKeys.tasks(id, account.key), queryFn: () => getProjectTasks(id), enabled: account.ready && Boolean(id),
    ...(keepPlanCurrent ? { refetchOnWindowFocus: 'always' as const, refetchInterval: 20_000, refetchIntervalInBackground: true } : {}) });
}
export function useProjectCapacity(id: string, start?: string, days: 7 | 14 | 28 = 14) {
  const account = useProjectAccount();
  return useQuery({ queryKey: projectKeys.capacity(id, start, days, account.key), queryFn: () => getProjectCapacity(id, start, days), enabled: account.ready && Boolean(id) });
}
export function useInvalidateProjectCapacity() {
  const account = useProjectAccount(), client = useQueryClient();
  return () => { if (account.ready && account.isCurrent(account.key)) void client.invalidateQueries({ queryKey: projectKeys.capacities(account.key) }); };
}
export function useInvalidateProjectHours() {
  const account = useProjectAccount(), client = useQueryClient();
  return (id: string) => { if (account.ready && account.isCurrent(account.key)) {
    void client.invalidateQueries({ queryKey: projectKeys.hours(id, account.key) });
    void client.invalidateQueries({ queryKey: projectKeys.taskHours(id, account.key) });
    void client.invalidateQueries({ queryKey: projectKeys.stats(id, account.key) });
  } };
}
export function useWriteUserCapacity() {
  const account = useProjectAccount(), client = useQueryClient();
  return useMutation({ mutationKey: [...projectKeys.account(account.key), 'capacity-write'], retry: false,
    onMutate: () => { account.requireWrite(); return { accountKey: account.key }; },
    mutationFn: (write: CapacityWrite) => { account.requireWrite(); return writeUserCapacity(write); },
    onSuccess: (_, _write, context) => { if (context && account.isCurrent(context.accountKey)) void client.invalidateQueries({ queryKey: projectKeys.capacities(context.accountKey) }); },
  });
}
export function useWriteProjectTask() {
  const client = useQueryClient(), account = useProjectAccount();
  const { user } = useAuth();
  return useMutation({
    mutationKey: [...projectKeys.account(account.key), 'task-write'], retry: false,
    onMutate: (write: TaskWrite) => {
      if (write.kind === 'create' || Object.keys(write.data).some(key => !['version', 'status', 'reason'].includes(key))) account.requireWrite();
      else if (!account.ready || !account.isCurrent(account.key)) throw new Error('Aktive Firmenanmeldung erforderlich.');
      return { accountKey: account.key };
    },
    mutationFn: (write: TaskWrite) => {
      if (!account.ready || !account.isCurrent(account.key)) throw new Error('Aktive Firmenanmeldung erforderlich.');
      if (write.kind === 'create' || Object.keys(write.data).some(key => !['version', 'status', 'reason'].includes(key))) account.requireWrite();
      return writeProjectTask(write);
    },
    onSuccess: (_, write, context) => {
      if (!context || !account.isCurrent(context.accountKey)) return;
      void client.invalidateQueries({ queryKey: projectKeys.tasks(write.projectId, context.accountKey) });
      void client.invalidateQueries({ queryKey: projectKeys.stats(write.projectId, context.accountKey) });
      void client.invalidateQueries({ queryKey: projectKeys.hours(write.projectId, context.accountKey) });
      void client.invalidateQueries({ queryKey: projectKeys.taskHours(write.projectId, context.accountKey) });
      void client.invalidateQueries({ queryKey: projectKeys.personalLabor(write.projectId, context.accountKey) });
      void client.invalidateQueries({ queryKey: projectKeys.capacities(context.accountKey) });
      if (user?.organizationId) void client.invalidateQueries({ queryKey: ['company-week-plan', user.organizationId, user.id] });
    },
  });
}
export function useWriteProjectCalendar() {
  const client = useQueryClient(), account = useProjectAccount();
  return useMutation({
    mutationKey: [...projectKeys.account(account.key), 'calendar-write'], retry: false,
    onMutate: () => { account.requireWrite(); return { accountKey: account.key }; },
    mutationFn: (write: CalendarWrite) => { account.requireWrite(); return writeProjectCalendar(write); },
    onSuccess: (_, write, context) => {
      if (!context || !account.isCurrent(context.accountKey)) return;
      void client.invalidateQueries({ queryKey: projectKeys.tasks(write.projectId, context.accountKey) });
      void client.invalidateQueries({ queryKey: projectKeys.capacities(context.accountKey) });
    },
  });
}

export function useSetProjectTeamMember() {
  const queryClient = useQueryClient();
  const account = useProjectAccount();
  return useMutation({
    mutationKey: [...projectKeys.account(account.key), 'team-update'],
    retry: false,
    onMutate: () => { account.requireWrite(); return { accountKey: account.key }; },
    mutationFn: (data: ProjectTeamUpdate) => { account.requireWrite(); return projectsApi.setTeamMember(data); },
    onSuccess: (_, variables, context) => {
      if (!context || !account.isCurrent(context.accountKey)) return;
      void queryClient.invalidateQueries({ queryKey: projectKeys.team(variables.projectId, context.accountKey) });
      void queryClient.invalidateQueries({ queryKey: projectKeys.personalLabor(variables.projectId, context.accountKey) });
      void queryClient.invalidateQueries({ queryKey: projectKeys.stats(variables.projectId, context.accountKey) });
      void queryClient.invalidateQueries({ queryKey: projectKeys.capacities(context.accountKey) });
    },
  });
}

/**
 * Create project mutation
 */
export function useCreateProject() {
  const queryClient = useQueryClient();
  const account = useProjectAccount();

  return useMutation({
    mutationKey: [...projectKeys.account(account.key), 'create'],
    onMutate: () => { account.requireWrite(); return { accountKey: account.key }; },
    mutationFn: (data: CreateProjectInput) => { account.requireWrite(); return projectsApi.create(data); },
    onSuccess: (_, _variables, context) => {
      if (!context || !account.isCurrent(context.accountKey)) return;
      queryClient.invalidateQueries({ queryKey: projectKeys.lists(context.accountKey) });
      toast({
        title: 'Projekt erstellt',
        description: 'Das Projekt wurde erfolgreich erstellt.',
      });
    },
    onError: (error: unknown, _variables, context) => {
      if (!account.isCurrent(context?.accountKey ?? account.key)) return;
      showErrorToast(error, 'Projekt konnte nicht erstellt werden.');
    },
  });
}

/**
 * Update project mutation
 */
export function useUpdateProject() {
  const queryClient = useQueryClient();
  const account = useProjectAccount();

  return useMutation({
    mutationKey: [...projectKeys.account(account.key), 'update'],
    onMutate: () => { account.requireWrite(); return { accountKey: account.key }; },
    mutationFn: ({ id, data }: { id: string; data: UpdateProjectInput }) =>
      { account.requireWrite(); return projectsApi.update(id, data); },
    onSuccess: (_, variables, context) => {
      if (!context || !account.isCurrent(context.accountKey)) return;
      queryClient.invalidateQueries({ queryKey: projectKeys.lists(context.accountKey) });
      queryClient.invalidateQueries({ queryKey: projectKeys.detail(variables.id, context.accountKey) });
      queryClient.invalidateQueries({ queryKey: projectKeys.capacities(context.accountKey) });
      toast({
        title: 'Projekt aktualisiert',
        description: 'Die Änderungen wurden gespeichert.',
      });
    },
    onError: (error: unknown, _variables, context) => {
      if (!account.isCurrent(context?.accountKey ?? account.key)) return;
      showErrorToast(error, 'Projekt konnte nicht aktualisiert werden.');
    },
  });
}

/**
 * Delete project mutation
 */
export function useDeleteProject() {
  const queryClient = useQueryClient();
  const account = useProjectAccount();

  return useMutation({
    mutationKey: [...projectKeys.account(account.key), 'delete'],
    onMutate: () => { account.requireWrite(); return { accountKey: account.key }; },
    mutationFn: (id: string) => { account.requireWrite(); return projectsApi.delete(id); },
    onSuccess: (_, id, context) => {
      if (!context || !account.isCurrent(context.accountKey)) return;
      queryClient.invalidateQueries({ queryKey: projectKeys.lists(context.accountKey) });
      queryClient.removeQueries({ queryKey: projectKeys.detail(id, context.accountKey) });
      queryClient.invalidateQueries({ queryKey: projectKeys.capacities(context.accountKey) });
      toast({
        title: 'Projekt gelöscht',
        description: 'Das Projekt wurde erfolgreich gelöscht.',
      });
    },
    onError: (error: unknown, _variables, context) => {
      if (!account.isCurrent(context?.accountKey ?? account.key)) return;
      showErrorToast(error, 'Projekt konnte nicht gelöscht werden.');
    },
  });
}
