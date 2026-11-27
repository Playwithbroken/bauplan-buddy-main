import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CentralProjectHours from './CentralProjectHours';
import { getProjectHours, type ProjectHoursReport } from '@/services/api/projectHours.api';
import { projectKeys } from '@/hooks/api/useProjects';
let mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('./CentralTaskHours', () => ({ __esModule: true, default: () => <p>Test aufgabenbezogene Nachweise</p> }));
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), put: jest.fn() } }));
jest.mock('@/services/api/projectHours.api', () => ({ ...jest.requireActual('@/services/api/projectHours.api'), getProjectHours: jest.fn() }));
const get = jest.mocked(getProjectHours);
let report: ProjectHoursReport;
const view = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: 0 } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...render(<CentralProjectHours projectId="p1" />, { wrapper }), client };
};
beforeEach(() => {
  jest.resetAllMocks(); mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
  report = { schemaVersion: 1, source: 'central_project_hours', organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-a', scope: 'PROJECT', generatedAt: '2026-10-15T10:00:00Z', asOfDate: '2026-10-15',
    planBasis: 'CURRENT_NON_CANCELLED_TASK_ESTIMATES', actualBasis: 'APPROVED_PROJECT_LABOR_ENTRIES', attribution: 'PROJECT_ONLY_NO_TASK_MATCH',
    plan: { taskCount: 2, estimatedTasks: 2, missingTasks: 0, cancelledTasks: 0, knownMinutes: 300, budgetMinutes: 300 },
    actual: { approved: { entries: 1, minutes: 60 }, pending: { entries: 1, minutes: 30 }, cancelled: { entries: 1, minutes: 90 } },
    comparison: { deltaMinutes: -240, remainingMinutes: 240, consumedBasisPoints: 2000 }, months: [{ month: '2026-10', approvedMinutes: 60, pendingMinutes: 30, approvedEntries: 1, pendingEntries: 1 }] };
  get.mockImplementation(async () => report);
});
const metric = (label: string) => screen.getByText(label).closest('div')!;
it('shows whole-project budget, approved and pending separately without calling remaining budget remaining work', async () => {
  view(); await screen.findByText('Vollständiges Aufgabenbudget');
  expect(within(metric('Vollständiges Aufgabenbudget')).getByText('5:00 h')).toBeInTheDocument();
  expect(within(metric('Freigegebene Ist-Zeit')).getByText('1:00 h')).toBeInTheDocument();
  expect(within(metric('Offene Zeit · separat')).getByText('0:30 h')).toBeInTheDocument();
  expect(screen.getByText(/Freigegebener Budgetverbrauch: 20 %/)).toBeInTheDocument(); expect(screen.getByText(/kein verbleibender Arbeitsaufwand/)).toBeInTheDocument();
  expect(screen.getByText(/keine Restaufwandsschätzung/)).toBeInTheDocument(); expect(screen.getByText(/Nicht erfasste Arbeit bleibt unbekannt/)).toBeInTheDocument();
});
it('keeps incomplete budget and absent tasks unknown instead of displaying a fabricated percentage', async () => {
  report.plan.missingTasks = 1; report.plan.estimatedTasks = 1; report.plan.budgetMinutes = null; report.comparison = { deltaMinutes: null, remainingMinutes: null, consumedBasisPoints: null };
  const page = view(); await screen.findByText(/Stundenbudget unvollständig/); expect(within(metric('Vollständiges Aufgabenbudget')).getByText('Nicht erfasst')).toBeInTheDocument(); expect(screen.queryByText(/Freigegebener Budgetverbrauch:/)).not.toBeInTheDocument();
  report = { ...report, plan: { taskCount: 0, estimatedTasks: 0, missingTasks: 0, cancelledTasks: 0, knownMinutes: 0, budgetMinutes: null } };
  await act(async () => { await page.client.invalidateQueries(); }); expect(await screen.findByText(/Noch keine nicht stornierten Aufgaben/)).toBeInTheDocument();
});
it('handles explicit zero budget without dividing by zero or hiding positive excess', async () => {
  report.plan.knownMinutes = 0; report.plan.budgetMinutes = 0; report.comparison = { deltaMinutes: 60, remainingMinutes: 0, consumedBasisPoints: null };
  view(); await screen.findByText(/kein Prozentwert definiert/); expect(within(metric('Bestätigte Budgetüberschreitung')).getByText('1:00 h')).toBeInTheDocument();
});
it('shows monthly evidence with no invented monthly plan or financial report', async () => {
  view(); await screen.findByText('Monatliche Zeitnachweise'); expect(screen.getByRole('cell', { name: '2026-10' })).toBeInTheDocument(); expect(screen.getByText(/Keine Monats-Sollwerte, Kosten oder BWA/)).toBeInTheDocument();
});
it('SELF labels current own assignment and never requests full project scope', async () => {
  mockAuth.user.role = 'USER'; report.scope = 'SELF'; view(); await screen.findByText(/Nur Ihre aktuell zugewiesenen Aufgaben/);
  expect(get).toHaveBeenCalledWith('p1', 'org-a', 'actor-a', 'SELF', expect.objectContaining({ signal: expect.any(AbortSignal) }));
});
it.each(['firm', 'viewer', 'project', 'scope', 'bad-total'])('rejects mismatched or contradictory cached snapshots: %s', async condition => {
  if (condition === 'firm') report.organizationId = 'org-b'; if (condition === 'viewer') report.viewerId = 'actor-b'; if (condition === 'project') report.projectId = 'p2'; if (condition === 'scope') report.scope = 'SELF'; if (condition === 'bad-total') report.actual.approved.minutes = 61;
  view(); expect(await screen.findByRole('alert')).toHaveTextContent('Stundenvergleich nicht verfügbar'); expect(screen.queryByText('Vollständiges Aufgabenbudget')).not.toBeInTheDocument();
});
it.each(['GUEST', 'inactive', 'signed-out', 'loading'])('does not read without a ready account: %s', condition => {
  if (condition === 'GUEST') mockAuth.user.role = 'GUEST'; if (condition === 'inactive') mockAuth.user.status = 'INACTIVE'; if (condition === 'signed-out') mockAuth.isAuthenticated = false; if (condition === 'loading') mockAuth.isLoading = true;
  view(); expect(screen.getByRole('alert')).toHaveTextContent('Aktive Firmenanmeldung'); expect(get).not.toHaveBeenCalled();
});
it('fails first reads without a successful-zero fallback and does not retry', async () => {
  get.mockRejectedValue(new Error('503')); view(); expect(await screen.findByRole('alert')).toHaveTextContent('Keine lokalen Ersatzwerte'); expect(get).toHaveBeenCalledTimes(1);
});
it('retains the last loaded report as stale on refresh failure and recovers explicitly', async () => {
  view(); await screen.findByText('Vollständiges Aufgabenbudget'); get.mockRejectedValueOnce(new Error('503')); fireEvent.click(screen.getByRole('button', { name: 'Stundenvergleich aktualisieren' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Zuletzt geladener Stundenvergleich'); expect(within(metric('Vollständiges Aufgabenbudget')).getByText('5:00 h')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Stundenvergleich aktualisieren' })); await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
});
it.each(['account', 'role', 'project', 'unmount'])('ignores late reads after %s changes and does not expose previous cache', async condition => {
  let finish!: (value: ProjectHoursReport) => void; const old = report; get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); const page = view();
  if (condition === 'unmount') page.unmount();
  else {
    if (condition === 'account') { mockAuth.user = { ...mockAuth.user, id: 'actor-b', organizationId: 'org-b' }; report = { ...old, organizationId: 'org-b', viewerId: 'actor-b', plan: { ...old.plan, knownMinutes: 600, budgetMinutes: 600 }, comparison: { deltaMinutes: -540, remainingMinutes: 540, consumedBasisPoints: 1000 } }; }
    if (condition === 'role') { mockAuth.user.role = 'USER'; report = { ...old, scope: 'SELF' }; }
    if (condition === 'project') report = { ...old, projectId: 'p2' };
    page.rerender(<CentralProjectHours projectId={condition === 'project' ? 'p2' : 'p1'} />); await screen.findByText('Vollständiges Aufgabenbudget');
  }
  await act(async () => finish(old));
  if (condition === 'account') expect(within(metric('Vollständiges Aufgabenbudget')).getByText('10:00 h')).toBeInTheDocument();
  if (condition === 'role') expect(screen.getByText(/Nur Ihre aktuell zugewiesenen Aufgaben/)).toBeInTheDocument();
  if (condition === 'unmount') expect(screen.queryByText('Vollständiges Aufgabenbudget')).not.toBeInTheDocument();
  expect(projectKeys.hours('p1', 'org-a')).not.toEqual(projectKeys.hours('p1', 'org-b'));
});
