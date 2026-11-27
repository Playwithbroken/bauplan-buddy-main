import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import PersonalAgenda from './PersonalAgenda';
import { getPersonalAgenda, getAgendaOptions, createAgendaEntry, changeAgendaStatus, berlinToday } from '@/services/api/personalAgenda.api';
import { agendaEntryFixture, agendaOptionsFixture, agendaReportFixture } from '@/services/api/personalAgenda.api.fixture';
let mockUser: { id: string; organizationId: string; role: string } | null = null;
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('react-router-dom', () => ({ Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a> }));
jest.mock('@/services/api/personalAgenda.api', () => ({ ...jest.requireActual('@/services/api/personalAgenda.api'), getPersonalAgenda: jest.fn(), getAgendaOptions: jest.fn(), createAgendaEntry: jest.fn(), changeAgendaStatus: jest.fn() }));
const get = getPersonalAgenda as jest.Mock, options = getAgendaOptions as jest.Mock, create = createAgendaEntry as jest.Mock, change = changeAgendaStatus as jest.Mock;
beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(new Date('2026-10-04T08:00:00Z'));
  Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: jest.fn(() => 'request-key-a') });
  mockUser = { id: 'user-a', organizationId: 'org-a', role: 'MANAGER' };
  get.mockReset().mockImplementation((organizationId, viewerId, date, scope) => Promise.resolve(agendaReportFixture({ organizationId, viewerId, date, scope, entries: [agendaEntryFixture({ date })] })));
  options.mockReset().mockResolvedValue(agendaOptionsFixture()); create.mockReset().mockResolvedValue(agendaEntryFixture()); change.mockReset().mockResolvedValue(agendaEntryFixture({ status: 'COMPLETED', version: 2, changeReason: 'Abgeschlossen' }));
});
afterEach(() => { jest.useRealTimers(); });
it('shows real personal open appointments after login, not completed items or a company selector', async () => {
  get.mockResolvedValue(agendaReportFixture({ entries: [agendaEntryFixture(), agendaEntryFixture({ id: 'a2', title: 'Erledigter Termin', status: 'COMPLETED', changeReason: 'Fertig', version: 2 })] }));
  render(<PersonalAgenda />); await screen.findByText('Baustellenbegehung');
  expect(screen.getByRole('heading', { name: 'Heute auf Ihrer Agenda' })).toBeInTheDocument();
  expect(get).toHaveBeenCalledWith('org-a', 'user-a', '2026-10-04', 'SELF', expect.objectContaining({ signal: expect.anything() }));
  expect(screen.queryByText('Erledigter Termin')).not.toBeInTheDocument(); expect(screen.queryByLabelText('Agenda-Sichtbereich')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Termine öffnen' })).toHaveAttribute('href', '/calendar');
});
it('fails closed, clears previous data and retries explicitly without calling an editor or local source', async () => {
  render(<PersonalAgenda />); await screen.findByText('Baustellenbegehung'); get.mockRejectedValueOnce(new Error('503'));
  fireEvent.click(screen.getByRole('button', { name: 'Agenda aktualisieren' })); await screen.findByRole('alert');
  expect(screen.queryByText('Baustellenbegehung')).not.toBeInTheDocument(); expect(screen.queryByText(/Heute sind keine offenen/)).not.toBeInTheDocument();
  expect(options).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: 'Agenda erneut laden' })); await screen.findByText('Baustellenbegehung');
});
it('only labels a successful empty response as no appointments', async () => {
  get.mockResolvedValue(agendaReportFixture({ entries: [] })); render(<PersonalAgenda />);
  await screen.findByText('Heute sind keine offenen zentralen Termine für Sie hinterlegt.');
});
it.each(['USER', 'GUEST'])('does not offer the company agenda to %s', async role => {
  mockUser!.role = role; render(<PersonalAgenda full />);
  if (role === 'USER') await screen.findByText('Baustellenbegehung'); else expect(get).not.toHaveBeenCalled();
  expect(screen.queryByLabelText('Agenda-Sichtbereich')).not.toBeInTheDocument();
});
it('only fetches company scope after an explicit manager selection', async () => {
  render(<PersonalAgenda full />); await screen.findByText('Baustellenbegehung');
  expect(get).toHaveBeenLastCalledWith('org-a', 'user-a', '2026-10-04', 'SELF', expect.anything());
  fireEvent.change(screen.getByLabelText('Agenda-Sichtbereich'), { target: { value: 'COMPANY' } });
  await waitFor(() => expect(get).toHaveBeenLastCalledWith('org-a', 'user-a', '2026-10-04', 'COMPANY', expect.anything()));
  await screen.findByText(/Firmenagenda · alle zentralen/);
});
it('discards stale responses and forms on company/account/role changes and logout', async () => {
  let resolveOld!: (value: unknown) => void; get.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
  const view = render(<PersonalAgenda full />); const oldSignal = get.mock.calls[0][4].signal as AbortSignal;
  mockUser = { id: 'user-b', organizationId: 'org-b', role: 'USER' }; view.rerender(<PersonalAgenda full />); await screen.findByText('Baustellenbegehung');
  expect(oldSignal.aborted).toBe(true);
  await act(async () => { resolveOld(agendaReportFixture({ entries: [agendaEntryFixture({ title: 'Fremder alter Termin' })] })); });
  expect(screen.queryByText('Fremder alter Termin')).not.toBeInTheDocument();
  mockUser = null; view.rerender(<PersonalAgenda full />); expect(screen.queryByText('Baustellenbegehung')).not.toBeInTheDocument();
});
it('uses Berlin midnight, including summer time, and reloads today on focus', async () => {
  expect(berlinToday(new Date('2026-07-01T22:01:00Z'))).toBe('2026-07-02');
  expect(berlinToday(new Date('2026-12-01T23:01:00Z'))).toBe('2026-12-02');
  jest.setSystemTime(new Date('2026-10-04T21:59:00Z')); render(<PersonalAgenda />); await screen.findByText('Baustellenbegehung');
  jest.setSystemTime(new Date('2026-10-04T22:01:00Z')); fireEvent(window, new Event('focus'));
  await waitFor(() => expect(get).toHaveBeenLastCalledWith('org-a', 'user-a', '2026-10-05', 'SELF', expect.anything()));
});
async function openEditor() {
  await screen.findByText('Baustellenbegehung'); fireEvent.click(screen.getByRole('button', { name: 'Termin erstellen' }));
  return screen.findByLabelText('Termintitel');
}
it('creates a project-linked appointment with explicit assignees, preserving the idempotency key on a failed retry', async () => {
  create.mockRejectedValueOnce(new Error('503')); render(<PersonalAgenda full />); const title = await openEditor();
  fireEvent.change(title, { target: { value: '  Einbau prüfen  ' } }); fireEvent.change(screen.getByLabelText('Projekt des neuen Termins'), { target: { value: 'p1' } });
  fireEvent.click(screen.getByLabelText('Projektleitung Weber')); await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Termin zentral speichern' })); });
  await screen.findByRole('alert'); expect(title).toHaveValue('  Einbau prüfen  ');
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Termin zentral speichern' })); }); await screen.findByText(/^Termin für .* zentral gespeichert\./);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Agenda aktualisieren' })).not.toBeDisabled());
  expect(create).toHaveBeenCalledTimes(2); expect(create.mock.calls[0][0]).toEqual(create.mock.calls[1][0]);
  expect(create.mock.calls[0][0]).toEqual(expect.objectContaining({ title: 'Einbau prüfen', date: '2026-10-04', projectId: 'p1', assigneeIds: ['e1', 'e2'], requestKey: 'request-key-a' }));
});
it('reports an unavailable person picker without endless loading, and supports an explicit retry', async () => {
  options.mockRejectedValueOnce(new Error('503')); render(<PersonalAgenda full />);
  await screen.findByText('Baustellenbegehung'); fireEvent.click(screen.getByRole('button', { name: 'Termin erstellen' }));
  await screen.findByRole('alert'); expect(screen.queryByText('Mitarbeiter und Projekte werden geladen …')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Auswahl erneut laden' })); await screen.findByLabelText('Termintitel'); expect(create).not.toHaveBeenCalled();
});
it('persists native date/time input events, does not reset them on another field change, and requires a valid range', async () => {
  render(<PersonalAgenda full />); await openEditor();
  fireEvent.input(screen.getByLabelText('Datum des neuen Termins'), { target: { value: '2026-10-10' } });
  fireEvent.input(screen.getByLabelText('Terminbeginn'), { target: { value: '18:00' } });
  fireEvent.input(screen.getByLabelText('Terminende'), { target: { value: '18:30' } });
  fireEvent.change(screen.getByLabelText('Termintitel'), { target: { value: 'Montage nachmittags' } });
  expect(screen.getByLabelText('Terminbeginn')).toHaveValue('18:00'); expect(screen.getByLabelText('Terminende')).toHaveValue('18:30');
  fireEvent.input(screen.getByLabelText('Terminende'), { target: { value: '17:00' } }); expect(screen.getByRole('button', { name: 'Termin zentral speichern' })).toBeDisabled();
  fireEvent.input(screen.getByLabelText('Terminende'), { target: { value: '18:30' } }); await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Termin zentral speichern' })); });
  await waitFor(() => expect(create).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-10-10', startTime: '18:00', endTime: '18:30' })));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Agenda aktualisieren' })).not.toBeDisabled());
});
it('requires a reason and sends the loaded version for an explicit completion', async () => {
  render(<PersonalAgenda full />); await screen.findByText('Baustellenbegehung');
  fireEvent.click(screen.getByRole('button', { name: 'Termin Baustellenbegehung erledigen' }));
  expect(screen.getByRole('button', { name: 'Terminstatus bestätigen' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Vermerk zur Terminänderung'), { target: { value: 'Abgeschlossen' } });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Terminstatus bestätigen' })); }); await screen.findByText('Terminstatus zentral aktualisiert.');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Agenda aktualisieren' })).not.toBeDisabled());
  expect(change).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1', version: 1 }), 'COMPLETED', 'Abgeschlossen');
});
it('does not offer status changes on a manager-created assigned appointment without canManage', async () => {
  mockUser!.role = 'USER'; get.mockResolvedValue(agendaReportFixture({ canReadCompany: false, entries: [agendaEntryFixture({ canManage: false })] }));
  render(<PersonalAgenda full />); await screen.findByText('Baustellenbegehung'); expect(screen.queryByRole('button', { name: /erledigen/ })).not.toBeInTheDocument();
});
