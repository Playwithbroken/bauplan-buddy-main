import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState, type ComponentProps } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AppSidebar } from '@/components/AppSidebar';
import { LayoutWithSidebar } from '@/components/LayoutWithSidebar';
import { SidebarMenuButton, SidebarMenuSubButton, SidebarProvider, SidebarTrigger, useSidebar } from './sidebar';
import { PageHeaderCard } from './page-patterns';
import { Button } from './button';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from './dropdown-menu';
import KeyboardShortcutService from '@/services/keyboardShortcutService';
import EntityWorkspaceToolbar from '@/components/entity/EntityWorkspaceToolbar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';
import { DialogLayerContext } from '@/contexts/DialogManagerContext';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { Input } from './input';
import { Textarea } from './textarea';
import QuoteConditionsEditFields from '@/components/entity/QuoteConditionsEditFields';
import InvoiceRequiredEditFields, { type InvoiceRequiredEditField } from '@/components/entity/InvoiceRequiredEditFields';
import CustomerEditFields, { type CustomerEditField } from '@/components/entity/CustomerEditFields';
import EntityBasicEditFields from '@/components/entity/EntityBasicEditFields';
import EntityItemHeader from '@/components/entity/EntityItemHeader';
import DesktopDashboardContent from '@/components/dashboard/DesktopDashboardContent';
import { captureDialogFields } from '@/domain/dialogDraftFields';
import { SearchForm } from '@/components/search-form';
import * as invoiceApi from '@/services/api/invoiceWorkflowApi';

let mockRole = 'MANAGER';
let mockMobile = false;
jest.mock('@/utils/env', () => ({ getEnvVar: (_key: string, fallback?: string) => fallback, isProduction: () => false, isDevelopment: () => true }));
const mockLogout = jest.fn();
jest.mock('react-router-dom', () => {
  Object.assign(globalThis, { TextEncoder: jest.requireActual('node:util').TextEncoder });
  return jest.requireActual('react-router-dom');
});
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-a', organizationId: 'firm-a', role: mockRole, name: 'Testperson', email: 'ui@example.test' }, logout: mockLogout }) }));
jest.mock('@/contexts/LanguageContext', () => ({ useLanguage: () => ({ t: (key: string) => key }) }));
jest.mock('@/components/LanguageSelector', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/NotificationBell', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/ui/keyboard-shortcuts-panel', () => ({ KeyboardShortcutsPanel: () => null }));
jest.mock('@/hooks/useMobileUI', () => ({ useMobileUI: () => ({ isMobile: mockMobile, triggerHapticFeedback: jest.fn() }) }));
jest.mock('@/hooks/use-mobile', () => ({ useIsMobile: () => mockMobile }));
jest.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', isHighContrast: false, setTheme: jest.fn(), toggleHighContrast: jest.fn() }) }));
jest.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: jest.fn() }) }));

function Location() { const location = useLocation(); return <output aria-label="Aktuelle Seite">{location.pathname}</output>; }
beforeEach(() => { mockRole = 'MANAGER'; mockMobile = false; mockLogout.mockClear(); fireEvent.focusOut(document.body); });

it.each(['ADMIN', 'MANAGER', 'USER', 'GUEST'])('uses one area search and one purchasing entry; team access follows the actual %s role', role => {
  mockRole = role;
  render(<MemoryRouter initialEntries={['/dashboard']}><LayoutWithSidebar><h1>Prüfbereich</h1></LayoutWithSidebar></MemoryRouter>);
  const navigation = screen.getByRole('navigation', { name: 'Hauptnavigation' });
  expect(navigation.querySelectorAll('a[aria-current="page"]')).toHaveLength(1);
  expect(navigation.querySelector('a[aria-current="page"]')).toHaveAttribute('href', '/dashboard');
  expect(screen.getAllByLabelText('Suchen', { exact: true })).toHaveLength(1);
  expect(screen.queryByPlaceholderText('Suchen...')).not.toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: 'Einkauf & Lieferungen' })).toHaveLength(1);
  expect(screen.queryByRole('link', { name: 'Rollen & Rechte' })).not.toBeInTheDocument();
  if (['ADMIN', 'MANAGER'].includes(role)) expect(screen.getByRole('link', { name: 'Team & Benutzer' })).toHaveAttribute('href', '/team');
  else expect(screen.queryByRole('link', { name: 'Team & Benutzer' })).not.toBeInTheDocument();
});

it('navigates through the real area search and provides a named clear action', () => {
  render(<MemoryRouter><SidebarProvider><AppSidebar /><Location /></SidebarProvider></MemoryRouter>);
  fireEvent.change(screen.getByLabelText('Suchen'), { target: { value: 'Einkauf' } });
  fireEvent.click(screen.getByRole('button', { name: 'Suche leeren' }));
  expect(screen.getByLabelText('Suchen')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('Suchen'), { target: { value: 'Einkauf' } });
  fireEvent.keyDown(screen.getByLabelText('Suchen'), { key: 'Enter' });
  expect(screen.getByLabelText('Aktuelle Seite')).toHaveTextContent('/operations');
  expect(screen.getByLabelText('Suchen')).toHaveValue('');
});

