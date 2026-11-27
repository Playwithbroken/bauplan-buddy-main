import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ProjectCreationForm } from './ProjectCreationForm';
import { useProjectsPageState } from './useProjectsPageState';
import { normalizeProjectOverview, projectCreationError, type ProjectCreationValues, type ProjectOverview } from './projectOverview';
import { ProjectService } from '@/services/projectService';
import { toast } from '@/hooks/use-toast';
let mockUser = { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' };
let mockAuthenticated = true;
let mockLoading = false;
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser, isAuthenticated: mockAuthenticated, isLoading: mockLoading }) }));
jest.mock('react-router-dom', () => ({ useLocation: () => ({ pathname: '/projects', state: null }), useNavigate: () => jest.fn() }));
jest.mock('@/services/projectService', () => ({ ProjectService: { create: jest.fn(), archive: jest.fn(), restore: jest.fn() } }));
jest.mock('@/hooks/use-toast', () => ({ toast: jest.fn() }));
jest.mock('@/components/business-partner/BusinessPartnerCustomerSelect', () => ({ BusinessPartnerCustomerSelect: ({ onChange, disabled }: any) => <button type="button" disabled={disabled} onClick={() => onChange({ id: 'c1', displayName: 'Fixture customer' })}>Fixture customer</button> }));
const refetch = jest.fn(); const openProject = jest.fn(); const cancel = jest.fn();
let state: ReturnType<typeof useProjectsPageState>;
function Harness({ projects = [] }: { projects?: ProjectOverview[] }) {
  state = useProjectsPageState({ projects, refetchProjects: refetch, onOpenProject: openProject });
  return <ProjectCreationForm values={state.newProjectForm} onFieldChange={state.updateProjectFormField} isSubmitting={state.isCreatingProject} onSubmit={() => void state.handleCreateProject()} onCancel={cancel} />;
}
const valid: ProjectCreationValues = { name: 'Fixture project', customerId: 'c1', customer: 'Fixture customer', location: '', budget: '100.20', startDate: '2026-10-12', endDate: '', description: '' };
const fill = (name = 'Fixture project') => { fireEvent.change(screen.getByLabelText('Projektname'), { target: { value: name } }); fireEvent.click(screen.getByText('Fixture customer')); };
const submit = () => fireEvent.submit(screen.getByLabelText('Projektname').closest('form')!);
beforeEach(() => { jest.clearAllMocks(); mockAuthenticated = true; mockLoading = false; mockUser = { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }; refetch.mockResolvedValue({ error: null }); jest.mocked(ProjectService.create).mockResolvedValue({ id: 'saved' } as any); });

