import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CentralProjectTasks, { TaskTimeline } from './CentralProjectTasks';
import CentralProjectPlan from '@/pages/CentralProjectPlan';
import CentralWeekPlan from '@/pages/CentralWeekPlan';
import { getCompanyWeekPlan, isoWeek, removePlanningAbsence, weekMonday, writePlanningAbsence, writePlanningTeam, type WeekRow } from '@/services/api/companyWeekPlan.api';
import { getCapacityPreview, getPlanningCalendar, writePlanningCalendar } from '@/services/api/companyPlanning.api';
import { apiClient } from '@/services/apiClient';
import { defaultOfferTeams, defaultPlanningTeams, getPlanningTeamSettings, writePlanningTeamSettings, writePlanningTeamStatus, type PlanningTeamSettings } from '@/services/api/companyPlanningTeams.api';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { newWeekPlanToken, readWeekPlanSnapshot, storeWeekPlanSnapshot } from '@/domain/weekPlanNavigation';
import { importSurfaceWork, previewSurfaceWork } from '@/services/api/projectSurfaceWork.api';
import { calendarAdvance, getProjectTasks, surfaceScheduleImpact, taskDependencyPreview, writeProjectCalendar, writeProjectSection, writeProjectTask, type CentralTask, type ProjectTasksReport } from '@/services/api/projectTasks.api';

let mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
jest.mock('react-router-dom', () => {
  Object.assign(globalThis, { TextEncoder: jest.requireActual('node:util').TextEncoder });
  return jest.requireActual('react-router-dom');
});
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('@/components/LayoutWithSidebar', () => ({ LayoutWithSidebar: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('./PersonalProjectLabor', () => ({ __esModule: true, default: ({ onEditingChange, onDirtyChange }: any) => <button onClick={() => { onEditingChange(true); onDirtyChange(true); }}>Test eigene Zeiterfassung öffnen</button> }));
jest.mock('./CentralProjectHours', () => ({ __esModule: true, default: () => <p>Test zentraler Stundenvergleich</p> }));
jest.mock('./CentralProjectCapacity', () => ({ __esModule: true, default: ({ onEditingChange, onDirtyChange }: any) => <><select aria-label="Test Kapazitätsansicht"><option value="all">Alle</option><option value="mine">Meine</option></select><button onClick={() => { onEditingChange(true); onDirtyChange(true); }}>Test Kapazitätsformular öffnen</button></> }));
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn(), patch: jest.fn() } }));
jest.mock('@/services/api/projectTasks.api', () => ({ ...jest.requireActual('@/services/api/projectTasks.api'), getProjectTasks: jest.fn(), writeProjectTask: jest.fn(), writeProjectCalendar: jest.fn(), writeProjectSection: jest.fn() }));
jest.mock('@/services/api/projectSurfaceWork.api', () => ({ ...jest.requireActual('@/services/api/projectSurfaceWork.api'), previewSurfaceWork: jest.fn(), importSurfaceWork: jest.fn() }));
jest.mock('@/services/api/companyWeekPlan.api', () => ({ ...jest.requireActual('@/services/api/companyWeekPlan.api'), getCompanyWeekPlan: jest.fn(), writePlanningAbsence: jest.fn(), removePlanningAbsence: jest.fn(), writePlanningTeam: jest.fn() }));
jest.mock('@/services/api/companyPlanning.api', () => ({ ...jest.requireActual('@/services/api/companyPlanning.api'), getCapacityPreview: jest.fn(), getPlanningCalendar: jest.fn(), writePlanningCalendar: jest.fn() }));
jest.mock('@/services/api/companyPlanningTeams.api', () => ({ ...jest.requireActual('@/services/api/companyPlanningTeams.api'), getPlanningTeamSettings: jest.fn(), writePlanningTeamSettings: jest.fn(), writePlanningTeamStatus: jest.fn() }));
const get = jest.mocked(getProjectTasks), write = jest.mocked(writeProjectTask), writeCalendar = jest.mocked(writeProjectCalendar);
const task = (overrides: Partial<CentralTask> = {}): CentralTask => ({ id: 't1', title: 'Montage', description: 'Geländer montieren', startDate: '2026-10-14', endDate: '2026-10-15', bufferDays: 2, bufferUntil: '2026-10-17',
  plannedMinutes: null, calendarMode: 'CALENDAR_DAYS', calendarWarnings: { nonWorkingStart: false, nonWorkingEnd: false },
  predecessorIds: [], dependencyState: { count: 0, openCount: 0, cancelledCount: 0, blocked: false, earliestStartDate: null, outsideCalendar: false, scheduleConflict: false },
  assigneeId: 'u1', assigneeName: 'Monteur A', assigneeAvailable: true, status: 'TODO', version: 1, requestKey: null, canChangeStatus: true,
  changes: [{ version: 1, reason: 'Aufgabe angelegt', createdAt: '2026-10-14T09:00:00Z' }], ...overrides });
let report: ProjectTasksReport;
it('warns the linked installation about a late surface return and proposes the next working day', () => {
  const source = task({ id: 'coat', title: 'Verzinkung', sectionId: 'section-a', bufferDays: 0, surfaceLogistics: {
    provider: 'Verzinkerei', plannedDispatch: '2026-10-14', actualDispatch: '2026-10-14', expectedReturn: '2026-10-23', actualReturn: null,
  } });
  const montage = task({ predecessorIds: ['coat'], startDate: '2026-10-22', endDate: '2026-10-22', calendarMode: 'WORKING_DAYS' });
  const calendar = { workingWeekdays: [1, 2, 3, 4, 5], exceptions: [] };
  const impacts = surfaceScheduleImpact(montage, [source, montage], '2026-10-20', calendar);
  expect(impacts).toEqual([{ sourceId: 'coat', source: 'Verzinkung', overdue: false, earliestStart: '2026-10-26' }]);
  expect(surfaceScheduleImpact({ ...montage, predecessorIds: [] }, [source], '2026-10-20', calendar)).toEqual([]);
  render(<TaskTimeline tasks={[source, montage]} today="2026-10-20" impacts={new Map([[montage.id, impacts]])} />);
  expect(screen.getByText('Rücklauf erwartet 2026-10-23')).toBeVisible();
  expect(screen.getByText('Rücklieferung prüfen')).toBeVisible();
  expect(screen.getByText('2026-10-23', { exact: true })).toBeVisible();
});
const view = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: 0 }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...render(<CentralProjectTasks projectId="p1" />, { wrapper }), client };
};
beforeEach(() => {
  jest.resetAllMocks(); window.sessionStorage.clear(); window.localStorage.clear();
  mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
  report = { schemaVersion: 4, calendar: null, dependencyMode: 'FINISH_TO_START_AFTER_BUFFER', source: 'central_project_tasks', organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-a', scope: 'PROJECT', canPlan: true, today: '2026-10-16', projectEndDate: '2026-10-16', people: [{ id: 'u1', name: 'Monteur A' }], tasks: [] };
  get.mockImplementation(async () => report); write.mockResolvedValue({ taskId: 'new', version: 1 });
  writeCalendar.mockResolvedValue({ projectId: 'p1', version: 1 });
});
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const createForm = async () => { fireEvent.click(await screen.findByRole('button', { name: 'Neue Aufgabe' })); change('Aufgabentitel', 'Werkstattfertigung'); };
const renderWeek = (route = '/week-plan/window/2026-10-19') => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={client}><DialogManagerProvider><MemoryRouter initialEntries={[route]}><Routes>
    <Route path="/week-plan" element={<CentralWeekPlan />} />
    <Route path="/week-plan/window/:start" element={<CentralWeekPlan separateWindow />} />
    <Route path="/project-plan/:projectId" element={<CentralProjectPlan />} />
  </Routes></MemoryRouter></DialogManagerProvider></QueryClientProvider>);
};

it('copies the week and its filters through an account-bound desktop link', async () => {
  const start = '2026-10-19', dates = Array.from({ length: 7 }, (_, index) => calendarAdvance(start, index)!);
  jest.mocked(getCompanyWeekPlan).mockImplementation(async (organizationId, viewerId) => ({
    schemaVersion: 1, organizationId, viewerId, start, end: dates[6], dates, unassigned: null,
    rows: [{ id: 'u1', name: 'Anna Muster', team: 'WORKSHOP', missingPlans: 0, unallocatedTasks: 0,
      daily: dates.map((date, index) => ({ date, plannedMinutes: index ? 0 : 120, availableMinutes: 480, overloadMinutes: 0, reducedCapacity: false,
        tasks: index ? [] : [{ id: 't1', title: 'Geländer fertigen', projectId: 'p1', project: 'Halle West', section: null, minutes: 120 }] })) }],
  }));
  const previous = window.desktop;
  const openTearOff = jest.fn().mockResolvedValue({ ok: true });
  window.desktop = { openTearOff } as unknown as Window['desktop'];
  try {
    const opener = renderWeek('/week-plan');
    await screen.findByRole('table');
    change('Woche auswählen', start);
    await screen.findByRole('option', { name: 'Halle West' });
    change('Mitarbeitende suchen', 'Anna Muster');
    change('Nach Team filtern', 'WORKSHOP');
    change('Aufgaben nach Projekt filtern', 'p1');
    fireEvent.click(screen.getByRole('button', { name: 'Wochenplan in separatem Fenster öffnen' }));
    const [route] = openTearOff.mock.calls[0];
    expect(route).toMatch(/^\/week-plan\/window\/2026-10-19\?view=[a-f0-9]{32}$/);
    fireEvent.click(screen.getByRole('button', { name: 'Wochenplan in separatem Fenster öffnen' }));
    expect(openTearOff.mock.calls[1][0]).toEqual(route);
    const token = route.split('=')[1];
    expect(readWeekPlanSnapshot(token, 'org-b', 'actor-a', start)).toBeNull();
    expect(readWeekPlanSnapshot(token, 'org-a', 'actor-b', start)).toBeNull();
    expect(readWeekPlanSnapshot(token, 'org-a', 'actor-a', '2026-10-26')).toBeNull();
    opener.unmount();
    renderWeek(route);
    expect(await screen.findByRole('rowheader', { name: /Anna Muster.*Werkstatt/ })).toBeVisible();
    expect(screen.getByLabelText('Mitarbeitende suchen')).toHaveValue('Anna Muster');
    expect(screen.getByLabelText('Nach Team filtern')).toHaveValue('WORKSHOP');
    expect(screen.getByLabelText('Aufgaben nach Projekt filtern')).toHaveValue('p1');
    expect(readWeekPlanSnapshot(token, 'org-a', 'actor-a', start)).toBeNull();
  } finally { window.desktop = previous; }
});

