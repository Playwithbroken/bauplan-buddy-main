import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QuoteRevisionDialog } from './QuoteRevisionDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { quotesApi, type Quote } from '@/services/api/quotes.api';

let account = { id: 'manager-a', organizationId: 'company-a' }; let allowed = true;
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: account, hasRole: () => allowed }) }));
jest.mock('@/services/api/quotes.api', () => ({ quotesApi: { getById: jest.fn(), createRevision: jest.fn() } }));
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
const source: Quote = { id: 'source-a', number: 'ANG-2026-001', customerId: 'customer-a', customerName: 'Kunde A', projectName: 'Halle A', amount: 200, status: 'sent', date: '2026-10-08', validUntil: '2026-10-31', createdAt: '2026-10-08T10:00:00.000Z', updatedAt: '2026-10-09T10:00:00.000Z', editable: false, revisable: true, positions: [{ id: 'original-position', description: 'Montage', quantity: 2, unit: 'm', unitPrice: 100, total: 200 }] };
const revision = (reason: string): Quote => ({ ...source, id: 'revision-a', number: 'ANG-2026-002', status: 'draft', editable: true, previousRevision: { sourceQuoteId: source.id, sourceNumber: source.number, sourceVersion: source.updatedAt, reason, createdAt: '2026-10-09T11:00:00.000Z' } });
const props = () => ({ quoteId: source.id, open: true, onOpenChange: jest.fn(), onCreated: jest.fn() });
const show = (value = props()) => render(<DialogManagerProvider><QuoteRevisionDialog {...value} /></DialogManagerProvider>);
const fill = (value: string) => fireEvent.change(screen.getByLabelText('Änderungsgrund'), { target: { value } });
beforeAll(() => { let key = 0; Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: () => `synthetic-request-key-${++key}` }); });
beforeEach(() => { jest.clearAllMocks(); sessionStorage.clear(); account = { id: 'manager-a', organizationId: 'company-a' }; allowed = true; jest.mocked(quotesApi.getById).mockResolvedValue(source); jest.mocked(quotesApi.createRevision).mockImplementation(async (_, value) => revision(value.reason)); });
afterEach(() => jest.restoreAllMocks());

