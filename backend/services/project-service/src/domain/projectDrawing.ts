import { ProjectInputError } from './projectRecord';

export type ProjectDrawingStatus =
  | 'DRAFT'
  | 'IN_REVIEW'
  | 'APPROVED'
  | 'RELEASED_TO_WORKSHOP'
  | 'SUPERSEDED';

export interface DrawingCreateInput {
  sectionId: string | null;
  drawingNumber: string;
  title: string;
  revision: string;
  measurementDate: Date | null;
  dueDate: Date | null;
  reviewerUserId: string | null;
  notes: string | null;
}

export interface DrawingUpdateInput {
  expectedVersion: number;
  sectionId?: string | null;
  title?: string;
  revision?: string;
  status?: ProjectDrawingStatus;
  measurementDate?: Date | null;
  dueDate?: Date | null;
  reviewerUserId?: string | null;
  notes?: string | null;
}

const VALID_STATUSES = new Set<ProjectDrawingStatus>([
  'DRAFT',
  'IN_REVIEW',
  'APPROVED',
  'RELEASED_TO_WORKSHOP',
  'SUPERSEDED',
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

function parseOptionalDate(value: unknown, field: string): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value.trim())) {
    throw new ProjectInputError(`project_drawing_${field}_invalid`);
  }
  const date = new Date(`${value.trim()}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value.trim()) {
    throw new ProjectInputError(`project_drawing_${field}_invalid`);
  }
  return date;
}

function parseOptionalId(value: unknown, field: string): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !ID_RE.test(value.trim())) {
    throw new ProjectInputError(`project_drawing_${field}_invalid`);
  }
  return value.trim();
}

function parseRequiredString(value: unknown, field: string, maxLen: number): string {
  if (typeof value !== 'string') {
    throw new ProjectInputError(`project_drawing_${field}_invalid`);
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) {
    throw new ProjectInputError(`project_drawing_${field}_invalid`);
  }
  return trimmed;
}

function parseOptionalNotes(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || value.length > 2000) {
    throw new ProjectInputError('project_drawing_notes_invalid');
  }
  const trimmed = value.trim();
  return trimmed || null;
}

export function parseDrawingCreateInput(body: unknown): DrawingCreateInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ProjectInputError('project_drawing_body_invalid');
  }
  const raw = body as Record<string, unknown>;
  return {
    sectionId: parseOptionalId(raw.sectionId, 'section'),
    drawingNumber: parseRequiredString(raw.drawingNumber, 'number', 64),
    title: parseRequiredString(raw.title, 'title', 180),
    revision: parseRequiredString(raw.revision ?? 'A', 'revision', 32),
    measurementDate: parseOptionalDate(raw.measurementDate, 'measurement_date'),
    dueDate: parseOptionalDate(raw.dueDate, 'due_date'),
    reviewerUserId: parseOptionalId(raw.reviewerUserId, 'reviewer'),
    notes: parseOptionalNotes(raw.notes),
  };
}

export function parseDrawingUpdateInput(body: unknown): DrawingUpdateInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ProjectInputError('project_drawing_body_invalid');
  }
  const raw = body as Record<string, unknown>;
  if (!Number.isInteger(raw.version) || (raw.version as number) < 1) {
    throw new ProjectInputError('project_drawing_version_required');
  }
  const result: DrawingUpdateInput = {
    expectedVersion: raw.version as number,
  };
  if (Object.hasOwn(raw, 'sectionId')) {
    result.sectionId = parseOptionalId(raw.sectionId, 'section');
  }
  if (Object.hasOwn(raw, 'title')) {
    result.title = parseRequiredString(raw.title, 'title', 180);
  }
  if (Object.hasOwn(raw, 'revision')) {
    result.revision = parseRequiredString(raw.revision, 'revision', 32);
  }
  if (Object.hasOwn(raw, 'status')) {
    if (typeof raw.status !== 'string' || !VALID_STATUSES.has(raw.status as ProjectDrawingStatus)) {
      throw new ProjectInputError('project_drawing_status_invalid');
    }
    result.status = raw.status as ProjectDrawingStatus;
  }
  if (Object.hasOwn(raw, 'measurementDate')) {
    result.measurementDate = parseOptionalDate(raw.measurementDate, 'measurement_date');
  }
  if (Object.hasOwn(raw, 'dueDate')) {
    result.dueDate = parseOptionalDate(raw.dueDate, 'due_date');
  }
  if (Object.hasOwn(raw, 'reviewerUserId')) {
    result.reviewerUserId = parseOptionalId(raw.reviewerUserId, 'reviewer');
  }
  if (Object.hasOwn(raw, 'notes')) {
    result.notes = parseOptionalNotes(raw.notes);
  }
  return result;
}

const ALLOWED_TRANSITIONS: Record<ProjectDrawingStatus, ProjectDrawingStatus[]> = {
  DRAFT: ['IN_REVIEW', 'SUPERSEDED'],
  IN_REVIEW: ['DRAFT', 'APPROVED', 'SUPERSEDED'],
  APPROVED: ['IN_REVIEW', 'RELEASED_TO_WORKSHOP', 'SUPERSEDED'],
  RELEASED_TO_WORKSHOP: ['SUPERSEDED'],
  SUPERSEDED: [],
};

export function assertDrawingTransitionAllowed(
  current: ProjectDrawingStatus,
  next: ProjectDrawingStatus,
  isManager: boolean,
): void {
  if (current === next) return;
  const allowed = ALLOWED_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) {
    throw new ProjectInputError('project_drawing_status_transition_invalid', 409);
  }
  // Only ADMIN/MANAGER can approve, release to workshop, or supersede drawings.
  if (!isManager && (next === 'APPROVED' || next === 'RELEASED_TO_WORKSHOP' || next === 'SUPERSEDED')) {
    throw new ProjectInputError('project_drawing_approval_forbidden', 403);
  }
}

export function formatIsoDate(date: Date | null | undefined): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}
