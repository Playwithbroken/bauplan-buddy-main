import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CentralTaskHours from './CentralTaskHours';
import { getTaskHours, type TaskHoursReport } from '@/services/api/taskHours.api';
let mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), put: jest.fn() } }));
jest.mock('@/services/api/taskHours.api', () => ({ ...jest.requireActual('@/services/api/taskHours.api'), getTaskHours: jest.fn() }));
const get = jest.mocked(getTaskHours), actual = (approved = 0, pending = 0, cancelled = 0) => ({ approved: { entries: approved ? 1 : 0, minutes: approved }, pending: { entries: pending ? 1 : 0, minutes: pending }, cancelled: { entries: cancelled ? 1 : 0, minutes: cancelled } });
let report: TaskHoursReport;
beforeEach(() => {
  jest.resetAllMocks(); mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
  report = { schemaVersion: 1, source: 'central_task_hours', organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-a', scope: 'PROJECT', generatedAt: '2026-10-15T10:00:00Z', asOfDate: '2026-10-15', attribution: 'EXPLICIT_IMMUTABLE_TASK_ID',
    total: { ...actual(90, 30), approved: { entries: 2, minutes: 90 } }, unassigned: actual(30), outsideView: actual(),
    tasks: [{ taskId: 'task-a', title: 'Werkstatt', status: 'TODO', plannedMinutes: 120, actual: actual(60, 30), comparison: { deltaMinutes: -60, remainingMinutes: 60, consumedBasisPoints: 5000 } }] };
  get.mockImplementation(async () => report);
});
const view = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: 0 } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...render(<CentralTaskHours projectId="p1" />, { wrapper }), client };
};
it('separates explicit task time from historical unassigned time and preserves true minutes', async () => {
  view(); await screen.findByText('Werkstatt'); const row = screen.getByText('Werkstatt').closest('tr')!;
  expect(within(row).getByText('2:00 h')).toBeInTheDocument(); expect(within(row).getByText('1:00 h')).toBeInTheDocument(); expect(within(row).getByText('0:30 h')).toBeInTheDocument();
  expect(screen.getByText(/Keine automatische Zuordnung alter Buchungen/)).toBeInTheDocument(); expect(screen.getByText(/Jede Buchung zählt genau einmal/)).toBeInTheDocument();
});
it.each(['missing', 'cancelled', 'zero'])('does not fabricate comparisons for %s task budgets', async condition => {
  if (condition === 'zero') { report.tasks[0].plannedMinutes = 0; report.tasks[0].comparison = { deltaMinutes: 60, remainingMinutes: 0, consumedBasisPoints: null }; }
  else { if (condition === 'cancelled') report.tasks[0].status = 'CANCELLED'; else report.tasks[0].plannedMinutes = null; report.tasks[0].comparison = { deltaMinutes: null, remainingMinutes: null, consumedBasisPoints: null }; }
  view(); await screen.findByText('Werkstatt'); const row = screen.getByText('Werkstatt').closest('tr')!;
  if (condition === 'zero') expect(within(row).getAllByText('1:00 h')).toHaveLength(2); else expect(within(row).getByText('Nicht berechenbar')).toBeInTheDocument();
});
it('SELF shows only own current task view and opaque time outside it', async () => {
  mockAuth.user.role = 'USER'; report.scope = 'SELF'; report.outsideView = report.unassigned; report.unassigned = actual();
  view(); await screen.findByText(/Eigene Zeiten außerhalb aktueller Aufgabensicht/); expect(get).toHaveBeenCalledWith('p1', 'org-a', 'actor-a', 'SELF', expect.any(Object)); expect(screen.getByText(/ohne fremde Aufgabenkennungen/)).toBeInTheDocument();
});
it('renders bounded task pages rather than a thousand expanded rows', async () => {
  report.tasks = Array.from({ length: 21 }, (_, index) => ({ ...report.tasks[0], taskId: `t-${index}`, title: `Task ${index}`, actual: actual(), comparison: { deltaMinutes: -120, remainingMinutes: 120, consumedBasisPoints: 0 } })); report.total = actual(); report.unassigned = actual();
  view(); await screen.findByText('Task 0'); expect(screen.queryByText('Task 20')).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: 'Weitere 20 Aufgaben anzeigen' })); expect(screen.getByText('Task 20')).toBeInTheDocument();
});
it.each(['firm', 'viewer', 'project', 'scope', 'total'])('does not display an invalid %s snapshot', async condition => {
  if (condition === 'firm') report.organizationId = 'org-b'; if (condition === 'viewer') report.viewerId = 'actor-b'; if (condition === 'project') report.projectId = 'p2'; if (condition === 'scope') report.scope = 'SELF'; if (condition === 'total') report.total.pending.minutes++;
  view(); expect(await screen.findByRole('alert')).toHaveTextContent('Aufgabenzeiten nicht verfügbar'); expect(screen.queryByText('Werkstatt')).not.toBeInTheDocument();
});
it.each(['GUEST', 'inactive', 'signed-out'])('does not read for %s', condition => {
  if (condition === 'GUEST') mockAuth.user.role = 'GUEST'; if (condition === 'inactive') mockAuth.user.status = 'INACTIVE'; if (condition === 'signed-out') mockAuth.isAuthenticated = false;
  view(); expect(screen.getByRole('alert')).toHaveTextContent('Aktive Firmenanmeldung'); expect(get).not.toHaveBeenCalled();
});
it('fails closed initially but retains a stale own report after a failed refresh', async () => {
  get.mockRejectedValueOnce(new Error('503')); const first = view(); await screen.findByRole('alert'); expect(get).toHaveBeenCalledTimes(1); first.unmount();
  view(); await screen.findByText('Werkstatt'); get.mockRejectedValueOnce(new Error('503')); fireEvent.click(screen.getByRole('button', { name: 'Aufgabenzeiten aktualisieren' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Zuletzt geladene Aufgabenzeiten'); expect(screen.getByText('Werkstatt')).toBeInTheDocument();
});
it.each(['switch', 'unmount'])('ignores late task-hour results after %s', async condition => {
  let finish!: (value: TaskHoursReport) => void; const old = report; get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); const page = view();
  if (condition === 'unmount') page.unmount(); else { mockAuth.user = { ...mockAuth.user, id: 'actor-b', organizationId: 'org-b' }; report = { ...report, organizationId: 'org-b', viewerId: 'actor-b', tasks: [{ ...report.tasks[0], title: 'New firm task' }] }; page.rerender(<CentralTaskHours projectId="p1" />); await screen.findByText('New firm task'); }
  await act(async () => finish(old)); expect(screen.queryByText('Werkstatt')).not.toBeInTheDocument();
});
