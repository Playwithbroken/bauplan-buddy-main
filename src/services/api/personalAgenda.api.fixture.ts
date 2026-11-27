import type { AgendaEntry, AgendaOptions, AgendaReport } from './personalAgenda.api';
export const agendaEntryFixture = (overrides: Partial<AgendaEntry> = {}): AgendaEntry => ({
  id: 'a1', title: 'Baustellenbegehung', description: 'Montage abstimmen', location: 'Baustelle Nord', date: '2026-10-04',
  startTime: '08:30', endTime: '09:00', status: 'SCHEDULED', version: 1,
  createdAt: '2026-10-03T10:00:00.000Z', updatedAt: '2026-10-03T10:00:00.000Z',
  project: { id: 'p1', name: 'Werkhalle', number: 'P-001' }, assignees: [{ id: 'e1', name: 'Monteur Müller' }],
  canManage: true, changeReason: null, ...overrides,
});
export const agendaReportFixture = (overrides: Partial<AgendaReport> = {}): AgendaReport => ({
  schemaVersion: 1, source: 'central_company_appointments', organizationId: 'org-a', viewerId: 'user-a', date: '2026-10-04',
  timeZone: 'Europe/Berlin', scope: 'SELF', canReadCompany: true, generatedAt: '2026-10-04T08:00:00.000Z', entries: [agendaEntryFixture()], ...overrides,
});
export const agendaOptionsFixture = (overrides: Partial<AgendaOptions> = {}): AgendaOptions => ({
  organizationId: 'org-a', viewerId: 'user-a', selfId: 'e1', canReadCompany: true,
  people: [{ id: 'e1', name: 'Monteur Müller' }, { id: 'e2', name: 'Projektleitung Weber' }],
  projects: [{ id: 'p1', name: 'Werkhalle', number: 'P-001' }], ...overrides,
});
