import { apiClient } from '@/services/apiClient';

interface ApiEnvelope<T> {
  data: T;
}

export interface Project {
  id: string;
  name: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerAddress?: string;
  billingAddress?: string;
  deliveryAddress?: string;
  customerAddresses?: Array<{ id: string; type: 'registered' | 'billing' | 'delivery' | 'other'; label?: string | null; formatted: string }>;
  status: 'planning' | 'active' | 'on-hold' | 'completed' | 'cancelled' | 'archived';
  archivedAt?: string | null;
  progress: number;
  // USER responses omit financial values; absence is not a zero budget/cost.
  budget?: number;
  spent?: number;
  invoicedAmount?: number;
  builtAmount?: number;
  startDate: string;
  endDate: string;
  description?: string;
  address?: string;
  createdAt: string;
  updatedAt: string;
  quoteId?: string | null;
}

export interface CreateProjectInput {
  name: string;
  customerId: string;
  customerName: string;
  budget: number;
  startDate: string;
  endDate: string;
  quoteId?: string | null;
  description?: string;
  address?: string;
}

export interface UpdateProjectInput extends Partial<CreateProjectInput> {
  status?: Project['status'];
  progress?: number;
  spent?: number;
  invoicedAmount?: number;
  builtAmount?: number;
}

export interface ProjectStats {
  schemaVersion: 3;
  source: 'central_project_records';
  organizationId: string;
  projectId: string;
  scope: 'SELF' | 'PROJECT';
  totalTasks: number;
  completedTasks: number;
  overdueTasks: number;
  cancelledTasks: number;
  taskCompletionPercent: number | null;
  taskCompletionBasis: 'COUNT_OF_NON_CANCELLED_TASKS';
  teamMembers: number;
  progress: null;
  appointments: { scheduled: number; completed: number; cancelled: number };
  laborEntries: { pending: number; approved: number; cancelled: number };
}

export interface ProjectTeamReport {
  schemaVersion: 1;
  source: 'central_project_team';
  organizationId: string;
  projectId: string;
  viewerId: string;
  scope: 'SELF' | 'PROJECT';
  canManage: boolean;
  members: Array<{ userId: string; name: string; version: number; isActive: boolean; joinedAt: string; removedAt: string | null;
    changes: Array<{ version: number; active: boolean; createdAt: string }> }>;
  people: Array<{ id: string; name: string }>;
}
export interface ProjectTeamUpdate { projectId: string; userId: string; version: number | null; active: boolean }

const unwrap = async <T>(promise: Promise<ApiEnvelope<T> | T>): Promise<T> => {
  const response = await promise;
  return (response as ApiEnvelope<T>).data ?? (response as T);
};

