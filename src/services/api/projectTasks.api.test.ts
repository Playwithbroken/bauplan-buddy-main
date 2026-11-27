import { apiClient } from '@/services/apiClient';
import { createProjectTaskPresenceApi } from './projectTaskPresence.api';
import { calendarAdvance, getProjectTasks, taskDate, taskDependencyPreview, taskPlanValid, taskPredecessorWouldCycle, workCalendarPlanValid, writeProjectCalendar, writeProjectTask, type CentralTask, type ProjectTasksReport, type WorkCalendar } from './projectTasks.api';
jest.mock('@/services/apiClient', () => ({
  ApiError: Error,
  apiClient: { get: jest.fn(), post: jest.fn(), patch: jest.fn(), put: jest.fn(), captureIdentity: jest.fn() },
}));
const api = jest.mocked(apiClient);
const task: CentralTask = { id: 't1', title: 'Montage', description: 'Geländer', startDate: '2026-10-14', endDate: '2026-10-15', bufferDays: 2, bufferUntil: '2026-10-17',
  plannedMinutes: null, calendarMode: 'CALENDAR_DAYS', calendarWarnings: { nonWorkingStart: false, nonWorkingEnd: false },
  predecessorIds: [], dependencyState: { count: 0, openCount: 0, cancelledCount: 0, blocked: false, earliestStartDate: null, outsideCalendar: false, scheduleConflict: false },
  assigneeId: 'u1', assigneeName: 'Monteur', assigneeAvailable: true, status: 'TODO', version: 1, requestKey: '10000000-0000-4000-8000-000000000001', canChangeStatus: true,
  changes: [{ version: 1, reason: 'Aufgabe angelegt', createdAt: '2026-10-14T08:00:00Z' }] };
const report: ProjectTasksReport = { schemaVersion: 4, calendar: null, dependencyMode: 'FINISH_TO_START_AFTER_BUFFER', source: 'central_project_tasks', projectId: 'p1', organizationId: 'org-a', viewerId: 'actor-a', scope: 'PROJECT', canPlan: true,
  today: '2026-10-14', projectEndDate: '2026-10-16', people: [{ id: 'u1', name: 'Monteur' }], tasks: [task] };
beforeEach(() => jest.resetAllMocks());

it('binds overview activity to both the requested project and its requested tasks', async () => {
  const presence = createProjectTaskPresenceApi('p1');
  const editor = { userId: 'peer', name: 'Mara Beispiel', expiresAt: '2026-11-05T12:00:20.000Z' };
  const data = { schemaVersion: 1, projectId: 'p1', serverTime: '2026-11-05T12:00:00.000Z', tasks: [{ taskId: 't1', editors: [editor] }] };
  api.captureIdentity.mockReturnValue(() => true);
  api.post.mockResolvedValueOnce({ data });
  await expect(presence.overview(['t1'])).resolves.toEqual({ serverTime: data.serverTime, documents: [{ id: 't1', editors: [editor] }] });
  expect(api.post).toHaveBeenCalledWith('/projects/p1/tasks/presence-overview', { taskIds: ['t1'] }, expect.objectContaining({ retries: 0 }));
  for (const patch of [{ projectId: 'p2' }, { tasks: [{ taskId: 't2', editors: [editor] }] }]) {
    api.post.mockResolvedValueOnce({ data: { ...data, ...patch } });
    await expect(presence.overview(['t1'])).rejects.toThrow('nicht bestätigt');
  }
});