it('opens a matched view directly and ignores expired handoffs', async () => {
  const start = '2026-10-19', token = newWeekPlanToken();
  const snapshot = { organizationId: 'org-a', viewerId: 'actor-a', start, view: 'preview', horizon: 8,
    search: '', team: '', projectId: '', previewGroup: 'ASSEMBLY', previewOrigin: null } as const;
  const expired = newWeekPlanToken(), clock = jest.spyOn(Date, 'now').mockReturnValue(1);
  try { expect(storeWeekPlanSnapshot(expired, snapshot)).toBe(true); } finally { clock.mockRestore(); }
  expect(readWeekPlanSnapshot(expired, 'org-a', 'actor-a', start)).toBeNull();
  expect(storeWeekPlanSnapshot(token, snapshot)).toBe(true);
  renderWeek(`/week-plan/window/${start}?view=${token}`);
  expect(screen.getByRole('heading', { name: 'Auslastungsvorschau' })).toBeVisible();
  expect(screen.getByLabelText('Vorschauzeitraum')).toHaveValue('8');
  expect(screen.getByLabelText('Team in der Vorschau')).toHaveValue('ASSEMBLY');
  expect(getCompanyWeekPlan).not.toHaveBeenCalled();
  await waitFor(() => expect(getCapacityPreview).toHaveBeenCalledWith('org-a', 'actor-a', start, 8, expect.any(AbortSignal)));
});
it('loads the requested week in a standalone window, shows overload and follows project tasks', async () => {
  expect(weekMonday('2027-01-01')).toBe('2026-12-28');
  expect(isoWeek('2026-12-28')).toEqual({ year: 2026, number: 53 });
  const dates = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25'];
  jest.mocked(getCompanyWeekPlan).mockResolvedValueOnce({ schemaVersion: 1, organizationId: 'org-a', viewerId: 'actor-a', start: dates[0], end: dates[6], dates,
    unassigned: null, rows: [{ id: 'u1', name: 'Anna Muster', team: null, missingPlans: 0, unallocatedTasks: 0, daily: dates.map((date, index) => ({
      date, plannedMinutes: index ? 0 : 600, availableMinutes: 420, overloadMinutes: index ? 0 : 180, reducedCapacity: !index,
      tasks: index ? [] : [{ id: 't1', title: 'Geländer montieren', projectId: 'p1', project: 'Halle West', section: 'Abschnitt A', minutes: 600 }],
    })) }] });
  renderWeek();
  expect(await screen.findByRole('rowheader', { name: /Anna Muster/ })).toBeVisible();
  expect(getCompanyWeekPlan).toHaveBeenCalledWith('org-a', 'actor-a', '2026-10-19', expect.any(AbortSignal));
  expect(screen.getByText('3:00 h überplant')).toBeVisible();
  expect(screen.getByText('Arbeitszeit reduziert')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Geländer montieren' })).toHaveAttribute('href', '/project-plan/p1?task=t1');
  expect(screen.queryByRole('button', { name: 'Wochenplan in separatem Fenster öffnen' })).not.toBeInTheDocument();
});
it('remembers a compact week layout for the current account while keeping tasks and warnings visible', async () => {
  const start = '2026-10-19';
  const dates = Array.from({ length: 7 }, (_, index) => calendarAdvance(start, index)!);
  jest.mocked(getCompanyWeekPlan).mockImplementation(async (organizationId, viewerId) => ({
    schemaVersion: 1, organizationId, viewerId, start, end: dates[6], dates, unassigned: null,
    rows: [{ id: 'u1', name: 'Anna Muster', team: 'WORKSHOP', missingPlans: 0, unallocatedTasks: 0,
      daily: dates.map((date, index) => ({ date, plannedMinutes: index ? 0 : 120, availableMinutes: 0, overloadMinutes: index ? 0 : 120,
        reducedCapacity: false, tasks: index ? [] : [{ id: 't1', title: 'Geländer fertigen', projectId: 'p1', project: 'Halle West', section: null, minutes: 120 }] })) }],
  }));
  const first = renderWeek();
  fireEvent.click(await screen.findByText('Ansicht einstellen'));
  change('Spaltenbreite', 'compact');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Teamname' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Projekt und Bauabschnitt' }));
  expect(screen.getByRole('rowheader', { name: 'Anna Muster' })).toBeVisible();
  expect(screen.queryByText('Halle West', { selector: 'p' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Geländer fertigen' })).toBeVisible();
  expect(screen.getAllByText('2:00 h überplant').length).toBeGreaterThan(0);
  first.unmount();
  const second = renderWeek();
  fireEvent.click(await screen.findByText('Ansicht einstellen'));
  expect(screen.getByLabelText('Spaltenbreite')).toHaveValue('compact');
  expect(screen.getByRole('checkbox', { name: 'Teamname' })).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Projekt und Bauabschnitt' })).not.toBeChecked();
  second.unmount();
  mockAuth.user = { ...mockAuth.user, id: 'actor-b' };
  renderWeek();
  fireEvent.click(await screen.findByText('Ansicht einstellen'));
  expect(screen.getByLabelText('Spaltenbreite')).toHaveValue('standard');
  expect(screen.getByRole('checkbox', { name: 'Teamname' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'Projekt und Bauabschnitt' })).toBeChecked();
  expect(screen.getByRole('rowheader', { name: /Anna Muster.*Werkstatt/ })).toBeVisible();
});

it('persists project timeline details independently and can restore the defaults', async () => {
  report.tasks = [task({ plannedMinutes: 150 })];
  const first = view();
  const timeline = await screen.findByRole('region', { name: 'Aufgaben-Zeitstrahl' });
  fireEvent.click(within(timeline).getByText('Ansicht einstellen'));
  change('Breite der Aufgabenspalte', 'wide');
  fireEvent.click(within(timeline).getByRole('checkbox', { name: 'Zuständigkeit' }));
  fireEvent.click(within(timeline).getByRole('checkbox', { name: 'Planstunden' }));
  expect(within(timeline).getByText('Monteur A')).toBeVisible();
  expect(within(timeline).getByText('2:30 h')).toBeVisible();
  expect(timeline.style.getPropertyValue('--plan-task-column')).toContain('23rem');
  first.unmount();
  view();
  const reopened = await screen.findByRole('region', { name: 'Aufgaben-Zeitstrahl' });
  fireEvent.click(within(reopened).getByText('Ansicht einstellen'));
  expect(within(reopened).getByLabelText('Breite der Aufgabenspalte')).toHaveValue('wide');
  expect(within(reopened).getByRole('checkbox', { name: 'Planstunden' })).toBeChecked();
  fireEvent.click(within(reopened).getByRole('button', { name: 'Standard wiederherstellen' }));
  expect(within(reopened).getByLabelText('Breite der Aufgabenspalte')).toHaveValue('standard');
  expect(within(reopened).queryByText('2:30 h')).not.toBeInTheDocument();
  expect(within(reopened).getByRole('button', { name: 'Zur Aufgabe Montage' })).toBeVisible();
});
it('records a sickness period, keeps the assignment visible and removes a single day', async () => {
  const dates = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25'];
  const week = (sick: boolean): Awaited<ReturnType<typeof getCompanyWeekPlan>> => ({
    schemaVersion: 1, organizationId: 'org-a', viewerId: 'actor-a', start: dates[0], end: dates[6], dates, unassigned: null,
    rows: [{ id: 'u1', name: 'Anna Muster', team: null, missingPlans: 0, unallocatedTasks: 0, daily: dates.map((date, index) => ({
      date, availableMinutes: sick && !index ? 0 : 480, plannedMinutes: index ? 0 : 240, overloadMinutes: sick && !index ? 240 : 0,
      reducedCapacity: sick && !index, ...(sick && !index ? { absence: 'SICKNESS' as const } : {}),
      tasks: index ? [] : [{ id: 't1', title: 'Montage', projectId: 'p1', project: 'Halle West', section: null, minutes: 240 }],
    })) }],
  });
  jest.mocked(getCompanyWeekPlan).mockResolvedValueOnce(week(false)).mockResolvedValueOnce(week(true)).mockResolvedValue(week(false));
  jest.mocked(writePlanningAbsence).mockResolvedValue(undefined);
  jest.mocked(removePlanningAbsence).mockResolvedValue(undefined);
  renderWeek();
  fireEvent.click(await screen.findByRole('button', { name: 'Urlaub oder Krankheit eintragen' }));
  change('Person', 'u1');
  change('Abwesenheit', 'SICKNESS');
  change('Bis', dates[2]);
  fireEvent.click(screen.getByRole('button', { name: 'Eintragen', exact: true }));
  expect(writePlanningAbsence).toHaveBeenCalledWith('u1', { kind: 'SICKNESS', start: dates[0], end: dates[2] });
  expect(await screen.findByText('4:00 h überplant')).toBeVisible();
  expect(screen.getByText('0:00 h verfügbar')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Montage' })).toBeVisible();
  const remove = screen.getByRole('button', { name: `Krank für Anna Muster am ${dates[0]} entfernen` });
  await waitFor(() => expect(remove).toBeEnabled());
  fireEvent.click(remove);
  expect(removePlanningAbsence).toHaveBeenCalledWith('u1', dates[0], 'SICKNESS');
  await waitFor(() => expect(remove).not.toBeInTheDocument());
});
it('filters by main team, keeps unassigned tasks visible and reloads a saved assignment', async () => {
  const dates = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25'];
  const row = (id: string, name: string, team: WeekRow['team']): WeekRow => ({
    id, name, team, missingPlans: 0, unallocatedTasks: 0,
    daily: dates.map(date => ({ date, plannedMinutes: 0, availableMinutes: null, overloadMinutes: null, reducedCapacity: false, tasks: [] })),
  });
  const unassigned = row('', 'Ohne aktive Zuordnung', null);
  unassigned.daily[0].tasks = [{ id: 't0', title: 'Aufmaß offen', project: 'Halle West', projectId: 'p1', section: null, minutes: null }];
  const week = (team: WeekRow['team']): Awaited<ReturnType<typeof getCompanyWeekPlan>> => ({
    schemaVersion: 1, organizationId: 'org-a', viewerId: 'actor-a', start: dates[0], end: dates[6], dates, unassigned,
    rows: [row('u1', 'Anna Muster', 'WORKSHOP'), row('u2', 'Ben Muster', 'CONSTRUCTION'), row('u3', 'Clara Muster', team)],
  });
  jest.mocked(getCompanyWeekPlan).mockResolvedValueOnce(week(null)).mockResolvedValue(week('WORKSHOP'));
  jest.mocked(writePlanningTeam).mockResolvedValue(undefined);
  renderWeek();
  expect(await screen.findByRole('rowheader', { name: /Clara Muster.*Ohne Team/ })).toBeVisible();
  change('Nach Team filtern', 'NONE');
  expect(screen.queryByRole('rowheader', { name: /Anna Muster/ })).not.toBeInTheDocument();
  expect(screen.getByRole('rowheader', { name: /Clara Muster/ })).toBeVisible();
  change('Nach Team filtern', 'WORKSHOP');
  expect(screen.getByRole('rowheader', { name: /Anna Muster/ })).toBeVisible();
  expect(screen.queryByRole('rowheader', { name: /Ben Muster/ })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Aufmaß offen' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Team zuordnen' }));
  change('Person', 'u3');
  change('Hauptteam', 'WORKSHOP');
  fireEvent.click(screen.getByRole('button', { name: 'Team speichern' }));
  expect(writePlanningTeam).toHaveBeenCalledWith('u3', 'WORKSHOP', null);
  expect(await screen.findByRole('rowheader', { name: /Clara Muster.*Werkstatt/ })).toBeVisible();
  expect(screen.getByLabelText('Nach Team filtern')).toHaveValue('WORKSHOP');
});
it('adds a firm team, assigns its offer area and uses the team for assignment and capacity', async () => {
  const start = '2026-10-19';
  const dates = Array.from({ length: 7 }, (_, index) => calendarAdvance(start, index)!);
  let settings: PlanningTeamSettings = { version: 0, teams: defaultPlanningTeams, offerTeams: defaultOfferTeams };
  let assignment: string | null = 'WORKSHOP';
  jest.mocked(getPlanningTeamSettings).mockImplementation(async () => settings);
  jest.mocked(writePlanningTeamSettings).mockImplementation(async (_, __, input) => (settings = { ...input, version: input.version + 1 }));
  jest.mocked(writePlanningTeam).mockImplementation(async (_, team) => { assignment = team; });
  jest.mocked(getCompanyWeekPlan).mockImplementation(async (organizationId, viewerId) => ({
    schemaVersion: 1, organizationId, viewerId, start, end: dates[6], dates, teams: settings.teams, unassigned: null,
    rows: [{ id: 'u1', name: 'Anna Muster', team: assignment, missingPlans: 0, unallocatedTasks: 0,
      daily: dates.map(date => ({ date, plannedMinutes: 0, availableMinutes: 0, overloadMinutes: 0, reducedCapacity: false, tasks: [] })) }],
  }));
  const empty = { availableMinutes: 0, fixedMinutes: 0, weightedMinutes: 0, overloadMinutes: 0, missingProfiles: 0, missingTaskHours: 0 };
  jest.mocked(getCapacityPreview).mockImplementation(async (organizationId, viewerId, _, horizon) => ({
    schemaVersion: 1, organizationId, viewerId, start, end: calendarAdvance(start, horizon * 7 - 1)!,
    teams: settings.teams, offerTeams: settings.offerTeams, offersWithoutPlanning: 0, projectsWithoutTasks: 0, confirmedWithoutProject: 0, unallocatedTasks: 0,
    weeks: Array.from({ length: horizon }, (_, i) => ({ start: calendarAdvance(start, i * 7)!, end: calendarAdvance(start, i * 7 + 6)!,
      unassignedTasks: 0, unassignedMinutes: 0, closedDays: 0, rows: Object.fromEntries(['ALL', 'NO_TEAM', ...settings.teams.map(team => team.id)].map(key =>
        [key, { ...empty, weightedMinutes: i === 0 && (key === 'ALL' || key === settings.offerTeams.CONSTRUCTION) ? 120 : 0 }])) })),
  }));
  renderWeek();
  fireEvent.click(screen.getByRole('button', { name: 'Firmenteams' }));
  await screen.findByLabelText('Teamname für Werkstatt');
  change('Teamname für Werkstatt', 'Fertigung');
  fireEvent.click(screen.getByRole('button', { name: 'Team hinzufügen' }));
  change('Name des neuen Teams 4', 'Büro');
  const newTeam = screen.getAllByRole('option', { name: 'Büro' })[0] as HTMLOptionElement;
  change('Angebotsbereich Konstruktion', newTeam.value);
  fireEvent.click(screen.getByRole('button', { name: 'Teams speichern' }));
  expect(await screen.findByText('Firmenteams gespeichert.')).toBeVisible();
  expect(settings.offerTeams.CONSTRUCTION).toBe(newTeam.value);
  fireEvent.click(screen.getByRole('button', { name: 'Wochenplan', exact: true }));
  expect(await screen.findByRole('rowheader', { name: /Anna Muster.*Fertigung/ })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Team zuordnen' }));
  change('Person', 'u1');
  const office = settings.teams[3].id;
  change('Hauptteam', office);
  fireEvent.click(screen.getByRole('button', { name: 'Team speichern' }));
  expect(writePlanningTeam).toHaveBeenCalledWith('u1', office, 'WORKSHOP');
  expect(await screen.findByRole('rowheader', { name: /Anna Muster.*Büro/ })).toBeVisible();
  change('Nach Team filtern', office);
  expect(screen.getByRole('rowheader', { name: /Anna Muster/ })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Auslastungsvorschau' }));
  await screen.findByRole('option', { name: 'Büro' });
  change('Team in der Vorschau', office);
  expect(screen.getByRole('table', { name: 'Büro · 4 Wochen' })).toBeVisible();
  expect(screen.getByText('Angebotsstunden für Büro aus Konstruktion.')).toBeVisible();
  expect(screen.getByRole('cell', { name: '2:00 h', exact: true })).toBeVisible();
});

it('asks for a replacement before archiving and shows the updated assignments and reactivation', async () => {
  const start = '2026-10-19';
  const dates = Array.from({ length: 7 }, (_, index) => calendarAdvance(start, index)!);
  let settings: PlanningTeamSettings = { version: 0, teams: defaultPlanningTeams, offerTeams: { ...defaultOfferTeams } };
  let staffTeam = 'WORKSHOP';
  jest.mocked(getPlanningTeamSettings).mockImplementation(async () => settings);
  jest.mocked(writePlanningTeamStatus).mockImplementation(async (_, __, current, teamId, replacement) => {
    if (replacement) staffTeam = replacement;
    return settings = {
      version: current.version + 1,
      teams: current.teams.map(team => team.id === teamId ? { ...team, archived: replacement ? true : undefined } : team),
      offerTeams: { ...current.offerTeams, ...(replacement && { WORKSHOP: replacement }) },
    };
  });
  jest.mocked(getCompanyWeekPlan).mockImplementation(async (organizationId, viewerId) => ({
    schemaVersion: 1, organizationId, viewerId, start, end: dates[6], dates, unassigned: null,
    teams: settings.teams.filter(team => !team.archived),
    rows: [{ id: 'u1', name: 'Anna Muster', team: staffTeam, missingPlans: 0, unallocatedTasks: 0,
      daily: dates.map(date => ({ date, plannedMinutes: 0, availableMinutes: 0, overloadMinutes: 0, reducedCapacity: false, tasks: [] })) }],
  }));
  renderWeek();
  fireEvent.click(screen.getByRole('button', { name: 'Firmenteams' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Werkstatt archivieren' }));
  let dialog = screen.getByRole('dialog', { name: 'Werkstatt archivieren' });
  expect(within(dialog).getByRole('button', { name: 'Team archivieren' })).toBeDisabled();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
  expect(writePlanningTeamStatus).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Werkstatt archivieren' }));
  dialog = screen.getByRole('dialog', { name: 'Werkstatt archivieren' });
  expect(within(dialog).queryByRole('option', { name: 'Werkstatt' })).not.toBeInTheDocument();
  change('Zielteam', 'ASSEMBLY');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Team archivieren' }));
  expect(await screen.findByText('Werkstatt wurde archiviert.')).toBeVisible();
  expect(screen.getByLabelText('Angebotsbereich Werkstatt')).toHaveValue('ASSEMBLY');
  fireEvent.click(screen.getByRole('button', { name: 'Wochenplan', exact: true }));
  expect(await screen.findByRole('rowheader', { name: /Anna Muster.*Montage/ })).toBeVisible();
  expect(screen.queryByRole('option', { name: 'Werkstatt' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Firmenteams' }));
  fireEvent.click(screen.getByText('Archivierte Teams (1)'));
  fireEvent.click(screen.getByRole('button', { name: 'Werkstatt wieder aktivieren' }));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Werkstatt wieder aktivieren' })).getByRole('button', { name: 'Team aktivieren' }));
  expect(await screen.findByText('Werkstatt ist wieder aktiv.')).toBeVisible();
  expect(screen.getByLabelText('Angebotsbereich Werkstatt')).toHaveValue('ASSEMBLY');
});

it('opens the capacity preview from the weekly plan and changes its week count and team', async () => {
  const start = '2026-10-19';
  const dates = Array.from({ length: 7 }, (_, index) => calendarAdvance(start, index)!);
  jest.mocked(getCompanyWeekPlan).mockResolvedValue({ schemaVersion: 1, organizationId: 'org-a', viewerId: 'actor-a', start, end: dates[6], dates, rows: [], unassigned: null });
  const empty = { availableMinutes: 0, fixedMinutes: 0, weightedMinutes: 0, overloadMinutes: 0, missingProfiles: 0, missingTaskHours: 0 };
  jest.mocked(getCapacityPreview).mockImplementation(async (organizationId, viewerId, _, horizon) => ({
    schemaVersion: 1, organizationId, viewerId, start, end: calendarAdvance(start, horizon * 7 - 1)!,
    offersWithoutPlanning: 1, projectsWithoutTasks: 0, confirmedWithoutProject: 0, unallocatedTasks: 0,
    weeks: Array.from({ length: horizon }, (_, index) => {
      const workshop = index === 0 ? { ...empty, availableMinutes: 960, fixedMinutes: 1080, weightedMinutes: 120, overloadMinutes: 120 } : empty;
      return { start: calendarAdvance(start, index * 7)!, end: calendarAdvance(start, index * 7 + 6)!, unassignedTasks: 0, unassignedMinutes: 0,
        closedDays: index === 0 ? 1 : 0, rows: { ALL: workshop, WORKSHOP: workshop, CONSTRUCTION: empty, ASSEMBLY: empty, NO_TEAM: empty } };
    }),
  }));
  renderWeek();
  fireEvent.click(screen.getByRole('button', { name: 'Auslastungsvorschau' }));
  expect(await screen.findByRole('table', { name: 'Firma gesamt · 4 Wochen' })).toBeVisible();
  expect(screen.getByText('−4:00 h')).toBeVisible();
  expect(screen.getByText(/Offene Angebote ohne vollständige/)).toBeVisible();
  change('Vorschauzeitraum', '12');
  change('Team in der Vorschau', 'WORKSHOP');
  expect(await screen.findByRole('table', { name: 'Werkstatt · 12 Wochen' })).toBeVisible();
  expect(screen.getAllByRole('rowheader')).toHaveLength(12);
  expect(getCapacityPreview).toHaveBeenLastCalledWith('org-a', 'actor-a', start, 12, expect.any(AbortSignal));
});

it('opens the selected forecast week and team, focuses the conflicting day and restores the preview', async () => {
  const start = '2026-10-19';
  const target = '2026-10-26';
  const empty = { availableMinutes: 0, fixedMinutes: 0, weightedMinutes: 0, overloadMinutes: 0, missingProfiles: 0, missingTaskHours: 0 };
  jest.mocked(getCapacityPreview).mockImplementation(async (organizationId, viewerId, weekStart, horizon) => ({
    schemaVersion: 1, organizationId, viewerId, start: weekStart, end: calendarAdvance(weekStart, horizon * 7 - 1)!,
    offersWithoutPlanning: 0, projectsWithoutTasks: 0, confirmedWithoutProject: 0, unallocatedTasks: 0,
    weeks: Array.from({ length: horizon }, (_, index) => ({
      start: calendarAdvance(weekStart, index * 7)!, end: calendarAdvance(weekStart, index * 7 + 6)!, closedDays: 0, unassignedTasks: 0, unassignedMinutes: 0,
      rows: { ALL: empty, CONSTRUCTION: empty, WORKSHOP: empty, ASSEMBLY: empty, NO_TEAM: empty },
    })),
  }));
  jest.mocked(getCompanyWeekPlan).mockImplementation(async (organizationId, viewerId, weekStart) => {
    const dates = Array.from({ length: 7 }, (_, index) => calendarAdvance(weekStart, index)!);
    const task = { id: 't1', title: 'Geländer fertigen', project: 'Halle West', projectId: 'p1', section: null, minutes: 120 };
    const otherTask = { ...task, id: 't2', title: 'Türrahmen fertigen', project: 'Halle Ost', projectId: 'p2', minutes: 60 };
    const row = (id: string, name: string, team: WeekRow['team']): WeekRow => ({ id, name, team, missingPlans: 0, unallocatedTasks: 0,
      daily: dates.map((date, index) => ({ date, plannedMinutes: index ? 0 : 180, availableMinutes: index ? 480 : 0,
        overloadMinutes: index ? 0 : 180, reducedCapacity: index === 0, tasks: index ? [] : [task, otherTask] })),
    });
    return { schemaVersion: 1, organizationId, viewerId, start: weekStart, end: dates[6], dates, unassigned: null,
      closedDays: [{ date: dates[0], labels: ['Betriebsferien · Herbstpause'] }],
      rows: weekStart === target ? [row('u1', 'Anna Muster', 'WORKSHOP'), row('u2', 'Ben Muster', 'CONSTRUCTION')] : [] };
  });
  renderWeek();
  fireEvent.click(screen.getByRole('button', { name: 'Auslastungsvorschau' }));
  change('Vorschauzeitraum', '8');
  change('Team in der Vorschau', 'WORKSHOP');
  fireEvent.click(await screen.findByRole('button', { name: 'Wochenplan für KW 44 · 2026 öffnen' }));
  expect(screen.getByLabelText('Woche auswählen')).toHaveValue(target);
  expect(screen.getByLabelText('Nach Team filtern')).toHaveValue('WORKSHOP');
  expect(screen.getByRole('heading', { name: 'Wochenplan' })).toHaveFocus();
  const jump = await screen.findByRole('button', { name: /Überplanung für Anna Muster/ });
  expect(screen.queryByRole('button', { name: /Überplanung für Ben Muster/ })).not.toBeInTheDocument();
  expect(screen.getAllByText('Betriebsferien · Herbstpause')).toHaveLength(2);
  change('Aufgaben nach Projekt filtern', 'p1');
  expect(screen.queryByRole('link', { name: 'Türrahmen fertigen' })).not.toBeInTheDocument();
  fireEvent.click(jump);
  expect(screen.getByRole('link', { name: 'Geländer fertigen' }).closest('td')).toHaveFocus();
  expect(screen.getByRole('link', { name: 'Türrahmen fertigen' })).toBeVisible();
  report.tasks = [task({ id: 'other', title: 'Andere Aufgabe' }), task({ id: 't1', title: 'Geländer fertigen' })];
  change('Mitarbeitende suchen', 'Anna');
  fireEvent.click(screen.getByRole('link', { name: 'Geländer fertigen' }));
  const taskHeading = await screen.findByRole('heading', { name: 'Geländer fertigen' });
  expect(taskHeading).toHaveFocus();
  expect(screen.getByRole('heading', { name: 'Andere Aufgabe' })).not.toHaveFocus();
  expect(write).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Aufgabe Geländer fertigen umplanen' }));
  expect(screen.getByRole('heading', { name: 'Aufgabe umplanen', exact: true })).toHaveFocus();
  expect(screen.getByLabelText('Aufgabentitel')).toHaveValue('Geländer fertigen');
  change('Endtermin der Aufgabe', '2026-10-20');
  const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Wochenplan' }));
    expect(screen.getByRole('heading', { name: 'Aufgabe umplanen', exact: true })).toBeVisible();
    expect(confirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Wochenplan' }));
  } finally { confirm.mockRestore(); }
  expect(screen.getByLabelText('Woche auswählen')).toHaveValue(target);
  expect(screen.getByLabelText('Nach Team filtern')).toHaveValue('WORKSHOP');
  expect(screen.getByLabelText('Mitarbeitende suchen')).toHaveValue('Anna');
  expect((await screen.findByRole('link', { name: 'Geländer fertigen' })).closest('td')).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Auslastungsvorschau' }));
  expect(await screen.findByRole('table', { name: 'Werkstatt · 8 Wochen' })).toBeVisible();
  expect(screen.getByLabelText('Woche auswählen')).toHaveValue(start);
});

it('keeps the project plan usable when a linked task is absent from its authorized report', async () => {
  report.tasks = [task()];
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/project-plan/p1?task=unavailable']}><Routes>
    <Route path="/project-plan/:projectId" element={<CentralProjectPlan />} />
  </Routes></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText('Die verlinkte Aufgabe ist in diesem Projektplan nicht verfügbar.')).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Montage', exact: true })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Zurück zum Wochenplan' })).not.toBeInTheDocument();
});

it('checks the current assignment draft without writing and hides its result when plan hours change', async () => {
  report.tasks = [task({ startDate: '2026-10-19', endDate: '2026-10-19', bufferUntil: '2026-10-21', plannedMinutes: 120 })];
  const end = '2026-10-20', start = '2026-10-19';
  jest.mocked(apiClient.get).mockResolvedValueOnce({ data: {
    schemaVersion: 1, organizationId: 'org-a', viewerId: 'actor-a', projectId: 'p1', taskId: 't1', start, end, assigneeId: 'u1',
    plannedMinutes: 120, version: 1, calendarMode: 'CALENDAR_DAYS', calendarVersion: null,
    missingOtherPlans: 1, unallocatedOtherTasks: 0, unallocatedProposal: false, days: [
      { date: start, beforeMinutes: 480, afterMinutes: 420, proposedTaskMinutes: 60, availableMinutes: 480, absent: false, closed: false },
      { date: end, beforeMinutes: 480, afterMinutes: 540, proposedTaskMinutes: 60, availableMinutes: 480, absent: false, closed: false },
    ],
  } });
  view();
  fireEvent.click(await screen.findByRole('button', { name: 'Aufgabe Montage umplanen' }));
  change('Endtermin der Aufgabe', end);
  fireEvent.click(screen.getByRole('button', { name: 'Kapazität prüfen', exact: true }));
  expect(await screen.findByText('1 Tag mit Überplanung nach der Änderung.')).toBeVisible();
  expect(screen.getByText('Davon 1 Tag neu oder stärker überplant.')).toBeVisible();
  expect(screen.getByText('Andere Aufgaben ohne Planstunden: 1.')).toBeVisible();
  expect(apiClient.get).toHaveBeenCalledWith('/projects/p1/tasks/t1/capacity-preview', expect.objectContaining({
    params: expect.objectContaining({ start, end, assigneeId: 'u1', minutes: 120, version: 1 }),
  }));
  expect(write).not.toHaveBeenCalled();
  change('Planstunden der Aufgabe', '3:00');
  expect(screen.queryByText('1 Tag mit Überplanung nach der Änderung.')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Kapazität prüfen', exact: true })).toBeEnabled();
  change('Endtermin der Aufgabe', '2027-02-01');
  expect(screen.getByRole('button', { name: 'Kapazität prüfen', exact: true })).toBeDisabled();
  expect(screen.getByText('Die Vorschau prüft Zeiträume bis zu acht Wochen.')).toBeVisible();
});

it('compares the current draft with active project colleagues and takes the choice into the unsaved assignment', async () => {
  report.people.push({ id: 'u2', name: 'Anna Frei' }, { id: 'u3', name: 'Emil Offen' }, { id: 'u4', name: 'Bea Belegt' });
  report.tasks = [task({ startDate: '2026-10-19', endDate: '2026-10-19', bufferUntil: '2026-10-21', plannedMinutes: 120 })];
  const start = '2026-10-19';
  const data = {
    schemaVersion: 1, organizationId: 'org-a', viewerId: 'actor-a', projectId: 'p1', taskId: 't1', start, end: start, assigneeId: 'u1',
    plannedMinutes: 120, version: 1, calendarMode: 'CALENDAR_DAYS', calendarVersion: null,
    missingOtherPlans: 0, unallocatedOtherTasks: 0, unallocatedProposal: false,
    days: [{ date: start, beforeMinutes: 600, afterMinutes: 600, proposedTaskMinutes: 120, availableMinutes: 480, absent: false, closed: false }],
  };
  const empty = { unknownDays: 0, overbookedDays: 0, overloadMinutes: 0, freeMinutes: 0, missingOtherPlans: 0, unallocatedOtherTasks: 0 };
  const alternatives = [{ ...empty, assigneeId: 'u3', unknownDays: 1 }, { ...empty, assigneeId: 'u4', overbookedDays: 1, overloadMinutes: 30 },
    { ...empty, assigneeId: 'u2', freeMinutes: 300 }];
  jest.mocked(apiClient.get).mockResolvedValueOnce({ data }).mockResolvedValueOnce({ data: { ...data,
    alternatives: [{ ...alternatives[0], unknownDays: 2 }] } }).mockResolvedValueOnce({ data: { ...data, alternatives } });
  view();
  fireEvent.click(await screen.findByRole('button', { name: 'Aufgabe Montage umplanen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Kapazität prüfen', exact: true }));
  const compare = await screen.findByRole('button', { name: 'Projektteam vergleichen', exact: true });
  fireEvent.click(compare);
  expect(await screen.findByText(/Die Alternativen im Projektteam konnten nicht geladen/)).toBeVisible();
  expect(screen.getByText('1 Tag mit Überplanung nach der Änderung.')).toBeVisible();
  fireEvent.click(compare);
  await screen.findByRole('region', { name: 'Alternativen im Projektteam' });
  expect(screen.getAllByRole('button', { name: /in den Entwurf übernehmen/ }).map(button => button.getAttribute('aria-label')))
    .toEqual(['Anna Frei in den Entwurf übernehmen', 'Bea Belegt in den Entwurf übernehmen', 'Emil Offen in den Entwurf übernehmen']);
  expect(screen.getByText('Keine Überplanung · 5:00 h frei nach Zuordnung')).toBeVisible();
  expect(screen.getByText('Verfügbare Stunden offen: 1 Tag')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Anna Frei in den Entwurf übernehmen' }));
  expect(screen.getByLabelText('Zuständig für Aufgabe')).toHaveValue('u2');
  expect(screen.getByLabelText('Zuständig für Aufgabe')).toHaveFocus();
  expect(screen.queryByRole('region', { name: 'Alternativen im Projektteam' })).not.toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
});

it('offers a later capacity result inside the predecessor buffer, successor and project boundaries', async () => {
  report.projectEndDate = '2026-10-24';
  report.tasks = [
    task({ id: 'before', title: 'Aufmaß', endDate: '2026-10-19', bufferDays: 1, bufferUntil: '2026-10-20', status: 'DONE' }),
    task({ startDate: '2026-10-19', endDate: '2026-10-19', predecessorIds: ['before'], bufferUntil: '2026-10-21', plannedMinutes: 120 }),
    task({ id: 'next', title: 'Abnahme', startDate: '2026-10-24', endDate: '2026-10-24', predecessorIds: ['t1'], bufferUntil: '2026-10-26' }),
  ];
  const start = '2026-10-19';
  const data = {
    schemaVersion: 1, organizationId: 'org-a', viewerId: 'actor-a', projectId: 'p1', taskId: 't1', start, end: start, assigneeId: 'u1',
    plannedMinutes: 120, version: 1, calendarMode: 'CALENDAR_DAYS', calendarVersion: null,
    missingOtherPlans: 0, unallocatedOtherTasks: 0, unallocatedProposal: false,
    days: [{ date: start, beforeMinutes: 540, afterMinutes: 540, proposedTaskMinutes: 120, availableMinutes: 480, absent: false, closed: false }],
  };
  const periods = ['2026-10-20', '2026-10-21', '2026-10-22', '2026-10-25'].map(date => ({
    start: date, end: date, unknownDays: 0, overbookedDays: 0, overloadMinutes: 0, freeMinutes: 360, missingOtherPlans: 0, unallocatedOtherTasks: 0,
  }));
  jest.mocked(apiClient.get).mockResolvedValueOnce({ data }).mockResolvedValueOnce({ data: { ...data, dateAlternatives: periods } });
  view();
  fireEvent.click(await screen.findByRole('button', { name: 'Aufgabe Montage umplanen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Kapazität prüfen', exact: true }));
  fireEvent.click(await screen.findByRole('button', { name: 'Spätere Termine suchen', exact: true }));
  const choice = await screen.findByRole('button', { name: 'Termin 21.10.2026 in den Entwurf übernehmen' });
  expect(screen.getAllByRole('button', { name: /Termin .* in den Entwurf übernehmen/ })).toHaveLength(1);
  expect(apiClient.get).toHaveBeenLastCalledWith('/projects/p1/tasks/t1/capacity-preview',
    expect.objectContaining({ params: expect.objectContaining({ searchDates: 1 }) }));
  fireEvent.click(choice);
  expect(screen.getByLabelText('Starttermin der Aufgabe')).toHaveValue('2026-10-21');
  expect(screen.getByLabelText('Endtermin der Aufgabe')).toHaveValue('2026-10-21');
  expect(screen.getByLabelText('Zuständig für Aufgabe')).toHaveValue('u1');
  expect(screen.getByLabelText('Starttermin der Aufgabe')).toHaveFocus();
  expect(write).not.toHaveBeenCalled();
});

it('saves a company closure with the branch region and shows it in the weekly header', async () => {
  const start = '2026-10-19', end = '2026-10-20';
  const dates = Array.from({ length: 7 }, (_, index) => calendarAdvance(start, index)!);
  jest.mocked(getCompanyWeekPlan).mockResolvedValueOnce({ schemaVersion: 1, organizationId: 'org-a', viewerId: 'actor-a', start,
    end: dates[6], dates, rows: [], unassigned: null }).mockResolvedValue({ schemaVersion: 1, organizationId: 'org-a', viewerId: 'actor-a', start,
    end: dates[6], dates, rows: [], unassigned: null, closedDays: [{ date: start, labels: ['Betriebsferien · Herbstpause'] }] });
  jest.mocked(getPlanningCalendar).mockResolvedValue({ version: 0, country: null, region: null, periods: [] });
  jest.mocked(writePlanningCalendar).mockImplementation(async (_, __, calendar) => ({ ...calendar, version: 1 }));
  renderWeek();
  await screen.findByRole('table');
  fireEvent.click(screen.getByRole('button', { name: 'Firmenkalender' }));
  await screen.findByLabelText('Land');
  change('Land', 'DE');
  change('Bundesland', 'NI');
  fireEvent.click(screen.getByRole('button', { name: 'Zeitraum hinzufügen' }));
  change('Bezeichnung', 'Herbstpause');
  change('Bis', end);
  fireEvent.click(screen.getByRole('button', { name: 'Zeitraum übernehmen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Kalender speichern' }));
  expect(writePlanningCalendar).toHaveBeenCalledWith('org-a', 'actor-a', { version: 0, country: 'DE', region: 'NI',
    periods: [{ start, end, kind: 'COMPANY_VACATION', label: 'Herbstpause' }] });
  expect(await screen.findByText('Firmenkalender gespeichert.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Wochenplan', exact: true }));
  expect(await screen.findByRole('columnheader', { name: /Betriebsferien · Herbstpause/ })).toBeVisible();
});
it('opens the project-specific plan in a desktop window', async () => {
  const previous = window.desktop;
  const openTearOff = jest.fn().mockResolvedValue({ ok: true });
  window.desktop = { openTearOff } as unknown as Window['desktop'];
  try {
    view();
    fireEvent.click(await screen.findByRole('button', { name: 'Projektplan in separatem Fenster öffnen' }));
    expect(openTearOff).toHaveBeenCalledWith('/project-plan/p1', 'Projektplan', 1240, 840);
  } finally { window.desktop = previous; }
});

it('offers a project tab if the browser blocks a separate window', async () => {
  const popup = jest.spyOn(window, 'open').mockReturnValue(null);
  try {
    view();
    fireEvent.click(await screen.findByRole('button', { name: 'Projektplan in separatem Fenster öffnen' }));
    expect(await screen.findByRole('link', { name: 'Projektplan als Tab öffnen' })).toHaveAttribute('href', '#/project-plan/p1');
  } finally { popup.mockRestore(); }
});

it('loads the shared task editor on the dedicated plan route and saves the same task version', async () => {
  report.projectName = 'Halle West';
  report.tasks = [task()];
  write.mockResolvedValue({ taskId: 't1', version: 2 });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/project-plan/p1']}><Routes>
    <Route path="/project-plan/:projectId" element={<CentralProjectPlan />} />
  </Routes></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByRole('heading', { level: 1, name: 'Projektplan · Halle West' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Projektplan in separatem Fenster öffnen' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Aufgabe Montage umplanen' }));
  change('Endtermin der Aufgabe', '2026-10-19');
  change('Änderungsgrund der Aufgabe', 'Termin auf Montag verlegt');
  fireEvent.click(screen.getByRole('button', { name: 'Aufgabe speichern' }));
  await waitFor(() => expect(write).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'p1', taskId: 't1',
    data: expect.objectContaining({ version: 1, endDate: '2026-10-19' }) })));
});
it('imports only the selected surface operation into the chosen section after showing its quote position', async () => {
  report.sections = [{ id: 'section-a', name: 'Halle A', position: 1, version: 1, startDate: '2026-10-14', endDate: '2026-10-20' }];
  const evidence = { kind: 'QUOTE' as const, label: 'AN-12', position: '10', revision: '2026-10-14T09:00:00Z', excerpt: 'Verzinkt und pulverbeschichtet RAL 7016', colors: ['RAL 7016'], thicknesses: [] };
  jest.mocked(previewSurfaceWork).mockResolvedValue({ projectId: 'p1', sectionId: 'section-a', organizationId: 'org-a', viewerId: 'actor-a', preview: 'p'.repeat(64), versions: [], removed: [], candidates: [
    { key: 'a'.repeat(64), evidence: { ...evidence, work: 'GALVANIZING' }, state: 'NEW', reviewRequired: false, previous: null },
    { key: 'b'.repeat(64), evidence: { ...evidence, work: 'COATING' }, state: 'NEW', reviewRequired: false, previous: null },
  ] });
  jest.mocked(importSurfaceWork).mockResolvedValue({ projectId: 'p1', sectionId: 'section-a', created: 1 });
  view();
  fireEvent.click(await screen.findByRole('button', { name: 'Oberflächenarbeiten übernehmen' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Vorschau laden' }));
  await screen.findByText('Verzinkung · Pos. 10');
  const save = screen.getByRole('button', { name: 'Ausgewählte Aufgaben übernehmen' });
  expect(save).toBeDisabled();
  fireEvent.click(screen.getAllByRole('checkbox', { name: 'Als Aufgabe einplanen' })[1]);
  fireEvent.click(save);
  await waitFor(() => expect(importSurfaceWork).toHaveBeenCalledWith('p1', 'section-a', { kind: 'QUOTE' }, 'p'.repeat(64), [
    { key: 'b'.repeat(64), startDate: '2026-10-14', endDate: '2026-10-20' },
  ], expect.any(AbortSignal)));
});
it('creates a section, keeps legacy tasks visible and lets a planner move a task to another section', async () => {
  report.sections = [{ id: 'section-a', name: 'Halle A', position: 1, version: 1, startDate: '2026-10-14', endDate: '2026-10-20' }];
  report.tasks = [task(), task({ id: 't2', title: 'Fertigung', sectionId: 'section-a' })];
  const saveSection = jest.mocked(writeProjectSection).mockImplementation(async (_projectId, section) => {
    report = { ...report, sections: [...report.sections!, { ...section, version: 1 }] };
    return { sectionId: section.id, version: 1 };
  });
  view();
  expect(await screen.findByRole('heading', { name: /Halle A ·/ })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Ohne Bauabschnitt' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Neuer Bauabschnitt' }));
  change('Name des Bauabschnitts', 'Halle B');
  fireEvent.click(screen.getByRole('button', { name: 'Bauabschnitt speichern' }));
  expect(await screen.findByRole('heading', { name: /Halle B ·/ })).toBeVisible();
  const section = saveSection.mock.calls[0][1];
  fireEvent.click(screen.getByRole('button', { name: 'Aufgabe Fertigung umplanen' }));
  change('Bauabschnitt der Aufgabe', section.id);
  change('Änderungsgrund der Aufgabe', 'Wechsel in Halle B');
  fireEvent.click(screen.getByRole('button', { name: 'Aufgabe speichern' }));
  await waitFor(() => expect(write).toHaveBeenCalledWith(expect.objectContaining({ taskId: 't2', data: expect.objectContaining({ sectionId: section.id, version: 1 }) })));
});
it.each(['reading', 'task', 'personal', 'capacity'])('retains owned project-editor dirty semantics rather than double-capturing all fields: %s', async mode => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: 0 }, mutations: { retry: false } } });
  const close = jest.fn(), confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    render(<QueryClientProvider client={client}><DialogManagerProvider><DocumentDialog open onOpenChange={close} title="Projektaufgaben" description="Eigene validierte Entwürfe" footer={null} cancelLabel="Projekt schließen"><div data-autosave-ignore><CentralProjectTasks projectId="p1" /></div></DocumentDialog></DialogManagerProvider></QueryClientProvider>);
    await screen.findByRole('button', { name: 'Neue Aufgabe', exact: true });
    fireEvent.change(screen.getByLabelText('Test Kapazitätsansicht'), { target: { value: 'mine' } });
    if (mode === 'task') await createForm();
    if (mode === 'personal') fireEvent.click(screen.getByRole('button', { name: 'Test eigene Zeiterfassung öffnen' }));
    if (mode === 'capacity') fireEvent.click(screen.getByRole('button', { name: 'Test Kapazitätsformular öffnen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Projekt schließen', exact: true }));
    if (mode === 'reading') { expect(confirm).not.toHaveBeenCalled(); expect(close).toHaveBeenCalledWith(false); }
    else { expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); }
    expect(write).not.toHaveBeenCalled(); expect(writeCalendar).not.toHaveBeenCalled();
  } finally { confirm.mockRestore(); client.clear(); }
});
const submit = () => fireEvent.submit(screen.getByRole('button', { name: 'Aufgabe speichern' }).closest('form')!);

