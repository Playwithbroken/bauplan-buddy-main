import { StrictMode, useLayoutEffect, useState, type ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { onlineManager, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { AccountWorkspace } from './AccountWorkspace';
import { useQuotes } from '@/hooks/api/useQuotes';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useScopedFormDraft } from '@/hooks/useScopedFormDraft';

const mockGetAll = jest.fn();
jest.mock('@/services/api/quotes.api', () => ({ quotesApi: { getAll: (...args: unknown[]) => mockGetAll(...args) } }));
const firmA = { id: 'user-a', organizationId: 'firm-a', role: 'ADMIN', status: 'ACTIVE', permissions: ['invoice:view', 'project:view'] };
const firmB = { ...firmA, id: 'user-b', organizationId: 'firm-b' };
const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; };
let clients: QueryClient[];

function Inspector() {
  const client = useQueryClient();
  useLayoutEffect(() => { clients.push(client); }, [client]);
  return null;
}
function Quotes() {
  const query = useQuotes({ search: 'Halle' });
  return <p>{query.data?.map(quote => quote.customerName).join(', ') || 'Keine aktuellen Angebote'}</p>;
}
const view = (account: typeof firmA | null = firmA, children: ReactNode = <Quotes />, session = 0, mode = 'api') => (
  <AccountWorkspace account={account} session={session} mode={mode}><Inspector />{children}</AccountWorkspace>
);
beforeEach(() => { clients = []; sessionStorage.clear(); mockGetAll.mockReset(); onlineManager.setOnline(true); });
afterEach(() => { onlineManager.setOnline(true); });

it.each([
  ['another company', firmB],
  ['another employee in the same company', { ...firmA, id: 'other-user' }],
  ['a lower role', { ...firmA, role: 'USER' }],
  ['revoked permissions', { ...firmA, permissions: [] }],
  ['a suspended account', { ...firmA, status: 'SUSPENDED' }],
  ['logout', null],
])('never reuses warm quote search data for %s', async (_, next) => {
  const pending = deferred<unknown[]>(); mockGetAll.mockResolvedValueOnce([{ customerName: 'Vertraulicher Kunde A' }]).mockReturnValue(pending.promise);
  const page = render(view()); await screen.findByText('Vertraulicher Kunde A');
  const previous = clients.at(-1)!; page.rerender(view(next));
  expect(screen.queryByText('Vertraulicher Kunde A')).not.toBeInTheDocument();
  expect(screen.getByText('Keine aktuellen Angebote')).toBeVisible();
  expect(clients.at(-1)).not.toBe(previous);
  await waitFor(() => expect(previous.getQueryCache().getAll()).toHaveLength(0));
});

it('starts fresh when returning A-B-A, even with identical search parameters', async () => {
  mockGetAll.mockResolvedValueOnce([{ customerName: 'Alter Kunde A' }]).mockResolvedValueOnce([{ customerName: 'Kunde B' }]);
  const page = render(view()); await screen.findByText('Alter Kunde A'); const first = clients.at(-1);
  page.rerender(view(firmB)); await screen.findByText('Kunde B');
  const pending = deferred<unknown[]>(); mockGetAll.mockReturnValue(pending.promise); page.rerender(view());
  expect(screen.queryByText('Alter Kunde A')).not.toBeInTheDocument(); expect(screen.queryByText('Kunde B')).not.toBeInTheDocument(); expect(clients.at(-1)).not.toBe(first);
  await act(async () => { pending.resolve([{ customerName: 'Aktueller Kunde A' }]); }); await screen.findByText('Aktueller Kunde A');
});

it('keeps the workspace for equivalent permissions and ordinary profile rerenders', async () => {
  mockGetAll.mockResolvedValue([{ customerName: 'Kunde A' }]); const page = render(view()); await screen.findByText('Kunde A');
  const before = clients.at(-1); const count = mockGetAll.mock.calls.length;
  page.rerender(view({ ...firmA, permissions: ['project:view', 'invoice:view', 'project:view'] }));
  expect(clients.at(-1)).toBe(before); expect(screen.getByText('Kunde A')).toBeVisible(); expect(mockGetAll).toHaveBeenCalledTimes(count);
});