it('binds planning presence to the project, task, session and current login', async () => {
  const sessionId = '10000000-0000-4000-8000-000000000001';
  const presence = createProjectTaskPresenceApi('p1');
  const roster = { schemaVersion: 1, projectId: 'p1', taskId: 't1', advisoryOnly: true, pollMs: 5000, ttlMs: 30000,
    serverTime: '2026-11-05T12:00:00.000Z', truncated: false, peers: [],
    lease: { sessionId, sequence: 0, mode: 'editing', activeField: 'schedule', expiresAt: '2026-11-05T12:00:30.000Z' } };
  const stillCurrent = jest.fn().mockReturnValue(true);
  api.captureIdentity.mockReturnValue(stillCurrent);
  api.post.mockResolvedValue({ data: roster });
  await expect(presence.join('t1', sessionId, 'editing', undefined, 'schedule')).resolves.toEqual(roster);
  expect(api.post).toHaveBeenCalledWith('/projects/p1/tasks/t1/presence',
    { sessionId, mode: 'editing', activeField: 'schedule' }, expect.objectContaining({ retries: 0 }));
  for (const patch of [{ projectId: 'p2' }, { taskId: 't2' }, { lease: { ...roster.lease, sessionId: 'other' } }]) {
    api.post.mockResolvedValueOnce({ data: { ...roster, ...patch } });
    await expect(presence.join('t1', sessionId, 'editing')).rejects.toThrow('nicht bestätigt');
  }
  stillCurrent.mockReturnValue(false);
  await expect(presence.join('t1', sessionId, 'editing')).rejects.toThrow('nicht bestätigt');
});
it('reads an explicit source/scope and keeps task duration and reserved buffer distinct', async () => {
  api.get.mockResolvedValue({ data: report }); await expect(getProjectTasks('p1')).resolves.toEqual(report); expect(api.get).toHaveBeenCalledWith('/projects/p1/tasks');
});
it('writes an idempotency key on create and a version/reason on patch with zero transport retries', async () => {
  const data = { title: task.title, description: task.description, startDate: task.startDate, endDate: task.endDate, bufferDays: task.bufferDays, assigneeId: task.assigneeId, requestKey: task.requestKey! };
  api.post.mockResolvedValue({ data: { taskId: 't1', version: 1 } }); await writeProjectTask({ projectId: 'p1', kind: 'create', data });
  expect(api.post).toHaveBeenCalledWith('/projects/p1/tasks', data, { retries: 0 });
  api.patch.mockResolvedValue({ data: { taskId: 't1', version: 2 } }); await writeProjectTask({ projectId: 'p1', kind: 'update', taskId: 't1', data: { version: 1, status: 'DONE', reason: 'Fertig' } });
  expect(api.patch).toHaveBeenCalledWith('/projects/p1/tasks/t1', { version: 1, status: 'DONE', reason: 'Fertig' }, { retries: 0 });
  api.patch.mockResolvedValue({ data: { taskId: 'other', version: 2 } }); await expect(writeProjectTask({ projectId: 'p1', kind: 'update', taskId: 't1', data: { version: 1, status: 'DONE', reason: 'Fertig' } })).rejects.toThrow('nicht bestätigt');
});
it.each([{}, { ...report, projectId: 'other' }, { ...report, source: 'local' }, { ...report, scope: 'SELF' }, { ...report, tasks: [task, task] },
  { ...report, tasks: [{ ...task, endDate: '2026-02-30' }] }, { ...report, tasks: [{ ...task, bufferUntil: '2026-10-16' }] },
  { ...report, tasks: [{ ...task, version: 2 }] }, { ...report, tasks: [{ ...task, changes: [] }] }, { ...report, tasks: [{ ...task, status: 'MADE_UP' }] }])('rejects wrong, incomplete or inconsistent task snapshots: %j', async data => {
  api.get.mockResolvedValue({ data }); await expect(getProjectTasks('p1')).rejects.toThrow('Aufgabenstand');
});
it('does not guess dates or progress and refuses negative/fractional/out-of-range buffers', () => {
  expect(taskDate('2028-02-29')).toBe(true); expect(taskDate('2026-02-30')).toBe(false); expect(taskDate('14.10.2026')).toBe(false);
  for (const bufferDays of [-1, 1.5, 366]) expect(taskPlanValid({ ...task, bufferDays })).toBe(false);
  expect(taskPlanValid({ ...task, startDate: '2026-10-16' })).toBe(false); expect(taskPlanValid(task)).toBe(true);
  expect(taskPlanValid({ ...task, title: 'Bad\nTitle' })).toBe(false); expect(taskPlanValid({ ...task, description: 'Hidden\u0000' })).toBe(false);
});