it('does not turn loading or absent tasks into an invented progress value', async () => {
  view(); expect(screen.getByRole('status')).toHaveTextContent('werden geladen');
  expect(await screen.findByText('Noch keine zentralen Aufgaben vorhanden.')).toBeInTheDocument(); expect(screen.queryByText('0%')).not.toBeInTheDocument();
});
it('blocks task and planning actions while the own-time form is editing or uncertain', async () => {
  report.tasks = [task()]; view(); await screen.findByRole('button', { name: 'Status von Montage ändern' });
  fireEvent.click(screen.getByRole('button', { name: 'Test eigene Zeiterfassung öffnen' }));
  expect(screen.getByRole('button', { name: 'Neue Aufgabe' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Aufgabenstand laden' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Status von Montage ändern' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Test Kapazitätsformular öffnen' })).toBeDisabled();
  expect(write).not.toHaveBeenCalled();
});
it('creates explicit dates/assignment/buffer through the real scoped mutation and clears only a confirmed draft', async () => {
  view(); await createForm(); change('Starttermin der Aufgabe', '2026-10-20'); change('Endtermin der Aufgabe', '2026-10-22'); change('Puffertage der Aufgabe', '3'); change('Zuständig für Aufgabe', 'u1'); submit();
  await screen.findByText('Aufgabe gespeichert.'); expect(write).toHaveBeenCalledWith({ projectId: 'p1', kind: 'create', data: { title: 'Werkstattfertigung', description: '', startDate: '2026-10-20', endDate: '2026-10-22', bufferDays: 3, plannedMinutes: null, assigneeId: 'u1', predecessorIds: [], calendarMode: 'CALENDAR_DAYS', requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/i) } });
  expect(screen.queryByLabelText('Aufgabentitel')).not.toBeInTheDocument();
});
it('refuses an impossible plan or fractional buffer before any write', async () => {
  view(); await createForm(); change('Starttermin der Aufgabe', '2026-10-20'); change('Endtermin der Aufgabe', '2026-10-19'); submit(); expect(write).not.toHaveBeenCalled();
  change('Endtermin der Aufgabe', '2026-10-21'); change('Puffertage der Aufgabe', '1.5'); submit(); expect(write).not.toHaveBeenCalled();
});
it('shows distinct planned end, buffer overrun and project-end warnings', async () => {
  report.tasks = [task()]; view(); await screen.findByRole('button', { name: 'Status von Montage ändern' });
  expect(screen.getByText(/innerhalb des reservierten Puffers/)).toBeInTheDocument(); expect(screen.getByText(/reicht über das Projektende/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Zur Aufgabe Montage', exact: true }))
    .toHaveAccessibleDescription(/2 Kalendertage Puffer bis 2026-10-17/);
});
it('worker status writes contain only the current version, status and reason, never planning fields', async () => {
  mockAuth.user = { ...mockAuth.user, id: 'actor-user', role: 'USER' }; report = { ...report, viewerId: 'actor-user', scope: 'SELF', canPlan: false, people: [], tasks: [task()] };
  view(); fireEvent.click(await screen.findByRole('button', { name: 'Status von Montage ändern' }));
  expect(screen.queryByRole('button', { name: 'Neue Aufgabe' })).not.toBeInTheDocument(); expect(screen.queryByLabelText('Aufgabentitel')).not.toBeInTheDocument();
  change('Neuer Aufgabenstatus', 'DONE'); change('Änderungsgrund der Aufgabe', 'Geländer montiert'); submit(); await screen.findByText('Aufgabe gespeichert.');
  expect(write).toHaveBeenCalledWith({ projectId: 'p1', kind: 'update', taskId: 't1', data: { version: 1, status: 'DONE', reason: 'Geländer montiert' } });
});
it('manager plan correction preserves an unavailable historical assignee without pretending to reassign them', async () => {
  report.tasks = [task({ assigneeAvailable: false })]; report.people = []; view(); fireEvent.click(await screen.findByRole('button', { name: 'Aufgabe Montage umplanen' }));
  change('Aufgabentitel', 'Montage korrigiert'); change('Änderungsgrund der Aufgabe', 'Planpflege'); submit(); await screen.findByText('Aufgabe gespeichert.');
  expect(write).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ version: 1, title: 'Montage korrigiert' }) }));
  expect('assigneeId' in write.mock.calls[0][0].data).toBe(false);
});
it('keeps an uncertain draft and blocks rapid double submissions and blind retries', async () => {
  let fail!: (reason: Error) => void; write.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
  view(); await createForm(); submit(); submit(); await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  await act(async () => fail(new Error('outcome unknown'))); await screen.findByText(/Speicherung nicht bestätigt/);
  expect(screen.getByLabelText('Aufgabentitel')).toHaveValue('Werkstattfertigung'); submit(); expect(write).toHaveBeenCalledTimes(1);
});
it('recognizes an already committed creation key after an uncertain response instead of creating a duplicate', async () => {
  write.mockRejectedValueOnce(new Error('outcome unknown')); view(); await createForm(); submit(); await screen.findByText(/Speicherung nicht bestätigt/);
  const request = write.mock.calls[0][0]; if (request.kind !== 'create') throw new Error('expected create');
  report = { ...report, tasks: [task({ requestKey: request.data.requestKey })] };
  fireEvent.click(screen.getByRole('button', { name: 'Aufgabenstand laden' })); await screen.findByText(/Dieser Entwurf wurde bereits angelegt/);
  expect(screen.getByRole('button', { name: 'Aufgabe speichern' })).toBeDisabled(); submit(); expect(write).toHaveBeenCalledTimes(1);
});
it('a confirmed save and failed refresh stay distinct from a failed write', async () => {
  view(); await createForm(); get.mockRejectedValue(new Error('503')); submit();
  await screen.findByText(/Aufgabe gespeichert – Aufgabenstand noch nicht aktualisiert/); expect(screen.queryByText(/Speicherung nicht bestätigt/)).not.toBeInTheDocument();
});
it('restores a typed draft after closing/reopening without treating it as a business save', async () => {
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    const first = view(); await createForm(); change('Aufgabenbeschreibung', 'Private Notiz');
    await screen.findByText(/Formular in dieser Sitzung zwischengesichert/); fireEvent.click(screen.getByRole('button', { name: 'Formular schließen' })); first.unmount();
    view(); fireEvent.click(await screen.findByRole('button', { name: 'Neue Aufgabe' })); fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    expect(screen.getByLabelText('Aufgabentitel')).toHaveValue('Werkstattfertigung'); expect(screen.getByLabelText('Aufgabenbeschreibung')).toHaveValue('Private Notiz'); expect(write).not.toHaveBeenCalled();
  } finally { confirmation.mockRestore(); }
});
it.each(['switch', 'unmount'])('does not apply a late task response after %s', async condition => {
  let finish!: (value: { taskId: string; version: number }) => void; write.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const page = view(); await createForm(); submit(); await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  if (condition === 'switch') {
    mockAuth.user = { ...mockAuth.user, id: 'actor-b', organizationId: 'org-b' }; report = { ...report, organizationId: 'org-b', viewerId: 'actor-b', people: [], tasks: [] };
    page.rerender(<CentralProjectTasks projectId="p1" />); fireEvent.click(await screen.findByRole('button', { name: 'Neue Aufgabe' }));
    expect(screen.getByLabelText('Aufgabentitel')).toHaveValue(''); expect(screen.queryByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).not.toBeInTheDocument();
  } else page.unmount();
  await act(async () => finish({ taskId: 'new', version: 1 })); expect(screen.queryByText('Aufgabe gespeichert.')).not.toBeInTheDocument();
});
it('does not overwrite typed changes when a newer server version arrives', async () => {
  report.tasks = [task()]; const page = view(); fireEvent.click(await screen.findByRole('button', { name: 'Aufgabe Montage umplanen' })); change('Aufgabentitel', 'Meine Änderung');
  report = { ...report, tasks: [task({ version: 2, changes: [{ version: 2, reason: 'Andere Änderung', createdAt: '2026-10-14T10:00:00Z' }, ...task().changes] })] };
  await act(async () => { await page.client.invalidateQueries(); });
  expect(await screen.findByRole('alert')).toHaveTextContent('Stand hat sich geändert'); expect(screen.getByLabelText('Aufgabentitel')).toHaveValue('Meine Änderung'); expect(screen.getByRole('button', { name: 'Aufgabe speichern' })).toBeDisabled();
});
it.each(['firm', 'actor', 'project', 'scope'])('does not display another %s task snapshot', async condition => {
  report.tasks = [task()]; if (condition === 'firm') report.organizationId = 'org-b'; if (condition === 'actor') report.viewerId = 'actor-b'; if (condition === 'project') report.projectId = 'p2'; if (condition === 'scope') report.scope = 'SELF';
  view(); expect(await screen.findByRole('alert')).toHaveTextContent('Keine lokalen Ersatzaufgaben'); expect(screen.queryByText('Montage')).not.toBeInTheDocument();
});
it.each(['guest', 'signed-out', 'loading', 'inactive'])('does not read tasks without a ready account: %s', async condition => {
  if (condition === 'guest') mockAuth.user.role = 'GUEST'; if (condition === 'signed-out') mockAuth.isAuthenticated = false; if (condition === 'loading') mockAuth.isLoading = true; if (condition === 'inactive') mockAuth.user.status = 'INACTIVE';
  view(); expect(screen.getByRole('alert')).toHaveTextContent('Aktive Firmenanmeldung'); expect(get).not.toHaveBeenCalled();
});
it('failed reads are not successful empty tasks and archived tasks have no write entry points', async () => {
  get.mockRejectedValueOnce(new Error('503')); view(); await screen.findByRole('alert'); expect(screen.queryByText('Noch keine zentralen Aufgaben vorhanden.')).not.toBeInTheDocument();
  report = { ...report, canPlan: false, people: [], tasks: [task({ canChangeStatus: false })] }; fireEvent.click(screen.getByRole('button', { name: 'Aufgabenstand laden' }));
  expect(await screen.findByText(/Planung und Status sind nur lesbar/)).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Neue Aufgabe' })).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Status von Montage ändern' })).not.toBeInTheDocument();
});
it('timeline represents single days and reserved calendar buffer separately, excluding cancelled tasks', () => {
  render(<TaskTimeline tasks={[task({ startDate: '2026-10-24', endDate: '2026-10-25', bufferUntil: '2026-10-27' }), task({ id: 'cancel', title: 'Storno', status: 'CANCELLED' })]} />);
  const bar = screen.getByRole('img'); expect(bar.firstElementChild).toHaveStyle({ width: '50%' }); expect(bar.lastElementChild).toHaveStyle({ width: '50%' }); expect(screen.queryByText('Storno')).not.toBeInTheDocument();
});