it('opening is read-only; a reason and explicit click create one request bound to the fresh original', async () => {
  const callbacks = props(); show(callbacks); await screen.findByLabelText('Änderungsgrund');
  expect(quotesApi.createRevision).not.toHaveBeenCalled(); expect(screen.getByRole('button', { name: 'Revision anlegen' })).toBeDisabled();
  fill('Umfang geändert'); fireEvent.click(screen.getByRole('button', { name: 'Revision anlegen' }));
  await waitFor(() => expect(callbacks.onCreated).toHaveBeenCalledWith('revision-a'));
  expect(quotesApi.createRevision).toHaveBeenCalledTimes(1);
  expect(jest.mocked(quotesApi.createRevision).mock.calls[0]).toEqual([source.id, expect.objectContaining({ expectedUpdatedAt: source.updatedAt, reason: 'Umfang geändert', confirmation: 'CREATE_QUOTE_REVISION', idempotencyKey: expect.any(String) })]);
  expect(callbacks.onOpenChange).toHaveBeenCalledWith(false);
});
it('double-click and close during a pending write cannot create another request', async () => {
  let resolve!: (quote: Quote) => void; jest.mocked(quotesApi.createRevision).mockReturnValue(new Promise(done => { resolve = done; }));
  const callbacks = props(); show(callbacks); await screen.findByLabelText('Änderungsgrund'); fill('Umfang geändert');
  const button = screen.getByRole('button', { name: 'Revision anlegen' }); fireEvent.click(button); fireEvent.click(button);
  expect(quotesApi.createRevision).toHaveBeenCalledTimes(1); expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeDisabled();
  fireEvent.keyDown(document, { key: 'Escape' }); expect(callbacks.onOpenChange).not.toHaveBeenCalled();
  await act(async () => resolve(revision('Umfang geändert')));
});
it('uncertain result keeps reason and repeats the identical request key, never a fresh creation', async () => {
  jest.mocked(quotesApi.createRevision).mockRejectedValueOnce(new Error('network'));
  const callbacks = props(); show(callbacks); await screen.findByLabelText('Änderungsgrund'); fill('Kundenwunsch');
  fireEvent.click(screen.getByRole('button', { name: 'Revision anlegen' })); await screen.findByText(/Die Erstellung wurde nicht bestätigt/);
  expect(screen.getByLabelText('Änderungsgrund')).toHaveValue('Kundenwunsch'); expect(screen.getByLabelText('Änderungsgrund')).toBeDisabled(); expect(callbacks.onCreated).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Erneut bestätigen' })); await waitFor(() => expect(callbacks.onCreated).toHaveBeenCalledWith('revision-a'));
  const calls = jest.mocked(quotesApi.createRevision).mock.calls; expect(calls[0]).toEqual(calls[1]);
});
it('a mismatched lineage or customer is not acknowledged as success', async () => {
  jest.mocked(quotesApi.createRevision).mockResolvedValue({ ...revision('Kundenwunsch'), customerId: 'foreign' });
  const callbacks = props(); show(callbacks); await screen.findByLabelText('Änderungsgrund'); fill('Kundenwunsch'); fireEvent.click(screen.getByRole('button', { name: 'Revision anlegen' }));
  await screen.findByText(/Die Erstellung wurde nicht bestätigt/); expect(callbacks.onCreated).not.toHaveBeenCalled(); expect(callbacks.onOpenChange).not.toHaveBeenCalled(); expect(sessionStorage.length).toBeGreaterThan(0);
});
it('existing revision can be opened without a POST and binding sources are protected', async () => {
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...source, superseded: true, nextRevision: { targetQuoteId: 'revision-existing', targetNumber: 'ANG-2026-002' } });
  const callbacks = props(); const first = show(callbacks); fireEvent.click(await screen.findByRole('button', { name: 'Revision öffnen' })); expect(callbacks.onCreated).toHaveBeenCalledWith('revision-existing'); expect(quotesApi.createRevision).not.toHaveBeenCalled(); first.unmount();
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...source, status: 'accepted', revisable: false }); show(); await screen.findByText(/separaten Nachtrag/); expect(screen.queryByLabelText('Änderungsgrund')).not.toBeInTheDocument();
});
it('denied roles make no request and a late load does not cross an account boundary', async () => {
  allowed = false; const denied = show(); expect(screen.getByRole('alert')).toHaveTextContent('Keine Berechtigung'); expect(quotesApi.getById).not.toHaveBeenCalled(); denied.unmount(); allowed = true;
  let resolve!: (quote: Quote) => void; jest.mocked(quotesApi.getById).mockReturnValueOnce(new Promise(done => { resolve = done; })).mockResolvedValueOnce({ ...source, revisable: false });
  const callbacks = props(); const view = show(callbacks); account = { id: 'manager-b', organizationId: 'company-b' };
  view.rerender(<DialogManagerProvider><QuoteRevisionDialog {...callbacks} /></DialogManagerProvider>);
  await screen.findByText(/separaten Nachtrag/); await act(async () => resolve(source)); expect(screen.queryByLabelText('Änderungsgrund')).not.toBeInTheDocument();
});
it('unsaved reasons restore explicitly in the same account and not into another company', async () => {
  const first = show(); await screen.findByLabelText('Änderungsgrund'); fill('Zwischenstand'); await waitFor(() => expect(sessionStorage.length).toBeGreaterThan(0)); first.unmount();
  const second = show(); fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); expect(screen.getByLabelText('Änderungsgrund')).toHaveValue('Zwischenstand'); expect(quotesApi.createRevision).not.toHaveBeenCalled(); second.unmount();
  account = { id: 'manager-b', organizationId: 'company-b' }; show(); await screen.findByLabelText('Änderungsgrund'); expect(screen.getByLabelText('Änderungsgrund')).toHaveValue(''); expect(screen.queryByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).not.toBeInTheDocument();
});
it('reopened uncertain requests retain their original key for safe replay', async () => {
  jest.mocked(quotesApi.createRevision).mockRejectedValueOnce(new Error('network')); const first = show(); await screen.findByLabelText('Änderungsgrund'); fill('Kundenwunsch'); fireEvent.click(screen.getByRole('button', { name: 'Revision anlegen' })); await screen.findByText(/Die Erstellung wurde nicht bestätigt/);
  const payload = jest.mocked(quotesApi.createRevision).mock.calls[0][1]; first.unmount(); show(); fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); fireEvent.click(screen.getByRole('button', { name: 'Erneut bestätigen' })); await waitFor(() => expect(quotesApi.createRevision).toHaveBeenCalledTimes(2)); expect(jest.mocked(quotesApi.createRevision).mock.calls[1][1]).toEqual(payload);
});
it('checking an uncertain creation is read-only and can open its existing revision without a second POST', async () => {
  jest.mocked(quotesApi.createRevision).mockRejectedValueOnce(new Error('lost response'));
  const callbacks = props(); show(callbacks); await screen.findByLabelText('Änderungsgrund'); fill('Kundenwunsch'); fireEvent.click(screen.getByRole('button', { name: 'Revision anlegen' })); await screen.findByText(/Die Erstellung wurde nicht bestätigt/);
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...source, revisable: false, nextRevision: { targetQuoteId: 'revision-a', targetNumber: 'ANG-2026-002' } }); fireEvent.click(screen.getByRole('button', { name: 'Zentralen Stand prüfen' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Vorhandene Revision öffnen' })); expect(callbacks.onCreated).toHaveBeenCalledWith('revision-a'); expect(quotesApi.createRevision).toHaveBeenCalledTimes(1);
});

it.each(['', '   ', 'x'.repeat(501), 'Grund\u0000', 'Grund\u001f', 'Grund\u007f', 'Grund\u0085', 'Grund\u2028', 'Grund\u2029'])('preserves the existing reason rejection rules for %j', async reason => {
  show(); await screen.findByLabelText('Änderungsgrund'); fill(reason);
  const button = screen.getByRole('button', { name: 'Revision anlegen' }); expect(button).toBeDisabled(); fireEvent.click(button); expect(quotesApi.createRevision).not.toHaveBeenCalled();
});
it.each(['x'.repeat(500), 'Kundenwunsch 🔧 – Maßänderung'])('preserves valid maximum-length and Unicode reasons for %j', async reason => {
  const callbacks = props(); show(callbacks); await screen.findByLabelText('Änderungsgrund'); fill(reason); fireEvent.click(screen.getByRole('button', { name: 'Revision anlegen' }));
  await waitFor(() => expect(callbacks.onCreated).toHaveBeenCalledWith('revision-a')); expect(jest.mocked(quotesApi.createRevision).mock.calls[0][1].reason).toBe(reason);
});

describe('explicit revision recovery decision', () => {
  const stored = () => Object.fromEntries(Object.keys(sessionStorage).map(key => [key, sessionStorage.getItem(key)]));
  const reopen = async (submitted = false, patch: Partial<Quote> = {}) => {
    const first = show(); await screen.findByLabelText('Änderungsgrund'); fill('Kundenwunsch: Geländer verlängern');
    if (submitted) { jest.mocked(quotesApi.createRevision).mockRejectedValueOnce(new Error('lost response')); fireEvent.click(screen.getByRole('button', { name: 'Revision anlegen' })); await screen.findByText(/Die Erstellung wurde nicht bestätigt/); }
    const saved = stored(), payload = jest.mocked(quotesApi.createRevision).mock.calls[0]?.[1]; first.unmount();
    jest.mocked(quotesApi.getById).mockResolvedValue({ ...source, ...patch }); const callbacks = props(), view = show(callbacks);
    await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' });
    return { saved, payload, callbacks, ...view };
  };

  it.each([false, true])('does not replace a pending recovery or its request key on a late input event (submitted=%s)', async submitted => {
    const { saved, callbacks } = await reopen(submitted);
    fill('Nicht gewählte neue Begründung');
    expect(stored()).toEqual(saved); expect(screen.getByLabelText('Änderungsgrund')).toHaveValue(''); expect(screen.getByLabelText('Änderungsgrund')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).toBeEnabled(); expect(screen.getByRole('button', { name: 'Zwischenentwurf verwerfen' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Revision anlegen' })).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Erneut bestätigen' })).not.toBeInTheDocument();
    expect(screen.getByText(/Bitte zuerst den Zwischenentwurf wiederherstellen oder verwerfen/)).toBeVisible();
    expect(quotesApi.createRevision).toHaveBeenCalledTimes(submitted ? 1 : 0); expect(callbacks.onCreated).not.toHaveBeenCalled(); expect(callbacks.onOpenChange).not.toHaveBeenCalled();
  });

  it('restores an unsent reason and its original key before permitting a deliberate creation', async () => {
    const { saved, callbacks } = await reopen();
    const original = Object.values(saved).map(value => JSON.parse(value!)).find(value => JSON.stringify(value).includes('Kundenwunsch: Geländer verlängern'));
    fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    expect(screen.getByLabelText('Änderungsgrund')).toBeEnabled(); expect(screen.getByLabelText('Änderungsgrund')).toHaveValue('Kundenwunsch: Geländer verlängern');
    expect(quotesApi.createRevision).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: 'Revision anlegen' }));
    await waitFor(() => expect(callbacks.onCreated).toHaveBeenCalledWith('revision-a'));
    const payload = jest.mocked(quotesApi.createRevision).mock.calls[0][1]; expect(JSON.stringify(original)).toContain(payload.idempotencyKey);
    expect(payload).toMatchObject({ expectedUpdatedAt: source.updatedAt, reason: 'Kundenwunsch: Geländer verlängern', confirmation: 'CREATE_QUOTE_REVISION' }); expect(sessionStorage.length).toBe(0);
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(confirm).not.toHaveBeenCalled(); expect(sessionStorage.length).toBe(0);
  });

  it('restores an uncertain request without unlocking its reason or generating a different retry payload', async () => {
    const { payload, callbacks } = await reopen(true); fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    expect(screen.getByLabelText('Änderungsgrund')).toBeDisabled(); fill('Nicht nachträglich ändern');
    expect(screen.getByLabelText('Änderungsgrund')).toHaveValue('Kundenwunsch: Geländer verlängern');
    fireEvent.click(screen.getByRole('button', { name: 'Zentralen Stand prüfen' })); await screen.findByText(/keine Revision gefunden/);
    expect(quotesApi.getById).toHaveBeenCalledTimes(3); expect(quotesApi.createRevision).toHaveBeenCalledTimes(1);
    expect(quotesApi.createRevision).toHaveBeenCalledTimes(1); fireEvent.click(screen.getByRole('button', { name: 'Erneut bestätigen' }));
    await waitFor(() => expect(callbacks.onCreated).toHaveBeenCalledWith('revision-a')); expect(jest.mocked(quotesApi.createRevision).mock.calls[1][1]).toEqual(payload); expect(sessionStorage.length).toBe(0);
  });

  it('can check a restored uncertain request and open an existing revision without another creation', async () => {
    const { callbacks } = await reopen(true); fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    jest.mocked(quotesApi.getById).mockResolvedValueOnce({ ...source, revisable: false, nextRevision: { targetQuoteId: 'revision-existing', targetNumber: 'ANG-2026-002' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zentralen Stand prüfen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Vorhandene Revision öffnen' }));
    expect(callbacks.onCreated).toHaveBeenCalledWith('revision-existing'); expect(quotesApi.createRevision).toHaveBeenCalledTimes(1);
  });

  it('keeps a stale recovery protected until an explicit discard and does not restore an old source version', async () => {
    const { saved } = await reopen(false, { updatedAt: '2026-10-09T12:00:00.000Z' });
    fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); await screen.findByText(/nicht wiederherstellbar/);
    expect(screen.getByLabelText('Änderungsgrund')).toBeDisabled(); expect(stored()).toEqual(saved); expect(quotesApi.createRevision).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf verwerfen' }));
    expect(screen.getByLabelText('Änderungsgrund')).toBeEnabled(); expect(screen.getByLabelText('Änderungsgrund')).toHaveValue(''); expect(sessionStorage.length).toBe(0); expect(screen.getByRole('button', { name: 'Revision anlegen' })).toBeDisabled();
  });

  it('rejects an invalid recovery key without consuming or exposing it as an editable revision', async () => {
    const { unmount } = await reopen(); unmount();
    const key = Object.keys(sessionStorage).find(key => sessionStorage.getItem(key)!.includes('Kundenwunsch: Geländer verlängern'))!, envelope = JSON.parse(sessionStorage.getItem(key)!);
    const tamper = (value: unknown): boolean => { if (!value || typeof value !== 'object') return false; if ('submitted' in value) { (value as { key: string }).key = 'invalid key'; return true; } return Object.values(value).some(tamper); };
    expect(tamper(envelope)).toBe(true); sessionStorage.setItem(key, JSON.stringify(envelope)); const saved = stored(); show();
    fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); await screen.findByText(/nicht wiederherstellbar/);
    expect(screen.getByLabelText('Änderungsgrund')).toBeDisabled(); expect(stored()).toEqual(saved); expect(quotesApi.createRevision).not.toHaveBeenCalled();
  });

  it.each(['footer', 'header', 'escape'])('leaves an unchosen recovery intact when closing through %s', async path => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { saved, callbacks } = await reopen();
    if (path === 'escape') fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    else fireEvent.click(screen.getByRole('button', { name: path === 'header' ? 'Dialog schließen' : 'Schließen', exact: true }));
    expect(confirm).not.toHaveBeenCalled(); expect(callbacks.onOpenChange).toHaveBeenCalledWith(false); expect(stored()).toEqual(saved); expect(quotesApi.createRevision).not.toHaveBeenCalled();
  });

  it.each(['employee', 'company'])('keeps a pending recovery out of another %s scope', async scope => {
    const { saved, unmount } = await reopen(); unmount(); account = scope === 'employee' ? { ...account, id: 'manager-other' } : { ...account, organizationId: 'company-other' };
    show(); await screen.findByLabelText('Änderungsgrund'); expect(screen.getByLabelText('Änderungsgrund')).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).not.toBeInTheDocument(); expect(stored()).toEqual(saved); expect(quotesApi.createRevision).not.toHaveBeenCalled();
  });

  it('discards only the local recovery and starts a new, unsent reason without creating anything', async () => {
    await reopen(); fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf verwerfen' }));
    expect(sessionStorage.length).toBe(0); expect(screen.getByLabelText('Änderungsgrund')).toBeEnabled(); expect(screen.getByLabelText('Änderungsgrund')).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Revision anlegen' })).toBeDisabled(); fill('Bewusst neue Begründung'); expect(screen.getByRole('button', { name: 'Revision anlegen' })).toBeEnabled(); expect(quotesApi.createRevision).not.toHaveBeenCalled();
  });
});
