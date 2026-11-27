import { ApiError, apiClient } from '@/services/apiClient';
import type { DocumentPresenceData, DocumentPresenceMode } from '@/components/realtime/DocumentPresence';
import { readDocumentPresenceOverview } from './documentPresenceOverview';

export const projectTaskPresenceAreas = {
  details: 'Titel und Beschreibung',
  schedule: 'Termine und Puffer',
  assignment: 'Zuständigkeit und Vorgänger',
} as const;

type Area = keyof typeof projectTaskPresenceAreas;
type Mode = DocumentPresenceMode;
export type ProjectTaskPresenceData = DocumentPresenceData<Area> & { projectId: string; taskId: string };
const isArea = (value: unknown): value is Area =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(projectTaskPresenceAreas, value);
const isMode = (value: unknown): value is Mode => value === 'editing' || value === 'viewing';
const validSession = (value: string) => /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const boundedText = (value: unknown, max: number) => typeof value === 'string' && !!value.trim() && value.length <= max;
const sequenceValid = (value: unknown, minimum: number) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= 1_000_000;
const invalid = () => new ApiError('Die Mitarbeiteranzeige konnte nicht bestätigt werden.', 502, 'project_task_presence_invalid');

function isoTime(value: unknown) {
  if (typeof value !== 'string') return NaN;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value ? time : NaN;
}

function readPresence(raw: unknown, projectId: string, taskId: string, sessionId: string): ProjectTaskPresenceData {
  const data = record(raw) && 'data' in raw ? raw.data : raw;
  if (!record(data) || data.schemaVersion !== 1 || data.projectId !== projectId || data.taskId !== taskId
    || data.advisoryOnly !== true || data.pollMs !== 5_000 || data.ttlMs !== 30_000
    || typeof data.truncated !== 'boolean' || !record(data.lease) || data.lease.sessionId !== sessionId
    || !sequenceValid(data.lease.sequence, 0) || !isMode(data.lease.mode)
    || !Array.isArray(data.peers) || data.peers.length > 20) throw invalid();
  const serverTime = isoTime(data.serverTime);
  const fresh = (value: unknown, limit = serverTime + 30_000) => {
    const time = isoTime(value);
    return time > serverTime && time <= limit;
  };
  if (!fresh(data.lease.expiresAt)
    || (data.lease.activeField != null && (data.lease.mode !== 'editing' || !isArea(data.lease.activeField)))) throw invalid();
  const identities = new Set<unknown>();
  for (const peer of data.peers) {
    if (!record(peer) || !boundedText(peer.userId, 128) || !boundedText(peer.name, 80) || !isMode(peer.mode)
      || !fresh(peer.expiresAt) || identities.has(peer.userId) || !Array.isArray(peer.activeFields)
      || peer.activeFields.length > 3 || (peer.activeFields.length > 0 && peer.mode !== 'editing')) throw invalid();
    identities.add(peer.userId);
    const fields = new Set<Area>();
    for (const item of peer.activeFields) {
      if (!record(item) || !isArea(item.field) || fields.has(item.field) || !fresh(item.expiresAt, isoTime(peer.expiresAt))) throw invalid();
      fields.add(item.field);
    }
  }
  return data as ProjectTaskPresenceData;
}

export function createProjectTaskPresenceApi(projectId: string) {
  const path = (taskId: string) => `/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/presence`;
  const update = async (taskId: string, sessionId: string, mode: Mode, signal: AbortSignal | undefined,
    activeField: Area | null, sequence?: number) => {
    if (!validSession(sessionId) || !isMode(mode) || (sequence !== undefined && !sequenceValid(sequence, 1))
      || (activeField !== null && (!isArea(activeField) || mode !== 'editing'))) throw invalid();
    const current = apiClient.captureIdentity();
    const body = { mode, ...(activeField ? { activeField } : {}) };
    const options = { signal, retries: 0, timeout: 8000 };
    const result = sequence === undefined
      ? await apiClient.post(path(taskId), { sessionId, ...body }, options)
      : await apiClient.patch(`${path(taskId)}/${sessionId}`, { sequence, ...body }, options);
    if (!current()) throw invalid();
    return readPresence(result, projectId, taskId, sessionId);
  };
  return {
    captureIdentity: () => apiClient.captureIdentity(),
    overview: (ids: readonly string[], signal?: AbortSignal) => readDocumentPresenceOverview(apiClient, { projectId }, ids, signal, invalid),
    join: (taskId: string, sessionId: string, mode: Mode, signal?: AbortSignal, field: Area | null = null) =>
      update(taskId, sessionId, mode, signal, field),
    heartbeat: (taskId: string, sessionId: string, sequence: number, mode: Mode, signal?: AbortSignal, field: Area | null = null) =>
      update(taskId, sessionId, mode, signal, field, sequence),
    leave: async (taskId: string, sessionId: string, current: () => boolean) => {
      if (!validSession(sessionId) || !current()) return;
      await apiClient.delete(`${path(taskId)}/${sessionId}`, { retries: 0, timeout: 8000, keepalive: true });
    },
  };
}

export function taskPresenceNeedsNewSession(error: unknown) {
  return error instanceof ApiError && (error.statusCode === 404 || error.statusCode === 409);
}
