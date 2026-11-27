import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import PersonalProjectLabor from './PersonalProjectLabor';
import { getPersonalLabor, createPersonalLabor, cancelPersonalLabor, type PersonalLaborReport } from '@/services/api/personalLabor.api';
import { ApiError } from '@/services/apiClient';
let mockAuth = { user: { id: 'actor-user', organizationId: 'org-a', role: 'USER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn() }, ApiError: class extends Error { statusCode: number; constructor(message: string, statusCode: number) { super(message); this.statusCode = statusCode; } } }));
jest.mock('@/services/api/personalLabor.api', () => ({ ...jest.requireActual('@/services/api/personalLabor.api'), getPersonalLabor: jest.fn(), createPersonalLabor: jest.fn(), cancelPersonalLabor: jest.fn() }));
const get = jest.mocked(getPersonalLabor), create = jest.mocked(createPersonalLabor), cancel = jest.mocked(cancelPersonalLabor), dirty = jest.fn(), editing = jest.fn();
let report: PersonalLaborReport, number = 0;
const element = () => <PersonalProjectLabor projectId="p1" disabled={false} onDirtyChange={dirty} onEditingChange={editing} />;
const view = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity, gcTime: 0 } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...render(element(), { wrapper }), client };
};
beforeEach(() => {
  jest.resetAllMocks(); sessionStorage.clear(); number = 0; mockAuth = { user: { id: 'actor-user', organizationId: 'org-a', role: 'USER', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false };
  Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: jest.fn(() => `own-key-${++number}`) });
  report = { schemaVersion: 1, source: 'central_personal_labor', scope: 'SELF', organizationId: 'org-a', projectId: 'p1', viewerId: 'actor-user', employeeId: 'u1', asOfDate: '2026-10-16', generatedAt: '2026-10-16T09:00:00Z', canCreate: true,
    approvedMinutes: 0, pendingMinutes: 60, tasks: [{ id: 'task-a', title: 'Eigene Montage', status: 'TODO' }], entries: [{ id: 'e1', projectId: 'p1', employeeId: 'u1', employeeName: 'Worker A', workDate: '2026-10-15', minutes: 60, activity: 'Eigene Arbeit', status: 'PENDING', version: 1, createdAt: '2026-10-15T09:00:00Z', approvedAt: null, cancelledAt: null, cancellationReason: null, ownRequestKey: 'old-request', canCancel: true }] };
  get.mockImplementation(async () => report); create.mockImplementation(async (_id, _employee, draft) => ({ ...report.entries[0], workDate: draft.workDate, minutes: draft.minutes, activity: draft.activity }));
  cancel.mockImplementation(async () => ({ ...report.entries[0], status: 'CANCELLED', version: 2, cancelledAt: '2026-10-16T10:00:00Z', cancellationReason: 'Correction' }));
});
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fill = async () => { fireEvent.click(await screen.findByRole('button', { name: 'Eigene Arbeitszeit erfassen' })); change('Meine Arbeitsdauer', '2:30'); change('Meine Tätigkeit', 'Montage geleistet'); change('Meine Aufgabe', 'task-a'); };
const submit = () => fireEvent.submit(screen.getByRole('button', { name: 'Meine Zeit speichern' }).closest('form')!);
it('shows own time and a phone-friendly card list without employee, price or approval controls', async () => {
  view(); await screen.findByText('Eigene Arbeit'); expect(screen.queryByLabelText(/Kostensatz|Mitarbeiter/)).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: /freigeben/i })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Eigene Arbeitszeit erfassen' })); expect(screen.getByLabelText('Meine Arbeitsdauer')).toHaveValue(''); expect(screen.getByLabelText('Meine Aufgabe')).toHaveValue(''); expect(screen.getByText(/keine Offline-Synchronisation/)).toBeInTheDocument();
});
it('writes current own project, explicit minutes and optional task with no employee or financial fields', async () => {
  view(); await fill(); submit(); await screen.findByText(/Eigene Arbeitszeit zentral erfasst/);
  expect(create).toHaveBeenCalledWith('p1', 'u1', { workDate: '2026-10-16', minutes: 150, activity: 'Montage geleistet', taskId: 'task-a', requestKey: 'own-key-1' }); expect(dirty).toHaveBeenCalledWith(true);
});
it.each(['0', '24:01', '0,01', '-1'])('rejects invalid or fractional-minute duration: %s', async duration => {
  view(); await fill(); change('Meine Arbeitsdauer', duration); submit(); expect(create).not.toHaveBeenCalled(); expect(screen.getByRole('alert')).toHaveTextContent('Arbeitsdauer minutengenau');
});
it('keeps one immutable attempt after an uncertain write; repeat sends identical payload/key and cannot double-submit', async () => {
  create.mockRejectedValueOnce(new Error('unknown')); view(); await fill(); submit(); await screen.findByText(/Speicherung nicht bestätigt/); expect(screen.getByLabelText('Meine Tätigkeit')).toBeDisabled();
  const first = create.mock.calls[0][2]; let finish!: (value: any) => void; create.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const repeat = screen.getByRole('button', { name: 'Unveränderte Buchung erneut senden' }); fireEvent.click(repeat); fireEvent.click(repeat); await waitFor(() => expect(create).toHaveBeenCalledTimes(2)); expect(create.mock.calls[1][2]).toEqual(first);
  await act(async () => finish({ ...report.entries[0], ...first })); await screen.findByText(/Eigene Arbeitszeit zentral erfasst/);
});
it('a missing record after refresh does not unfreeze an uncertain attempt or allow a fresh key', async () => {
  create.mockRejectedValueOnce(new Error('unknown')); view(); await fill(); submit(); await screen.findByText(/Speicherung nicht bestätigt/); fireEvent.click(screen.getByRole('button', { name: 'Meine Zeiten aktualisieren' }));
  await screen.findByText(/Buchung noch nicht nachgewiesen/); expect(screen.getByLabelText('Meine Tätigkeit')).toBeDisabled(); expect(create).toHaveBeenCalledTimes(1);
});
it('reconciles lost creation confirmation from an own-created replay key after explicit reload', async () => {
  create.mockRejectedValueOnce(new Error('unknown')); view(); await fill(); submit(); await screen.findByText(/Speicherung nicht bestätigt/);
  const attempt = create.mock.calls[0][2]; report = { ...report, pendingMinutes: 210, entries: [...report.entries, { ...report.entries[0], id: 'e2', workDate: attempt.workDate, minutes: attempt.minutes, activity: attempt.activity, ownRequestKey: attempt.requestKey }] };
  fireEvent.click(screen.getByRole('button', { name: 'Meine Zeiten aktualisieren' })); await screen.findByText(/Buchung zentral nachgewiesen/); expect(screen.queryByRole('button', { name: 'Unveränderte Buchung erneut senden' })).not.toBeInTheDocument(); expect(create).toHaveBeenCalledTimes(1);
});
it('does not clear an uncertain draft if the same source key has different evidence', async () => {
  create.mockRejectedValueOnce(new Error('unknown')); view(); await fill(); submit(); await screen.findByText(/Speicherung nicht bestätigt/);
  report = { ...report, entries: [{ ...report.entries[0], ownRequestKey: create.mock.calls[0][2].requestKey }] };
  fireEvent.click(screen.getByRole('button', { name: 'Meine Zeiten aktualisieren' })); await screen.findByText(/Inhalt weicht ab/);
  expect(screen.getByLabelText('Meine Tätigkeit')).toHaveValue('Montage geleistet'); expect(screen.getByLabelText('Meine Tätigkeit')).toBeDisabled(); expect(create).toHaveBeenCalledTimes(1);
});
it('restores a scoped uncertain draft and its original request key after guarded close/unmount', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    create.mockRejectedValueOnce(new Error('unknown')); const first = view(); await fill(); submit(); await screen.findByText(/Speicherung nicht bestätigt/); await screen.findByText(/Formular in dieser Sitzung zwischengesichert/);
    fireEvent.click(screen.getByRole('button', { name: 'Eigene Erfassung schließen' })); expect(screen.getByLabelText('Meine Aufgabe')).toHaveValue('task-a'); confirm.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Eigene Erfassung schließen' })); first.unmount();
    view(); fireEvent.click(await screen.findByRole('button', { name: 'Eigene Arbeitszeit erfassen' })); fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    expect(screen.getByLabelText('Meine Aufgabe')).toHaveValue('task-a'); expect(screen.getByLabelText('Meine Tätigkeit')).toBeDisabled(); fireEvent.click(screen.getByRole('button', { name: 'Unveränderte Buchung erneut senden' }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2)); expect(create.mock.calls[1][2].requestKey).toBe(create.mock.calls[0][2].requestKey);
  } finally { confirm.mockRestore(); }
});
it('preserves a confirmed save notice after a failed list refresh', async () => {
  view(); await fill(); get.mockRejectedValueOnce(new Error('503')); submit(); await screen.findByText(/Buchung bestätigt – Liste noch nicht aktualisiert/); expect(screen.queryByText(/Speicherung nicht bestätigt/)).not.toBeInTheDocument();
});
it('stale reads retain input but block new creates, without a zero fallback', async () => {
  view(); await fill(); get.mockRejectedValueOnce(new Error('503')); fireEvent.click(screen.getByRole('button', { name: 'Meine Zeiten aktualisieren' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Zuletzt geladene eigene Zeiten'); expect(screen.getByLabelText('Meine Tätigkeit')).toHaveValue('Montage geleistet'); submit(); expect(create).not.toHaveBeenCalled();
});
it('cancels only own pending time with the current version and preserves the record', async () => {
  view(); fireEvent.click(await screen.findByRole('button', { name: 'Eigene Buchung e1 prüfen' })); change('Mein Stornogrund', 'Correction'); fireEvent.click(screen.getByRole('button', { name: 'Meine offene Zeit stornieren' }));
  await screen.findByText(/Eigene offene Buchung storniert/); expect(cancel).toHaveBeenCalledWith('p1', 'u1', expect.objectContaining({ id: 'e1', version: 1 }), 'Correction');
});
it('a refreshed approval blocks stale own cancellation and does not expose a cost', async () => {
  view(); fireEvent.click(await screen.findByRole('button', { name: 'Eigene Buchung e1 prüfen' })); change('Mein Stornogrund', 'Correction');
  report = { ...report, approvedMinutes: 60, pendingMinutes: 0, entries: [{ ...report.entries[0], status: 'APPROVED', version: 2, approvedAt: '2026-10-16T10:00:00Z', canCancel: false }] };
  fireEvent.click(screen.getByRole('button', { name: 'Meine Zeiten aktualisieren' })); await screen.findByText(/Buchung wurde inzwischen geändert/); expect(screen.getByRole('button', { name: 'Meine offene Zeit stornieren' })).toBeDisabled(); expect(cancel).not.toHaveBeenCalled();
});
it('restores an uncertain own cancellation with its original version and reconciles a lost confirmation', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    cancel.mockRejectedValueOnce(new Error('unknown')); const first = view(); fireEvent.click(await screen.findByRole('button', { name: 'Eigene Buchung e1 prüfen' }));
    change('Mein Stornogrund', 'Correction'); fireEvent.click(screen.getByRole('button', { name: 'Meine offene Zeit stornieren' }));
    await screen.findByText(/Storno nicht bestätigt/); expect(screen.getByLabelText('Mein Stornogrund')).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Stornoprüfung beenden' })); first.unmount();
    view(); fireEvent.click(await screen.findByRole('button', { name: 'Eigene Buchung e1 prüfen' })); fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    expect(screen.getByLabelText('Mein Stornogrund')).toHaveValue('Correction'); expect(screen.getByLabelText('Mein Stornogrund')).toBeDisabled();
    report = { ...report, pendingMinutes: 0, entries: [{ ...report.entries[0], status: 'CANCELLED', version: 2, cancelledAt: '2026-10-16T10:00:00Z', cancellationReason: 'Correction', canCancel: false }] };
    fireEvent.click(screen.getByRole('button', { name: 'Meine Zeiten aktualisieren' })); await screen.findByText('Storno zentral nachgewiesen.');
    expect(cancel).toHaveBeenCalledTimes(1); expect(screen.queryByLabelText('Mein Stornogrund')).not.toBeInTheDocument();
  } finally { confirm.mockRestore(); }
});
it('retains close protection for an uncertain creation even after its editor is closed', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  try {
    create.mockRejectedValueOnce(new Error('unknown')); view(); await fill(); submit(); await screen.findByText(/Speicherung nicht bestätigt/);
    fireEvent.click(screen.getByRole('button', { name: 'Eigene Erfassung schließen' }));
    expect(screen.queryByLabelText('Meine Tätigkeit')).not.toBeInTheDocument(); expect(dirty).toHaveBeenLastCalledWith(true); expect(editing).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole('button', { name: 'Unveränderte Buchung erneut senden' })).toBeEnabled();
  } finally { confirm.mockRestore(); }
});
it('keeps own history available without permitting new entries after membership removal or archive', async () => {
  report.canCreate = false; report.tasks = []; view(); await screen.findByText('Eigene Arbeit'); expect(screen.getByText(/aktive Projektzuordnung fehlt/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Eigene Arbeitszeit erfassen' })).not.toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Eigene Buchung e1 prüfen' })).toBeEnabled();
});
it('blocks a removed task selection and never silently reassigns the recorded work', async () => {
  view(); await fill(); report = { ...report, tasks: [] }; fireEvent.click(screen.getByRole('button', { name: 'Meine Zeiten aktualisieren' }));
  await screen.findByText(/Gewählte Aufgabe nicht mehr verfügbar/); expect(screen.getByLabelText('Meine Aufgabe')).toHaveValue('task-a'); submit(); expect(create).not.toHaveBeenCalled();
  change('Meine Aufgabe', ''); submit(); await waitFor(() => expect(create).toHaveBeenCalledWith('p1', 'u1', expect.objectContaining({ taskId: null })));
});
it('lets a definite initial rejection be corrected without an automatic retry', async () => {
  create.mockRejectedValueOnce(new ApiError('Conflict', 409, 'labor_day_limit')); view(); await fill(); submit(); await screen.findByText(/Buchung abgewiesen/);
  expect(screen.getByLabelText('Meine Tätigkeit')).toBeEnabled(); expect(create).toHaveBeenCalledTimes(1);
  change('Meine Tätigkeit', 'Korrigiert'); submit(); await waitFor(() => expect(create).toHaveBeenCalledTimes(2)); expect(create.mock.calls[1][2].requestKey).toBe(create.mock.calls[0][2].requestKey);
});
it('shows unavailable data rather than empty history when the first personal read fails', async () => {
  get.mockRejectedValueOnce(new Error('503')); view(); expect(await screen.findByRole('alert')).toHaveTextContent('Eigene Zeiten nicht verfügbar');
  expect(screen.queryByText('Noch keine eigenen Zeitbuchungen in diesem Projekt.')).not.toBeInTheDocument(); expect(create).not.toHaveBeenCalled();
});
it.each(['firm', 'viewer', 'project', 'cost'])('rejects mismatched/private personal response: %s', async condition => {
  if (condition === 'firm') report.organizationId = 'org-b'; if (condition === 'viewer') report.viewerId = 'actor-other'; if (condition === 'project') report.projectId = 'p2'; if (condition === 'cost') Object.assign(report.entries[0], { laborCost: '99.00' });
  view(); expect(await screen.findByRole('alert')).toHaveTextContent('Eigene Zeiten nicht verfügbar'); expect(screen.queryByText('Eigene Arbeit')).not.toBeInTheDocument();
});
it.each(['MANAGER', 'GUEST', 'inactive', 'signed-out', 'loading'])('does not access the employee endpoint as %s', condition => {
  if (['MANAGER', 'GUEST'].includes(condition)) mockAuth.user.role = condition; if (condition === 'inactive') mockAuth.user.status = 'INACTIVE'; if (condition === 'signed-out') mockAuth.isAuthenticated = false; if (condition === 'loading') mockAuth.isLoading = true;
  view(); expect(get).not.toHaveBeenCalled(); expect(screen.queryByText('Meine Projektzeiten')).not.toBeInTheDocument();
});
it.each(['switch', 'unmount'])('late own creation after %s neither refreshes another account nor loses the earlier source', async condition => {
  let finish!: (value: any) => void; create.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); const page = view(); const invalidate = jest.spyOn(page.client, 'invalidateQueries'); await fill(); submit(); await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
  if (condition === 'unmount') page.unmount(); else { mockAuth.user = { ...mockAuth.user, id: 'actor-other', organizationId: 'org-b' }; report = { ...report, viewerId: 'actor-other', organizationId: 'org-b' }; page.rerender(element()); await screen.findByText('Eigene Arbeit'); }
  await act(async () => finish(report.entries[0])); expect(invalidate).not.toHaveBeenCalled(); expect(screen.queryByText(/Eigene Arbeitszeit zentral erfasst/)).not.toBeInTheDocument();
});
