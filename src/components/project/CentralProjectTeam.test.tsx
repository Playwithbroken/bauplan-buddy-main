import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CentralProjectTeam from './CentralProjectTeam';
import { projectsApi, type ProjectTeamReport } from '@/services/api/projects.api';

let mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('@/services/api/projectTasks.api', () => ({ getProjectTasks: jest.fn(), writeProjectTask: jest.fn() }));
jest.mock('@/services/api/projectCapacity.api', () => ({ getProjectCapacity: jest.fn(), writeUserCapacity: jest.fn() }));
jest.mock('@/services/api/projects.api', () => ({ projectsApi: { getTeam: jest.fn(), setTeamMember: jest.fn() } }));
const api = jest.mocked(projectsApi);
const member = (overrides: Partial<ProjectTeamReport['members'][number]> = {}): ProjectTeamReport['members'][number] => ({
  userId: 'u1', name: 'Monteur A', version: 1, isActive: true, joinedAt: '2026-10-14T09:00:00Z', removedAt: null,
  changes: [{ version: 1, active: true, createdAt: '2026-10-14T09:00:00Z' }], ...overrides,
});
let report: ProjectTeamReport;
const view = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: 0 }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...render(<CentralProjectTeam projectId="p1" />, { wrapper }), client };
};
beforeEach(() => {
  jest.resetAllMocks();
  mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
  report = { schemaVersion: 1, source: 'central_project_team', organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-a', scope: 'PROJECT', canManage: true,
    members: [], people: [{ id: 'u1', name: 'Monteur A' }] };
  api.getTeam.mockImplementation(async () => report);
  api.setTeamMember.mockResolvedValue({ userId: 'u1', active: true, version: 1 });
});
const select = async () => { await screen.findByLabelText('Mitarbeiter für Projektteam'); fireEvent.change(screen.getByLabelText('Mitarbeiter für Projektteam'), { target: { value: 'u1' } }); };
const submit = () => fireEvent.submit(screen.getByLabelText('Mitarbeiter für Projektteam').closest('form')!);

