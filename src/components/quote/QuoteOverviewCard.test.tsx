import { fireEvent, render, screen, within } from '@testing-library/react';
import { QuoteOverviewCard, QuoteStatusBadge } from './QuoteOverviewCard';
import type { ComponentProps } from 'react';
type QuoteItem = ComponentProps<typeof QuoteOverviewCard>['quote'];
const sourceVersion = '2026-10-17T10:00:00Z';

// These tests cover our permissions, data and callbacks, not floating layout.
// Real Radix portals, keyboard focus and viewport bounds are checked without
// UI mocks in the local browser/packaged-Windows rehearsal.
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

const quote: QuoteItem = {
  serverId: 'server-quote-a', id: 'ANG-001', customer: 'Kunde GmbH', project: 'Werkhalle Nord',
  amount: 185.56, status: 'draft', date: '2026-10-17', validUntil: '2026-11-17',
  contact: 'Erika Beispiel', phone: '+49 123 456', address: 'Kunde GmbH\nWerkstraße 7\n34117 Kassel',
  editable: true, revisable: false, positions: [],
};
type Props = ComponentProps<typeof QuoteOverviewCard>;
const actions: Props['actions'] = {
  edit: jest.fn(), pdf: jest.fn(), send: jest.fn(), upload: jest.fn(), dispatchHistory: jest.fn(),
  revise: jest.fn(), openRevision: jest.fn(), compare: jest.fn(), convert: jest.fn(), confirm: jest.fn(),
};
const permissions = { edit: true, send: true, readDispatches: true };
const onSelect = jest.fn();
const show = (overrides: Partial<Props> = {}) => render(<QuoteOverviewCard quote={quote} selected={false} onSelect={onSelect} permissions={permissions} uploading={false} actions={actions} {...overrides} />);
async function more() {
  fireEvent.keyDown(screen.getByRole('button', { name: 'Weitere Aktionen für ANG-001' }), { key: 'Enter' });
  return screen.findByRole('menu');
}
beforeEach(() => jest.clearAllMocks());

it.each([
  ['draft', 'Entwurf'], ['sent', 'Versendet'], ['accepted', 'Angenommen'],
  ['pending', 'Wartend'], ['rejected', 'Abgelehnt'], ['expired', 'Abgelaufen'], ['unmapped', 'Unbekannt'],
])('labels the %s server status as %s without inventing a status from the date', (status, label) => {
  render(<QuoteStatusBadge status={status} />);
  expect(screen.getByText(label)).toBeVisible();
});

it('keeps identity, customer, project, amount and state visible with exactly three direct actions', () => {
  show(); const card = screen.getByRole('article', { name: 'Angebot ANG-001' });
  for (const label of ['Kunde GmbH', 'Werkhalle Nord', 'Entwurf', '2026-11-17']) expect(within(card).getByText(label)).toBeVisible();
  expect(within(card).getByText(/185,56\s*€/)).toBeVisible();
  expect(within(screen.getByRole('group', { name: 'Aktionen für ANG-001' })).getAllByRole('button')).toHaveLength(3);
  expect(screen.getByRole('button', { name: 'Bearbeiten' })).toHaveClass('bg-primary');
  expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
});

it('prepares editing once without invoking a different workflow', () => {
  show(); fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
  expect(actions.edit).toHaveBeenCalledTimes(1);
  for (const name of ['send', 'upload', 'confirm', 'convert', 'revise'] as const) expect(actions[name]).not.toHaveBeenCalled();
});

it('keeps PDF accessible without starting a write or mail workflow', () => {
  show(); fireEvent.click(screen.getByRole('button', { name: 'PDF' }));
  expect(actions.pdf).toHaveBeenCalledTimes(1); expect(actions.send).not.toHaveBeenCalled(); expect(actions.edit).not.toHaveBeenCalled();
});

it('disables edit for a protected document with a visible explanation', () => {
  show({ quote: { ...quote, editable: false, status: 'sent' } });
  const edit = screen.getByRole('button', { name: 'Bearbeiten' });
  expect(edit).toBeDisabled(); expect(edit).toHaveAttribute('title', 'Versendete oder weiterverwendete Belege werden nicht überschrieben');
  fireEvent.click(edit); expect(actions.edit).not.toHaveBeenCalled();
});

it('opens archived LV files from the menu of a sent quote without editing it', async () => {
  const tenderOriginals = jest.fn();
  show({ quote: { ...quote, editable: false, status: 'sent' }, actions: { ...actions, tenderOriginals } });
  fireEvent.click(within(await more()).getByRole('menuitem', { name: 'LV-Originaldateien' }));
  expect(tenderOriginals).toHaveBeenCalledTimes(1);
  expect(actions.edit).not.toHaveBeenCalled();
});

