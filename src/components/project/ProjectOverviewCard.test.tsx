import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { ProjectDetailOverview, ProjectOverviewCard, ProjectStatusBadge } from './ProjectOverviewCard';

// Only presentation conditions/callbacks use this popup double.
// Real portals, keyboard/focus and narrow-window layout are covered by the local UI rehearsal.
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

type Props = ComponentProps<typeof ProjectOverviewCard>;
const project: Props['project'] = { id: 'project-a', name: 'Werkhalle Nord', customer: 'Kunde GmbH', location: 'Werkstraße 7\n34117 Kassel',
  status: 'active', budget: 185.56, startDate: '2026-10-01', endDate: '2026-12-31', description: 'Geländer montieren\nNach freigegebener Zeichnung.', documents: ['Plan.pdf'], progress: 0, team: 0 };
const actions: Props['actions'] = { open: jest.fn(), appointment: jest.fn(), invoice: jest.fn(), costs: jest.fn(), chat: jest.fn(), archive: jest.fn(), restore: jest.fn(), favorite: jest.fn() };
const show = (changes: Partial<Props> = {}) => render(<ProjectOverviewCard project={project} central favorite={false} appointmentCount={2} permissions={{ costs: true, archive: true }} archiving={false} actions={actions} {...changes} />);
const more = () => fireEvent.click(screen.getByRole('button', { name: 'Weitere Aktionen für Projekt project-a' }));
beforeEach(() => jest.clearAllMocks());