it('validates the complete project dependency graph, next-day buffer boundary and calculated readiness', async () => {
  const next: CentralTask = { ...task, id: 't2', predecessorIds: ['t1'], startDate: '2026-10-18', endDate: '2026-10-20', bufferUntil: '2026-10-22', requestKey: null,
    dependencyState: taskDependencyPreview([task], ['t1'], '2026-10-18') };
  const data = { ...report, tasks: [task, next] }; api.get.mockResolvedValue({ data }); await expect(getProjectTasks('p1')).resolves.toEqual(data);
  expect(next.dependencyState).toEqual({ count: 1, openCount: 1, cancelledCount: 0, blocked: true, earliestStartDate: '2026-10-18', outsideCalendar: false, scheduleConflict: false });
  api.get.mockResolvedValue({ data: { ...data, tasks: [task, { ...next, dependencyState: { ...next.dependencyState, openCount: 0, blocked: false } }] } });
  await expect(getProjectTasks('p1')).rejects.toThrow('Vorgängerbeziehungen');
});
it.each(['cycle', 'missing', 'self', 'duplicate'])('rejects an invalid dependency graph: %s', async condition => {
  const first = { ...task, predecessorIds: condition === 'duplicate' ? ['t2', 't2'] : [condition === 'missing' ? 'missing' : condition === 'self' ? 't1' : 't2'],
    dependencyState: { count: 1, openCount: 1, cancelledCount: 0, blocked: true, earliestStartDate: '2026-10-18', outsideCalendar: false, scheduleConflict: true } };
  const second = { ...task, id: 't2', predecessorIds: ['t1'], dependencyState: first.dependencyState };
  api.get.mockResolvedValue({ data: { ...report, tasks: [first, second] } }); await expect(getProjectTasks('p1')).rejects.toThrow('Aufgabenstand');
});
it('accepts redacted personal prerequisite totals, never other task identifiers or a false writable blocked state', async () => {
  const own = { ...task, predecessorIds: null, canChangeStatus: false, dependencyState: { count: 2, openCount: 1, cancelledCount: 1, blocked: true, earliestStartDate: '2026-10-18', outsideCalendar: false, scheduleConflict: true } };
  const data = { ...report, scope: 'SELF', canPlan: false, people: [], tasks: [own] }; api.get.mockResolvedValue({ data }); await expect(getProjectTasks('p1')).resolves.toEqual(data);
  for (const patch of [{ predecessorIds: ['foreign-task'] }, { canChangeStatus: true }, { dependencyState: { ...own.dependencyState, openCount: 3 } }]) {
    api.get.mockResolvedValue({ data: { ...data, tasks: [{ ...own, ...patch }] } }); await expect(getProjectTasks('p1')).rejects.toThrow('Aufgabenstand');
  }
});
it.each([{ schemaVersion: 1 }, { dependencyMode: 'SAME_DAY' }, { tasks: [{ ...task, predecessorIds: null }] },
  { tasks: [{ ...task, dependencyState: undefined }] }, { tasks: [{ ...task, dependencyState: { ...task.dependencyState, earliestStartDate: '2026-10-18' } }] }])('rejects legacy or partial dependency contracts: %j', async patch => {
  api.get.mockResolvedValue({ data: { ...report, ...patch } }); await expect(getProjectTasks('p1')).rejects.toThrow('Aufgabenstand');
});
it('previews transitive cycle choices and DST/overflow dates without inferring actual work completion', () => {
  const first = { ...task, endDate: '2026-10-25' }, second = { ...task, id: 't2', predecessorIds: ['t1'] }, third = { ...task, id: 't3', predecessorIds: ['t2'] };
  expect(taskPredecessorWouldCycle([first, second, third], 't1', 't3')).toBe(true);
  expect(taskPredecessorWouldCycle([first, second, third], 't3', 't1')).toBe(false);
  expect(taskDependencyPreview([first], ['t1'], '2026-10-27')).toMatchObject({ earliestStartDate: '2026-10-28', scheduleConflict: true, blocked: true });
  expect(taskDependencyPreview([{ ...first, endDate: '9999-12-31', bufferDays: 0 }], ['t1'], '9999-12-31')).toMatchObject({ earliestStartDate: null, outsideCalendar: true, scheduleConflict: true });
});
it('does not send malformed/duplicate predecessor lists to the server', async () => {
  await expect(writeProjectTask({ projectId: 'p1', kind: 'update', taskId: 't1', data: { version: 1, reason: 'Invalid', predecessorIds: ['t2', 't2'] } })).rejects.toThrow('ungültig');
  expect(api.patch).not.toHaveBeenCalled();
});