it('keeps read-only profiles out of write preparation and revisions without an empty action menu', () => {
  show({ quote: { ...quote, status: 'accepted', revisable: true }, permissions: { edit: false, send: false, readDispatches: false } });
  expect(screen.getByRole('button', { name: 'Bearbeiten' })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Weitere Aktionen für ANG-001' })).not.toBeInTheDocument();
  for (const name of ['Versenden', 'Versandstatus', 'Neue Revision', 'Auftragsbestätigung', 'In Projekt umwandeln']) expect(screen.queryByRole('menuitem', { name })).not.toBeInTheDocument();
  for (const action of Object.values(actions)) expect(action).not.toHaveBeenCalled();
});

it('lets an editing user inspect dispatch history but not send or create a revision', async () => {
  show({ quote: { ...quote, revisable: true }, permissions: { edit: true, send: false, readDispatches: true } });
  const menu = await more();
  expect(within(menu).queryByRole('menuitem', { name: 'Versenden' })).not.toBeInTheDocument();
  expect(within(menu).queryByRole('menuitem', { name: 'Neue Revision' })).not.toBeInTheDocument();
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Versandstatus' }));
  expect(actions.dispatchHistory).toHaveBeenCalledTimes(1); expect(actions.send).not.toHaveBeenCalled();
});

it('only opens the existing send preparation after explicit menu selection', async () => {
  show(); const menu = await more(); expect(actions.send).not.toHaveBeenCalled();
  fireEvent.click(within(menu).getByRole('menuitem', { name: 'Versenden' }));
  expect(actions.send).toHaveBeenCalledTimes(1); expect(actions.confirm).not.toHaveBeenCalled();
});

it('blocks sending an obsolete revision but retains its read-only history', async () => {
  show({ quote: { ...quote, superseded: true, editable: false } }); const menu = await more();
  const send = within(menu).getByRole('menuitem', { name: 'Versenden' });
  expect(send).toHaveAttribute('aria-disabled', 'true'); fireEvent.click(send);
  expect(actions.send).not.toHaveBeenCalled(); expect(within(menu).getByRole('menuitem', { name: 'Versandstatus' })).toBeVisible();
});

it.each(['confirm', 'convert'] as const)('keeps accepted-quote %s preparation in the contextual menu, not as a competing direct button', async action => {
  show({ quote: { ...quote, status: 'accepted', editable: false } });
  const label = action === 'confirm' ? 'Auftragsbestätigung' : 'In Projekt umwandeln';
  expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
  const menu = await more(); fireEvent.click(within(menu).getByRole('menuitem', { name: label }));
  expect(actions[action]).toHaveBeenCalledTimes(1); expect(actions.send).not.toHaveBeenCalled();
});

it.each([{ status: 'draft' as const }, { status: 'accepted' as const, superseded: true }])('does not offer continuation for $status / superseded=$superseded', async state => {
  show({ quote: { ...quote, ...state } }); const menu = await more();
  expect(within(menu).queryByRole('menuitem', { name: 'Auftragsbestätigung' })).not.toBeInTheDocument();
  expect(within(menu).queryByRole('menuitem', { name: 'In Projekt umwandeln' })).not.toBeInTheDocument();
});

it.each([false, true])('guards the upload callback while uploading=%s', async uploading => {
  show({ uploading }); const menu = await more(); const upload = within(menu).getByRole('menuitem', { name: 'Dokument hinzufügen' });
  fireEvent.click(upload); expect(actions.upload).toHaveBeenCalledTimes(uploading ? 0 : 1);
});

it('retains original and replacement references outside the disclosure and menu', async () => {
  show({ quote: { ...quote, superseded: true, nextRevision: { targetQuoteId: 'next-id', targetNumber: 'ANG-002' }, previousRevision: { sourceQuoteId: 'old-id', sourceNumber: 'ANG-000', sourceVersion, reason: 'Kundenwunsch', createdAt: sourceVersion } } });
  expect(screen.getByText(/Ersetzt durch ANG-002/)).toBeVisible(); expect(screen.getByText(/Revision von ANG-000 · Kundenwunsch/)).toBeVisible();
  const menu = await more(); fireEvent.click(within(menu).getByRole('menuitem', { name: 'Revision öffnen' }));
  expect(actions.openRevision).toHaveBeenCalledTimes(1);
});

it.each(['Neue Revision', 'Änderungen vergleichen'])('retains the explicit %s action', async label => {
  show({ quote: { ...quote, revisable: true, nextRevision: { targetQuoteId: 'next-id', targetNumber: 'ANG-002' } } });
  const menu = await more(); fireEvent.click(within(menu).getByRole('menuitem', { name: label }));
  expect(label === 'Neue Revision' ? actions.revise : actions.compare).toHaveBeenCalledTimes(1);
});

it('keeps contacts collapsed by default and reads them without invoking any action', () => {
  show(); expect(screen.getByText('Erika Beispiel')).not.toBeVisible();
  fireEvent.click(screen.getByText('Kontakt und Belegdetails'));
  expect(screen.getByText('Erika Beispiel')).toBeVisible(); expect(screen.getByText('+49 123 456')).toBeVisible();
  fireEvent.click(screen.getByText('Kontakt und Belegdetails'));
  expect(screen.getByText('Erika Beispiel')).not.toBeVisible();
  for (const action of Object.values(actions)) expect(action).not.toHaveBeenCalled();
});

it('labels absent details as unknown instead of filling in invented contact or date data', () => {
  show({ quote: { ...quote, phone: '-', contact: '', address: '', date: '', validUntil: '' } });
  expect(screen.getAllByText('Nicht angegeben')).toHaveLength(5);
});

it('forwards the actual selection without opening editing or a secondary action', () => {
  const view = show(); fireEvent.click(screen.getByRole('checkbox', { name: 'Angebot ANG-001 auswählen' }));
  expect(onSelect).toHaveBeenCalledWith(true); expect(actions.edit).not.toHaveBeenCalled();
  view.rerender(<QuoteOverviewCard quote={quote} selected onSelect={onSelect} permissions={permissions} uploading={false} actions={actions} />);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Angebot ANG-001 auswählen' }));
  expect(onSelect).toHaveBeenLastCalledWith(false);
});

it('renders external names and upload information literally rather than as executable markup', () => {
  show({ quote: { ...quote, customer: '<img src=x onerror=alert(1)>' }, lastUploaded: 'Original <script>alert(1)</script>.pdf' });
  expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeVisible();
  expect(screen.getByText('Zuletzt hochgeladen: Original <script>alert(1)</script>.pdf')).toBeVisible();
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
});