it('loads the real account-scoped query and does not invent team members', async () => {
  view(); expect(screen.getByRole('status')).toHaveTextContent('wird geladen');
  expect(await screen.findByText('Noch keine zentralen Teamzuordnungen vorhanden.')).toBeInTheDocument();
  expect(api.getTeam).toHaveBeenCalledWith('p1'); expect(screen.queryByText('0 Mitarbeiter')).not.toBeInTheDocument();
});
it('adds through the real mutation and automatically reloads the current team before further edits', async () => {
  view(); await select(); submit();
  await screen.findByText(/Teamzuordnung gespeichert/);
  expect(api.setTeamMember).toHaveBeenCalledWith({ projectId: 'p1', userId: 'u1', version: null, active: true });
  expect(api.getTeam.mock.calls.length).toBeGreaterThan(1);
  expect(screen.getByRole('button', { name: 'Zuordnung speichern' })).toBeDisabled();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Teamstand laden' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Teamstand laden' })); await screen.findByText('Teamstand aktualisiert.');
});
it('removes with confirmation and the last stored version, not a local-only team edit', async () => {
  report.members = [member()]; const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true);
  api.setTeamMember.mockResolvedValue({ userId: 'u1', version: 2, active: false });
  try {
    view(); fireEvent.click(await screen.findByRole('button', { name: 'Zuordnung von Monteur A entfernen' }));
    await screen.findByText(/Teamzuordnung gespeichert/);
    expect(api.setTeamMember).toHaveBeenCalledWith({ projectId: 'p1', userId: 'u1', version: 1, active: false });
    expect(confirmation).toHaveBeenCalled();
  } finally { confirmation.mockRestore(); }
});
it('reactivates a removed membership using its actual version and shows preserved changes', async () => {
  report.members = [member({ version: 2, removedAt: '2026-10-14T10:00:00Z', changes: [{ version: 2, active: false, createdAt: '2026-10-14T10:00:00Z' }, { version: 1, active: true, createdAt: '2026-10-14T09:00:00Z' }] })];
  view(); await select(); expect(screen.getByText('Zuordnung entfernt')).toBeInTheDocument(); submit(); await screen.findByText(/Teamzuordnung gespeichert/);
  expect(api.setTeamMember).toHaveBeenCalledWith({ projectId: 'p1', userId: 'u1', version: 2, active: true });
});
it('SELF is personal, read-only and not a company people list', async () => {
  mockAuth.user.role = 'USER'; report = { ...report, scope: 'SELF', canManage: false, members: [member()], people: [] };
  view(); expect(await screen.findByText('Meine Projektzuordnung')).toBeInTheDocument();
  expect(screen.queryByLabelText('Mitarbeiter für Projektteam')).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Entfernen' })).not.toBeInTheDocument();
  expect(screen.getByText(/nur Ihre eigene Zuordnung/)).toBeInTheDocument(); expect(api.setTeamMember).not.toHaveBeenCalled();
});
it.each(['guest', 'loading', 'signed-out', 'inactive'])('does not fetch or display team snapshots without a ready account: %s', async condition => {
  if (condition === 'guest') mockAuth.user.role = 'GUEST'; if (condition === 'loading') mockAuth.isLoading = true;
  if (condition === 'signed-out') mockAuth.isAuthenticated = false; if (condition === 'inactive') mockAuth.user.status = 'SUSPENDED';
  view(); expect(screen.getByRole('alert')).toHaveTextContent('Aktive Firmenanmeldung'); expect(api.getTeam).not.toHaveBeenCalled();
});
it('archived/cancelled project memberships remain readable without mutation actions', async () => {
  report = { ...report, canManage: false, members: [member()], people: [] }; view();
  expect(await screen.findByText(/archiviert oder storniert/)).toBeInTheDocument(); expect(screen.queryByLabelText('Mitarbeiter für Projektteam')).not.toBeInTheDocument();
});
it.each(['firm', 'actor', 'project', 'scope'])('rejects a cached or returned snapshot for a different %s', async condition => {
  if (condition === 'firm') report.organizationId = 'org-b'; if (condition === 'actor') report.viewerId = 'actor-b';
  if (condition === 'project') report.projectId = 'p2'; if (condition === 'scope') report.scope = 'SELF';
  view(); expect(await screen.findByRole('alert')).toHaveTextContent('Keine lokalen Ersatzdaten'); expect(screen.queryByLabelText('Mitarbeiter für Projektteam')).not.toBeInTheDocument();
});
it('an uncertain write keeps the selection, never retries automatically and locks edits until reload', async () => {
  api.setTeamMember.mockRejectedValue(new Error('409 or outcome unknown')); view(); await select(); submit();
  expect(await screen.findByText(/Speicherung nicht bestätigt/)).toBeInTheDocument();
  expect(screen.getByLabelText('Mitarbeiter für Projektteam')).toHaveValue('u1'); expect(api.setTeamMember).toHaveBeenCalledTimes(1);
  submit(); expect(api.setTeamMember).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Teamstand laden' })); await screen.findByText('Teamstand aktualisiert.');
  expect(screen.getByRole('button', { name: 'Zuordnung speichern' })).toBeEnabled();
});
it('a confirmed save followed by failed refresh is not reported as a failed write', async () => {
  view(); await select(); api.getTeam.mockRejectedValue(new Error('503')); submit();
  expect(await screen.findByText(/Teamzuordnung gespeichert/)).toBeInTheDocument(); await screen.findByRole('alert');
  expect(screen.queryByText(/Speicherung nicht bestätigt/)).not.toBeInTheDocument(); expect(api.setTeamMember).toHaveBeenCalledTimes(1);
});
it('rapid duplicate submits produce one request', async () => {
  let finish!: (value: { userId: string; version: number; active: boolean }) => void;
  api.setTeamMember.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); view(); await select(); submit(); submit();
  await waitFor(() => expect(api.setTeamMember).toHaveBeenCalledTimes(1));
  await act(async () => finish({ userId: 'u1', version: 1, active: true })); await screen.findByText(/Teamzuordnung gespeichert/);
});
it.each(['switch', 'unmount'])('does not apply an old write response after %s', async condition => {
  let finish!: (value: { userId: string; version: number; active: boolean }) => void;
  api.setTeamMember.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); const page = view(); await select(); submit();
  await waitFor(() => expect(api.setTeamMember).toHaveBeenCalledTimes(1));
  if (condition === 'switch') {
    mockAuth.user = { ...mockAuth.user, organizationId: 'org-b', id: 'actor-b' }; report = { ...report, organizationId: 'org-b', viewerId: 'actor-b', people: [{ id: 'other', name: 'Firma B' }] };
    page.rerender(<CentralProjectTeam projectId="p1" />); await screen.findByRole('option', { name: 'Firma B' });
  } else page.unmount();
  await act(async () => finish({ userId: 'u1', version: 1, active: true }));
  expect(screen.queryByText(/Teamzuordnung gespeichert/)).not.toBeInTheDocument();
});
it('failed reads are not successful empty teams and can be explicitly retried', async () => {
  api.getTeam.mockRejectedValue(new Error('503')); view(); await screen.findByRole('alert');
  expect(screen.queryByText('Noch keine zentralen Teamzuordnungen vorhanden.')).not.toBeInTheDocument();
  api.getTeam.mockResolvedValue(report); fireEvent.click(screen.getByRole('button', { name: 'Teamstand laden' }));
  expect(await screen.findByText('Noch keine zentralen Teamzuordnungen vorhanden.')).toBeInTheDocument();
});