it.each(['session', 'mode'])('isolates a new %s even when user and company IDs are unchanged', async change => {
  mockGetAll.mockResolvedValueOnce([{ customerName: 'Vorige Sitzung' }]).mockReturnValue(new Promise(() => {}));
  const page = render(view()); await screen.findByText('Vorige Sitzung'); const previous = clients.at(-1);
  page.rerender(view(firmA, <Quotes />, change === 'session' ? 1 : 0, change === 'mode' ? 'supabase' : 'api'));
  expect(screen.queryByText('Vorige Sitzung')).not.toBeInTheDocument(); expect(clients.at(-1)).not.toBe(previous);
});

it('cancels detached query observers and rejects late data from the old scope', async () => {
  const pending = deferred<string>(); let oldSignal!: AbortSignal;
  function Pending({ company }: { company: string }) {
    const query = useQuery({ queryKey: ['same-detail-id'], queryFn: ({ signal }) => { if (company === 'A') { oldSignal = signal; return pending.promise; } return Promise.resolve('Detail B'); } });
    return <p>{query.data || 'Lädt'}</p>;
  }
  const page = render(view(firmA, <Pending company="A" />)); const previous = clients.at(-1)!;
  page.rerender(view(firmB, <Pending company="B" />)); await screen.findByText('Detail B');
  await waitFor(() => expect(oldSignal.aborted).toBe(true));
  await act(async () => { pending.resolve('Verspätetes Detail A'); });
  expect(screen.queryByText('Verspätetes Detail A')).not.toBeInTheDocument(); expect(previous.getQueryData(['same-detail-id'])).toBeUndefined(); expect(clients.at(-1)!.getQueryData(['same-detail-id'])).toBe('Detail B');
});

it('works under StrictMode without disposing the still-mounted query client', async () => {
  const pending = deferred<unknown[]>(); mockGetAll.mockReturnValue(pending.promise);
  render(<StrictMode>{view()}</StrictMode>); await act(async () => { pending.resolve([{ customerName: 'Strikter Kunde' }]); });
  await screen.findByText('Strikter Kunde'); expect(clients.at(-1)!.getQueryCache().getAll()).toHaveLength(1);
});

it('closes old detail windows and keeps each employees own saved form draft', async () => {
  function Form() {
    const [open, setOpen] = useState(false); const [value, setValue] = useState({ note: '' });
    const draft = useScopedFormDraft('workspace-proof', true, value, saved => {
      if (!saved || typeof saved !== 'object' || !('note' in saved) || typeof saved.note !== 'string') return false;
      setValue({ note: saved.note }); return true;
    });
    return <><button onClick={() => setOpen(true)}>Details öffnen</button><label>Notiz<input value={value.note} onChange={event => setValue({ note: event.target.value })} /></label>{draft.available && <button onClick={draft.restore}>Eigenen Entwurf laden</button>}<Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogTitle>Firmeninternes Detail</DialogTitle></DialogContent></Dialog></>;
  }
  const page = render(view(firmA, <Form />)); fireEvent.change(screen.getByLabelText('Notiz'), { target: { value: 'Eigene Notiz A' } }); fireEvent.click(screen.getByText('Details öffnen'));
  expect(screen.getByRole('dialog')).toBeVisible(); const stored = { ...sessionStorage };
  page.rerender(view(firmB, <Form />)); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(screen.getByLabelText('Notiz')).toHaveValue(''); expect(screen.queryByText('Eigenen Entwurf laden')).not.toBeInTheDocument(); expect({ ...sessionStorage }).toEqual(stored);
  page.rerender(view(firmA, <Form />)); expect(screen.getByLabelText('Notiz')).toHaveValue(''); fireEvent.click(await screen.findByText('Eigenen Entwurf laden')); expect(screen.getByLabelText('Notiz')).toHaveValue('Eigene Notiz A');
});

it('does not queue a new central write for automatic replay after reconnect or account change', async () => {
  const write = jest.fn().mockRejectedValue(new Error('Verbindung fehlt'));
  function Write() { const mutation = useMutation({ mutationFn: write }); return <><button onClick={() => mutation.mutate('Auftrag A')}>Speichern</button><p>{mutation.status}</p></>; }
  onlineManager.setOnline(false); const page = render(view(firmA, <Write />)); fireEvent.click(screen.getByText('Speichern'));
  await screen.findByText('error'); expect(write).toHaveBeenCalledTimes(1);
  page.rerender(view(firmB, <Write />)); act(() => { onlineManager.setOnline(true); });
  await act(async () => { await Promise.resolve(); }); expect(write).toHaveBeenCalledTimes(1); expect(screen.getByText('idle')).toBeVisible();
});