it('keeps cancellation distinct from archival and excludes only the archive from the default overview', () => {
  const cancelled = normalizeProjectOverview({ id: 'cancelled', status: 'cancelled' });
  const archived = normalizeProjectOverview({ id: 'archived', status: 'active', archivedAt: '2026-10-12T12:00:00Z' });
  expect(cancelled.status).toBe('cancelled'); expect(cancelled.phase).toBe('Storniert'); expect(archived.status).toBe('archived');
  render(<Harness projects={[cancelled, archived]} />); expect(state.filteredProjects).toEqual([cancelled]);
  act(() => state.setStatusFilter('archived')); expect(state.filteredProjects).toEqual([archived]);
});
it('archives once for a rapid double click and restores through the separate API operation', async () => {
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true);
  let finish!: (row: any) => void;
  jest.mocked(ProjectService.archive).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  jest.mocked(ProjectService.restore).mockResolvedValue({ id: 'p1', archivedAt: null } as any);
  try {
    render(<Harness />); const row = normalizeProjectOverview({ id: 'p1', name: 'Project' }); let pending!: Promise<void>;
    act(() => { pending = state.handleProjectArchive(row); void state.handleProjectArchive(row); });
    expect(ProjectService.archive).toHaveBeenCalledTimes(1); expect(state.isArchivingProject).toBe(true);
    await act(async () => { finish({ id: 'p1', archivedAt: '2026-10-12' }); await pending; });
    expect(state.isArchivingProject).toBe(false); expect(refetch).toHaveBeenCalledTimes(1); expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Projekt archiviert' }));
    await act(async () => { await state.handleProjectArchive(row, true); }); expect(ProjectService.restore).toHaveBeenCalledWith('p1');
  } finally { confirmation.mockRestore(); }
});
it('separates an uncertain archive write from a confirmed write followed by refresh failure', async () => {
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    render(<Harness />); const row = normalizeProjectOverview({ id: 'p1' });
    jest.mocked(ProjectService.archive).mockRejectedValueOnce(new Error('unknown'));
    await act(async () => { await state.handleProjectArchive(row); });
    expect(refetch).not.toHaveBeenCalled(); expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Archivänderung nicht bestätigt' }));
    jest.mocked(ProjectService.archive).mockResolvedValueOnce({ id: 'p1' } as any); refetch.mockResolvedValueOnce({ error: new Error('503') });
    await act(async () => { await state.handleProjectArchive(row); });
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Archiv gespeichert – Liste noch nicht aktualisiert' }));
    expect(ProjectService.archive).toHaveBeenCalledTimes(2);
  } finally { confirmation.mockRestore(); }
});
it.each(['switch', 'unmount'])('does not announce or refresh an old archive response after %s', async action => {
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(true); let finish!: (row: any) => void;
  jest.mocked(ProjectService.archive).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  try {
    const view = render(<Harness />); let pending!: Promise<void>;
    act(() => { pending = state.handleProjectArchive(normalizeProjectOverview({ id: 'p1' })); });
    if (action === 'switch') { mockUser.organizationId = 'org-b'; view.rerender(<Harness />); } else view.unmount();
    openProject.mockClear();
    await act(async () => { finish({ id: 'p1' }); await pending; });
    expect(toast).not.toHaveBeenCalled(); expect(refetch).not.toHaveBeenCalled(); expect(openProject).not.toHaveBeenCalled();
  } finally { confirmation.mockRestore(); }
});
it.each(['USER', 'inactive', 'signed-out', 'loading', 'cancel'])('does not archive without permission or confirmation: %s', async condition => {
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(condition !== 'cancel');
  try {
    if (condition === 'USER') mockUser.role = 'USER'; if (condition === 'inactive') mockUser.status = 'SUSPENDED';
    if (condition === 'signed-out') mockAuthenticated = false; if (condition === 'loading') mockLoading = true;
    render(<Harness />); await act(async () => { await state.handleProjectArchive(normalizeProjectOverview({ id: 'p1' })); });
    expect(ProjectService.archive).not.toHaveBeenCalled(); expect(ProjectService.restore).not.toHaveBeenCalled();
  } finally { confirmation.mockRestore(); }
});

it.each([
  ['blank name', { name: '  ' }], ['missing customer', { customerId: ' ' }], ['negative budget', { budget: '-1' }], ['NaN budget', { budget: 'NaN' }], ['infinite budget', { budget: 'Infinity' }], ['malformed budget', { budget: '12,34' }], ['excess precision', { budget: '1.234' }], ['huge budget', { budget: '9007199254740992' }], ['impossible date', { startDate: '2026-02-30' }], ['missing start', { startDate: '' }], ['bad end', { endDate: '2026-13-01' }], ['end before start', { endDate: '2026-10-11' }],
  ['long name', { name: 'A'.repeat(201) }], ['multiline name', { name: 'Name\nOther' }], ['invalid customer id', { customerId: '../../customer' }],
  ['long site', { location: 'A'.repeat(1001) }], ['long description', { description: 'A'.repeat(10001) }],
  ['site control character', { location: 'Site\u0000' }], ['description control character', { description: 'Note\u0000' }],
] as const)('rejects %s before saving', (_name, fields) => { expect(projectCreationError({ ...valid, ...fields })).not.toBeNull(); });
it.each([{ budget: '' }, { budget: '0' }, { endDate: '2026-10-12' }, { startDate: '2028-02-29', endDate: '2028-03-01' }])('allows empty/zero budget and real dates: %j', fields => { expect(projectCreationError({ ...valid, ...fields })).toBeNull(); });