it.each([['active', 'Aktiv'], ['planning', 'Planung'], ['completed', 'Fertig'], ['quote', 'Angebot'], ['paused', 'Pausiert'], ['archived', 'Archiviert'], ['cancelled', 'Storniert'], ['new-state', 'Unbekannt']])('labels the persisted %s status as %s', (status, label) => {
  render(<ProjectStatusBadge status={status} />); expect(screen.getByText(label)).toBeVisible();
});
it('shows clear metadata, one budget and three direct actions without synthetic central counts', () => {
  show(); const card = screen.getByRole('article', { name: 'Projekt Werkhalle Nord' });
  expect(within(card).getAllByText(/185,56\s*€/)).toHaveLength(1);
  expect(screen.getByText('01.10.2026')).toBeVisible(); expect(screen.getByText('31.12.2026')).toBeVisible();
  const group = screen.getByRole('group', { name: 'Aktionen für Projekt project-a' });
  expect(within(group).getAllByRole('button')).toHaveLength(3); expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  expect(screen.getByText('Fortschritt nicht erfasst')).toBeVisible(); expect(screen.queryByText('0%')).not.toBeInTheDocument();
  expect(screen.queryByText('0 Mitarbeiter')).not.toBeInTheDocument(); expect(screen.queryByText('1 Dokumente')).not.toBeInTheDocument();
});
it('only opens project details or plans an appointment on its explicit action', () => {
  show(); fireEvent.click(screen.getByRole('button', { name: 'Details & Dokumente' })); expect(actions.open).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Termin planen' })); expect(actions.appointment).toHaveBeenCalledTimes(1);
  expect(actions.archive).not.toHaveBeenCalled(); expect(actions.invoice).not.toHaveBeenCalled();
});
it('keeps the full description available in a closed native disclosure without invoking a business action', () => {
  const source = JSON.stringify(project); show();
  const summary = screen.getByText('Beschreibung und Projekthinweise');
  expect(summary.closest('details')).not.toHaveAttribute('open'); fireEvent.click(summary);
  expect(screen.getByText('Team im Projektdetail')).toBeInTheDocument();
  expect(screen.getByText('Dokumente im Projektdetail')).toBeInTheDocument();
  expect(screen.getByText(/Geländer montieren/)).toHaveTextContent('Nach freigegebener Zeichnung.');
  expect(JSON.stringify(project)).toBe(source);
  Object.values(actions).forEach(action => expect(action).not.toHaveBeenCalled());
});
it.each([['Nachkalkulation', 'costs'], ['Rechnung', 'invoice'], ['Chat starten', 'chat'], ['Archivieren', 'archive']])('calls only the requested %s action from the menu', (label, key) => {
  show(); more(); Object.values(actions).forEach(action => expect(action).not.toHaveBeenCalled());
  fireEvent.click(screen.getByRole('menuitem', { name: label, exact: true }));
  Object.entries(actions).forEach(([name, action]) => expect(action).toHaveBeenCalledTimes(name === key ? 1 : 0));
});
it('does not render financial amounts, financial labels or archive actions for read-only staff', () => {
  show({ permissions: { costs: false, archive: false } }); more();
  expect(screen.queryByText('Projektbudget')).not.toBeInTheDocument(); expect(screen.queryByText(/185,56/)).not.toBeInTheDocument();
  for (const name of ['Nachkalkulation', 'Rechnung', 'Archivieren', 'Wiederherstellen']) expect(screen.queryByRole('menuitem', { name, exact: true })).not.toBeInTheDocument();
  expect(screen.getByRole('menuitem', { name: 'Chat starten' })).toBeVisible();
});
it.each([false, true])('reflects the favorite state %s and leaves toggling to its page callback', favorite => {
  show({ favorite }); const button = screen.getByRole('button', { name: favorite ? 'Favorit entfernen' : 'Als Favorit markieren' });
  expect(button).toHaveAttribute('aria-pressed', String(favorite)); fireEvent.click(button); expect(actions.favorite).toHaveBeenCalledTimes(1);
  expect(actions.open).not.toHaveBeenCalled();
});
it.each(['status', 'timestamp'])('only offers explicit central restore for archived projects identified by %s', source => {
  show({ project: { ...project, status: source === 'status' ? 'archived' : 'active', archivedAt: source === 'timestamp' ? '2026-10-17T10:00:00Z' : null } }); more();
  expect(screen.getByText('Archiviert')).toBeVisible(); expect(screen.queryByRole('menuitem', { name: 'Archivieren', exact: true })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Wiederherstellen' })); expect(actions.restore).toHaveBeenCalledTimes(1); expect(actions.archive).not.toHaveBeenCalled();
});
it.each([false, true])('blocks repeated archive or restore actions while a lifecycle write is pending (archived: %s)', archived => {
  show({ project: { ...project, status: archived ? 'archived' : 'active' }, archiving: true }); more();
  const item = screen.getByRole('menuitem', { name: archived ? 'Wiederherstellen' : 'Archivieren', exact: true }); expect(item).toBeDisabled();
  fireEvent.click(item); expect(actions.archive).not.toHaveBeenCalled(); expect(actions.restore).not.toHaveBeenCalled();
});
it('does not offer central restore for a legacy project or an unauthorized archived project', () => {
  const view = show({ project: { ...project, status: 'archived' }, central: false }); more();
  expect(screen.queryByRole('menuitem', { name: 'Wiederherstellen' })).not.toBeInTheDocument(); view.unmount();
  show({ project: { ...project, status: 'archived' }, permissions: { costs: false, archive: false } }); more();
  expect(screen.queryByRole('menuitem', { name: 'Wiederherstellen' })).not.toBeInTheDocument();
});
it('does not substitute the current date for missing or impossible planned dates', () => {
  show({ project: { ...project, startDate: '', endDate: '2026-02-30', location: '' } });
  expect(screen.getAllByText('Nicht angegeben')).toHaveLength(3);
});
it('renders customer-provided content as literal text, not markup', () => {
  show({ project: { ...project, name: '<img src=x onerror=alert(1)>', description: '<script>unsafe()</script>' } });
  const card = screen.getByRole('article', { name: 'Projekt <img src=x onerror=alert(1)>' });
  expect(card.querySelector('img,script')).toBeNull(); expect(screen.getByText('<script>unsafe()</script>')).toBeInTheDocument();
});
it('keeps legacy progress/count presentation separate from the central missing-data notice', () => {
  show({ central: false, project: { ...project, progress: 45, team: 3 } });
  expect(screen.getByText('Fortschritt: 45%')).toBeVisible(); expect(screen.getByText('3 Mitarbeiter')).toBeInTheDocument();
  expect(screen.getByText('2 geplante Termine')).toBeInTheDocument(); expect(screen.getByText('1 Dokumente')).toBeInTheDocument();
  expect(screen.queryByText('Fortschritt nicht erfasst')).not.toBeInTheDocument();
});

const detail = (changes: Partial<ComponentProps<typeof ProjectDetailOverview>> = {}) => render(<ProjectDetailOverview project={project} central canReadCosts onEvidence={actions.open} onCosts={actions.costs} {...changes} />);
it('groups context, unmeasured progress and financial plan separately without inventing actual costs', () => {
  detail(); expect(screen.getByRole('region', { name: 'Projektüberblick' })).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Projektinformationen' })).toBeVisible();
  expect(screen.getByText('01.10.2026')).toBeVisible(); expect(screen.getByText('31.12.2026')).toBeVisible();
  const finance = screen.getByRole('region', { name: 'Plan und Ist' }); expect(within(finance).getByText(/185,56\s*€/)).toBeVisible();
  expect(finance).toHaveTextContent('kein Kosten- oder Gewinnnachweis'); expect(screen.getByText('Fortschritt nicht erfasst')).toBeVisible();
  expect(screen.queryByText('0%')).not.toBeInTheDocument(); expect(screen.queryByText(/ausgegeben/)).not.toBeInTheDocument();
  expect(screen.getByText('Beschreibung und Referenzen').closest('details')).not.toHaveAttribute('open');
});
it('only follows an evidence or cost entry after the corresponding explicit action', () => {
  detail(); expect(actions.open).not.toHaveBeenCalled(); expect(actions.costs).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Projektnachweise öffnen' })); expect(actions.open).toHaveBeenCalledTimes(1); expect(actions.costs).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Nachkalkulation öffnen' })); expect(actions.costs).toHaveBeenCalledTimes(1);
});
it('does not expose financial values or cost actions when financial permission is absent', () => {
  detail({ canReadCosts: false }); expect(screen.queryByRole('region', { name: 'Plan und Ist' })).not.toBeInTheDocument();
  expect(screen.queryByText(/185,56/)).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Nachkalkulation öffnen' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Projektnachweise öffnen' })).toBeVisible();
});
it('renders missing context as unknown and keeps the source identifier and literal description available', () => {
  detail({ project: { ...project, customer: '', location: '', startDate: '', endDate: '2026-02-30', description: '<script>unsafe()</script>' } });
  expect(screen.getAllByText('Nicht angegeben')).toHaveLength(4); expect(screen.getByText('Projekt-ID: project-a')).toBeInTheDocument();
  expect(screen.getByText('<script>unsafe()</script>')).toBeInTheDocument(); expect(document.querySelector('script')).toBeNull();
});
it('keeps legacy progress distinct from the central evidence entry', () => {
  detail({ central: false, project: { ...project, progress: 45 } }); expect(screen.getByText('Fortschritt: 45%')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Projektnachweise öffnen' })).not.toBeInTheDocument();
});