it('describes and outlines only the edited timeline bar without changing the planned span', () => {
  const tasks = [task(), task({ id: 't2', title: 'Abnahme' }),
    task({ id: 'cancel', title: 'Storno', status: 'CANCELLED' })];
  const page = render(<TaskTimeline tasks={tasks} />);
  const montage = screen.getByRole('img', { name: /^Montage:/ });
  const plannedWidth = (montage.firstElementChild as HTMLElement).style.width;
  const bufferWidth = (montage.lastElementChild as HTMLElement).style.width;
  page.rerender(<TaskTimeline tasks={tasks} editors={new Map([['t1', ['Alex', 'Mara']], ['cancel', ['Verborgener Hinweis']]])} />);
  expect(montage).toHaveAccessibleDescription('Alex, Mara bearbeiten die Planung');
  expect(montage).toHaveClass('ring-2');
  expect(montage.firstElementChild).toHaveStyle({ width: plannedWidth });
  expect(montage.lastElementChild).toHaveStyle({ width: bufferWidth });
  expect(screen.getByRole('img', { name: /^Abnahme:/ })).not.toHaveAttribute('aria-describedby');
  expect(screen.queryByText('Verborgener Hinweis')).not.toBeInTheDocument();
  page.rerender(<TaskTimeline tasks={tasks} />);
  expect(montage).not.toHaveAttribute('aria-describedby');
  expect(montage).not.toHaveClass('ring-2');
});