it('submits the real form with trimmed data and does not submit the cancel button', async () => {
  render(<Harness />); fill('  Fixture project  '); fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' })); expect(cancel).toHaveBeenCalled(); expect(ProjectService.create).not.toHaveBeenCalled();
  submit(); await waitFor(() => expect(state.isCreatingProject).toBe(false));
  expect(ProjectService.create).toHaveBeenCalledWith(expect.objectContaining({ name: 'Fixture project', customerId: 'c1', customerName: 'Fixture customer', budget: 0 })); expect(refetch).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Projektname')).toHaveValue('');
  expect(screen.getByLabelText('Budget (EUR)')).toHaveAttribute('step', '0.01');
  expect(screen.getByLabelText('Projektname')).toHaveAttribute('maxlength', '200');
  expect(screen.getByLabelText('Standort')).toHaveAttribute('maxlength', '1000');
  expect(screen.getByLabelText('Projektbeschreibung')).toHaveAttribute('maxlength', '10000');
});
it('sends end date, project site and multiline description without replacing them with customer data', async () => {
  render(<Harness />); fill();
  fireEvent.change(screen.getByLabelText('Enddatum (geplant)'), { target: { value: '2026-12-31' } });
  fireEvent.change(screen.getByLabelText('Standort'), { target: { value: 'Baustelle 7, Kassel' } });
  fireEvent.change(screen.getByLabelText('Projektbeschreibung'), { target: { value: 'Montage\nNach Zeichnung' } });
  submit(); await waitFor(() => expect(state.isCreatingProject).toBe(false));
  expect(ProjectService.create).toHaveBeenCalledWith(expect.objectContaining({ endDate: '2026-12-31', address: 'Baustelle 7, Kassel', description: 'Montage\nNach Zeichnung' }));
});
it('displays persisted project details independently of billing and delivery addresses after reload', () => {
  const row = normalizeProjectOverview({ id: 'p1', name: 'Fixture', customerName: 'Customer master', customerAddress: 'Billing 1', deliveryAddress: 'Delivery 2',
    address: 'Project site 3', description: 'Montage\nNach Zeichnung', startDate: '2026-10-12T00:00:00.000Z', endDate: '2026-12-31T00:00:00.000Z' });
  expect(row).toMatchObject({ location: 'Project site 3', address: 'Project site 3', customerAddress: 'Billing 1', description: 'Montage\nNach Zeichnung', endDate: '2026-12-31' });
});
it('guards rapid duplicate submissions synchronously and freezes every input while saving', async () => {
  let finish!: (row: any) => void; jest.mocked(ProjectService.create).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  render(<Harness />); fill(); const save = state.handleCreateProject;
  let pending!: Promise<void>; act(() => { pending = save(); void save(); });
  expect(ProjectService.create).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Projektname')).toBeDisabled(); expect(screen.getByLabelText('Projektbeschreibung')).toBeDisabled(); expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeDisabled();
  submit(); expect(ProjectService.create).toHaveBeenCalledTimes(1);
  await act(async () => { finish({ id: 'saved' }); await pending; }); expect(screen.getByLabelText('Projektname')).not.toBeDisabled();
});
it('retains all entered data after an uncertain save and never automatically retries', async () => {
  jest.mocked(ProjectService.create).mockRejectedValue(new Error('synthetic timeout')); const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  try { render(<Harness />); fill(); submit(); await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining('Projektliste prüfen') })));
    expect(screen.getByLabelText('Projektname')).toHaveValue('Fixture project'); expect(state.newProjectForm.customerId).toBe('c1'); expect(ProjectService.create).toHaveBeenCalledTimes(1); expect(refetch).not.toHaveBeenCalled();
  } finally { log.mockRestore(); }
});
it.each(['rejected', 'query-error'])('does not label a confirmed save as failed when list refresh is %s', async mode => {
  if (mode === 'rejected') refetch.mockRejectedValue(new Error('refresh failed')); else refetch.mockResolvedValue({ error: new Error('refresh failed') });
  render(<Harness />); fill(); submit(); await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Projekt gespeichert – Liste noch nicht aktualisiert' })));
  expect(ProjectService.create).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Projektname')).toHaveValue(''); expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ title: 'Fehler' }));
});
it('clears form/customer/favorites/search on account change and rejects a saved previous-account callback', async () => {
  const view = render(<Harness />); fill('Private A'); const oldSave = state.handleCreateProject;
  act(() => { state.toggleFavoriteProject('p1'); state.setSearchTerm('Private A'); state.setStatusFilter('active'); });
  mockUser = { ...mockUser, organizationId: 'org-b' }; view.rerender(<Harness />);
  expect(state.newProjectForm.name).toBe(''); expect(state.newProjectForm.customerId).toBe(''); expect(state.favoriteProjectIdSet.size).toBe(0); expect(state.searchTerm).toBe(''); expect(state.statusFilter).toBe('all'); expect(openProject).toHaveBeenCalledWith(null);
  await act(async () => oldSave()); expect(ProjectService.create).not.toHaveBeenCalled();
});
it('a delayed previous-firm save cannot clear the new form, release its lock, show a toast or refetch it', async () => {
  let finishA!: (row: any) => void; let finishB!: (row: any) => void;
  jest.mocked(ProjectService.create).mockImplementationOnce(() => new Promise(resolve => { finishA = resolve; })).mockImplementationOnce(() => new Promise(resolve => { finishB = resolve; }));
  const view = render(<Harness />); fill('Private A'); let pendingA!: Promise<void>; act(() => { pendingA = state.handleCreateProject(); });
  mockUser = { ...mockUser, organizationId: 'org-b' }; view.rerender(<Harness />); fill('Private B'); let pendingB!: Promise<void>; act(() => { pendingB = state.handleCreateProject(); });
  await act(async () => { finishA({ id: 'a' }); await pendingA; });
  expect(screen.getByLabelText('Projektname')).toHaveValue('Private B'); expect(state.isCreatingProject).toBe(true); expect(toast).not.toHaveBeenCalled(); expect(refetch).not.toHaveBeenCalled();
  await act(async () => { finishB({ id: 'b' }); await pendingB; }); expect(refetch).toHaveBeenCalledTimes(1); expect(toast).toHaveBeenCalledTimes(1);
});
it('does not announce a save or refresh after unmount', async () => {
  let finish!: (row: any) => void; jest.mocked(ProjectService.create).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = render(<Harness />); fill(); let pending!: Promise<void>; act(() => { pending = state.handleCreateProject(); }); view.unmount();
  await act(async () => { finish({ id: 'a' }); await pending; }); expect(toast).not.toHaveBeenCalled(); expect(refetch).not.toHaveBeenCalled();
});
it.each(['USER', 'GUEST', 'no-firm', 'loading', 'signed-out', 'inactive'])('does not create a project without an active commercial account: %s', async role => {
  if (role === 'no-firm') mockUser.organizationId = ''; else mockUser.role = role;
  if (role === 'loading') { mockUser.role = 'MANAGER'; mockLoading = true; }
  if (role === 'signed-out') { mockUser.role = 'MANAGER'; mockAuthenticated = false; }
  if (role === 'inactive') { mockUser.role = 'MANAGER'; mockUser.status = 'SUSPENDED'; }
  render(<Harness />); fill(); submit(); await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining('Projektberechtigung') }))); expect(ProjectService.create).not.toHaveBeenCalled();
});
