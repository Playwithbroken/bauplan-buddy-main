import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CentralProjectCapacity from './CentralProjectCapacity';
import { getProjectCapacity, writeUserCapacity, type CapacityReport } from '@/services/api/projectCapacity.api';
let mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), put: jest.fn() } }));
jest.mock('@/services/api/projectCapacity.api', () => ({ ...jest.requireActual('@/services/api/projectCapacity.api'), getProjectCapacity: jest.fn(), writeUserCapacity: jest.fn() }));
const get = jest.mocked(getProjectCapacity), write = jest.mocked(writeUserCapacity), dirty = jest.fn(), editing = jest.fn();
let report: CapacityReport;
const view = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: 0 }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const element = <CentralProjectCapacity projectId="p1" disabled={false} onDirtyChange={dirty} onEditingChange={editing} />;
  return { ...render(element, { wrapper }), client, element };
};
beforeEach(() => {
  jest.resetAllMocks(); sessionStorage.clear(); mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
  report = { schemaVersion: 1, source: 'central_project_capacity', organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-a', scope: 'PROJECT', canManage: true, start: '2026-10-19', end: '2026-11-01', days: 14,
    allocationBasis: 'EVEN_ELIGIBLE_DAYS_IN_TASK_SPAN', loadScope: 'ALL_OPEN_NON_ARCHIVED_COMPANY_PROJECTS', unassignedTasks: 1,
    members: [{ userId: 'u1', name: 'Monteur A', memberActive: true, accountActive: true, canManage: true, profile: null, missingPlans: 1, unallocatedTasks: 0, unallocatedMinutes: 0, complete: false,
      plannedMinutes: 840, projectMinutes: 600, availableMinutes: null, overloadMinutes: null, daily: [] }] };
  get.mockImplementation(async () => report); write.mockResolvedValue({ userId: 'u1', version: 1 });
});
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const form = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Kapazität für Monteur A bearbeiten' }));
  for (const day of ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']) change(`Verfügbare Stunden ${day}`, ['Sa', 'So'].includes(day) ? '0:00' : '8:00');
  change('Änderungsgrund der Kapazität', 'Zeitbudget festgelegt');
};
const submit = () => fireEvent.submit(screen.getByRole('button', { name: 'Kapazität speichern' }).closest('form')!);
it('shows known cross-project load and missing capacity honestly, not an assumed 40-hour week', async () => {
  view(); await screen.findByText('Monteur A'); expect(screen.getByText('14:00 h')).toBeInTheDocument(); expect(screen.getByText('10:00 h')).toBeInTheDocument();
  expect(screen.getAllByText('Nicht erfasst')).toHaveLength(2); expect(screen.getByText(/offene Projektaufgabe/)).toBeInTheDocument(); expect(screen.getByText(/Unvollständige Planung/)).toBeInTheDocument();
});
it('requires seven explicit daily values and writes company-wide minutes plus dated exceptions through real hooks', async () => {
  view(); fireEvent.click(await screen.findByRole('button', { name: 'Kapazität für Monteur A bearbeiten' })); expect(screen.getByLabelText('Verfügbare Stunden Mo')).toHaveValue('');
  change('Änderungsgrund der Kapazität', 'Budget'); submit(); expect(write).not.toHaveBeenCalled();
  for (const day of ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']) change(`Verfügbare Stunden ${day}`, ['Sa', 'So'].includes(day) ? '0' : '7,5');
  change('Kapazitätsausnahme Datum', '2026-10-20'); change('Kapazitätsausnahme Stunden', '0:00'); expect(screen.getByRole('button', { name: 'Kapazität speichern' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Kapazitätsausnahme hinzufügen' })); submit(); await screen.findByText('Kapazität gespeichert.');
  expect(write).toHaveBeenCalledWith({ projectId: 'p1', userId: 'u1', data: { version: 0, reason: 'Budget', weeklyMinutes: [450, 450, 450, 450, 450, 0, 0], exceptions: [{ date: '2026-10-20', minutes: 0 }] } });
});
it('rejects more than 24 available hours per day, duplicate exceptions and fractional minutes', async () => {
  view(); await form(); change('Verfügbare Stunden Mo', '25'); submit(); expect(write).not.toHaveBeenCalled(); change('Verfügbare Stunden Mo', '8');
  change('Kapazitätsausnahme Datum', '2026-10-20'); change('Kapazitätsausnahme Stunden', '0,01'); expect(screen.getByRole('button', { name: 'Kapazitätsausnahme hinzufügen' })).toBeDisabled();
  change('Kapazitätsausnahme Stunden', '0'); fireEvent.click(screen.getByRole('button', { name: 'Kapazitätsausnahme hinzufügen' })); change('Kapazitätsausnahme Datum', '2026-10-20'); change('Kapazitätsausnahme Stunden', '1');
  expect(screen.getByRole('button', { name: 'Kapazitätsausnahme hinzufügen' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Kapazität speichern' })).toBeDisabled();
});
it('restores typed capacity after a guarded close/unmount without a business save', async () => {
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    const first = view(); await form(); await screen.findByText(/Formular in dieser Sitzung zwischengesichert/); fireEvent.click(screen.getByRole('button', { name: 'Kapazitätsformular schließen' })); expect(screen.getByLabelText('Verfügbare Stunden Mo')).toHaveValue('8:00');
    confirmation.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Kapazitätsformular schließen' })); first.unmount(); view(); fireEvent.click(await screen.findByRole('button', { name: 'Kapazität für Monteur A bearbeiten' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); expect(screen.getByLabelText('Verfügbare Stunden Mo')).toHaveValue('8:00'); expect(write).not.toHaveBeenCalled(); expect(dirty).toHaveBeenCalledWith(true);
  } finally { confirmation.mockRestore(); }
});
it('blocks duplicate/uncertain writes and recognizes the stored profile version on explicit reload', async () => {
  let fail!: (error: Error) => void; write.mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; })); view(); await form(); submit(); submit(); await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  await act(async () => fail(new Error('unknown'))); await screen.findByText(/Kapazitätsspeicherung nicht bestätigt/); submit(); expect(write).toHaveBeenCalledTimes(1);
  report = { ...report, members: [{ ...report.members[0], profile: { version: 1, weeklyMinutes: [480, 480, 480, 480, 480, 0, 0], exceptions: [], changes: [] } }] };
  fireEvent.click(screen.getByRole('button', { name: 'Kapazitätsstand laden' })); await screen.findByText(/Kapazitätsprofil wurde geändert/); expect(screen.getByRole('button', { name: 'Kapazität speichern' })).toBeDisabled();
});
it('keeps a confirmed-save/failed-refresh notice and inputs after read failure', async () => {
  view(); await form(); get.mockRejectedValue(new Error('503')); submit(); await screen.findByText(/Kapazität gespeichert – Übersicht noch nicht aktualisiert/); expect(screen.queryByText(/Kapazitätsspeicherung nicht bestätigt/)).not.toBeInTheDocument();
});
it('does not replace typed inputs with newer server profiles and does not write a stale version', async () => {
  const page = view(); await form(); report = { ...report, members: [{ ...report.members[0], profile: { version: 1, weeklyMinutes: [0, 0, 0, 0, 0, 0, 0], exceptions: [], changes: [] } }] };
  await act(async () => { await page.client.invalidateQueries(); }); expect(await screen.findByRole('alert')).toHaveTextContent('Kapazitätsprofil wurde geändert'); expect(screen.getByLabelText('Verfügbare Stunden Mo')).toHaveValue('8:00'); submit(); expect(write).not.toHaveBeenCalled();
});
it.each(['switch', 'unmount'])('ignores late capacity writes after %s', async condition => {
  let finish!: (value: { userId: string; version: number }) => void; write.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); const page = view(); await form(); submit(); await waitFor(() => expect(write).toHaveBeenCalledTimes(1));
  if (condition === 'switch') { mockAuth.user = { ...mockAuth.user, id: 'actor-b', organizationId: 'org-b' }; report = { ...report, organizationId: 'org-b', viewerId: 'actor-b' }; page.rerender(<CentralProjectCapacity projectId="p1" disabled={false} onDirtyChange={dirty} onEditingChange={editing} />); await screen.findByText('Monteur A'); } else page.unmount();
  await act(async () => finish({ userId: 'u1', version: 1 })); expect(screen.queryByText('Kapazität gespeichert.')).not.toBeInTheDocument();
});
it.each(['firm', 'actor', 'project', 'scope'])('does not display another %s capacity response', async condition => {
  if (condition === 'firm') report.organizationId = 'org-b'; if (condition === 'actor') report.viewerId = 'actor-b'; if (condition === 'project') report.projectId = 'p2'; if (condition === 'scope') report.scope = 'SELF';
  view(); await screen.findByRole('alert'); expect(screen.queryByText('Monteur A')).not.toBeInTheDocument();
});
it.each(['GUEST', 'inactive', 'signed-out'])('does not read capacity without a ready account: %s', async condition => {
  if (condition === 'GUEST') mockAuth.user.role = 'GUEST'; if (condition === 'inactive') mockAuth.user.status = 'INACTIVE'; if (condition === 'signed-out') mockAuth.isAuthenticated = false;
  view(); expect(screen.getByRole('alert')).toHaveTextContent('Aktive Firmenanmeldung'); expect(get).not.toHaveBeenCalled();
});
it('personal view is read-only', async () => {
  mockAuth.user.role = 'USER'; report = { ...report, scope: 'SELF', canManage: false, unassignedTasks: null, members: [{ ...report.members[0], canManage: false }] }; view(); await screen.findByText('Monteur A'); expect(screen.queryByRole('button', { name: /bearbeiten/ })).not.toBeInTheDocument();
});
it('failed first reads are not empty successful capacity reports', async () => {
  get.mockRejectedValue(new Error('503')); view(); expect(await screen.findByRole('alert')).toHaveTextContent('Keine angenommenen 40-Stunden'); expect(screen.queryByText('Monteur A')).not.toBeInTheDocument();
});
it('retains editable draft data after a failed refresh, but blocks further writes', async () => {
  const page = view(); await form(); get.mockRejectedValue(new Error('503')); await act(async () => { await page.client.invalidateQueries(); });
  expect(await screen.findByRole('alert')).toHaveTextContent('Zuletzt geladener'); expect(screen.getByLabelText('Verfügbare Stunden Mo')).toHaveValue('8:00'); expect(screen.getByRole('button', { name: 'Kapazität speichern' })).toBeDisabled();
});