it('moves focus from the selected timeline bar to the matching task card without starting a write', async () => {
  report.tasks = [task(), task({ id: 't2', title: 'Abnahme' })];
  view();
  const jump = await screen.findByRole('button', { name: 'Zur Aufgabe Abnahme', exact: true });
  expect(jump).toHaveAccessibleDescription(/2026-10-14 bis 2026-10-15.*Puffer bis 2026-10-17/);
  fireEvent.click(jump);
  expect(screen.getByRole('heading', { name: 'Abnahme', exact: true })).toHaveFocus();
  expect(screen.getByRole('heading', { name: 'Montage', exact: true })).not.toHaveFocus();
  expect(write).not.toHaveBeenCalled();
});

it('clips plan and buffer separately to the selected dates and keeps the range usable when empty', () => {
  const tasks = [
    task({ startDate: '2026-10-10' }),
    task({ id: 'buffer', title: 'Nur Puffer', startDate: '2026-10-12', endDate: '2026-10-14', bufferUntil: '2026-10-16' }),
    task({ id: 'edge', title: 'Am Rand', startDate: '2026-11-13', endDate: '2026-11-20', bufferUntil: '2026-11-22' }),
    task({ id: 'later', title: 'Später', startDate: '2026-12-10', endDate: '2026-12-15', bufferUntil: '2026-12-17' }),
  ];
  render(<TaskTimeline tasks={tasks} today="2026-10-15" />);
  const select = screen.getByRole('combobox', { name: 'Zeitraum im Zeitstrahl' });
  fireEvent.change(select, { target: { value: '30' } });
  expect(screen.getByLabelText('Startdatum im Zeitstrahl')).toHaveValue('2026-10-15');
  expect(screen.getByText('2026-11-13', { exact: true })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('3 von 4 Aufgaben');
  expect(screen.queryByRole('img', { name: /^Später:/ })).not.toBeInTheDocument();
  const montage = screen.getByRole('img', { name: /^Montage:/ });
  expect(montage.firstElementChild).toHaveStyle({ left: '0%', width: `${1 / 30 * 100}%` });
  expect(montage.lastElementChild).toHaveStyle({ left: `${1 / 30 * 100}%`, width: `${2 / 30 * 100}%` });
  const onlyBuffer = screen.getByRole('img', { name: /^Nur Puffer:/ });
  expect(onlyBuffer.children).toHaveLength(1);
  expect(onlyBuffer.firstElementChild).toHaveClass('border-dashed');
  const lastDay = screen.getByRole('img', { name: /^Am Rand:/ });
  expect(lastDay.children).toHaveLength(1);
  expect(lastDay.firstElementChild).toHaveStyle({ left: `${29 / 30 * 100}%`, width: `${1 / 30 * 100}%` });
  fireEvent.change(select, { target: { value: '90' } });
  expect(screen.getByRole('img', { name: /^Später:/ })).toBeInTheDocument();
  const start = screen.getByLabelText('Startdatum im Zeitstrahl');
  fireEvent.change(start, { target: { value: '' } });
  expect(start).toHaveValue('');
  expect(screen.getByRole('status')).toHaveTextContent('Gültiges Startdatum');
  fireEvent.change(start, { target: { value: '2027-02-01' } });
  expect(screen.getByText(/keine Aufgaben oder Pufferzeiten/)).toBeInTheDocument();
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  fireEvent.change(select, { target: { value: 'all' } });
  expect(screen.getAllByRole('img')).toHaveLength(4);
});

it('adds explicit predecessors, previews buffer conflicts and saves a TODO plan without silently moving its dates', async () => {
  report.tasks = [task()]; view(); await createForm(); change('Vorgänger hinzufügen', 't1');
  expect(screen.getByText(/Frühester Start nach aktuellem Vorgängerplan/)).toHaveTextContent('2026-10-18');
  expect(screen.getByText(/Terminkonflikt: Start/)).toBeInTheDocument(); submit(); await screen.findByText('Aufgabe gespeichert.');
  expect(write).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ predecessorIds: ['t1'], startDate: '2026-10-16', endDate: '2026-10-16' }) }));
});
it('allows removing a predecessor explicitly and disables direct/indirect cycle choices', async () => {
  report.tasks = [task(), task({ id: 't2', title: 'Nacharbeit', predecessorIds: ['t1'] }), task({ id: 't3', title: 'Abnahme', predecessorIds: ['t2'] })];
  view(); fireEvent.click(await screen.findByRole('button', { name: 'Aufgabe Montage umplanen' }));
  expect(screen.getByRole('option', { name: 'Nacharbeit · Offen' })).toBeDisabled(); expect(screen.getByRole('option', { name: 'Abnahme · Offen' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Aufgabe Nacharbeit umplanen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Vorgänger Montage entfernen' })); change('Änderungsgrund der Aufgabe', 'Eigenständige Arbeit'); submit(); await screen.findByText('Aufgabe gespeichert.');
  expect(write).toHaveBeenCalledWith(expect.objectContaining({ taskId: 't2', data: expect.objectContaining({ predecessorIds: [], version: 1 }) }));
});
it('keeps prerequisite selection in the typed close/reopen draft', async () => {
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    report.tasks = [task()]; const first = view(); await createForm(); change('Vorgänger hinzufügen', 't1');
    await screen.findByText(/Formular in dieser Sitzung zwischengesichert/); fireEvent.click(screen.getByRole('button', { name: 'Formular schließen' })); first.unmount();
    view(); fireEvent.click(await screen.findByRole('button', { name: 'Neue Aufgabe' })); fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    expect(screen.getByRole('button', { name: 'Vorgänger Montage entfernen' })).toBeInTheDocument(); expect(write).not.toHaveBeenCalled();
  } finally { confirmation.mockRestore(); }
});
it('blocks a restored dependency draft if a new server graph would close a cycle', async () => {
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    report.tasks = [task(), task({ id: 't2', title: 'Abnahme' })]; const first = view(); fireEvent.click(await screen.findByRole('button', { name: 'Aufgabe Montage umplanen' }));
    change('Vorgänger hinzufügen', 't2'); change('Änderungsgrund der Aufgabe', 'Abnahme zuerst'); await screen.findByText(/Formular in dieser Sitzung zwischengesichert/);
    fireEvent.click(screen.getByRole('button', { name: 'Formular schließen' })); first.unmount();
    report.tasks = [task(), task({ id: 't2', title: 'Abnahme', predecessorIds: ['t1'] })]; view(); fireEvent.click(await screen.findByRole('button', { name: 'Aufgabe Montage umplanen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Kreisverweis'); expect(screen.getByRole('button', { name: 'Aufgabe speichern' })).toBeDisabled(); submit(); expect(write).not.toHaveBeenCalled();
  } finally { confirmation.mockRestore(); }
});
it('worker sees a blocked personal prerequisite summary, not other task names or a status action', async () => {
  mockAuth.user = { ...mockAuth.user, id: 'actor-user', role: 'USER' };
  const own = task({ predecessorIds: null, canChangeStatus: false, dependencyState: { count: 2, openCount: 1, cancelledCount: 1, blocked: true, earliestStartDate: '2026-10-18', outsideCalendar: false, scheduleConflict: true } });
  report = { ...report, viewerId: 'actor-user', scope: 'SELF', canPlan: false, people: [], tasks: [own] }; view();
  await screen.findByText(/2 Voraussetzung/); expect(screen.queryByRole('button', { name: 'Status von Montage ändern' })).not.toBeInTheDocument(); expect(screen.queryByText(/^Vorgänger:/)).not.toBeInTheDocument(); expect(screen.queryByLabelText('Vorgänger hinzufügen')).not.toBeInTheDocument();
});
it('manager cannot mark blocked work complete, but can cancel with reason', async () => {
  const base = task({ id: 'base', title: 'Beschichtung' });
  report.tasks = [base, task({ predecessorIds: ['base'], dependencyState: taskDependencyPreview([base], ['base'], '2026-10-14') })];
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    view(); fireEvent.click(await screen.findByRole('button', { name: 'Status von Montage ändern' })); expect(screen.getByRole('option', { name: 'Erledigt' })).toBeDisabled();
    change('Neuer Aufgabenstatus', 'DONE'); change('Änderungsgrund der Aufgabe', 'Not ready'); submit(); expect(write).not.toHaveBeenCalled();
    change('Neuer Aufgabenstatus', 'CANCELLED'); submit(); await screen.findByText('Aufgabe gespeichert.');
    expect(write).toHaveBeenCalledWith(expect.objectContaining({ data: { version: 1, status: 'CANCELLED', reason: 'Not ready' } }));
  } finally { confirmation.mockRestore(); }
});
it('retains a concurrent prerequisite conflict and the form for explicit reload instead of retrying the write', async () => {
  report.tasks = [task()]; write.mockRejectedValueOnce(new Error('project_task_predecessors_unfinished')); view();
  await createForm(); change('Vorgänger hinzufügen', 't1'); submit(); await screen.findByText(/Speicherung nicht bestätigt/);
  expect(screen.getByRole('button', { name: 'Vorgänger Montage entfernen' })).toBeDisabled(); expect(screen.getByLabelText('Aufgabentitel')).toHaveValue('Werkstattfertigung'); submit(); expect(write).toHaveBeenCalledTimes(1);
});

it('uses explicit workdays and a captured calendar version, previews weekends and saves no hidden date shifts', async () => {
  report.calendar = { version: 1, workingWeekdays: [1, 2, 3, 4, 5], exceptions: [], changes: [] };
  view(); await createForm(); change('Planungstage der Aufgabe', 'WORKING_DAYS'); change('Starttermin der Aufgabe', '2026-10-23'); change('Endtermin der Aufgabe', '2026-10-23'); change('Puffertage der Aufgabe', '2');
  expect(screen.getByText('Pufferende · Arbeitstage: 2026-10-27.')).toBeInTheDocument(); submit(); await screen.findByText('Aufgabe gespeichert.');
  expect(write).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ calendarMode: 'WORKING_DAYS', calendarVersion: 1, endDate: '2026-10-23', bufferDays: 2 }) }));
});
it('requires a configured calendar and blocks a stale workday draft without replacing its inputs', async () => {
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    const page = view(); await createForm(); expect(screen.getByRole('option', { name: 'Arbeitstage · gespeicherter Projektkalender' })).toBeDisabled();
    report = { ...report, calendar: { version: 1, workingWeekdays: [1, 2, 3, 4, 5], exceptions: [], changes: [] } };
    await act(async () => { await page.client.invalidateQueries(); }); fireEvent.click(screen.getByRole('button', { name: 'Formular schließen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Neue Aufgabe' })); change('Aufgabentitel', 'Arbeitstagplanung'); change('Planungstage der Aufgabe', 'WORKING_DAYS');
    report = { ...report, calendar: { ...report.calendar!, version: 2 } }; await act(async () => { await page.client.invalidateQueries(); });
    expect(await screen.findByRole('alert')).toHaveTextContent('Arbeitskalender fehlt oder wurde geändert'); expect(screen.getByLabelText('Aufgabentitel')).toHaveValue('Arbeitstagplanung'); submit(); expect(write).not.toHaveBeenCalled();
  } finally { confirmation.mockRestore(); }
});
it('timeline uses the actual calendar span of a workday buffer, not the entered count as its visual width', () => {
  render(<TaskTimeline tasks={[task({ calendarMode: 'WORKING_DAYS', startDate: '2026-10-23', endDate: '2026-10-23', bufferUntil: '2026-10-27' })]} />);
  const bar = screen.getByRole('img', { name: /2 Arbeitstage Puffer/ }); expect(bar.firstElementChild).toHaveStyle({ width: '20%' }); expect(bar.lastElementChild).toHaveStyle({ width: '80%' });
});