it('closes the mobile navigation after selecting a department', () => {
  mockMobile = true;
  render(<MemoryRouter><SidebarProvider><AppSidebar /><SidebarTrigger /><Location /></SidebarProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Navigation ein- oder ausklappen' }));
  const menu = screen.getByRole('dialog');
  const navigation = within(menu).getByRole('navigation', { name: 'Hauptnavigation' });
  expect(menu).toHaveClass('bg-sidebar');
  expect(menu).not.toHaveClass('glass-panel');
  expect(menu).not.toHaveClass('glass-sidebar');
  expect(within(navigation).getAllByRole('link')[0]).toHaveFocus();
  fireEvent.click(within(menu).getByRole('link', { name: 'Einkauf & Lieferungen' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Aktuelle Seite')).toHaveTextContent('/operations');
  fireEvent.click(screen.getByRole('button', { name: 'Navigation ein- oder ausklappen' }));
  const current = within(screen.getByRole('navigation', { name: 'Hauptnavigation' })).getByRole('link', { current: 'page' });
  expect(current).toHaveAttribute('href', '/operations');
  expect(current).toHaveFocus();
  expect(current).not.toHaveAttribute('aria-describedby');
  fireEvent.keyDown(current, { key: 'b', ctrlKey: true });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('announces only the actual department as current and updates it after navigation', () => {
  render(<MemoryRouter initialEntries={['/projects']}><SidebarProvider><AppSidebar /><Location /></SidebarProvider></MemoryRouter>);
  const navigation = screen.getByRole('navigation', { name: 'Hauptnavigation' });
  expect(within(navigation).getByRole('link', { current: 'page' })).toHaveAttribute('href', '/projects');
  fireEvent.click(within(navigation).getByRole('link', { name: 'navigation.quotes' }));
  expect(within(navigation).getByRole('link', { current: 'page' })).toHaveAttribute('href', '/quotes');
  expect(navigation.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
});

it('styles sidebar links as controls without converting them into button roles', () => {
  render(<SidebarProvider><SidebarMenuButton asChild isActive><a href="#/projects">Projekte</a></SidebarMenuButton><SidebarMenuSubButton href="#/quotes" isActive>Angebote</SidebarMenuSubButton></SidebarProvider>);
  for (const link of screen.getAllByRole('link')) {
    expect(link).toHaveClass('no-underline');
    expect(link).not.toHaveAttribute('role', 'button');
    expect(link.className).toContain('data-[active=true]:font-semibold');
  }
});

function SidebarStatus() {
  const { state, openMobile } = useSidebar();
  return <output aria-label="Navigationsstatus">{state}:{String(openMobile)}</output>;
}

it.each([{ ctrlKey: true }, { metaKey: true }])('toggles the sidebar only for an unmodified shortcut (%j)', modifier => {
  render(<SidebarProvider><SidebarStatus /><button>Arbeitsbereich</button></SidebarProvider>);
  const button = screen.getByRole('button', { name: 'Arbeitsbereich' });
  expect(fireEvent.keyDown(button, { key: 'B', ...modifier })).toBe(false);
  expect(screen.getByLabelText('Navigationsstatus')).toHaveTextContent('collapsed:false');
  fireEvent.keyDown(button, { key: 'b', ...modifier });
  expect(screen.getByLabelText('Navigationsstatus')).toHaveTextContent('expanded:false');
});

it.each([
  ['input', <input data-testid="editor" aria-label="Eingabe" />],
  ['textarea', <textarea data-testid="editor" aria-label="Langtext" />],
  ['select', <select data-testid="editor" aria-label="Auswahl"><option>Auswahl</option></select>],
  ['rich text', <div contentEditable suppressContentEditableWarning><span data-testid="editor">Langtext</span></div>],
  ['textbox', <div role="textbox" data-testid="editor" tabIndex={0} />],
  ['combobox', <button role="combobox" data-testid="editor">Auswahl</button>],
])('does not steal editor shortcuts from %s', (_name, editor) => {
  render(<SidebarProvider><SidebarStatus />{editor}</SidebarProvider>);
  const target = screen.getByTestId('editor');
  for (const modifier of [{ ctrlKey: true }, { metaKey: true }]) {
    expect(fireEvent.keyDown(target, { key: 'b', ...modifier })).toBe(true);
    expect(screen.getByLabelText('Navigationsstatus')).toHaveTextContent('expanded:false');
  }
});

it.each([{ altKey: true }, { shiftKey: true }, { metaKey: true }, { isComposing: true }, { repeat: true }])('does not intercept a different or repeated shortcut (%j)', extra => {
  render(<SidebarProvider><SidebarStatus /><button>Arbeitsbereich</button></SidebarProvider>);
  expect(fireEvent.keyDown(screen.getByRole('button'), { key: 'b', ctrlKey: true, ...extra })).toBe(true);
  expect(screen.getByLabelText('Navigationsstatus')).toHaveTextContent('expanded:false');
});

it.each(['dialog', 'alertdialog', 'menu'])('does not fold the background sidebar from an owned %s', role => {
  render(<SidebarProvider><SidebarStatus /><div role={role}><button>Eigene Aktion</button></div></SidebarProvider>);
  expect(fireEvent.keyDown(screen.getByRole('button'), { key: 'b', ctrlKey: true })).toBe(true);
  expect(screen.getByLabelText('Navigationsstatus')).toHaveTextContent('expanded:false');
});

it('respects a shortcut already handled by the focused control', () => {
  render(<SidebarProvider><SidebarStatus /><button onKeyDown={event => event.preventDefault()}>Eigene Aktion</button></SidebarProvider>);
  fireEvent.keyDown(screen.getByRole('button'), { key: 'b', ctrlKey: true });
  expect(screen.getByLabelText('Navigationsstatus')).toHaveTextContent('expanded:false');
});

it('gives the managed sidebar exclusive ownership instead of consuming the key in the legacy catalog first', () => {
  const legacyEvent = jest.fn(), used = jest.fn();
  const unsubscribe = KeyboardShortcutService.onShortcutUsed('view-toggle-sidebar', used);
  window.addEventListener('shortcut:toggle-sidebar', legacyEvent);
  try {
    render(<SidebarProvider><SidebarStatus /><button>Arbeitsbereich</button></SidebarProvider>);
    fireEvent.keyDown(screen.getByRole('button'), { key: 'b', ctrlKey: true });
    expect(screen.getByLabelText('Navigationsstatus')).toHaveTextContent('collapsed:false');
    fireEvent.keyDown(screen.getByRole('button'), { key: 'b', ctrlKey: true });
    expect(screen.getByLabelText('Navigationsstatus')).toHaveTextContent('expanded:false');
    expect(legacyEvent).not.toHaveBeenCalled();
    expect(used).not.toHaveBeenCalled();
  } finally {
    unsubscribe();
    window.removeEventListener('shortcut:toggle-sidebar', legacyEvent);
  }
});

it('retains the old catalog event in views without a managed sidebar', () => {
  const legacyEvent = jest.fn();
  window.addEventListener('shortcut:toggle-sidebar', legacyEvent);
  try {
    render(<button>Unabhängiger Bereich</button>);
    expect(fireEvent.keyDown(screen.getByRole('button'), { key: 'b', ctrlKey: true })).toBe(false);
    expect(legacyEvent).toHaveBeenCalledTimes(1);
  } finally {
    window.removeEventListener('shortcut:toggle-sidebar', legacyEvent);
  }
});

it('keeps header actions wrappable, ordinary targets 44px and disabled actions inert', () => {
  const action = jest.fn();
  render(<PageHeaderCard title="Angebote" description="Prüfbarer Arbeitsbereich" actions={<><Button onClick={action}>Neues Angebot</Button><Button disabled onClick={action}>Nicht verfügbar</Button><Button size="icon" aria-label="Fenster vergrößern">+</Button></>} />);
  expect(screen.getByRole('heading', { level: 1, name: 'Angebote' })).toBeInTheDocument();
  const create = screen.getByRole('button', { name: 'Neues Angebot' });
  expect(create.className).toContain('h-11'); expect(create.parentElement?.className).toContain('flex-wrap');
  expect(screen.getByRole('button', { name: 'Fenster vergrößern' }).className).toContain('w-11');
  fireEvent.click(screen.getByRole('button', { name: 'Nicht verfügbar' })); expect(action).not.toHaveBeenCalled();
  fireEvent.click(create); expect(action).toHaveBeenCalledTimes(1);
});

it('names a page header and its actions from the visible rich heading', () => {
  render(<PageHeaderCard title={<><span>Angebote</span> <span>Nord</span></>} actions={<Button>Neues Angebot</Button>} />);
  const header = screen.getByRole('region', { name: 'Angebote Nord' });
  const heading = within(header).getByRole('heading', { level: 1, name: 'Angebote Nord' });
  const actions = within(header).getByRole('group', { name: 'Aktionen für Angebote Nord' });
  expect(header).toHaveAttribute('aria-labelledby', heading.id);
  expect(within(actions).getByRole('button', { name: 'Neues Angebot' })).toBeInTheDocument();
});

it('omits an empty action region and gives multiple page headers distinct heading ids', () => {
  render(<><PageHeaderCard title="Kunden" /><PageHeaderCard title="Dokumente" /></>);
  const headings = screen.getAllByRole('heading', { level: 1 });
  expect(headings.every(heading => Boolean(heading.id))).toBe(true);
  expect(new Set(headings.map(heading => heading.id)).size).toBe(2);
  expect(screen.queryByRole('group')).not.toBeInTheDocument();
});

it('scopes flexible actions to the page header, including wrapped native buttons and links', () => {
  render(<><Button>Außerhalb</Button><PageHeaderCard title="Rechnungen" actions={<><div><button type="button">Umschlossene Aktion</button></div><Button asChild><a href="/#/documents">Zu den Dokumenten</a></Button></>} /></>);
  const group = screen.getByRole('group', { name: 'Aktionen für Rechnungen' });
  expect(group).toHaveClass('page-header-actions');
  expect(within(group).getByRole('link', { name: 'Zu den Dokumenten' })).toHaveAttribute('href', '/#/documents');
  expect(screen.getByRole('button', { name: 'Außerhalb' }).closest('.page-header-actions')).toBeNull();
});

it('preserves disabled and loading protection without changing action order', () => {
  const save = jest.fn(), other = jest.fn();
  render(<PageHeaderCard title="Angebote" actions={<><Button onClick={save}>Angebot erstellen</Button><Button variant="outline" disabled onClick={other}>Nicht freigegeben</Button><Button loading loadingText="Angebotsunterlagen werden vorbereitet" onClick={other}>Vorbereiten</Button></>} />);
  const group = screen.getByRole('group', { name: 'Aktionen für Angebote' });
  const buttons = within(group).getAllByRole('button');
  expect(buttons.map(button => button.textContent)).toEqual(['Angebot erstellen', 'Nicht freigegeben', 'Angebotsunterlagen werden vorbereitet']);
  fireEvent.click(buttons[0]); fireEvent.click(buttons[1]); fireEvent.click(buttons[2]);
  expect(save).toHaveBeenCalledTimes(1);
  expect(other).not.toHaveBeenCalled();
  expect(buttons[2]).toHaveAttribute('aria-busy', 'true');
  expect(buttons[2]).toHaveAttribute('data-loading', 'true');
});

it('keeps portalled menu items outside the header action sizing scope', () => {
  render(<PageHeaderCard title="Projekte" actions={<DropdownMenu defaultOpen modal={false}><DropdownMenuTrigger asChild><Button>Weitere Aktionen</Button></DropdownMenuTrigger><DropdownMenuContent onOpenAutoFocus={event => event.preventDefault()}><DropdownMenuItem>Projekt anzeigen</DropdownMenuItem></DropdownMenuContent></DropdownMenu>} />);
  const trigger = screen.getByRole('button', { name: 'Weitere Aktionen' });
  expect(trigger.closest('.page-header-actions')).not.toBeNull();
  const item = screen.getByRole('menuitem', { name: 'Projekt anzeigen' });
  expect(item.closest('.page-header-actions')).toBeNull();
});

it('allows independent caller classes without dropping the header layout boundaries', () => {
  render(<PageHeaderCard title="Kunden" className="test-header" contentClassName="test-content" actionsClassName="test-actions" actions={<Button>Kunden verwalten</Button>} />);
  expect(screen.getByRole('region', { name: 'Kunden' })).toHaveClass('test-header', 'min-w-0');
  expect(screen.getByRole('heading', { name: 'Kunden' }).parentElement).toHaveClass('test-content', '[overflow-wrap:anywhere]');
  expect(screen.getByRole('group', { name: 'Aktionen für Kunden' })).toHaveClass('test-actions', 'page-header-actions');
});

describe('shared form fields', () => {
  it.each([['sm', 'min-h-9'], ['default', 'min-h-11'], ['lg', 'min-h-12']] as const)('lets the %s input grow with text while preserving its minimum target', (size, minimum) => {
    render(<Input size={size} aria-label="Kundenreferenz" placeholder="Kundenreferenz" />);
    const input = screen.getByRole('textbox', { name: 'Kundenreferenz' });
    expect(input).toHaveClass('min-w-0', 'max-w-full', 'h-auto', minimum, 'placeholder:text-muted-foreground');
    expect(input).toHaveClass('[color-scheme:light]', 'dark:[color-scheme:dark]');
    expect(input.className).not.toContain('placeholder:text-muted-foreground/70');
  });

  it.each(['sm', 'default', 'lg'] as const)('keeps a %s long-text field within its card without losing vertical resizing', size => {
    render(<Textarea size={size} aria-label="Leistungsbeschreibung" />);
    const textarea = screen.getByRole('textbox', { name: 'Leistungsbeschreibung' });
    expect(textarea).toHaveClass('min-w-0', 'max-w-full', 'resize-y', '[overflow-wrap:anywhere]', 'placeholder:text-muted-foreground');
    expect(textarea).toHaveClass('[color-scheme:light]', 'dark:[color-scheme:dark]');
  });

  it('retains native date constraints, values, input modes, caller classes, refs and read-only/disabled semantics', () => {
    const ref = { current: null as HTMLInputElement | null }, change = jest.fn();
    render(<><Input ref={ref} type="date" aria-label="Leistungsdatum" min="2026-01-01" max="2026-12-31" required value="2026-10-20" onChange={change} className="caller-field" /><Input aria-label="Gesperrte Referenz" disabled defaultValue="Gesperrt" /><Textarea aria-label="Freigegebener Langtext" readOnly value="Unverändert" /><Input aria-label="Betrag" inputMode="decimal" /></>);
    const date = screen.getByLabelText('Leistungsdatum');
    expect(ref.current).toBe(date);
    expect(date).toHaveAttribute('type', 'date');
    expect(date).toHaveAttribute('min', '2026-01-01');
    expect(date).toHaveAttribute('max', '2026-12-31');
    expect(date).toBeRequired();
    expect(date).toHaveValue('2026-10-20');
    expect(date).toHaveClass('caller-field');
    fireEvent.change(date, { target: { value: '2026-10-21' } });
    expect(change).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Gesperrte Referenz')).toBeDisabled();
    expect(screen.getByLabelText('Freigegebener Langtext')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Betrag')).toHaveAttribute('inputmode', 'decimal');
  });

  it('gives quote conditions persistent visible labels and a named, intrinsically wrapping group', () => {
    render(<QuoteConditionsEditFields values={{ quoteValidUntil: '2026-11-01', paymentTermsDays: '14', discountPercent: '2,5' }} error="" onChange={jest.fn()} />);
    const group = screen.getByRole('group', { name: 'Angebotskonditionen' });
    expect(within(group).getByText('Konditionen', { exact: true }).tagName).toBe('LEGEND');
    for (const name of ['Angebot gültig bis', 'Zahlungsziel nach Rechnung in Tagen', 'Angebotsrabatt in Prozent']) {
      const input = within(group).getByLabelText(name, { exact: true });
      const label = within(group).getByText(name, { exact: true });
      expect(label.closest('label')).toHaveAttribute('for', input.id);
      expect(input.id).not.toBe('');
    }
    const grid = group.querySelector('[data-quote-condition-fields]');
    expect(grid).not.toBeNull();
    expect(grid?.className).toContain('auto-fit');
    expect(grid?.className).not.toContain('md:grid-cols-3');
  });

  it.each([['Angebot gültig bis', 'quoteValidUntil', '2026-11-12'], ['Zahlungsziel nach Rechnung in Tagen', 'paymentTermsDays', '30'], ['Angebotsrabatt in Prozent', 'discountPercent', '1,75']] as const)('keeps the %s callback and string value unchanged', (name, field, value) => {
    const change = jest.fn();
    render(<QuoteConditionsEditFields values={{ quoteValidUntil: '', paymentTermsDays: '', discountPercent: '' }} error="" onChange={change} />);
    fireEvent.change(screen.getByLabelText(name, { exact: true }), { target: { value } });
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith(field, value);
  });

  it('uses independent label and hint ids and retains the caller error announcement', () => {
    const values = { quoteValidUntil: '', paymentTermsDays: '', discountPercent: '' };
    render(<><QuoteConditionsEditFields values={values} error="Bitte Angaben prüfen" errorId="quote-error" onChange={jest.fn()} /><QuoteConditionsEditFields values={values} error="" onChange={jest.fn()} /></>);
    const groups = screen.getAllByRole('group', { name: 'Angebotskonditionen' });
    const inputs = groups.flatMap(group => [...group.querySelectorAll('input')]);
    expect(new Set(inputs.map(input => input.id)).size).toBe(6);
    for (const group of groups) {
      const hint = document.getElementById(group.getAttribute('aria-describedby')!.split(' ')[0]);
      expect(hint).toHaveTextContent('Diese Werte werden in Export und Druckansicht gespeichert.');
    }
    expect(groups[0]).toHaveAttribute('aria-describedby', expect.stringContaining('quote-error'));
    expect(groups[1].getAttribute('aria-describedby')).not.toContain('quote-error');
    expect(screen.getByRole('alert')).toHaveAttribute('id', 'quote-error');
    expect(screen.getByRole('alert')).toHaveTextContent('Bitte Angaben prüfen');
  });
});

const invoiceDetailCases = [
  ['supplierName', 'Leistendes Unternehmen', 'Werkstatt Beispiel GmbH'],
  ['supplierTaxId', 'Steuernummer oder USt-IdNr.', 'DE123456789'],
  ['supplierPhone', 'Telefonnummer des Rechnungsausstellers', '+49 561 12345'],
  ['supplierStreet', 'Straße und Hausnummer leistendes Unternehmen', 'Werkstraße 12'],
  ['supplierPostalCode', 'Postleitzahl leistendes Unternehmen', '34117'],
  ['supplierCity', 'Ort leistendes Unternehmen', 'Kassel'],
  ['supplierCountryCode', 'ISO-Ländercode leistendes Unternehmen', 'NL'],
  ['supplierElectronicAddress', 'Elektronische Adresse leistendes Unternehmen', 'office@example.test'],
  ['supplierElectronicAddressScheme', 'Scheme elektronische Adresse leistendes Unternehmen', '9930'],
  ['recipientName', 'Rechnungsempfänger', 'Projektkunde Beispiel GmbH'],
  ['recipientStreet', 'Straße und Hausnummer Rechnungsempfänger', 'Baustellenweg 8'],
  ['recipientPostalCode', 'Postleitzahl Rechnungsempfänger', '34225'],
  ['recipientCity', 'Ort Rechnungsempfänger', 'Baunatal'],
  ['recipientCountryCode', 'ISO-Ländercode Rechnungsempfänger', 'AT'],
  ['recipientElectronicAddress', 'Elektronische Adresse Rechnungsempfänger', 'rechnung@example.test'],
  ['recipientElectronicAddressScheme', 'Scheme elektronische Adresse Rechnungsempfänger', '0204'],
  ['buyerReference', 'Käuferreferenz oder Leitweg-ID', 'BEST-42 / Frau Beispiel'],
  ['invoiceNumber', 'Rechnungsnummer', 'RE-2026-042'],
  ['issueDate', 'Ausstellungsdatum', '2026-11-12'],
  ['serviceDate', 'Leistungsdatum', '2026-11-10'],
  ['dueDate', 'Fälligkeitsdatum', '2026-12-01'],
  ['paymentTermsDays', 'Zahlungsziel in Tagen', '21'],
  ['discountPercent', 'Rabatt oder Skonto in Prozent', '1,75'],
  ['discountDays', 'Skontofrist in Tagen', '10'],
  ['serviceDescription', 'Leistungsbeschreibung', 'Fertigung nach Zeichnung\nMontage auf der Baustelle'],
  ['taxRate', 'Steuersatz', '0'],
  ['reductionNote', 'Minderung oder Skonto', 'Vereinbarung laut Auftrag'],
  ['taxExemptionNote', 'Steuerbefreiungshinweis', 'Prüfhinweis aus dem aufrufenden Formular'],
  ['reverseChargeNote', 'Reverse-Charge-Hinweis', 'Vom aufrufenden Formular gelieferter Text'],
] as const satisfies ReadonlyArray<readonly [InvoiceRequiredEditField, string, string]>;

function invoiceDetailValues(): Record<InvoiceRequiredEditField, string> {
  return Object.fromEntries(invoiceDetailCases.map(([key, , value]) => [key, value])) as Record<InvoiceRequiredEditField, string>;
}

describe('invoice detail fields', () => {
  it('groups the fields by sender, recipient, invoice and service without viewport-only columns', () => {
    render(<InvoiceRequiredEditFields values={invoiceDetailValues()} error="" onChange={jest.fn()} />);
    const form = screen.getByRole('group', { name: 'Rechnungspflichtangaben', exact: true });
    expect(form.querySelectorAll('input, textarea')).toHaveLength(31);
    for (const [name, count] of [['Ausstellerdaten', 9], ['Empfängerdaten', 9], ['Rechnungsdaten', 7], ['Leistung und Steuern', 6]] as const) {
      const group = within(form).getByRole('group', { name, exact: true });
      expect(group.querySelectorAll('input, textarea')).toHaveLength(count);
      const grid = group.querySelector('[data-invoice-field-grid]');
      expect(grid?.className).toContain('auto-fit');
      expect(grid?.className).not.toContain('md:grid-cols-2');
    }
  });
  it('requires an explicit § 13b choice and locks the displayed rate and notice when selected', () => {
    const values = { ...invoiceDetailValues(), taxRate: '19', recipientTaxId: 'DE987654321', reverseChargeEvidence: 'Archiv TEST-13B' };
    const change = jest.fn();
    const props = { error: '', onChange: change };
    const view = render(<InvoiceRequiredEditFields {...props} values={values} />);
    expect(screen.getByLabelText('Steuersatz')).toHaveValue('19');
    expect(screen.queryByLabelText('Nachweis zu § 13b')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: '§ 13b geprüft und anwenden' }));
    expect(change).toHaveBeenCalledWith('reverseCharge13b', 'yes');
    view.rerender(<InvoiceRequiredEditFields {...props} values={{ ...values, reverseCharge13b: 'yes' }} />);
    expect(screen.getByLabelText('Steuersatz')).toHaveValue('0');
    expect(screen.getByLabelText('Steuersatz')).toHaveAttribute('readonly');
    expect(screen.getByLabelText('Reverse-Charge-Hinweis')).toHaveValue('Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)');
    expect(screen.getByLabelText('USt-IdNr. des Rechnungsempfängers')).toHaveValue('DE987654321');
    expect(screen.getByLabelText('Nachweis zu § 13b')).toHaveValue('Archiv TEST-13B');
  });

  it.each(invoiceDetailCases)('keeps %s values, the exact callback and an associated visible label', (key, name, next) => {
    const values = invoiceDetailValues(), change = jest.fn();
    render(<InvoiceRequiredEditFields values={values} error="" onChange={change} />);
    const control = screen.getByLabelText(name, { exact: true });
    expect(control).toHaveValue(values[key]);
    fireEvent.change(control, { target: { value: next === values[key] ? (key.endsWith('Date') ? '2026-12-12' : `${next}X`) : next } });
    const expected = next === values[key] ? (key.endsWith('Date') ? '2026-12-12' : `${next}X`) : next;
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith(key, expected);
    expect(values).toEqual(invoiceDetailValues());
    const label = control.closest('label');
    expect(label).not.toBeNull();
    expect(label?.control).toBe(control);
    const caption = label?.querySelector('span')?.textContent?.trim();
    expect(caption).toBeTruthy();
    expect(name.toLocaleLowerCase('de-DE')).toContain(caption!.toLocaleLowerCase('de-DE'));
  });

  it('preserves native types, country limits, decimal strings, multiline rows and full-width long fields', () => {
    render(<InvoiceRequiredEditFields values={invoiceDetailValues()} error="" onChange={jest.fn()} />);
    for (const name of ['Ausstellungsdatum', 'Leistungsdatum', 'Fälligkeitsdatum']) expect(screen.getByLabelText(name, { exact: true })).toHaveAttribute('type', 'date');
    expect(screen.getByLabelText('Telefonnummer des Rechnungsausstellers')).toHaveAttribute('type', 'tel');
    for (const name of ['ISO-Ländercode leistendes Unternehmen', 'ISO-Ländercode Rechnungsempfänger']) expect(screen.getByLabelText(name)).toHaveAttribute('maxlength', '2');
    for (const name of ['Steuersatz', 'Rabatt oder Skonto in Prozent']) expect(screen.getByLabelText(name)).toHaveAttribute('inputmode', 'decimal');
    for (const name of ['Zahlungsziel in Tagen', 'Skontofrist in Tagen']) expect(screen.getByLabelText(name)).toHaveAttribute('inputmode', 'numeric');
    const description = screen.getByLabelText('Leistungsbeschreibung');
    expect(description.tagName).toBe('TEXTAREA');
    expect(description).toHaveAttribute('rows', '3');
    expect(description.closest('label')?.querySelector('span')).toHaveTextContent('Beschreibung');
    expect(description.closest('label')).toHaveClass('col-span-full');
    expect(screen.getByLabelText('Reverse-Charge-Hinweis').closest('label')).toHaveClass('col-span-full');
  });

  it('keeps labels local to each instance without adding generated control IDs or changing stable draft capture', () => {
    const view = render(<><InvoiceRequiredEditFields values={invoiceDetailValues()} error="" onChange={jest.fn()} /><InvoiceRequiredEditFields values={invoiceDetailValues()} error="" onChange={jest.fn()} /></>);
    const forms = screen.getAllByRole('group', { name: 'Rechnungspflichtangaben', exact: true });
    const hintIds = forms.map(form => form.getAttribute('aria-describedby')!.split(' ')[0]);
    expect(new Set(hintIds).size).toBe(2);
    for (const form of forms) for (const input of form.querySelectorAll<HTMLInputElement>('input, textarea')) {
      expect(input.id).toBe('');
      expect(input.name).toBe('');
      expect(input.closest('label')?.control).toBe(input);
      expect(form).toContainElement(input.closest('label'));
    }
    expect(captureDialogFields(view.container)).toEqual({});
  });

  it('retains the caller error id, provides a local fallback and removes only the cleared error relationship', () => {
    const contents = (error: string) => <><InvoiceRequiredEditFields values={invoiceDetailValues()} error={error} errorId="invoice-detail-error" onChange={jest.fn()} /><InvoiceRequiredEditFields values={invoiceDetailValues()} error="Zweiter Prüfhinweis" onChange={jest.fn()} /></>;
    const view = render(contents('Bitte Rechnungsangaben prüfen'));
    const forms = () => screen.getAllByRole('group', { name: 'Rechnungspflichtangaben', exact: true });
    const first = within(forms()[0]).getByRole('alert'), second = within(forms()[1]).getByRole('alert');
    expect(first.id).toBe('invoice-detail-error');
    expect(second.id).not.toBe('');
    expect(forms()[0]).toHaveAttribute('aria-describedby', expect.stringContaining(first.id));
    expect(forms()[1]).toHaveAttribute('aria-describedby', expect.stringContaining(second.id));
    view.rerender(contents(''));
    expect(within(forms()[0]).queryByRole('alert')).not.toBeInTheDocument();
    expect(forms()[0].getAttribute('aria-describedby')).not.toContain('invoice-detail-error');
    expect(within(forms()[1]).getByRole('alert')).toHaveTextContent('Zweiter Prüfhinweis');
  });
});

const customerDetailCases = [
  ['customerEmail', 'E-Mail für Kunde', 'E-Mail', 'kontakt+rechnung@example.test'],
  ['customerPhone', 'Telefon für Kunde', 'Telefon', '+49 351 001234'],
  ['customerStreet', 'Straße und Hausnummer für Kunde', 'Straße und Hausnummer', 'Werkstraße 42a'],
  ['customerPostalCode', 'Postleitzahl für Kunde', 'Postleitzahl', '01067'],
  ['customerCity', 'Ort für Kunde', 'Ort', 'Dresden'],
  ['customerCountryCode', 'ISO-Ländercode für Kunde', 'ISO-Ländercode', 'AT'],
] as const satisfies ReadonlyArray<readonly [CustomerEditField, string, string, string]>;
const customerDetailValues = (): Record<CustomerEditField, string> => ({ customerEmail: 'office@example.test', customerPhone: '+49 561 12345', customerStreet: 'Baustellenweg 8', customerPostalCode: '34117', customerCity: 'Kassel', customerCountryCode: 'DE' });

describe('customer detail fields', () => {
  it('groups the six existing fields into contact and address with intrinsic grids and a related hint', () => {
    render(<CustomerEditFields values={customerDetailValues()} onChange={jest.fn()} />);
    const form = screen.getByRole('group', { name: 'Kundendaten', exact: true });
    expect(form.querySelectorAll('input')).toHaveLength(6);
    for (const [name, count] of [['Kontakt', 2], ['Anschrift', 4]] as const) {
      const group = within(form).getByRole('group', { name, exact: true });
      expect(group.querySelectorAll('input')).toHaveLength(count);
      const grid = group.querySelector('[data-customer-field-grid]');
      expect(grid?.className).toContain('auto-fit');
      expect(grid?.className).not.toContain('md:grid-cols-2');
    }
    expect(document.getElementById(form.getAttribute('aria-describedby')!)).toHaveTextContent('Anschrift und Kontakt werden lokal gespeichert');
  });

  it.each(customerDetailCases)('preserves %s, its raw string callback and its associated visible caption', (field, name, caption, value) => {
    const change = jest.fn(), values = customerDetailValues();
    render(<CustomerEditFields values={values} onChange={change} />);
    const input = screen.getByLabelText(name, { exact: true });
    expect(input).toHaveValue(values[field]);
    const label = input.closest('label');
    expect(label?.control).toBe(input);
    expect(label?.querySelector('span')).toHaveTextContent(caption);
    expect(label).toHaveClass('min-w-0', 'text-sm');
    expect(name.toLocaleLowerCase('de-DE')).toContain(caption.toLocaleLowerCase('de-DE'));
    fireEvent.change(input, { target: { value } });
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledWith(field, value);
    expect(values).toEqual(customerDetailValues());
  });

  it('preserves text input behavior and country length without adding required fields or format validation', () => {
    render(<CustomerEditFields values={customerDetailValues()} onChange={jest.fn()} />);
    for (const [, name] of customerDetailCases) {
      expect(screen.getByLabelText(name)).toHaveProperty('type', 'text');
      expect(screen.getByLabelText(name)).not.toBeRequired();
      expect(screen.getByLabelText(name)).not.toHaveAttribute('pattern');
    }
    expect(screen.getByLabelText('E-Mail für Kunde')).toHaveAttribute('inputmode', 'email');
    expect(screen.getByLabelText('Telefon für Kunde')).toHaveAttribute('inputmode', 'tel');
    expect(screen.getByLabelText('Straße und Hausnummer für Kunde').closest('label')).toHaveClass('col-span-full');
    expect(screen.getByLabelText('ISO-Ländercode für Kunde')).toHaveAttribute('maxlength', '2');
    expect(screen.getByLabelText('ISO-Ländercode für Kunde')).toHaveAttribute('placeholder', 'Ländercode, z. B. DE');
  });

  it('keeps implicit labels and hint identities local without adding stable autosave keys', () => {
    const view = render(<><CustomerEditFields values={customerDetailValues()} onChange={jest.fn()} /><CustomerEditFields values={customerDetailValues()} onChange={jest.fn()} /></>);
    const forms = screen.getAllByRole('group', { name: 'Kundendaten', exact: true });
    const hints = forms.map(form => form.getAttribute('aria-describedby'));
    expect(new Set(hints).size).toBe(2);
    for (const form of forms) for (const input of form.querySelectorAll('input')) {
      expect(input.closest('label')?.control).toBe(input);
      expect(input.id).toBe(''); expect(input.name).toBe('');
    }
    expect(captureDialogFields(view.container)).toEqual({});
  });

  it('inherits a caller fieldset lock rather than enabling inputs inside the new groups', () => {
    render(<fieldset disabled><CustomerEditFields values={customerDetailValues()} onChange={jest.fn()} /></fieldset>);
    for (const [, name] of customerDetailCases) expect(screen.getByLabelText(name)).toBeDisabled();
  });
});

describe('dashboard money readability', () => {
  it('keeps money and count labels separate and allows long quick actions to wrap', () => {
    render(<MemoryRouter><DesktopDashboardContent
      metrics={[{ label: 'Auftragssumme', value: '1.234.567,89 €', detail: 'Gespeicherter Betrag', href: '/projects', icon: 'projects', accent: '' }, { label: 'Aktive Projekte', value: '2', detail: 'Keine Geldmenge', href: '/projects', icon: 'projects', accent: '' }]}
      quickActions={[{ label: 'Bestellung oder Lieferschein', href: '/operations', icon: 'operations' }]}
      focusItems={[]} renderActivityList={() => null}
    /></MemoryRouter>);
    expect(screen.getByText('1.234.567,89 €', { exact: true })).toHaveClass('break-words', 'tabular-nums');
    expect(screen.getByText('2', { exact: true })).toBeVisible();
    const link = screen.getByRole('link', { name: 'Bestellung oder Lieferschein', exact: true });
    expect(link).toHaveAttribute('href', '/operations');
    expect(link).toHaveClass('h-auto', 'min-h-11', 'whitespace-normal', 'text-left');
    expect(link.querySelector('span')).toHaveClass('min-w-0');
  });

  it.each([true, false])('wraps long activity text while retaining showTitle=%s and the original status', showTitle => {
    const item = { id: 'PRJ-CENT', title: 'BaustellenbegehungundMontageabstimmung', subtitle: 'UngetrennteLeistungsbeschreibung', date: '2026-10-22', status: 'Aktiv' };
    render(<EntityItemHeader item={item} showTitle={showTitle} />);
    const title = screen.queryByText(item.title, { exact: true });
    if (showTitle) {
      expect(title).toHaveClass('min-w-0', 'break-words', '[overflow-wrap:anywhere]');
      expect(screen.getByText('Aktiv', { exact: true })).toBeVisible();
    } else expect(title).not.toBeInTheDocument();
    expect(screen.getByText(`${item.id} - ${item.subtitle} - ${item.date}`, { exact: true })).toHaveClass('[overflow-wrap:anywhere]');
  });
});

const basicEditProps = (): ComponentProps<typeof EntityBasicEditFields> => ({
  itemTitle: 'Fensterprobe', title: 'Montage', subtitle: 'Nach Zeichnung', amount: '00125,50', amountError: '', lineItemsText: 'Montage; 2; 62,75; Std',
  canEditAmount: true, canEditLineItems: true,
  onTitleChange: jest.fn(), onSubtitleChange: jest.fn(), onAmountChange: jest.fn(), onLineItemsChange: jest.fn(), onSave: jest.fn(), onCancel: jest.fn(),
});

describe('basic entity edit fields', () => {
  it('uses one named group with intrinsic fields, visible captions and actions after the positions', () => {
    render(<EntityBasicEditFields {...basicEditProps()} />);
    const form = screen.getByRole('group', { name: 'Eintrag bearbeiten', exact: true });
    expect(form.querySelector('[data-basic-field-grid]')?.className).toContain('auto-fit');
    const actions = within(form).getByRole('group', { name: 'Bearbeitung abschließen', exact: true });
    expect(actions).toHaveClass('flex-wrap');
    expect(screen.getByLabelText('Positionen für Fensterprobe bearbeiten').compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const button of within(actions).getAllByRole('button')) expect(button).toHaveClass('h-auto', 'min-h-11', 'whitespace-normal');
  });

  it.each([
    ['Titel', 'onTitleChange', '  Stahlgeländer Nord  '],
    ['Beschreibung', 'onSubtitleChange', 'Werkstatt / Tor 3'],
    ['Betrag', 'onAmountChange', '00185,5678'],
    ['Positionen', 'onLineItemsChange', 'Geländer; 12,5; 185,5678; m\nMontage; 2; 72,50; Std'],
  ] as const)('keeps the %s caption associated and forwards its exact raw value once', (caption, callback, value) => {
    const props = basicEditProps();
    render(<EntityBasicEditFields {...props} />);
    const input = screen.getByLabelText(`${caption} für Fensterprobe bearbeiten`, { exact: true });
    expect(input.closest('label')?.control).toBe(input);
    expect(input.closest('label')?.querySelector('span')).toHaveTextContent(caption);
    fireEvent.change(input, { target: { value } });
    expect(props[callback]).toHaveBeenCalledTimes(1); expect(props[callback]).toHaveBeenCalledWith(value);
    expect(props.onSave).not.toHaveBeenCalled(); expect(props.onCancel).not.toHaveBeenCalled();
  });

  it.each([[false, false], [false, true], [true, false], [true, true]])('respects amount=%s and positions=%s without adding editable fields', (amount, positions) => {
    render(<EntityBasicEditFields {...basicEditProps()} canEditAmount={amount} canEditLineItems={positions} />);
    expect(screen.getAllByRole('textbox')).toHaveLength(2 + Number(amount) + Number(positions));
    expect(Boolean(screen.queryByLabelText('Betrag für Fensterprobe bearbeiten'))).toBe(amount);
    expect(Boolean(screen.queryByLabelText('Positionen für Fensterprobe bearbeiten'))).toBe(positions);
  });

  it('keeps Enter-save and Escape-cancel on all three single-line fields without binding multiline editing', () => {
    const props = basicEditProps(); render(<EntityBasicEditFields {...props} />);
    for (const name of ['Titel', 'Beschreibung', 'Betrag']) {
      const input = screen.getByLabelText(`${name} für Fensterprobe bearbeiten`);
      fireEvent.keyDown(input, { key: 'a' }); fireEvent.keyDown(input, { key: 'Enter' }); fireEvent.keyDown(input, { key: 'Escape' });
    }
    expect(props.onSave).toHaveBeenCalledTimes(3); expect(props.onCancel).toHaveBeenCalledTimes(3);
    const textarea = screen.getByLabelText('Positionen für Fensterprobe bearbeiten');
    fireEvent.keyDown(textarea, { key: 'Enter' }); fireEvent.keyDown(textarea, { key: 'Escape' });
    expect(props.onSave).toHaveBeenCalledTimes(3); expect(props.onCancel).toHaveBeenCalledTimes(3);
    fireEvent.click(screen.getByRole('button', { name: 'Speichern', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen', exact: true }));
    expect(props.onSave).toHaveBeenCalledTimes(4); expect(props.onCancel).toHaveBeenCalledTimes(4);
  });

  it('retains caller error identity, uses a local fallback and clears the amount relationship', () => {
    const contents = (error: string) => <><EntityBasicEditFields {...basicEditProps()} amountError={error} amountErrorId="basic-amount-error" /><EntityBasicEditFields {...basicEditProps()} amountError="Zweiter Prüfhinweis" /></>;
    const view = render(contents('Bitte Betrag prüfen'));
    const amounts = () => screen.getAllByLabelText('Betrag für Fensterprobe bearbeiten');
    const alerts = screen.getAllByRole('alert');
    for (const alert of alerts) expect(alert).toHaveClass('text-red-700', 'dark:text-red-300');
    expect(alerts[0].id).toBe('basic-amount-error'); expect(alerts[1].id).not.toBe('');
    expect(amounts()[0]).toHaveAttribute('aria-describedby', alerts[0].id); expect(amounts()[1]).toHaveAttribute('aria-describedby', alerts[1].id);
    expect(amounts()[0]).toHaveAttribute('aria-invalid', 'true');
    view.rerender(contents(''));
    expect(amounts()[0]).not.toHaveAttribute('aria-invalid'); expect(amounts()[0]).not.toHaveAttribute('aria-describedby');
    expect(screen.getAllByRole('alert')).toHaveLength(1);
  });

  it('connects only local position hints, retains native input behavior and adds no stable draft keys', () => {
    const view = render(<><EntityBasicEditFields {...basicEditProps()} /><EntityBasicEditFields {...basicEditProps()} /></>);
    const positions = screen.getAllByLabelText('Positionen für Fensterprobe bearbeiten');
    expect(new Set(positions.map(input => input.getAttribute('aria-describedby'))).size).toBe(2);
    for (const input of positions) {
      expect(document.getElementById(input.getAttribute('aria-describedby')!)).toHaveTextContent('Pro Zeile: Beschreibung; Menge; Einzelpreis; Einheit.');
      expect(input).toHaveAttribute('rows', '4');
    }
    for (const input of view.container.querySelectorAll('input, textarea')) {
      expect(input.id).toBe(''); expect(input).not.toHaveAttribute('name'); expect(input).not.toBeRequired(); expect(input).not.toHaveAttribute('pattern');
    }
    for (const input of screen.getAllByLabelText('Betrag für Fensterprobe bearbeiten')) {
      expect(input).toHaveProperty('type', 'text'); expect(input).toHaveAttribute('inputmode', 'decimal'); expect(input).toHaveValue('00125,50');
    }
    expect(captureDialogFields(view.container)).toEqual({});
  });

  it('inherits a caller fieldset lock for every input and action', () => {
    const view = render(<fieldset disabled><EntityBasicEditFields {...basicEditProps()} /></fieldset>);
    for (const control of view.container.querySelectorAll('input, textarea, button')) expect(control).toBeDisabled();
  });
});

describe('shared selection controls', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => {
    cleanup();
    act(() => { jest.runOnlyPendingTimers(); });
    jest.useRealTimers();
  });

it.each(['sm', 'default', 'lg'] as const)('keeps the %s selection readable instead of imposing a one-line fixed height', size => {
  render(<Select><SelectTrigger size={size} aria-label="Kunde"><SelectValue placeholder="Aktiven Kunden aus Firmendaten auswählen" /></SelectTrigger></Select>);
  const trigger = screen.getByRole('combobox', { name: 'Kunde' });
  expect(trigger).toHaveClass('h-auto', 'min-w-0', 'max-w-full', 'whitespace-normal');
  expect(trigger.className).not.toContain('line-clamp-1');
  expect(trigger.className).toContain('focus-visible:ring-2');
  expect(trigger.querySelector('svg')).toHaveClass('shrink-0');
});

it('retains the complete selected text and the caller label and disabled state', () => {
  const change = jest.fn();
  render(<Select value="north" disabled onValueChange={change}><SelectTrigger aria-label="Kunde aus Firmendaten auswählen"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="north">K-100 · Nordbaustellenkoordination und Verwaltung GmbH</SelectItem></SelectContent></Select>);
  const trigger = screen.getByRole('combobox', { name: 'Kunde aus Firmendaten auswählen' });
  expect(trigger).toBeDisabled();
  expect(trigger).toHaveTextContent('K-100 · Nordbaustellenkoordination und Verwaltung GmbH');
  fireEvent.keyDown(trigger, { key: 'Enter' });
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  expect(change).not.toHaveBeenCalled();
});

it('places a selection on its actual owner layer and follows only that context', () => {
  const contents = (layer: number) => <DialogLayerContext.Provider value={900}><DialogLayerContext.Provider value={layer}><Select open><SelectTrigger aria-label="Kunde"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="one">Baufirma</SelectItem></SelectContent></Select></DialogLayerContext.Provider></DialogLayerContext.Provider>;
  const view = render(contents(300));
  const list = () => document.querySelector<HTMLElement>('[role="listbox"]')!;
  expect(list()).not.toBeNull();
  expect(list().style.zIndex).toBe('301');
  view.rerender(contents(600));
  expect(list().style.zIndex).toBe('601');
});

it('retains explicit selection styles, placement and refs without requiring a window owner', () => {
  const ref = { current: null as HTMLDivElement | null };
  const contents = (style?: React.CSSProperties) => <Select open><SelectTrigger aria-label="Status"><SelectValue /></SelectTrigger><SelectContent ref={ref} position="item-aligned" className="caller-select" style={style}><SelectItem value="active">Aktiv</SelectItem></SelectContent></Select>;
  const view = render(contents());
  expect(ref.current).not.toBeNull();
  expect(ref.current).toBe(document.querySelector('[role="listbox"]'));
  expect(ref.current).toHaveClass('caller-select', 'z-[120]');
  expect(ref.current?.style.zIndex).toBe('');
  view.rerender(contents({ zIndex: 700, maxWidth: 240 }));
  expect(ref.current?.style.zIndex).toBe('700');
  expect(ref.current?.style.maxWidth).toBe('240px');
});

it('caps the selection viewport and makes long option labels wrappable with ordinary touch targets', () => {
  render(<Select open><SelectTrigger aria-label="Projekt"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="north">Nordbaustellenkoordination</SelectItem><SelectItem value="locked" disabled>Gesperrtes Projekt</SelectItem></SelectContent></Select>);
  const content = document.querySelector<HTMLElement>('[role="listbox"]')!;
  expect(content).not.toBeNull();
  expect(content.className).toContain('--radix-select-content-available-height');
  const viewport = content.querySelector('[data-radix-select-viewport]');
  expect(viewport).toHaveClass('min-w-0', 'max-w-full');
  expect(viewport?.className).not.toContain('h-[var(--radix-select-trigger-height)]');
  const options = content.querySelectorAll('[role="option"]');
  expect(options).toHaveLength(2);
  for (const option of options) expect(option).toHaveClass('min-h-11', 'whitespace-normal', '[overflow-wrap:anywhere]');
  expect(options[1]).toHaveTextContent('Gesperrtes Projekt');
  expect(options[1]).toHaveAttribute('aria-disabled', 'true');
});

it('consumes selection Escape before a stale lower document listener while preserving caller veto', () => {
  let veto = false;
  const onEscape = jest.fn((event: KeyboardEvent) => { if (veto) event.preventDefault(); });
  const onOpenChange = jest.fn(), lowerEscape = jest.fn();
  const ref = { current: null as HTMLDivElement | null };
  render(<Select open onOpenChange={onOpenChange}><SelectTrigger aria-label="Kunde"><SelectValue /></SelectTrigger><SelectContent ref={ref} onEscapeKeyDown={onEscape}><SelectItem value="one">Baufirma</SelectItem></SelectContent></Select>);
  expect(ref.current).not.toBeNull();
  document.addEventListener('keydown', lowerEscape, true);
  try {
    fireEvent.keyDown(ref.current!, { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(lowerEscape).not.toHaveBeenCalled();
    veto = true;
    fireEvent.keyDown(ref.current!, { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(lowerEscape).not.toHaveBeenCalled();
    expect(document.body).toContainElement(ref.current);
  } finally {
    document.removeEventListener('keydown', lowerEscape, true);
  }
});
});

describe('shared compact popups', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => { cleanup(); act(() => jest.runOnlyPendingTimers()); jest.useRealTimers(); });

  it('consumes only its own Escape before a stale lower listener and respects caller veto', () => {
    let veto = false;
    const escape = jest.fn((event: KeyboardEvent) => { if (veto) event.preventDefault(); });
    const change = jest.fn(), lowerEscape = jest.fn();
    const ref = { current: null as HTMLDivElement | null };
    render(<Popover open onOpenChange={change}><PopoverTrigger>Notizen</PopoverTrigger><PopoverContent ref={ref} aria-label="Notizen bearbeiten" onEscapeKeyDown={escape}><input aria-label="Notiz" /></PopoverContent></Popover>);
    expect(ref.current).not.toBeNull();
    document.addEventListener('keydown', lowerEscape, true);
    try {
      fireEvent.keyDown(ref.current!, { key: 'Enter' });
      expect(lowerEscape).toHaveBeenCalledTimes(1);
      lowerEscape.mockClear();
      fireEvent.keyDown(ref.current!, { key: 'Escape' });
      expect(escape).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenCalledTimes(1);
      expect(change).toHaveBeenLastCalledWith(false);
      expect(lowerEscape).not.toHaveBeenCalled();
      veto = true;
      fireEvent.keyDown(ref.current!, { key: 'Escape' });
      expect(escape).toHaveBeenCalledTimes(2);
      expect(change).toHaveBeenCalledTimes(1);
      expect(lowerEscape).not.toHaveBeenCalled();
      expect(document.body).toContainElement(ref.current);
    } finally {
      document.removeEventListener('keydown', lowerEscape, true);
    }
  });

  it('follows its own window layer rather than another surrounding owner', () => {
    const contents = (layer: number) => <DialogLayerContext.Provider value={900}><DialogLayerContext.Provider value={layer}><Popover open><PopoverTrigger>Details</PopoverTrigger><PopoverContent aria-label="Details bearbeiten">Inhalt</PopoverContent></Popover></DialogLayerContext.Provider></DialogLayerContext.Provider>;
    const view = render(contents(300));
    expect(screen.getByRole('dialog', { name: 'Details bearbeiten' }).style.zIndex).toBe('301');
    view.rerender(contents(600));
    expect(screen.getByRole('dialog', { name: 'Details bearbeiten' }).style.zIndex).toBe('601');
  });

  it('keeps standalone use, refs, caller styles and placement options', () => {
    const ref = { current: null as HTMLDivElement | null };
    const contents = (style?: React.CSSProperties) => <DialogLayerContext.Provider value={300}><Popover open><PopoverTrigger>Details</PopoverTrigger><PopoverContent ref={ref} aria-label="Eigene Details" align="end" sideOffset={12} collisionPadding={16} className="caller-popup" style={style}>Inhalt</PopoverContent></Popover></DialogLayerContext.Provider>;
    const view = render(contents({ zIndex: 700, maxWidth: 240 }));
    expect(ref.current).toBe(screen.getByRole('dialog', { name: 'Eigene Details' }));
    expect(ref.current).toHaveClass('caller-popup');
    expect(ref.current).toHaveAttribute('data-align', 'end');
    expect(ref.current?.style.zIndex).toBe('700');
    expect(ref.current?.style.maxWidth).toBe('240px');
    view.rerender(<Popover open><PopoverTrigger>Details</PopoverTrigger><PopoverContent ref={ref} aria-label="Eigene Details">Inhalt</PopoverContent></Popover>);
    expect(ref.current).toHaveClass('z-[120]');
    expect(ref.current?.style.zIndex).toBe('');
  });

  it('bounds the portal to the available space while retaining scrollable content and long text', () => {
    const view = render(<Popover open><PopoverTrigger>Notizen</PopoverTrigger><PopoverContent aria-label="Projektnotizen" className="w-96"><p>ProjektunterlagenfreigabeNordbaustelleWiederherstellungsprüfung</p><button type="button">Übernehmen</button></PopoverContent></Popover>);
    const popup = screen.getByRole('dialog', { name: 'Projektnotizen' });
    expect(view.container).not.toContainElement(popup);
    expect(popup).toHaveClass('min-w-0', 'overflow-auto', 'overscroll-contain', '[overflow-wrap:anywhere]', 'w-96');
    expect(popup.className).toContain('--radix-popover-content-available-height');
    expect(popup.className).toContain('--radix-popover-content-available-width');
    expect(screen.getByRole('button', { name: 'Übernehmen' })).toBeEnabled();
    expect(popup).toHaveTextContent('ProjektunterlagenfreigabeNordbaustelleWiederherstellungsprüfung');
  });

  it.each([false, true])('preserves native open, focus return and caller Escape veto (modal=%s)', modal => {
    let veto = true;
    const change = jest.fn(), escape = jest.fn((event: KeyboardEvent) => { if (veto) event.preventDefault(); });
    render(<Popover modal={modal} onOpenChange={change}><PopoverTrigger>Notizen öffnen</PopoverTrigger><PopoverContent aria-label="Notizen bearbeiten" onEscapeKeyDown={escape}><input aria-label="Notiz" defaultValue="Entwurf bleibt erhalten" /></PopoverContent></Popover>);
    const trigger = screen.getByRole('button', { name: 'Notizen öffnen' });
    fireEvent.click(trigger);
    act(() => jest.runOnlyPendingTimers());
    const input = screen.getByRole('textbox', { name: 'Notiz' });
    expect(input).toHaveFocus();
    expect(change).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenLastCalledWith(true);
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(escape).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog', { name: 'Notizen bearbeiten' })).toBeVisible();
    expect(input).toHaveValue('Entwurf bleibt erhalten');
    expect(change).toHaveBeenCalledTimes(1);
    veto = false;
    fireEvent.keyDown(input, { key: 'Escape' });
    act(() => jest.runOnlyPendingTimers());
    expect(escape).toHaveBeenCalledTimes(2);
    expect(change).toHaveBeenCalledTimes(2);
    expect(change).toHaveBeenLastCalledWith(false);
    expect(screen.queryByRole('dialog', { name: 'Notizen bearbeiten' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

type ToolbarProps = ComponentProps<typeof EntityWorkspaceToolbar>;
function toolbarProps(overrides: Partial<ToolbarProps> = {}): ToolbarProps {
  return {
    title: 'Projekte', placeholder: 'Projektname eingeben', addLabel: 'Projekt anlegen',
    draft: 'Werkhalle', filter: '', statusFilter: '', sortMode: 'newest',
    statusOptions: ['Aktiv', 'Pausiert'], resultLabel: '2 von 2 Projekten sichtbar', hasActiveFilter: false,
    onDraftChange: jest.fn(), onSubmitDraft: jest.fn(), onFilterChange: jest.fn(),
    onStatusFilterChange: jest.fn(), onSortModeChange: jest.fn(), onClearFilters: jest.fn(),
    ...overrides,
  };
}

it('separates creation from search with visible, associated field labels and native controls', () => {
  render(<EntityWorkspaceToolbar {...toolbarProps()} />);
  const creation = screen.getByRole('group', { name: 'Neuer Eintrag' });
  const filters = screen.getByRole('group', { name: 'Suchen & filtern' });
  expect(within(creation).getByRole('textbox', { name: 'Projektname eingeben' })).toHaveAccessibleName('Projektname eingeben');
  for (const [label, name] of [['Projektname eingeben', 'Projektname eingeben'], ['Projekte filtern', 'Projekte filtern'], ['Status', 'Projekte nach Status filtern'], ['Sortieren', 'Projekte sortieren']]) {
    const text = screen.getByText(label, { exact: true });
    const control = screen.getByLabelText(name, { exact: true });
    expect(text.closest('label')).toHaveAttribute('for', control.id);
    expect(control.id).not.toBe('');
    expect(control.getAttribute('aria-label')?.toLocaleLowerCase('de-DE')).toContain(label.toLocaleLowerCase('de-DE'));
  }
  expect(within(filters).getByRole('status')).toHaveTextContent('2 von 2 Projekten sichtbar');
  expect(within(filters).queryByRole('button', { name: 'Projekt anlegen' })).not.toBeInTheDocument();
  expect(within(creation).queryByRole('combobox')).not.toBeInTheDocument();
});

it.each([{ draft: '' }, { draft: '  ' }, { canSubmit: false }])('does not submit an incomplete or unavailable creation by click or Enter (%j)', override => {
  const props = toolbarProps(override);
  render(<EntityWorkspaceToolbar {...props} />);
  const create = screen.getByRole('button', { name: props.addLabel });
  expect(create).toBeDisabled();
  fireEvent.click(create);
  fireEvent.keyDown(screen.getByLabelText(props.placeholder), { key: 'Enter' });
  expect(props.onSubmitDraft).not.toHaveBeenCalled();
});

it('submits an ordinary Enter exactly once without bubbling a form submission', () => {
  const props = toolbarProps(), outerSubmit = jest.fn();
  render(<form onSubmit={outerSubmit}><EntityWorkspaceToolbar {...props} /></form>);
  expect(fireEvent.keyDown(screen.getByLabelText(props.placeholder), { key: 'Enter' })).toBe(false);
  expect(props.onSubmitDraft).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: props.addLabel }));
  expect(props.onSubmitDraft).toHaveBeenCalledTimes(2);
  expect(outerSubmit).not.toHaveBeenCalled();
});

it.each([{ isComposing: true }, { keyCode: 229 }, { repeat: true }, { shiftKey: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }])('does not turn composing, repeated or modified Enter into a new entry (%j)', extra => {
  const props = toolbarProps();
  render(<EntityWorkspaceToolbar {...props} />);
  fireEvent.keyDown(screen.getByLabelText(props.placeholder), { key: 'Enter', ...extra });
  expect(props.onSubmitDraft).not.toHaveBeenCalled();
});

it('keeps document actions secondary, explicit buttons and independent from creation', () => {
  const props = toolbarProps({ onImportDocument: jest.fn(), onLinkDocument: jest.fn(), creationContext: <p>Kunde aus den Firmendaten</p>, hasActiveFilter: true });
  render(<EntityWorkspaceToolbar {...props} />);
  const creation = screen.getByRole('group', { name: 'Neuer Eintrag' });
  expect(within(creation).getByText('Kunde aus den Firmendaten')).toBeInTheDocument();
  for (const button of screen.getAllByRole('button')) expect(button).toHaveAttribute('type', 'button');
  fireEvent.click(screen.getByRole('button', { name: 'Datei importieren' }));
  fireEvent.click(screen.getByRole('button', { name: 'Datei verlinken' }));
  expect(props.onImportDocument).toHaveBeenCalledTimes(1);
  expect(props.onLinkDocument).toHaveBeenCalledTimes(1);
  expect(props.onSubmitDraft).not.toHaveBeenCalled();
});

it('changes and resets only filters while preserving an unfinished creation and sorting', () => {
  const submit = jest.fn();
  function Harness() {
    const [draft, setDraft] = useState('Werkhalle'), [filter, setFilter] = useState(''), [status, setStatus] = useState('');
    const [sort, setSort] = useState<ToolbarProps['sortMode']>('newest');
    return <EntityWorkspaceToolbar {...toolbarProps({ draft, filter, statusFilter: status, sortMode: sort, onDraftChange: setDraft, onFilterChange: setFilter, onStatusFilterChange: setStatus, onSortModeChange: setSort, onSubmitDraft: submit, hasActiveFilter: Boolean(filter || status), onClearFilters: () => { setFilter(''); setStatus(''); } })} />;
  }
  render(<Harness />);
  fireEvent.change(screen.getByLabelText('Projektname eingeben'), { target: { value: 'Unfertiger Entwurf' } });
  fireEvent.change(screen.getByLabelText('Projekte filtern'), { target: { value: 'Nord' } });
  fireEvent.keyDown(screen.getByLabelText('Projekte filtern'), { key: 'Enter' });
  fireEvent.change(screen.getByLabelText('Projekte nach Status filtern'), { target: { value: 'Pausiert' } });
  fireEvent.change(screen.getByLabelText('Projekte sortieren'), { target: { value: 'title' } });
  fireEvent.click(screen.getByRole('button', { name: 'Filter löschen' }));
  expect(screen.getByLabelText('Projekte filtern')).toHaveValue('');
  expect(screen.getByLabelText('Projekte nach Status filtern')).toHaveValue('');
  expect(screen.getByLabelText('Projekte sortieren')).toHaveValue('title');
  expect(screen.getByLabelText('Projektname eingeben')).toHaveValue('Unfertiger Entwurf');
  expect(screen.queryByRole('button', { name: 'Filter löschen' })).not.toBeInTheDocument();
  expect(submit).not.toHaveBeenCalled();
});

it('assigns unique field ids to multiple toolbars', () => {
  render(<><EntityWorkspaceToolbar {...toolbarProps()} /><EntityWorkspaceToolbar {...toolbarProps({ title: 'Kunden', placeholder: 'Kundenname eingeben', addLabel: 'Kunde anlegen' })} /></>);
  const controls = screen.getAllByRole('textbox').concat(screen.getAllByRole('combobox'));
  expect(new Set(controls.map(control => control.id)).size).toBe(controls.length);
  expect(controls.every(control => Boolean(control.id))).toBe(true);
});

it('suggests pages while typing, keeps keyboard focus, closes empty results with Escape and filters privileged suggestions',async()=>{
  mockRole='USER';render(<MemoryRouter><SidebarProvider><AppSidebar/><Location/></SidebarProvider></MemoryRouter>);
  const input=screen.getByRole('combobox',{name:'Suchen'});act(()=>input.focus());expect(await screen.findByRole('listbox',{name:'Suchvorschläge'})).toBeInTheDocument();
  fireEvent.change(input,{target:{value:'Bank'}});expect(screen.getByRole('option',{name:/Rechnungen/})).toBeInTheDocument();fireEvent.keyDown(input,{key:'ArrowDown'});expect(input).toHaveAttribute('aria-activedescendant');fireEvent.keyDown(input,{key:'Enter'});expect(screen.getByLabelText('Aktuelle Seite')).toHaveTextContent('/invoices');
  fireEvent.change(input,{target:{value:'zzzzzz'}});expect(await screen.findByText(/Keine passende Seite gefunden/)).toBeInTheDocument();fireEvent.keyDown(input,{key:'Escape'});expect(input).toHaveValue('zzzzzz');expect(input).toHaveAttribute('aria-expanded','false');
  fireEvent.change(input,{target:{value:'Team'}});expect(screen.queryByRole('option',{name:/Team & Benutzer/})).not.toBeInTheDocument();
});

it('shows a matching central invoice in the sidebar and ignores a late previous search', async () => {
  let resolveOld!: (value: Awaited<ReturnType<typeof invoiceApi.searchInvoiceSuggestions>>) => void;
  const search = jest.spyOn(invoiceApi, 'searchInvoiceSuggestions')
    .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }))
    .mockResolvedValueOnce([{ id: 'i2', number: 'RE-2026-42', customer: 'Müller GmbH', project: 'Werkhalle' }]);
  try {
    render(<MemoryRouter><SidebarProvider><SearchForm centralIdentity="firma:person" allowedUrls={['/invoices']} /></SidebarProvider></MemoryRouter>);
    const input = screen.getByRole('combobox', { name: 'Suchen' });
    fireEvent.change(input, { target: { value: 'alt' } });
    await new Promise(resolve => setTimeout(resolve, 300));
    fireEvent.change(input, { target: { value: 'Müller' } });
    expect(await screen.findByRole('option', { name: /RE-2026-42.*Müller GmbH/ })).toBeInTheDocument();
    await act(async () => resolveOld([{ id: 'old', number: 'RE-ALT', customer: 'Alt', project: 'Alt' }]));
    expect(screen.queryByRole('option', { name: /RE-ALT/ })).not.toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveValue('');
  } finally { search.mockRestore(); }
});

it('search suggestions stay inside mobile navigation and selecting one closes the menu',async()=>{
  mockMobile=true;render(<MemoryRouter><SidebarProvider><AppSidebar/><SidebarTrigger/><Location/></SidebarProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole('button',{name:'Navigation ein- oder ausklappen'}));const menu=screen.getByRole('dialog');const input=within(menu).getByRole('combobox',{name:'Suchen'});
  act(()=>input.focus());fireEvent.change(input,{target:{value:'Projekte'}});expect(await within(menu).findByRole('listbox',{name:'Suchvorschläge'})).toBeInTheDocument();expect(input).toHaveFocus();
  fireEvent.keyDown(input,{key:'Escape'});expect(screen.getByRole('dialog')).toBeInTheDocument();expect(input).toHaveValue('Projekte');expect(within(menu).queryByRole('listbox')).not.toBeInTheDocument();
  fireEvent.change(input,{target:{value:'Pro'}});fireEvent.click(within(menu).getByRole('option',{name:/Projekte/}));expect(screen.queryByRole('dialog')).not.toBeInTheDocument();expect(screen.getByLabelText('Aktuelle Seite')).toHaveTextContent('/projects');
});
