import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import CentralProjectLaborView from './CentralProjectLaborView';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { getProjectLaborReport, getLaborPeople, createLaborEntry, approveLaborEntry, cancelLaborEntry, assignLaborOfferPosition } from '@/services/api/projectLabor.api';
import { laborFixture } from '@/services/api/projectLabor.api.fixture';
import { getProjectTasks } from '@/services/api/projectTasks.api';
import { changeLaborExperience, getLaborExperience } from '@/services/api/laborExperience.api';
import { PositionExperienceReviewDialog } from './PositionExperienceReviewDialog';
let mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('@/services/api/projectTasks.api', () => ({ getProjectTasks: jest.fn() }));
jest.mock('@/services/api/laborExperience.api', () => ({ getLaborExperience: jest.fn(), changeLaborExperience: jest.fn() }));
jest.mock('@/services/api/projectLabor.api', () => ({ getProjectLaborReport: jest.fn(), getLaborPeople: jest.fn(), createLaborEntry: jest.fn(),
  approveLaborEntry: jest.fn(), cancelLaborEntry: jest.fn(), assignLaborOfferPosition: jest.fn() }));
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
const get = getProjectLaborReport as jest.Mock, people = getLaborPeople as jest.Mock, create = createLaborEntry as jest.Mock, approve = approveLaborEntry as jest.Mock, cancel = cancelLaborEntry as jest.Mock;
beforeEach(() => {
  jest.clearAllMocks(); get.mockResolvedValue(laborFixture()); people.mockResolvedValue([{ id: 'e1', name: 'Labor Monteur' }]);
  sessionStorage.clear(); mockAuth = { user: { id: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
  jest.mocked(getProjectTasks).mockResolvedValue({ organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-a', scope: 'PROJECT', tasks: [{ id: 'task-a', title: 'Werkstatt', status: 'TODO' }, { id: 'task-c', title: 'Stornierte Montage', status: 'CANCELLED' }] } as never);
  create.mockResolvedValue({}); approve.mockResolvedValue({}); cancel.mockResolvedValue({});
  Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: jest.fn(() => 'synthetic-key') });
});
const view = () => render(<CentralProjectLaborView projectId="p1" organizationId="org-a" />);
it('requires explicit quantity and scope confirmation before releasing a labor experience', async () => {
  const candidate = { fingerprint: 'a'.repeat(64), title: 'Montage', unit: 'm', projectNumber: 'BV-1', quoteNumber: 'ANG-1',
    position: 1, quantity: '2', bookingCount: 1, bookedMinutes: 90, hoursPerUnit: '0.750' };
  const data = { organizationId: 'company', projectId: 'project', positionId: 'item', candidate };
  jest.mocked(getLaborExperience).mockResolvedValueOnce({ ...data, state: 'NONE', version: 0 })
    .mockResolvedValueOnce({ ...data, state: 'APPROVED', version: 1 });
  jest.mocked(changeLaborExperience).mockResolvedValue(undefined);
  render(<DialogManagerProvider><PositionExperienceReviewDialog projectId="project" organizationId="company" positionId="item"
    title="Montage" onClose={() => undefined} /></DialogManagerProvider>);
  expect(await screen.findByText('0,750 h je m')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Begründung'), { target: { value: 'Leistungsumfang geprüft' } });
  const submit = screen.getByRole('button', { name: 'Erfahrungswert freigeben' });
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: /Ausgeführte Menge, Einheit und Umfang/ }));
  fireEvent.click(submit);
  expect(await screen.findByText('Für Kalkulationen freigegeben')).toBeVisible();
  expect(changeLaborExperience).toHaveBeenCalledWith('project', 'item', {
    action: 'APPROVE', expectedVersion: 0, reason: 'Leistungsumfang geprüft', fingerprint: candidate.fingerprint, quantityConfirmed: true,
  }, expect.anything());
});
it('assigns a whole approved entry and compares it with the saved position without changing project costs', async () => {
  const report = { ...laborFixture(), offer: { quoteId: 'q1', quoteNumber: 'ANG-42', canAssign: true, positions: [
    { positionId: 'pos1', position: 1, title: 'Geländer', plannedMinutes: 480, plannedNet: '250.00' },
    { positionId: 'pos2', position: 2, title: 'Nebenarbeiten', plannedMinutes: null, plannedNet: null },
  ] } };
  const approved = { ...report.entries[0], quoteItemId: 'pos1', quoteAssignmentVersion: 1 };
  get.mockResolvedValueOnce(report).mockResolvedValueOnce({ ...report, entries: [approved, ...report.entries.slice(1)] });
  jest.mocked(assignLaborOfferPosition).mockResolvedValueOnce(approved);
  render(<DialogManagerProvider><CentralProjectLaborView projectId="p1" organizationId="org-a" /></DialogManagerProvider>);
  expect(await screen.findByText(/Ohne Zuordnung · 1 Buchung/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Position zuordnen' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Arbeitszeit einer Angebotsposition zuordnen' }));
  const confirm = dialog.getByRole('button', { name: 'Zuordnung speichern' });
  expect(confirm).toBeDisabled();
  fireEvent.change(dialog.getByLabelText('Angebotsposition'), { target: { value: 'pos1' } });
  fireEvent.click(confirm);
  await screen.findByText('Arbeitszeit der Angebotsposition zugeordnet.');
  expect(assignLaborOfferPosition).toHaveBeenCalledWith('p1', expect.objectContaining({ id: 't1', version: 2 }), 'pos1');
  const comparison = within(await screen.findByRole('region', { name: 'Arbeitskosten je Angebotsposition' }));
  expect(await comparison.findByText(/36,96/)).toBeVisible();
  expect(comparison.getByText('Keine Kalkulationsgrundlage')).toBeVisible();
  expect(comparison.getByText('Keine freigegebene Buchung zugeordnet')).toBeVisible();
  expect(comparison.queryByText(/Ohne Zuordnung/)).toBeNull();
  expect(screen.getByText('Freigegebene interne Kosten').parentElement).toHaveTextContent('286,96 €');
});
it('does not classify a read-only time-status filter as an unsaved labor entry in the real window', async () => {
  const change = jest.fn(); const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    render(<DialogManagerProvider><DocumentDialog open onOpenChange={change} title="Arbeitszeitnachweise" description="Interne Nachweise" footer={null} cancelLabel="Nachweise schließen"><CentralProjectLaborView projectId="p1" organizationId="org-a" /></DocumentDialog></DialogManagerProvider>);
    await screen.findByText('Geländer montiert'); fireEvent.change(screen.getByLabelText('Arbeitszeiten filtern'), { target: { value: 'ALL' } });
    fireEvent.click(screen.getByRole('button', { name: 'Nachweise schließen', exact: true }));
    expect(change).toHaveBeenCalledWith(false); expect(confirm).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled(); expect(approve).not.toHaveBeenCalled(); expect(cancel).not.toHaveBeenCalled();
  } finally { confirm.mockRestore(); }
});
it('still guards actual labor form input after excluding only the read-only status filter', async () => {
  const change = jest.fn(); const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    render(<DialogManagerProvider><DocumentDialog open onOpenChange={change} title="Arbeitszeiteingabe" description="Interne Erfassung" footer={null} cancelLabel="Erfassung beenden"><CentralProjectLaborView projectId="p1" organizationId="org-a" /></DocumentDialog></DialogManagerProvider>);
    await screen.findByText('Geländer montiert'); fireEvent.click(screen.getByRole('button', { name: 'Arbeitszeit erfassen', exact: true }));
    fireEvent.change(screen.getByLabelText('Tätigkeit der zentralen Arbeitszeit'), { target: { value: 'Nicht gespeicherte Montage' } });
    fireEvent.click(screen.getByRole('button', { name: 'Erfassung beenden', exact: true }));
    expect(confirm).toHaveBeenCalledTimes(1); expect(change).not.toHaveBeenCalled();
    confirm.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Erfassung beenden', exact: true }));
    expect(change).toHaveBeenCalledWith(false); expect(create).not.toHaveBeenCalled();
  } finally { confirm.mockRestore(); }
});
it('shows only approved internal costs and explicitly unvalued pending time', async () => {
  view(); await screen.findByText('Geländer montiert'); expect(screen.getAllByText('286,96 €')).toHaveLength(2);
  expect(screen.getByText('Offene Nacharbeit')).toBeInTheDocument(); expect(screen.getAllByText('Nicht bewertet')).toHaveLength(2);
  expect(screen.getByText(/keine Lohnabrechnung/)).toBeInTheDocument(); expect(screen.getByText(/Manuelle Kosten/)).toBeInTheDocument();
});
it('requires explicit internal rate, uses exact version and refreshes after confirmation', async () => {
  view(); await screen.findByText('Offene Nacharbeit'); fireEvent.click(screen.getByRole('button', { name: 'Arbeitszeit t2 freigeben' }));
  const confirm = screen.getByRole('button', { name: 'Kosten verbindlich freigeben' }); expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Interner Kostensatz in EUR pro Stunde'), { target: { value: '35,5678' } }); expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Interner Kostensatz in EUR pro Stunde'), { target: { value: '35,50' } }); fireEvent.click(confirm);
  await waitFor(() => expect(approve).toHaveBeenCalledWith('p1', expect.objectContaining({ id: 't2', version: 1 }), '35.50'));
  await screen.findByText('Arbeitszeit mit internem Kostensatz freigegeben.'); expect(get).toHaveBeenCalledTimes(2);
});
it('requires a cancellation reason and preserves source instead of deleting', async () => {
  view(); await screen.findByText('Geländer montiert'); fireEvent.click(screen.getByRole('button', { name: 'Arbeitszeit t1 stornieren' }));
  const confirm = screen.getByRole('button', { name: 'Buchung verbindlich stornieren' }); expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Stornogrund der Arbeitszeit'), { target: { value: 'Anderes Bauvorhaben' } }); fireEvent.click(confirm);
  await waitFor(() => expect(cancel).toHaveBeenCalledWith('p1', expect.objectContaining({ id: 't1', version: 2 }), 'Anderes Bauvorhaben'));
});
it('retains same create key after unconfirmed network result and prevents fractional time', async () => {
  create.mockRejectedValue(new Error('Connection')); view(); await screen.findByText('Geländer montiert');
  fireEvent.click(screen.getByRole('button', { name: 'Arbeitszeit erfassen', exact: true }));
  fireEvent.change(screen.getByLabelText('Mitarbeiter für zentrale Arbeitszeit'), { target: { value: 'e1' } });
  fireEvent.change(screen.getByLabelText('Tätigkeit der zentralen Arbeitszeit'), { target: { value: 'Rahmen bauen' } });
  fireEvent.change(screen.getByLabelText('Dauer in Minuten'), { target: { value: '0.5' } }); expect(screen.getByRole('button', { name: 'Arbeitszeit speichern' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Dauer in Minuten'), { target: { value: '480' } }); fireEvent.click(screen.getByRole('button', { name: 'Arbeitszeit speichern' }));
  await screen.findByRole('alert'); fireEvent.click(screen.getByRole('button', { name: 'Arbeitszeit speichern' }));
  await waitFor(() => expect(create).toHaveBeenCalledTimes(2)); expect(create.mock.calls[0][1].requestKey).toEqual(create.mock.calls[1][1].requestKey);
  expect(screen.getByLabelText('Tätigkeit der zentralen Arbeitszeit')).toHaveValue('Rahmen bauen');
});
it('refresh failure removes previous totals and offers retry, not false zero costs', async () => {
  view(); await screen.findByText('Geländer montiert'); get.mockRejectedValueOnce(new Error('503'));
  fireEvent.click(screen.getByRole('button', { name: 'Arbeitszeiten aktualisieren' })); await screen.findByRole('alert');
  expect(screen.queryByText('Geländer montiert')).not.toBeInTheDocument(); expect(screen.queryByText('0,00 €')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Arbeitszeiten erneut laden' })); await screen.findByText('Geländer montiert');
});
it('company/project changes abort prior reads and ignore late results', async () => {
  let resolve!: (value: unknown) => void; get.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const result = view(); const oldSignal = get.mock.calls[0][2].signal; const next = laborFixture(); next.entries = []; next.approvedMinutes = next.pendingMinutes = 0; next.approvedLaborCost = '0.00';
  next.organizationId = 'org-b'; next.project.id = 'p2'; get.mockResolvedValueOnce(next);
  mockAuth.user = { ...mockAuth.user, organizationId: 'org-b' };
  result.rerender(<CentralProjectLaborView projectId="p2" organizationId="org-b" />); await screen.findByText('Keine Buchungen für diese Auswahl.');
  expect(oldSignal.aborted).toBe(true); await act(async () => resolve(laborFixture())); expect(screen.queryByText('Geländer montiert')).not.toBeInTheDocument();
});
it('confirmed approval refreshes the hours comparison even if its own next read fails', async () => {
  const saved = jest.fn(); render(<CentralProjectLaborView projectId="p1" organizationId="org-a" onSaved={saved} />); await screen.findByText('Offene Nacharbeit');
  get.mockRejectedValueOnce(new Error('refresh failed')); fireEvent.click(screen.getByRole('button', { name: 'Arbeitszeit t2 freigeben' }));
  fireEvent.change(screen.getByLabelText('Interner Kostensatz in EUR pro Stunde'), { target: { value: '35,50' } }); fireEvent.click(screen.getByRole('button', { name: 'Kosten verbindlich freigeben' }));
  await screen.findByRole('alert'); expect(saved).toHaveBeenCalledTimes(1); expect(saved).toHaveBeenCalledWith('p1'); expect(screen.getByText('Arbeitszeit mit internem Kostensatz freigegeben.')).toBeInTheDocument();
});
it('an unconfirmed cancellation does not invalidate the hours comparison or report a confirmed save', async () => {
  const saved = jest.fn(); cancel.mockRejectedValueOnce(new Error('unknown')); render(<CentralProjectLaborView projectId="p1" organizationId="org-a" onSaved={saved} />); await screen.findByText('Geländer montiert');
  fireEvent.click(screen.getByRole('button', { name: 'Arbeitszeit t1 stornieren' })); fireEvent.change(screen.getByLabelText('Stornogrund der Arbeitszeit'), { target: { value: 'Wrong project' } }); fireEvent.click(screen.getByRole('button', { name: 'Buchung verbindlich stornieren' }));
  await screen.findByRole('alert'); expect(saved).not.toHaveBeenCalled(); expect(screen.queryByText(/Buchung storniert. Der ursprüngliche/)).not.toBeInTheDocument();
});
const fillLabor = async (taskId = 'task-a') => {
  fireEvent.click(await screen.findByRole('button', { name: 'Arbeitszeit erfassen', exact: true }));
  fireEvent.change(screen.getByLabelText('Mitarbeiter für zentrale Arbeitszeit'), { target: { value: 'e1' } });
  fireEvent.change(screen.getByLabelText('Dauer in Minuten'), { target: { value: '45' } });
  fireEvent.change(screen.getByLabelText('Tätigkeit der zentralen Arbeitszeit'), { target: { value: 'Werkstattarbeit' } });
  if (taskId) fireEvent.change(screen.getByLabelText('Aufgabe der zentralen Arbeitszeit'), { target: { value: taskId } });
};
const submitLabor = () => fireEvent.submit(screen.getByRole('button', { name: 'Arbeitszeit speichern' }).closest('form')!);
it('requires conscious minutes and stores explicit optional task without selecting cancelled tasks', async () => {
  view(); fireEvent.click(await screen.findByRole('button', { name: 'Arbeitszeit erfassen', exact: true })); expect(screen.getByLabelText('Dauer in Minuten')).toHaveValue(null);
  expect(screen.queryByRole('option', { name: 'Stornierte Montage' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Mitarbeiter für zentrale Arbeitszeit'), { target: { value: 'e1' } });
  fireEvent.change(screen.getByLabelText('Dauer in Minuten'), { target: { value: '45' } }); fireEvent.change(screen.getByLabelText('Tätigkeit der zentralen Arbeitszeit'), { target: { value: 'Werkstattarbeit' } });
  fireEvent.change(screen.getByLabelText('Aufgabe der zentralen Arbeitszeit'), { target: { value: 'task-a' } }); submitLabor();
  await waitFor(() => expect(create).toHaveBeenCalledWith('p1', expect.objectContaining({ taskId: 'task-a', minutes: 45 })));
});
it('task-list failure permits only conscious project-only entry, not a guessed task', async () => {
  jest.mocked(getProjectTasks).mockRejectedValueOnce(new Error('503')); view(); await fillLabor(''); expect(screen.getByLabelText('Aufgabe der zentralen Arbeitszeit')).toBeDisabled();
  submitLabor(); await waitFor(() => expect(create).toHaveBeenCalledWith('p1', expect.objectContaining({ taskId: null })));
});
it('keeps the idempotency key and task selection in a scoped draft after uncertain create and accidental close', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: jest.fn().mockReturnValueOnce('saved-task-key').mockReturnValue('new-task-key') });
  try {
    create.mockRejectedValueOnce(new Error('unknown')); const first = view(); await fillLabor(); submitLabor(); await screen.findByRole('alert');
    await screen.findByText(/Formular in dieser Sitzung zwischengesichert/); fireEvent.click(screen.getByRole('button', { name: 'Erfassung schließen' })); expect(screen.getByLabelText('Aufgabe der zentralen Arbeitszeit')).toHaveValue('task-a');
    confirm.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Erfassung schließen' })); first.unmount(); view(); fireEvent.click(await screen.findByRole('button', { name: 'Arbeitszeit erfassen', exact: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); expect(screen.getByLabelText('Aufgabe der zentralen Arbeitszeit')).toHaveValue('task-a'); submitLabor();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2)); expect(create.mock.calls[0][1].requestKey).toBe('saved-task-key'); expect(create.mock.calls[1][1].requestKey).toBe('saved-task-key');
  } finally { confirm.mockRestore(); }
});
it('restored unavailable task blocks save until the user explicitly changes the attribution', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    const first = view(); await fillLabor(); await screen.findByText(/Formular in dieser Sitzung zwischengesichert/); fireEvent.click(screen.getByRole('button', { name: 'Erfassung schließen' })); first.unmount();
    jest.mocked(getProjectTasks).mockResolvedValue({ organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-a', scope: 'PROJECT', tasks: [] } as never);
    view(); fireEvent.click(await screen.findByRole('button', { name: 'Arbeitszeit erfassen', exact: true })); fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ausgewählte Aufgabe ist nicht verfügbar'); submitLabor(); expect(create).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Aufgabe der zentralen Arbeitszeit'), { target: { value: '' } }); submitLabor(); await waitFor(() => expect(create).toHaveBeenCalledWith('p1', expect.objectContaining({ taskId: null })));
  } finally { confirm.mockRestore(); }
});
it('locks duplicate task-linked submits synchronously', async () => {
  let finish!: (value: unknown) => void; create.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); view(); await fillLabor(); submitLabor(); submitLabor();
  await waitFor(() => expect(create).toHaveBeenCalledTimes(1)); await act(async () => finish({})); await screen.findByText(/Arbeitszeit zentral erfasst/);
});
it.each(['switch', 'unmount'])('late linked time confirmation after %s does not affect the next account or its comparison', async condition => {
  const saved = jest.fn(); let finish!: (value: unknown) => void; create.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const page = render(<CentralProjectLaborView projectId="p1" organizationId="org-a" onSaved={saved} />); await fillLabor(); submitLabor(); await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  if (condition === 'unmount') page.unmount(); else { mockAuth.user = { ...mockAuth.user, id: 'actor-b', role: 'USER' }; page.rerender(<CentralProjectLaborView projectId="p1" organizationId="org-a" onSaved={saved} />); expect(screen.getByRole('alert')).toHaveTextContent('Aktives Führungskonto'); }
  await act(async () => finish({})); expect(saved).not.toHaveBeenCalled(); expect(screen.queryByText(/Arbeitszeit zentral erfasst/)).not.toBeInTheDocument();
});