const calendarForm = async () => { fireEvent.click(await screen.findByRole('button', { name: 'Arbeitskalender einrichten' })); change('Änderungsgrund des Arbeitskalenders', 'Betriebskalender festgelegt'); };
const submitCalendar = () => fireEvent.submit(screen.getByRole('button', { name: 'Arbeitskalender speichern' }).closest('form')!);
it('creates an explicit work calendar and dated closure through real scoped hooks, without changing task dates', async () => {
  view(); await calendarForm(); change('Kalenderausnahme Datum', '2026-10-26'); change('Kalenderausnahme Bezeichnung', 'Betriebsfrei');
  expect(screen.getByRole('button', { name: 'Arbeitskalender speichern' })).toBeDisabled(); fireEvent.click(screen.getByRole('button', { name: 'Datumsausnahme hinzufügen' }));
  submitCalendar(); await screen.findByText('Arbeitskalender gespeichert.');
  expect(writeCalendar).toHaveBeenCalledWith({ projectId: 'p1', data: { version: 0, reason: 'Betriebskalender festgelegt', workingWeekdays: [1, 2, 3, 4, 5], exceptions: [{ date: '2026-10-26', working: false, label: 'Betriebsfrei' }] } });
  expect(write).not.toHaveBeenCalled();
});
it('requires a weekly workday, rejects duplicate exceptions and prevents simultaneous task editing', async () => {
  view(); await calendarForm(); expect(screen.getByRole('button', { name: 'Neue Aufgabe' })).toBeDisabled();
  for (const name of ['Mo', 'Di', 'Mi', 'Do', 'Fr']) fireEvent.click(screen.getByLabelText(`Arbeitstag ${name}`));
  submitCalendar(); expect(writeCalendar).not.toHaveBeenCalled(); fireEvent.click(screen.getByLabelText('Arbeitstag Sa'));
  change('Kalenderausnahme Datum', '2026-10-24'); change('Kalenderausnahme Bezeichnung', 'Samstagsarbeit'); change('Kalenderausnahme Art', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Datumsausnahme hinzufügen' })); change('Kalenderausnahme Datum', '2026-10-24'); change('Kalenderausnahme Bezeichnung', 'Doppelt');
  expect(screen.getByRole('button', { name: 'Datumsausnahme hinzufügen' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Arbeitskalender speichern' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Ausnahmeeingabe leeren' })); submitCalendar(); await screen.findByText('Arbeitskalender gespeichert.');
  expect(writeCalendar).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ workingWeekdays: [6], exceptions: [{ date: '2026-10-24', label: 'Samstagsarbeit', working: true }] }) }));
});
it('asks before calendar close and restores typed weekly/exception fields after unmount', async () => {
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    const first = view(); await calendarForm(); change('Kalenderausnahme Datum', '2026-10-26'); change('Kalenderausnahme Bezeichnung', 'Halbfertige Eingabe');
    await screen.findByText(/Formular in dieser Sitzung zwischengesichert/); fireEvent.click(screen.getByRole('button', { name: 'Kalenderformular schließen' })); expect(screen.getByLabelText('Kalenderausnahme Bezeichnung')).toHaveValue('Halbfertige Eingabe');
    confirmation.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Kalenderformular schließen' })); first.unmount();
    view(); fireEvent.click(await screen.findByRole('button', { name: 'Arbeitskalender einrichten' })); fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    expect(screen.getByLabelText('Kalenderausnahme Bezeichnung')).toHaveValue('Halbfertige Eingabe'); expect(screen.getByLabelText('Kalenderausnahme Datum')).toHaveValue('2026-10-26'); expect(writeCalendar).not.toHaveBeenCalled();
  } finally { confirmation.mockRestore(); }
});
it('keeps an uncertain calendar write, prevents double submits and detects the committed version on explicit reload', async () => {
  let fail!: (value: Error) => void; writeCalendar.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
  view(); await calendarForm(); submitCalendar(); submitCalendar(); await waitFor(() => expect(writeCalendar).toHaveBeenCalledTimes(1));
  await act(async () => fail(new Error('unknown'))); await screen.findByText(/Kalenderspeicherung nicht bestätigt/);
  expect(screen.getByLabelText('Änderungsgrund des Arbeitskalenders')).toHaveValue('Betriebskalender festgelegt'); submitCalendar(); expect(writeCalendar).toHaveBeenCalledTimes(1);
  report = { ...report, calendar: { version: 1, workingWeekdays: [1, 2, 3, 4, 5], exceptions: [], changes: [] } };
  fireEvent.click(screen.getByRole('button', { name: 'Kalenderstand neu laden' })); await screen.findByText(/Kalenderstand hat sich geändert/);
  expect(screen.getByRole('button', { name: 'Arbeitskalender speichern' })).toBeDisabled(); expect(writeCalendar).toHaveBeenCalledTimes(1);
});
it('distinguishes confirmed calendar save with a failed refresh from an uncertain write', async () => {
  view(); await calendarForm(); get.mockRejectedValue(new Error('503')); submitCalendar(); await screen.findByText(/Kalender gespeichert – Aufgabenstand noch nicht aktualisiert/);
  expect(screen.queryByText(/Kalenderspeicherung nicht bestätigt/)).not.toBeInTheDocument(); expect(writeCalendar).toHaveBeenCalledTimes(1);
});
it('keeps calendar inputs and a correctly labelled last snapshot visible after a failed read refresh', async () => {
  const page = view(); await calendarForm(); change('Kalenderausnahme Bezeichnung', 'Noch nicht gespeichert'); get.mockRejectedValue(new Error('503'));
  await act(async () => { await page.client.invalidateQueries(); });
  expect(await screen.findByRole('alert')).toHaveTextContent('zuletzt geladene Stand'); expect(screen.getByLabelText('Kalenderausnahme Bezeichnung')).toHaveValue('Noch nicht gespeichert');
  expect(screen.getByRole('button', { name: 'Arbeitskalender speichern' })).toBeDisabled(); submitCalendar(); expect(writeCalendar).not.toHaveBeenCalled();
});
it.each(['switch', 'unmount'])('does not apply late calendar responses after %s', async condition => {
  let finish!: (value: { projectId: string; version: number }) => void; writeCalendar.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const page = view(); await calendarForm(); submitCalendar(); await waitFor(() => expect(writeCalendar).toHaveBeenCalledTimes(1));
  if (condition === 'switch') {
    mockAuth.user = { ...mockAuth.user, id: 'actor-b', organizationId: 'org-b' }; report = { ...report, organizationId: 'org-b', viewerId: 'actor-b' }; page.rerender(<CentralProjectTasks projectId="p1" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Arbeitskalender einrichten' })); expect(screen.getByLabelText('Änderungsgrund des Arbeitskalenders')).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).not.toBeInTheDocument();
  } else page.unmount();
  await act(async () => finish({ projectId: 'p1', version: 1 })); expect(screen.queryByText('Arbeitskalender gespeichert.')).not.toBeInTheDocument();
});
it('calendar edits become stale without replacing typed data and task/calendar forms cannot overlap', async () => {
  const page = view(); await calendarForm(); report = { ...report, calendar: { version: 1, workingWeekdays: [6], exceptions: [], changes: [] } };
  await act(async () => { await page.client.invalidateQueries(); }); expect(await screen.findByRole('alert')).toHaveTextContent('Kalenderstand hat sich geändert');
  expect(screen.getByLabelText('Arbeitstag Mo')).toBeChecked(); expect(screen.getByRole('button', { name: 'Arbeitskalender speichern' })).toBeDisabled(); submitCalendar(); expect(writeCalendar).not.toHaveBeenCalled();
});
it.each(['USER', 'archived'])('never offers calendar writes to a read-only %s context', async condition => {
  report.calendar = { version: 1, workingWeekdays: [1], exceptions: [{ date: '2026-10-26', working: false, label: 'Betriebsfrei' }], changes: [] };
  if (condition === 'USER') { mockAuth.user.role = 'USER'; report = { ...report, scope: 'SELF', canPlan: false, people: [] }; } else report.canPlan = false;
  view(); await screen.findByText(/Stand 1 · Arbeitstage: Mo/); expect(screen.queryByRole('button', { name: 'Arbeitskalender anpassen' })).not.toBeInTheDocument(); expect(writeCalendar).not.toHaveBeenCalled();
});
it('stores optional plan hours as exact minutes, not actual labor, and rejects fractional minutes', async () => {
  view(); await createForm(); change('Planstunden der Aufgabe', '2,5'); submit(); await screen.findByText('Aufgabe gespeichert.');
  expect(write).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ plannedMinutes: 150 }) }));
  fireEvent.click(screen.getByRole('button', { name: 'Neue Aufgabe' })); change('Aufgabentitel', 'Next'); change('Planstunden der Aufgabe', '0,01');
  expect(await screen.findByRole('alert')).toHaveTextContent('Bruchteile einer Minute'); submit(); expect(write).toHaveBeenCalledTimes(1);
});
it('restores typed plan hours and keeps absent effort distinct from an explicit zero', async () => {
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    const first = view(); await createForm(); change('Planstunden der Aufgabe', '2:45'); await screen.findByText(/Formular in dieser Sitzung zwischengesichert/);
    fireEvent.click(screen.getByRole('button', { name: 'Formular schließen' })); first.unmount(); view(); fireEvent.click(await screen.findByRole('button', { name: 'Neue Aufgabe' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); expect(screen.getByLabelText('Planstunden der Aufgabe')).toHaveValue('2:45');
    change('Planstunden der Aufgabe', '0:00'); submit(); await screen.findByText('Aufgabe gespeichert.'); expect(write).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ plannedMinutes: 0 }) }));
  } finally { confirmation.mockRestore(); }
});
it('blocks parallel task/calendar edits while the capacity form owns editing and dirty state', async () => {
  report.tasks = [task()]; view(); await screen.findByRole('button', { name: 'Neue Aufgabe' }); fireEvent.click(screen.getByRole('button', { name: 'Test Kapazitätsformular öffnen' }));
  expect(screen.getByRole('button', { name: 'Neue Aufgabe' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Arbeitskalender einrichten' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Aufgabe Montage umplanen' })).toBeDisabled();
});