const calendar: WorkCalendar = { version: 1, workingWeekdays: [1, 2, 3, 4, 5], exceptions: [{ date: '2026-10-26', working: false, label: 'Betriebsfrei' }], changes: [{ version: 1, reason: 'Setup', createdAt: '2026-10-14T08:00:00Z' }] };
it('validates a configured work calendar, work buffer and mixed successor rules from actual dates', async () => {
  const working: CentralTask = { ...task, startDate: '2026-10-23', endDate: '2026-10-23', bufferUntil: '2026-10-28', calendarMode: 'WORKING_DAYS' };
  const successor: CentralTask = { ...task, id: 't2', predecessorIds: ['t1'], calendarMode: 'WORKING_DAYS', startDate: '2026-10-29', endDate: '2026-10-30', bufferUntil: '2026-11-03',
    dependencyState: taskDependencyPreview([working], ['t1'], '2026-10-29', 'WORKING_DAYS', calendar) };
  const data = { ...report, calendar, tasks: [working, successor] }; api.get.mockResolvedValue({ data }); await expect(getProjectTasks('p1')).resolves.toEqual(data);
  expect(successor.dependencyState.earliestStartDate).toBe('2026-10-29');
});
it.each(['missing', 'invalid-week', 'duplicate-date', 'wrong-buffer', 'wrong-warning', 'old-contract'])('rejects inconsistent work-calendar snapshots: %s', async condition => {
  const working: CentralTask = { ...task, calendarMode: 'WORKING_DAYS', startDate: '2026-10-23', endDate: '2026-10-23', bufferUntil: '2026-10-28' };
  const data: ProjectTasksReport = { ...report, calendar: { ...calendar }, tasks: [working] };
  if (condition === 'missing') data.calendar = null;
  if (condition === 'invalid-week') data.calendar!.workingWeekdays = [];
  if (condition === 'duplicate-date') data.calendar!.exceptions = [calendar.exceptions[0], calendar.exceptions[0]];
  if (condition === 'wrong-buffer') working.bufferUntil = '2026-10-25';
  if (condition === 'wrong-warning') working.calendarWarnings = { nonWorkingStart: true, nonWorkingEnd: false };
  api.get.mockResolvedValue({ data: condition === 'old-contract' ? { ...data, schemaVersion: 2 } : data }); await expect(getProjectTasks('p1')).rejects.toThrow('Aufgabenstand');
});
it('writes versioned calendar changes without retries and rejects invalid plans and unconfirmed responses', async () => {
  const data = { workingWeekdays: calendar.workingWeekdays, exceptions: calendar.exceptions, version: 0, reason: 'Setup' };
  api.put.mockResolvedValue({ data: { projectId: 'p1', version: 1 } }); await writeProjectCalendar({ projectId: 'p1', data });
  expect(api.put).toHaveBeenCalledWith('/projects/p1/work-calendar', data, { retries: 0 });
  api.put.mockResolvedValue({ data: { projectId: 'p2', version: 1 } }); await expect(writeProjectCalendar({ projectId: 'p1', data })).rejects.toThrow('nicht bestätigt');
  await expect(writeProjectCalendar({ projectId: 'p1', data: { ...data, workingWeekdays: [] } })).rejects.toThrow('ungültig'); expect(api.put).toHaveBeenCalledTimes(2);
});
it('calculates work buffers across DST, leap days, explicit work Saturdays and calendar overflow without a silent fallback', () => {
  expect(calendarAdvance('2026-10-23', 2, 'WORKING_DAYS', calendar)).toBe('2026-10-28');
  expect(calendarAdvance('2026-10-23', 2, 'CALENDAR_DAYS', calendar)).toBe('2026-10-25');
  expect(calendarAdvance('2026-10-23', 2, 'WORKING_DAYS')).toBeNull();
  expect(calendarAdvance('2028-02-28', 1, 'WORKING_DAYS', calendar)).toBe('2028-02-29');
  expect(calendarAdvance('9999-12-31', 1, 'WORKING_DAYS', calendar)).toBeNull();
  expect(calendarAdvance('2026-10-23', 2, 'WORKING_DAYS', { ...calendar, exceptions: [{ date: '2026-10-24', working: true, label: 'Samstag' }] })).toBe('2026-10-26');
  expect(workCalendarPlanValid({ ...calendar, exceptions: [{ date: '2026-02-30', working: false, label: 'Bad' }] })).toBe(false);
  expect(workCalendarPlanValid({ ...calendar, exceptions: [{ date: '2026-10-26', working: false, label: 'Bad\u0000' }] })).toBe(false);
});
it('personal calendar responses include shared exceptions but never management change reasons', async () => {
  const data = { ...report, scope: 'SELF', canPlan: false, people: [], calendar: { ...calendar, changes: [] }, tasks: [{ ...task, predecessorIds: null }] };
  api.get.mockResolvedValue({ data }); await expect(getProjectTasks('p1')).resolves.toEqual(data);
  api.get.mockResolvedValue({ data: { ...data, calendar } }); await expect(getProjectTasks('p1')).rejects.toThrow('Aufgabenstand');
});
it.each([undefined, -1, 0.5, 600001, '60'])('rejects missing or invalid effort instead of treating it as zero: %s', async plannedMinutes => {
  api.get.mockResolvedValue({ data: { ...report, tasks: [{ ...task, plannedMinutes }] } }); await expect(getProjectTasks('p1')).rejects.toThrow('Aufgabenstand');
});
