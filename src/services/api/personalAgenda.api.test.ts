import { apiClient } from '@/services/apiClient';
import { getPersonalAgenda, getAgendaOptions, createAgendaEntry, changeAgendaStatus, isAgendaReport, validAgendaDate, type AgendaReport } from './personalAgenda.api';
import { agendaEntryFixture, agendaOptionsFixture, agendaReportFixture } from './personalAgenda.api.fixture';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));
const get = apiClient.get as jest.Mock, post = apiClient.post as jest.Mock;
beforeEach(() => { get.mockReset(); post.mockReset(); });
it('binds abortable non-retried reads to company, account, day and scope', async () => {
  const report = agendaReportFixture(); get.mockResolvedValue({ data: report }); const signal = new AbortController().signal;
  expect(await getPersonalAgenda('org-a', 'user-a', '2026-10-04', 'SELF', { signal })).toEqual(report);
  expect(get).toHaveBeenCalledWith('/projects/agenda', { signal, params: { date: '2026-10-04', scope: 'self' }, retries: 0 });
  expect(isAgendaReport(report, 'org-b', 'user-a', report.date, 'SELF')).toBe(false);
  expect(isAgendaReport(report, 'org-a', 'user-b', report.date, 'SELF')).toBe(false);
  expect(isAgendaReport(report, 'org-a', 'user-a', '2026-10-05', 'SELF')).toBe(false);
  expect(isAgendaReport(report, 'org-a', 'user-a', report.date, 'COMPANY')).toBe(false);
  get.mockResolvedValue({ data: agendaReportFixture({ scope: 'COMPANY' }) });
  await getPersonalAgenda('org-a', 'user-a', report.date, 'COMPANY');
  expect(get).toHaveBeenLastCalledWith('/projects/agenda', { params: { date: report.date, scope: 'company' }, retries: 0 });
});
const corruptions: Array<[string, (report: AgendaReport) => void]> = [
  ['different account', r => { r.viewerId = 'user-b'; }], ['different company', r => { r.organizationId = 'org-b'; }],
  ['wrong scope', r => { r.scope = 'COMPANY'; }], ['wrong zone', r => { Object.assign(r, { timeZone: 'UTC' }); }],
  ['local source', r => { Object.assign(r, { source: 'local' }); }], ['unknown schema', r => { Object.assign(r, { schemaVersion: 2 }); }],
  ['different entry date', r => { r.entries[0].date = '2026-10-05'; }], ['impossible date', r => { r.entries[0].date = '2026-02-30'; }],
  ['unpaired times', r => { r.entries[0].startTime = null; }], ['reverse times', r => { r.entries[0].endTime = '08:00'; }],
  ['24h time', r => { r.entries[0].endTime = '24:00'; }], ['duplicate entries', r => { r.entries.push(r.entries[0]); }],
  ['duplicate assignments', r => { r.entries[0].assignees.push(r.entries[0].assignees[0]); }], ['no assignees', r => { r.entries[0].assignees = []; }],
  ['unknown status', r => { Object.assign(r.entries[0], { status: 'DONE' }); }], ['invalid version', r => { r.entries[0].version = 0; }],
  ['missing reason', r => { r.entries[0].status = 'COMPLETED'; }], ['overlong title', r => { r.entries[0].title = 'a'.repeat(161); }],
];
it.each(corruptions)('rejects %s instead of substituting demo or local data', async (_name, corrupt) => {
  const report = agendaReportFixture(); corrupt(report); get.mockResolvedValue({ data: report });
  await expect(getPersonalAgenda('org-a', 'user-a', '2026-10-04', 'SELF')).rejects.toThrow('agenda_response_invalid');
});
it('accepts future dates, all-day events and authoritative emptiness; propagates failures', async () => {
  expect(validAgendaDate('2028-02-29')).toBe(true); expect(validAgendaDate('2026-02-29')).toBe(false);
  const report = agendaReportFixture({ entries: [agendaEntryFixture({ startTime: null, endTime: null })] });
  expect(isAgendaReport(report, 'org-a', 'user-a', report.date, 'SELF')).toBe(true);
  get.mockResolvedValue({ data: { ...report, entries: [] } }); expect((await getPersonalAgenda('org-a', 'user-a', report.date, 'SELF')).entries).toEqual([]);
  get.mockRejectedValue(new Error('503')); await expect(getPersonalAgenda('org-a', 'user-a', report.date, 'SELF')).rejects.toThrow('503');
});
it('checks company and account in the editor and rejects duplicate or foreign people for self-only scope', async () => {
  const options = agendaOptionsFixture(); get.mockResolvedValue({ data: options });
  expect(await getAgendaOptions('org-a', 'user-a')).toEqual(options);
  await expect(getAgendaOptions('org-b', 'user-a')).rejects.toThrow(); await expect(getAgendaOptions('org-a', 'user-b')).rejects.toThrow();
  get.mockResolvedValue({ data: { ...options, canReadCompany: false } }); await expect(getAgendaOptions('org-a', 'user-a')).rejects.toThrow();
  get.mockResolvedValue({ data: { ...options, people: [options.people[0], options.people[0]] } }); await expect(getAgendaOptions('org-a', 'user-a')).rejects.toThrow();
  get.mockResolvedValue({ data: { ...options, canReadCompany: false, people: [options.people[0]] } }); await expect(getAgendaOptions('org-a', 'user-a')).resolves.toBeDefined();
});
it('writes stable idempotency keys and versioned explicit changes, checking the returned payload', async () => {
  const entry = agendaEntryFixture(); post.mockResolvedValue({ data: entry });
  const body = { title: entry.title, description: entry.description, location: entry.location, date: entry.date, startTime: entry.startTime, endTime: entry.endTime, projectId: 'p1', assigneeIds: ['e1'], requestKey: 'key-a' };
  await createAgendaEntry(body); expect(post).toHaveBeenLastCalledWith('/projects/agenda', body, { retries: 0 });
  post.mockResolvedValue({ data: { ...entry, assignees: [{ id: 'e2', name: 'Foreign' }] } }); await expect(createAgendaEntry(body)).rejects.toThrow('agenda_write_response_invalid');
  post.mockResolvedValue({ data: { ...entry, status: 'COMPLETED', changeReason: 'Besprechung beendet', version: 2 } });
  await changeAgendaStatus(entry, 'COMPLETED', 'Besprechung beendet');
  expect(post).toHaveBeenLastCalledWith('/projects/agenda/a1/status', { expectedVersion: 1, status: 'COMPLETED', reason: 'Besprechung beendet' }, { retries: 0 });
  post.mockResolvedValue({ data: { ...entry, status: 'COMPLETED', changeReason: 'Besprechung beendet' } }); await expect(changeAgendaStatus(entry, 'COMPLETED', 'Besprechung beendet')).rejects.toThrow();
});
