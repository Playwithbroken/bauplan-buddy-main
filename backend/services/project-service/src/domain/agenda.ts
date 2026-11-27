export class AgendaError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}
export const agendaDay = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export function agendaDate(value: unknown): Date {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) throw new AgendaError('agenda_date_invalid');
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new AgendaError('agenda_date_invalid');
  return date;
}
export function agendaId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value)) throw new AgendaError('agenda_input_invalid');
  return value;
}
export function agendaText(value: unknown, max: number, required = false): string {
  if (typeof value !== 'string' || value.trim().length > max || required && !value.trim()) throw new AgendaError('agenda_input_invalid');
  return value.trim();
}
export function agendaBody(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) throw new AgendaError('agenda_input_invalid');
  return value as Record<string, unknown>;
}
export function agendaTimes(start: unknown, end: unknown) {
  if (start === null && end === null) return { startMinute: null, endMinute: null };
  const parse = (value: unknown) => {
    if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new AgendaError('agenda_time_invalid');
    const [hours, minutes] = value.split(':').map(Number); return hours * 60 + minutes;
  };
  const startMinute = parse(start), endMinute = parse(end);
  if (endMinute <= startMinute) throw new AgendaError('agenda_time_invalid');
  return { startMinute, endMinute };
}
export function assigneeIds(value: unknown): string[] {
  if (!Array.isArray(value) || !value.length || value.length > 50) throw new AgendaError('agenda_assignees_invalid');
  const ids = value.map(agendaId).sort();
  if (new Set(ids).size !== ids.length) throw new AgendaError('agenda_assignees_invalid');
  return ids;
}
export const agendaName = (user: { firstName: string | null; lastName: string | null; email: string }) => ([user.firstName, user.lastName].filter(Boolean).join(' ') || user.email).slice(0, 300);
export const agendaTime = (minute: number | null) => minute === null ? null : `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
type AppointmentProjection = {
  id: string; title: string; description: string; location: string; date: Date; startMinute: number | null; endMinute: number | null;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED'; version: number; createdAt: Date; updatedAt: Date; creatorId: string;
  project: { id: string; name: string; number: string } | null; assignees: Array<{ userId: string; name: string }>; changeReason: string | null;
};
export function presentAppointment(entry: AppointmentProjection, viewerId: string, manager: boolean) {
  return { id: entry.id, title: entry.title, description: entry.description, location: entry.location,
    date: entry.date.toISOString().slice(0, 10), startTime: agendaTime(entry.startMinute), endTime: agendaTime(entry.endMinute),
    status: entry.status, version: entry.version, createdAt: entry.createdAt.toISOString(), updatedAt: entry.updatedAt.toISOString(),
    project: entry.project ? { id: entry.project.id, name: entry.project.name, number: entry.project.number } : null,
    assignees: entry.assignees.map(member => ({ id: member.userId, name: member.name })), canManage: manager || entry.creatorId === viewerId,
    changeReason: entry.changeReason };
}
