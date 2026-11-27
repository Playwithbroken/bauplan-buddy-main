import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

export type ProjectDrawingStatus =
  | 'DRAFT'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'RELEASED_TO_WORKSHOP'
  | 'SUPERSEDED';

export interface ProjectDrawingItem {
  id: string;
  projectId: string;
  projectName: string | null;
  projectNumber: string | null;
  sectionId: string | null;
  sectionName: string | null;
  drawingNumber: string;
  title: string;
  revision: string;
  status: ProjectDrawingStatus;
  measurementDate: string | null;
  dueDate: string | null;
  authorUserId: string | null;
  authorName: string | null;
  reviewerUserId: string | null;
  reviewerName: string | null;
  reviewedAt: string | null;
  releasedByUserId: string | null;
  releasedByName: string | null;
  releasedToWorkshopAt: string | null;
  notes: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDrawingsResponse {
  organizationId: string;
  projectId: string;
  projectName: string;
  viewerId: string;
  canEdit: boolean;
  canApprove: boolean;
  sections: Array<{
    id: string;
    name: string;
    position: number;
    startDate: string | null;
    endDate: string | null;
  }>;
  reviewers: Array<{ id: string; name: string }>;
  drawings: ProjectDrawingItem[];
}

export interface ProjectDrawingsOverviewResponse {
  organizationId: string;
  viewerId: string;
  canApprove: boolean;
  drawings: ProjectDrawingItem[];
}

export interface CreateProjectDrawingInput {
  sectionId?: string | null;
  drawingNumber: string;
  title: string;
  revision: string;
  measurementDate?: string | null;
  dueDate?: string | null;
  reviewerUserId?: string | null;
  notes?: string | null;
}

export interface UpdateProjectDrawingInput {
  version: number;
  sectionId?: string | null;
  title?: string;
  revision?: string;
  status?: ProjectDrawingStatus;
  measurementDate?: string | null;
  dueDate?: string | null;
  reviewerUserId?: string | null;
  notes?: string | null;
}

type Envelope<T> = { data: T } | T;
const unwrap = <T>(value: Envelope<T>): T =>
  (value as { data: T }).data ?? (value as T);

export const projectDrawingsApi = {
  async getProjectDrawings(
    projectId: string,
    sectionId?: string,
    options?: ApiRequestOptions,
  ): Promise<ProjectDrawingsResponse> {
    const query = sectionId ? `?sectionId=${encodeURIComponent(sectionId)}` : '';
    const response = await apiClient.get<Envelope<ProjectDrawingsResponse>>(
      `/projects/${encodeURIComponent(projectId)}/drawings${query}`,
      options,
    );
    return unwrap(response);
  },

  async getOverview(options?: ApiRequestOptions): Promise<ProjectDrawingsOverviewResponse> {
    const response = await apiClient.get<Envelope<ProjectDrawingsOverviewResponse>>(
      '/projects/drawings/overview',
      options,
    );
    return unwrap(response);
  },

  async createDrawing(
    projectId: string,
    input: CreateProjectDrawingInput,
    options?: ApiRequestOptions,
  ): Promise<ProjectDrawingItem> {
    const response = await apiClient.post<Envelope<ProjectDrawingItem>>(
      `/projects/${encodeURIComponent(projectId)}/drawings`,
      input,
      options,
    );
    return unwrap(response);
  },

  async updateDrawing(
    projectId: string,
    drawingId: string,
    input: UpdateProjectDrawingInput,
    options?: ApiRequestOptions,
  ): Promise<ProjectDrawingItem> {
    const response = await apiClient.patch<Envelope<ProjectDrawingItem>>(
      `/projects/${encodeURIComponent(projectId)}/drawings/${encodeURIComponent(drawingId)}`,
      input,
      options,
    );
    return unwrap(response);
  },
};