export const projectsApi = {
  /**
   * Get all projects
   */
  getAll: async (params?: { status?: string; search?: string; archive?: 'active' | 'include' | 'only' }) => {
    return unwrap(apiClient.get<ApiEnvelope<Project[]> | Project[]>('/projects', { params }));
  },

  /**
   * Get project by ID
   */
  getById: async (id: string) => {
    return unwrap(apiClient.get<ApiEnvelope<Project> | Project>(`/projects/${id}`));
  },

  /**
   * Create new project
   */
  create: async (data: CreateProjectInput) => {
    return unwrap(apiClient.post<ApiEnvelope<Project> | Project>('/projects', data, { retries: 0 }));
  },

  /**
   * Update project
   */
  update: async (id: string, data: UpdateProjectInput) => {
    return unwrap(apiClient.patch<ApiEnvelope<Project> | Project>(`/projects/${id}`, data, { retries: 0 }));
  },

  /**
   * Delete project
   */
  delete: async (id: string) => {
    return apiClient.delete<void>(`/projects/${id}`, { retries: 0 });
  },

  archive: async (id: string) => unwrap(apiClient.post<ApiEnvelope<Project> | Project>(`/projects/${id}/archive`, {}, { retries: 0 })),
  restore: async (id: string) => unwrap(apiClient.post<ApiEnvelope<Project> | Project>(`/projects/${id}/restore`, {}, { retries: 0 })),

  getTeam: async (id: string) => {
    const data = await unwrap(apiClient.get<ApiEnvelope<ProjectTeamReport> | ProjectTeamReport>(`/projects/${encodeURIComponent(id)}/team`));
    const date = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
    const identifier = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
    if (!data || data.schemaVersion !== 1 || data.source !== 'central_project_team' || data.projectId !== id
      || typeof data.organizationId !== 'string' || !data.organizationId || typeof data.viewerId !== 'string' || !data.viewerId
      || !['SELF', 'PROJECT'].includes(data.scope) || typeof data.canManage !== 'boolean' || (data.scope === 'SELF' && data.canManage)
      || !Array.isArray(data.members) || data.members.length > 1000 || !Array.isArray(data.people) || data.people.length > 1000
      || (data.scope === 'SELF' && (data.members.length > 1 || data.people.length > 0))
      || new Set(data.members.map(member => member?.userId)).size !== data.members.length
      || new Set(data.people.map(person => person?.id)).size !== data.people.length
      || data.members.some(member => !member || !identifier(member.userId) || typeof member.name !== 'string' || !member.name.trim() || !Number.isInteger(member.version) || member.version < 1
        || typeof member.isActive !== 'boolean' || !date(member.joinedAt) || !(member.removedAt === null || date(member.removedAt))
        || !Array.isArray(member.changes) || member.changes.length !== Math.min(member.version, 10) || member.changes.some((change, index) => !change
          || change.version !== member.version - index || typeof change.active !== 'boolean' || !date(change.createdAt)))
      || data.people.some(person => !person || !identifier(person.id) || typeof person.name !== 'string' || !person.name.trim())) throw new Error('Teamzuordnung ist unvollständig oder nicht für dieses Projekt bestimmt.');
    return data;
  },
  setTeamMember: async ({ projectId, userId, version, active }: ProjectTeamUpdate) => {
    const data = await unwrap(apiClient.put<ApiEnvelope<{ userId: string; version: number; active: boolean }> | { userId: string; version: number; active: boolean }>(
      `/projects/${encodeURIComponent(projectId)}/team/${encodeURIComponent(userId)}`, { version, active }, { retries: 0 }));
    if (!data || data.userId !== userId || data.active !== active || !Number.isInteger(data.version)
      || !(version === null ? data.version === 1 : [version, version + 1].includes(data.version))) throw new Error('Speicherung der Teamzuordnung nicht bestätigt.');
    return data;
  },

  /**
   * Get project statistics
   */
  getStats: async (id: string) => {
    const data = await unwrap(apiClient.get<ApiEnvelope<ProjectStats> | ProjectStats>(`/projects/${id}/stats`));
    const counts = [data?.appointments?.scheduled, data?.appointments?.completed, data?.appointments?.cancelled,
      data?.laborEntries?.pending, data?.laborEntries?.approved, data?.laborEntries?.cancelled];
    if (!data || data.schemaVersion !== 3 || data.source !== 'central_project_records' || data.projectId !== id || !data.organizationId
      || !['SELF', 'PROJECT'].includes(data.scope) || counts.some(value => !Number.isSafeInteger(value) || value < 0)
      || !Number.isSafeInteger(data.teamMembers) || data.teamMembers < 0 || (data.scope === 'SELF' && data.teamMembers > 1)
      || [data.totalTasks, data.completedTasks, data.overdueTasks, data.cancelledTasks].some(value => !Number.isSafeInteger(value) || value < 0)
      || data.completedTasks > data.totalTasks || data.overdueTasks > data.totalTasks - data.completedTasks || data.taskCompletionBasis !== 'COUNT_OF_NON_CANCELLED_TASKS'
      || data.taskCompletionPercent !== (data.totalTasks ? Math.round(data.completedTasks / data.totalTasks * 100) : null) || data.progress !== null) {
      throw new Error('Projektstatistik ist unvollständig oder nicht für dieses Projekt bestimmt.');
    }
    return data;
  },
};
