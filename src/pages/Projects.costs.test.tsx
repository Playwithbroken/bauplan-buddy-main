import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Projects, { CentralProjectSummary } from './Projects';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { ProjectService } from '@/services/projectService';
import { toast } from '@/hooks/use-toast';
import { projectsApi } from '@/services/api/projects.api';
let mockUser = { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' };
const stats = { schemaVersion: 3, source: 'central_project_records', organizationId: 'org-a', projectId: 'p1', scope: 'PROJECT', teamMembers: 2, totalTasks: 3, completedTasks: 1, overdueTasks: 1, cancelledTasks: 0, taskCompletionPercent: 33,
  appointments: { scheduled: 2, completed: 1, cancelled: 0 }, laborEntries: { pending: 3, approved: 4, cancelled: 0 } };
const mockStatsQuery = { data: stats, isLoading: false, error: null as Error | null, refetch: jest.fn() };
const project = { id: 'p1', name: 'API-Bauvorhaben', customerId: 'c1', customerName: 'Kunde', address: 'Werkstraße 7', budget: 100, status: 'planning', progress: 0, archivedAt: null as string | null };
const mockQuery = { data: [project], isLoading: false, error: null as Error | null, refetch: jest.fn() };
const mockSampleInit = jest.fn();
let mockCentralMode = false;
const mockNavigate = jest.fn();
let mockProjectLocation: { openProjectId: string } | null = null;
const mockAppointments = jest.fn(() => ({ data: [], isLoading: false }));
jest.mock('@/utils/env', () => ({ getEnvVar: (name: string) => name === 'VITE_USE_API' && mockCentralMode ? 'true' : undefined, isProduction: () => false }));
jest.mock('@/services/projectService', () => ({ ProjectService: { create: jest.fn(), archive: jest.fn(), restore: jest.fn() } }));
jest.mock('@/services/api/projects.api', () => ({ projectsApi: { getById: jest.fn() } }));
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn(), useToast: () => ({ toast: jest.fn() }) }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser, isAuthenticated: true, isLoading: false }) }));
jest.mock('@/hooks/api/useProjects', () => ({ useProjects: () => mockQuery, useProjectStats: () => mockStatsQuery, useInvalidateProjectCapacity: () => jest.fn(), useInvalidateProjectHours: () => jest.fn() }));
jest.mock('@/components/project/CentralProjectHours', () => ({ __esModule: true, default: ({ projectId }: { projectId: string }) => <p>Zentraler Stundenvergleich {projectId}</p> }));
jest.mock('@/hooks/useAppointments', () => ({ useAppointments: (...args: unknown[]) => mockAppointments(...args), useCreateAppointment: () => ({ mutateAsync: jest.fn() }) }));
jest.mock('@/utils/sampleDataInit', () => ({ initializeSampleData: () => mockSampleInit() }));
jest.mock('@/components/LayoutWithSidebar', () => ({ LayoutWithSidebar: ({ children }: { children: ReactNode }) => <>{children}</> }));
jest.mock('react-router-dom', () => ({ Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>, useNavigate: () => mockNavigate, useLocation: () => ({ pathname: '/projects', state: mockProjectLocation }) }));
jest.mock('@/components/dashboard/PersonalAgenda', () => ({ __esModule: true, default: () => <p>Persönliche zentrale Projektagenda</p> }));
jest.mock('@/components/AppointmentDialog', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/dialogs/InvoiceGenerationDialog', () => ({ InvoiceGenerationDialog: () => null }));
jest.mock('@/components/dialogs/AdvancedDocumentManager', () => ({ AdvancedDocumentManager: () => null }));
jest.mock('@/components/project/ExcelSyncPanel', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/project/DocumentDownloadList', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/project/ProjectProgressDashboard', () => ({ ProjectProgressDashboard: () => null }));
jest.mock('@/components/project/ProjectCreationForm', () => ({ ProjectCreationForm: ({ values, onFieldChange, onCancel }: { values: { name: string }; onFieldChange: (field: string, value: string) => void; onCancel: () => void }) => <div><input aria-label="Projektname" value={values.name} onChange={event => onFieldChange('name', event.target.value)} /><button onClick={onCancel}>Projektanlage abbrechen</button></div> }));
jest.mock('@/components/project/CentralProjectCostView', () => ({ __esModule: true, default: ({ projectId, organizationId }: { projectId: string; organizationId: string }) => <p>Zentraler Kostennachweis {organizationId}/{projectId}</p> }));
jest.mock('@/components/project/CentralProjectSollIstView', () => ({ __esModule: true, default: ({ projectId, organizationId }: { projectId: string; organizationId: string }) => <p>Projektvergleich {organizationId}/{projectId}</p> }));
jest.mock('@/components/project/CentralProjectSectionLaborView', () => ({ __esModule: true, default: ({ projectId, organizationId }: { projectId: string; organizationId: string }) => <p>Abschnittsauswertung {organizationId}/{projectId}</p> }));
jest.mock('@/components/project/CentralProjectLaborView', () => {
  const { useDialogSafety } = jest.requireActual('@/components/ui/dialog-safety');
  return { __esModule: true, default: function LaborStub({ projectId, organizationId }: { projectId: string; organizationId: string }) {
    const { setDirty } = useDialogSafety();
    return <><p>Zentrale Arbeitszeiten {organizationId}/{projectId}</p><button onClick={() => setDirty(true)}>Synthetischen Kostenentwurf ändern</button></>;
  } };
});
jest.mock('@/components/project/CentralProjectTeam', () => ({ __esModule: true, default: ({ projectId }: { projectId: string }) => <p>Zentrale Teamzuordnung {projectId}</p> }));
jest.mock('@/components/project/CentralProjectTasks', () => ({ __esModule: true, default: ({ projectId }: { projectId: string }) => <p>Zentrale Aufgabenplanung {projectId}</p> }));
const view = () => render(<DialogManagerProvider><Projects /></DialogManagerProvider>);
// Conditions/callbacks only; native popup focus/layout is exercised by the real local UI lab.
jest.mock('@/components/ui/dropdown-menu', () => {
  const React = jest.requireActual('react');
  const Context = React.createContext({ open: false, toggle: () => {} });
  return {
    DropdownMenu: ({ children }: { children: React.ReactNode }) => {
      const [open, setOpen] = React.useState(false);
      return <Context.Provider value={{ open, toggle: () => setOpen((value: boolean) => !value) }}>{children}</Context.Provider>;
    },
    DropdownMenuTrigger: ({ children }: { children: React.ReactElement }) => {
      const menu = React.useContext(Context);
      return React.cloneElement(children, { onClick: menu.toggle, onKeyDown: (event: React.KeyboardEvent) => { if (event.key === 'Enter') menu.toggle(); } });
    },
    DropdownMenuContent: ({ children }: { children: React.ReactNode }) => React.useContext(Context).open ? <div role="menu">{children}</div> : null,
    DropdownMenuLabel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    DropdownMenuSeparator: () => <hr />,
    DropdownMenuItem: ({ children, disabled, onSelect }: { children: React.ReactNode; disabled?: boolean; onSelect: () => void }) => <button role="menuitem" disabled={disabled} aria-disabled={disabled ? 'true' : undefined} onClick={() => { if (!disabled) onSelect(); }}>{children}</button>,
  };
});
const openActions = () => fireEvent.click(screen.getByRole('button', { name: 'Weitere Aktionen für Projekt p1' }));
beforeEach(() => { mockCentralMode = false; mockProjectLocation = null; mockUser = { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }; mockStatsQuery.data = stats; mockStatsQuery.error = null; mockStatsQuery.isLoading = false; mockQuery.data = [project]; mockQuery.isLoading = false; mockQuery.error = null; jest.clearAllMocks(); });
it('waits for the project list and opens the linked central project directly if the list has not caught up', async () => {
  mockCentralMode = true;
  mockProjectLocation = { openProjectId: 'new-project' };
  mockQuery.data = [];
  mockQuery.isLoading = true;
  jest.mocked(projectsApi.getById).mockResolvedValueOnce({ ...project, id: 'new-project', quoteId: 'new-quote', name: 'Neue Halle',
    status: 'active', startDate: '', endDate: '', createdAt: '', updatedAt: '' });
  const opened = view();
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(projectsApi.getById).not.toHaveBeenCalled();
  mockQuery.isLoading = false;
  opened.rerender(<DialogManagerProvider><Projects /></DialogManagerProvider>);
  const dialog = within(await screen.findByRole('dialog', { name: 'Projekt: Neue Halle' }));
  expect(projectsApi.getById).toHaveBeenCalledWith('new-project');
  expect(mockNavigate).toHaveBeenCalledWith('/projects', { replace: true });
  fireEvent.mouseDown(dialog.getByRole('tab', { name: 'Dokumente' }), { button: 0, ctrlKey: false });
  expect(dialog.getByRole('region', { name: 'Projektmappe' })).toBeVisible();
});
it('has a single creation entry and retains the form across overview switches; explicit cancel asks before discarding', () => {
  mockCentralMode = true; view();
  expect(screen.getAllByRole('button', { name: 'Neues Projekt', exact: true })).toHaveLength(1);
  expect(screen.queryByRole('tab', { name: 'Neues Projekt', exact: true })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Neues Projekt', exact: true }));
  expect(screen.getByLabelText('Projektübersicht in Zahlen')).not.toBeVisible();
  fireEvent.change(screen.getByLabelText('Projektname'), { target: { value: 'Behalten' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zur Übersicht', exact: true }));
  expect(screen.getByLabelText('Projektname')).not.toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Neues Projekt', exact: true }));
  expect(screen.getByLabelText('Projektname')).toHaveValue('Behalten');
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Projektanlage abbrechen' }));
    expect(confirm).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Projektname')).toHaveValue('Behalten');
    confirm.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Projektanlage abbrechen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Neues Projekt', exact: true }));
    expect(screen.getByLabelText('Projektname')).toHaveValue(''); expect(ProjectService.create).not.toHaveBeenCalled();
  } finally { confirm.mockRestore(); }
});
it.each(['ADMIN', 'MANAGER'])('opens central project evidence for %s without an OfflineProvider or local sample seed', role => {
  mockUser.role = role; view(); expect(screen.getByText('API-Bauvorhaben')).toBeInTheDocument();
  expect(mockSampleInit).not.toHaveBeenCalled(); expect(screen.getByText('Einkaufs-Istkosten siehe Nachkalkulation')).toBeInTheDocument();
  expect(screen.queryByText(/0,00.*ausgegeben/)).not.toBeInTheDocument();
  openActions(); fireEvent.click(screen.getByRole('menuitem', { name: 'Nachkalkulation', exact: true }));
  expect(screen.getByText('Projektvergleich org-a/p1')).toBeInTheDocument();
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Einkauf', exact: true }), { button: 0, ctrlKey: false });
  expect(screen.getByText('Zentraler Kostennachweis org-a/p1')).toBeInTheDocument();
  expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Arbeitszeiten' }), { button: 0, ctrlKey: false });
  expect(screen.getByText('Zentrale Arbeitszeiten org-a/p1')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Dialog schließen', exact: true }));
  expect(screen.queryByText('Projekt und Berechtigung für die zentrale Kostenauswertung erforderlich.')).not.toBeInTheDocument();
});
it.each(['USER', 'GUEST'])('does not expose the financial report entry point to %s', role => {
  mockUser.role = role; view(); openActions(); expect(screen.queryByRole('menuitem', { name: 'Nachkalkulation', exact: true })).not.toBeInTheDocument();
  expect(screen.queryByRole('menuitem', { name: 'Rechnung', exact: true })).not.toBeInTheDocument();
});
it.each(['USER', 'GUEST'])('hides budgets and invoice actions throughout the project UI for %s, without invented zero amounts', role => {
  mockCentralMode = true; mockUser.role = role; view();
  expect(screen.queryByText('Gesamtbudget')).not.toBeInTheDocument(); expect(screen.queryByText(/100,00/)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Rechnung', exact: true })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Details & Dokumente' }));
  expect(screen.queryByText('Budget:')).not.toBeInTheDocument(); expect(screen.queryByText(/0,00/)).not.toBeInTheDocument();
  fireEvent.mouseDown(within(screen.getByRole('dialog')).getByRole('tab', { name: 'Aufgaben', exact: true }), { button: 0, ctrlKey: false });
  expect(screen.getByText('Zentrale Aufgabenplanung p1')).toBeInTheDocument();
});
it('failed or loading central projects are not shown as a successful zero-data overview', () => {
  mockQuery.error = new Error('503'); const first = view(); expect(screen.getByRole('alert')).toHaveTextContent('keine Ersatzprojekte oder Nullwerte');
  expect(screen.queryByText('Gesamt Projekte')).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: 'Projekte erneut laden' })); expect(mockQuery.refetch).toHaveBeenCalled(); first.unmount();
  mockQuery.error = null; mockQuery.isLoading = true; view(); expect(screen.getByRole('status')).toHaveTextContent('Zentrale Projekte'); expect(screen.queryByText('Gesamt Projekte')).not.toBeInTheDocument();
});
it('routes central appointment creation to the real calendar and disables legacy local reads', () => {
  mockCentralMode = true; view(); expect(mockAppointments).toHaveBeenCalledWith(undefined, false);
  expect(screen.getByText('Zentrale Termine siehe Agenda')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Termin hinzufuegen' }));
  expect(mockNavigate).toHaveBeenCalledWith('/calendar', { state: { projectId: undefined } });
  fireEvent.click(screen.getByRole('button', { name: 'Termin planen' }));
  expect(mockNavigate).toHaveBeenLastCalledWith('/calendar', { state: { projectId: 'p1' } });
});
it('shows an unconfirmed central archive as an error, never as a saved archive', async () => {
  mockCentralMode = true;
  jest.mocked(ProjectService.archive).mockRejectedValue(new Error('Zentrale Projekte können noch nicht archiviert werden. Das Projekt wurde nicht verändert.'));
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    view(); openActions(); fireEvent.click(screen.getByRole('menuitem', { name: 'Archivieren', exact: true }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Archivänderung nicht bestätigt' })));
    expect(mockQuery.refetch).not.toHaveBeenCalled(); expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Projekt archiviert' }));
  } finally { confirmation.mockRestore(); }
});
it('never displays missing central progress/team as 0% or zero employees', () => {
  mockCentralMode = true; view();
  expect(screen.getAllByText('Fortschritt nicht erfasst').length).toBeGreaterThan(0);
  expect(screen.getByText('Team im Projektdetail')).toBeInTheDocument();
  expect(screen.queryByText('0%')).not.toBeInTheDocument(); expect(screen.queryByText('0 Mitarbeiter')).not.toBeInTheDocument();
});
it.each(['API-Bau', 'kunde', 'werkstraße', 'p1'])('filters real project cards using the visible search by %s', query => {
  mockCentralMode = true; view(); fireEvent.change(screen.getByRole('textbox', { name: 'Projekte durchsuchen' }), { target: { value: query } });
  const list = screen.getByRole('region', { name: 'Projektliste' });
  expect(within(list).getAllByRole('article')).toHaveLength(1);
  expect(within(list).getByRole('article', { name: 'Projekt API-Bauvorhaben' })).toBeVisible();
  expect(screen.getByText('1 von 1 geladenen Projekten · Archiv ausgeblendet')).toBeVisible();
});
it('explains an empty filtered view and resets search and status together without mutating projects', () => {
  mockCentralMode = true; view(); fireEvent.change(screen.getByRole('textbox', { name: 'Projekte durchsuchen' }), { target: { value: 'Kein Treffer' } });
  fireEvent.change(screen.getByLabelText('Projektstatus filtern'), { target: { value: 'archived' } });
  expect(within(screen.getByRole('region', { name: 'Projektliste' })).queryByRole('article')).not.toBeInTheDocument();
  expect(screen.getByText(/Keine Projekte passen zu dieser Ansicht/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Filter zurücksetzen' }));
  expect(screen.getByRole('textbox', { name: 'Projekte durchsuchen' })).toHaveValue(''); expect(screen.getByLabelText('Projektstatus filtern')).toHaveValue('all');
  expect(screen.getByRole('article', { name: 'Projekt API-Bauvorhaben' })).toBeVisible();
  expect(ProjectService.create).not.toHaveBeenCalled(); expect(ProjectService.archive).not.toHaveBeenCalled();
});
it('distinguishes a genuinely empty loaded project collection from no matching filters', () => {
  mockCentralMode = true; mockQuery.data = []; view(); expect(screen.getByText('Noch keine Projekte vorhanden.')).toBeVisible();
  expect(screen.queryByText(/Keine Projekte passen zu dieser Ansicht/)).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: 'Neues Projekt', exact: true })).toHaveLength(1);
});
it('opens the centrally persisted team view in the real project detail dialog', () => {
  mockCentralMode = true; view(); fireEvent.click(screen.getByRole('button', { name: 'Details & Dokumente' }));
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Team', exact: true }), { button: 0, ctrlKey: false });
  expect(screen.getByText('Zentrale Teamzuordnung p1')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Mitarbeiter hinzufuegen' })).not.toBeInTheDocument();
});
it('uses the shared right-hand window controls for project details instead of a maximize button beside the name', () => {
  mockCentralMode = true; view(); fireEvent.click(screen.getByRole('button', { name: 'Details & Dokumente' }));
  const dialog = screen.getByRole('dialog'); const width = dialog.style.width;
  const controls = within(dialog).getByRole('group', { name: 'Fenstersteuerung' });
  expect(within(controls).getAllByRole('button').map(button => button.getAttribute('aria-label'))).toEqual(['Fenster minimieren', 'Fenster maximieren', 'Fenster schließen']);
  expect(screen.queryByRole('button', { name: /Detailansicht vergroessern|Detailansicht verkleinern/ })).not.toBeInTheDocument();
  fireEvent.click(within(controls).getByRole('button', { name: 'Fenster maximieren' })); expect(dialog.style.width).toBe(`${window.innerWidth}px`);
  fireEvent.click(within(controls).getByRole('button', { name: 'Fenster minimieren' }));
  fireEvent.click(within(controls).getByRole('button', { name: 'Minimiertes Fenster wiederherstellen' })); expect(dialog.style.width).toBe(`${window.innerWidth}px`);
  fireEvent.click(within(controls).getByRole('button', { name: 'Fenster wiederherstellen', exact: true })); expect(dialog.style.width).toBe(width);
});
it('opens ordinary project details on overview even after a task view, while the explicit task picker still targets tasks', () => {
  mockCentralMode = true; view(); fireEvent.click(screen.getByRole('button', { name: 'Details & Dokumente' }));
  let dialog = screen.getByRole('dialog'); expect(within(dialog).getByRole('heading', { name: 'Projekt: API-Bauvorhaben', exact: true })).toBeVisible();
  expect(within(dialog).getByRole('tablist', { name: 'Projektbereiche' })).toBeVisible();
  fireEvent.mouseDown(within(dialog).getByRole('tab', { name: 'Aufgaben', exact: true }), { button: 0, ctrlKey: false });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Fenster schließen', exact: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Details & Dokumente' })); dialog = screen.getByRole('dialog');
  expect(within(dialog).getByRole('tab', { name: 'Überblick', exact: true })).toHaveAttribute('data-state', 'active');
  expect(within(dialog).getByRole('region', { name: 'Projektüberblick' })).toBeVisible();
});
it('opens actual central statistics from the overview evidence action', () => {
  mockCentralMode = true; view(); fireEvent.click(screen.getByRole('button', { name: 'Details & Dokumente' }));
  fireEvent.click(screen.getByRole('button', { name: 'Projektnachweise öffnen' }));
  expect(screen.getByRole('tab', { name: 'Projektnachweise', exact: true })).toHaveAttribute('data-state', 'active');
  expect(screen.getByText('2 geplant · 1 erledigt · 0 abgesagt')).toBeVisible();
});
it('does not silently replace an already mounted project tab when another project is opened from the background', () => {
  mockCentralMode = true; mockQuery.data = [project, { ...project, id: 'p2', name: 'Anderes Bauvorhaben' }]; view();
  fireEvent.click(within(screen.getByRole('article', { name: 'Projekt API-Bauvorhaben' })).getByRole('button', { name: 'Details & Dokumente' }));
  fireEvent.mouseDown(within(screen.getByRole('dialog')).getByRole('tab', { name: 'Aufgaben', exact: true }), { button: 0, ctrlKey: false });
  fireEvent.click(within(screen.getByRole('article', { name: 'Projekt Anderes Bauvorhaben' })).getByRole('button', { name: 'Details & Dokumente' }));
  expect(screen.getByRole('dialog', { name: 'Projekt: API-Bauvorhaben', exact: true })).toBeVisible();
  expect(screen.getByRole('tab', { name: 'Aufgaben', exact: true, selected: true })).toBeVisible();
  expect(screen.getByText('Zentrale Aufgabenplanung p1')).toBeVisible();
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Projektfenster bereits geöffnet' }));
});
it('opens financial evidence in its own standard window from the overview and returns to the same project', () => {
  mockCentralMode = true; view(); fireEvent.click(screen.getByRole('button', { name: 'Details & Dokumente' }));
  fireEvent.click(screen.getByRole('button', { name: 'Nachkalkulation öffnen' }));
  const costs = screen.getByRole('dialog', { name: 'Nachkalkulation · API-Bauvorhaben', exact: true });
  expect(within(costs).getByRole('tab', { name: 'Soll / Ist', exact: true, selected: true })).toBeVisible();
  expect(within(costs).getByText('Projektvergleich org-a/p1')).toBeVisible();
  fireEvent.mouseDown(within(costs).getByRole('tab', { name: 'Bauabschnitte', exact: true }), { button: 0, ctrlKey: false });
  expect(within(costs).getByText('Abschnittsauswertung org-a/p1')).toBeVisible();
  fireEvent.mouseDown(within(costs).getByRole('tab', { name: 'Einkauf', exact: true }), { button: 0, ctrlKey: false });
  expect(within(costs).getByText('Zentraler Kostennachweis org-a/p1')).toBeVisible();
  const controls = within(costs).getByRole('group', { name: 'Fenstersteuerung' });
  expect(within(controls).getAllByRole('button').map(button => button.getAttribute('aria-label'))).toEqual(['Fenster maximieren', 'Dialog schließen']);
  fireEvent.click(within(costs).getByRole('button', { name: 'Fenster maximieren' })); expect(costs.style.width).toBe(`${window.innerWidth}px`);
  fireEvent.click(within(costs).getByRole('button', { name: 'Nachkalkulation schließen', exact: true }));
  expect(screen.getByRole('dialog', { name: 'Projekt: API-Bauvorhaben', exact: true })).toBeVisible();
});
it.each(['Dialog schließen', 'Nachkalkulation schließen'])('preserves the shared dirty guard for the cost-window close action %s', async label => {
  mockCentralMode = true; view(); openActions(); fireEvent.click(screen.getByRole('menuitem', { name: 'Nachkalkulation', exact: true }));
  const dialog = screen.getByRole('dialog', { name: 'Nachkalkulation · API-Bauvorhaben', exact: true });
  fireEvent.mouseDown(within(dialog).getByRole('tab', { name: 'Arbeitszeiten', exact: true }), { button: 0, ctrlKey: false });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Synthetischen Kostenentwurf ändern' }));
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    fireEvent.click(within(dialog).getByRole('button', { name: label, exact: true })); expect(confirm).toHaveBeenCalledTimes(1); expect(dialog).toBeInTheDocument();
    confirm.mockReturnValue(true); fireEvent.click(within(dialog).getByRole('button', { name: label, exact: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  } finally { confirm.mockRestore(); }
});
it('finds the archive via the real filter and restores the project through its own action', async () => {
  mockCentralMode = true; mockQuery.data = [{ ...project, archivedAt: '2026-10-12T12:00:00Z' }];
  jest.mocked(ProjectService.restore).mockResolvedValue({ ...project, archivedAt: null } as any);
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    view(); expect(screen.queryByRole('button', { name: 'Wiederherstellen' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Projektstatus filtern'), { target: { value: 'archived' } });
    openActions(); fireEvent.click(screen.getByRole('menuitem', { name: 'Wiederherstellen', exact: true }));
    await waitFor(() => expect(ProjectService.restore).toHaveBeenCalledWith('p1'));
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Projekt wiederhergestellt' }));
  } finally { confirmation.mockRestore(); }
});
it.each(['USER', 'GUEST'])('hides archive mutations from %s', role => {
  mockUser.role = role; mockCentralMode = true; view(); openActions(); expect(screen.queryByRole('menuitem', { name: 'Archivieren', exact: true })).not.toBeInTheDocument();
});
it('renders actual counts with source/scope and does not imply measured construction progress', () => {
  render(<CentralProjectSummary projectId="p1" />);
  expect(screen.getByText('2 geplant · 1 erledigt · 0 abgesagt')).toBeInTheDocument();
  expect(screen.getByText('3 offen · 4 freigegeben · 0 storniert')).toBeInTheDocument();
  expect(screen.getByText(/Baufortschritt ist nicht gemessen/)).toBeInTheDocument();
  expect(screen.getByText('33 % Aufgabenerledigung nach Anzahl')).toBeInTheDocument();
  expect(screen.getByText('Aktive Teamzuordnungen')).toBeInTheDocument();
});
it('opens central tasks in the real project detail instead of the old local phases', () => {
  mockCentralMode = true; view(); fireEvent.click(screen.getByRole('button', { name: 'Details & Dokumente' }));
  fireEvent.mouseDown(within(screen.getByRole('dialog')).getByRole('tab', { name: 'Aufgaben', exact: true }), { button: 0, ctrlKey: false });
  expect(screen.getByText('Zentrale Aufgabenplanung p1')).toBeInTheDocument();
});
it.each(['Aufgaben', 'Gantt / Timeline'])('central %s entry opens the actual project task tab without a fake loading placeholder', tab => {
  mockCentralMode = true; view(); fireEvent.mouseDown(screen.getByRole('tab', { name: tab, exact: true }), { button: 0, ctrlKey: false });
  fireEvent.change(screen.getByLabelText('Projekt für zentrale Aufgaben'), { target: { value: 'p1' } });
  expect(screen.getByText('Zentrale Aufgabenplanung p1')).toBeInTheDocument();
  expect(within(screen.getByRole('dialog')).getByRole('tab', { name: 'Aufgaben', exact: true })).toHaveAttribute('data-state', 'active');
});
it('labels SELF statistics as personal, not project totals', () => {
  mockUser.role = 'USER'; mockStatsQuery.data = { ...stats, scope: 'SELF', teamMembers: 1 }; render(<CentralProjectSummary projectId="p1" />);
  expect(screen.getByText(/Ihre eigenen Arbeitszeiten/)).toBeInTheDocument();
});
it.each(['failure', 'wrong-project', 'wrong-firm', 'wrong-scope', 'loading'])('does not present unavailable or foreign statistics as successful numbers: %s', condition => {
  if (condition === 'failure') mockStatsQuery.error = new Error('503');
  if (condition === 'wrong-project') mockStatsQuery.data = { ...stats, projectId: 'p2' };
  if (condition === 'wrong-firm') mockStatsQuery.data = { ...stats, organizationId: 'org-b' };
  if (condition === 'wrong-scope') mockStatsQuery.data = { ...stats, scope: 'SELF' };
  if (condition === 'loading') mockStatsQuery.isLoading = true;
  render(<CentralProjectSummary projectId="p1" />); expect(screen.queryByText('2 geplant · 1 erledigt · 0 abgesagt')).not.toBeInTheDocument();
  if (condition === 'loading') expect(screen.getByRole('status')).toHaveTextContent('wird geladen'); else {
    expect(screen.getByRole('alert')).toHaveTextContent('keine Ersatzwerte'); fireEvent.click(screen.getByRole('button', { name: 'Statistik erneut laden' })); expect(mockStatsQuery.refetch).toHaveBeenCalled();
  }
});
