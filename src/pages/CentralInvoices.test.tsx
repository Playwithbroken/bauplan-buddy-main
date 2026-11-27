import type { ReactNode } from 'react';
import { act, fireEvent, render as renderUi, screen, within } from '@testing-library/react';
jest.mock('react-router-dom', () => {
  const { TextEncoder } = jest.requireActual('node:util');
  Object.assign(globalThis, { TextEncoder });
  return jest.requireActual('react-router-dom');
});
import { Link, MemoryRouter } from 'react-router-dom';
import CentralInvoices from './CentralInvoices';
import { bookkeepingViewKey, readBookkeepingView, saveBookkeepingView } from '@/domain/bookkeepingView';
import { downloadInvoicePdf, getInvoices, queueInvoiceEmail, getInvoiceEInvoicePreflight, type InvoiceEInvoicePreflight, type InvoiceRecord } from '@/services/api/invoiceWorkflowApi';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { projectsApi } from '@/services/api/projects.api';
import {invoiceXmlPreviewApi,type CancellationDraftView} from '@/services/api/invoiceXmlPreview.api';
import {getInvoicePayments,type InvoicePayments} from '@/services/api/invoicePaymentsApi';

let mockUser = { id: 'user-a', organizationId: 'company-a', role: 'MANAGER' };
const render = (ui: ReactNode, route = '/invoices') => renderUi(ui, { wrapper: ({ children }) => <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter> });
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
// These cases verify visibility, local choices and existing callbacks.
// Real Radix portals, focus, keyboard and viewport bounds are exercised by the isolated UI rehearsal.
jest.mock('@/components/ui/dropdown-menu', () => {
  const React = jest.requireActual('react');
  const Menu = React.createContext({ open: false, close: () => {}, toggle: () => {} });
  const Radio = React.createContext({ value: '', onValueChange: (_value: string) => {} });
  return {
    DropdownMenu: ({ children }: { children: React.ReactNode }) => {
      const [open, setOpen] = React.useState(false);
      return <Menu.Provider value={{ open, close: () => setOpen(false), toggle: () => setOpen((value: boolean) => !value) }}>{children}</Menu.Provider>;
    },
    DropdownMenuTrigger: ({ children }: { children: React.ReactElement }) => {
      const menu = React.useContext(Menu);
      return React.cloneElement(children, { onClick: menu.toggle, onKeyDown: (event: React.KeyboardEvent) => { if (event.key === 'Enter') menu.toggle(); } });
    },
    DropdownMenuContent: ({ children }: { children: React.ReactNode }) => React.useContext(Menu).open ? <div role="menu">{children}</div> : null,
    DropdownMenuLabel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    DropdownMenuSeparator: () => <hr />,
    DropdownMenuItem: ({ children, disabled, onSelect }: { children: React.ReactNode; disabled?: boolean; onSelect: () => void }) => {
      const menu = React.useContext(Menu);
      return <button role="menuitem" disabled={disabled} aria-disabled={disabled ? 'true' : undefined} onClick={() => { if (!disabled) { menu.close(); onSelect(); } }}>{children}</button>;
    },
    DropdownMenuRadioGroup: ({ children, value, onValueChange }: { children: React.ReactNode; value: string; onValueChange: (value: string) => void }) => <Radio.Provider value={{ value, onValueChange }}>{children}</Radio.Provider>,
    DropdownMenuRadioItem: ({ children, value }: { children: React.ReactNode; value: string }) => {
      const radio = React.useContext(Radio), menu = React.useContext(Menu);
      return <button role="menuitemradio" aria-checked={radio.value === value} onClick={() => { radio.onValueChange(value); menu.close(); }}>{children}</button>;
    },
  };
});
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser,hasRole:(roles:string[])=>roles.includes(mockUser.role) }) }));
jest.mock('@/services/api/invoiceXmlPreview.api',()=>({invoiceXmlPreviewApi:{cancellationDraft:jest.fn(),partialCancellation:jest.fn(),partialCancellationDraft:jest.fn(),savePartialCancellationDraft:jest.fn(),checkPartialCancellationXml:jest.fn(),approvePartialCancellation:jest.fn(),bookPartialCancellation:jest.fn(),release:jest.fn().mockResolvedValue({state:'UNAVAILABLE',invoiceId:'r1',invoiceNumber:'RE-1'}),prepare:jest.fn().mockResolvedValue({schemaVersion:1,invoiceId:'r1',invoiceNumber:'RE-1',dataSource:'SAVED_INVOICE',disposition:'DRAFT_PREVIEW_ONLY',exportAvailable:false,ready:false,fingerprint:null,detailsVersion:null,issues:[{code:'contact_format',message:'Grunddaten ergänzen.'}]}),check:jest.fn(),artifacts:jest.fn().mockResolvedValue({schemaVersion:1,invoiceId:'r1',invoiceNumber:'RE-1',records:[]}),saveArtifact:jest.fn(),downloadArtifact:jest.fn()},xmlPreviewError:()=> 'Prüfung nicht bestätigt.'}));
jest.mock('@/components/LayoutWithSidebar', () => ({ LayoutWithSidebar: ({ children }: { children: ReactNode }) => <>{children}</> }));
jest.mock('@/services/api/invoiceWorkflowApi', () => ({ getInvoices: jest.fn(), queueInvoiceEmail: jest.fn(), downloadInvoicePdf: jest.fn(), getInvoiceEInvoicePreflight:jest.fn() }));
jest.mock('@/services/api/projects.api', () => ({ projectsApi: { getAll: jest.fn().mockResolvedValue([]) } }));
jest.mock('@/services/api/invoicePaymentsApi',()=>({getInvoicePayments:jest.fn()}));
jest.mock('@/components/dialogs/InvoiceGenerationDialog', () => ({ InvoiceGenerationDialog: ({ open, projectData }: { open: boolean; projectData: { id: string } }) => open ? <div role="dialog" aria-label="Rechnungsentwurf"><span>{projectData.id}</span><input aria-label="Ungesicherter Rechnungsentwurf" /></div> : null }));
jest.mock('@/components/invoice/InvoiceEmailDialog', () => ({ InvoiceEmailDialog: ({ invoice }: { invoice: InvoiceRecord }) => <div role="dialog">Versand für {invoice.number}</div> }));
jest.mock('@/components/invoice/InvoicePaymentsDialog', () => ({ InvoicePaymentsDialog: () => <div role="dialog">Zentraler Zahlungsstand</div> }));
jest.mock('@/components/invoice/BankStatementImportDialog', () => ({ BankStatementImportDialog: ({ onClose }: { onClose: () => void }) => <div role="dialog">Zentrale Bankprüfliste<button onClick={onClose}>Bankprüfliste schließen</button></div> }));
jest.mock('@/components/position-catalog/PositionCatalogPanel', () => ({ PositionCatalogPanel: () => <p>Kataloginhalt</p> }));
jest.mock('@/components/position-catalog/WageAndRecipeCatalogPanel', () => ({ WageAndRecipeCatalogPanel: () => null }));
jest.mock('@/components/order-confirmation/CustomerOrderConfirmationBoard', () => ({ CustomerOrderConfirmationBoard: () => <p>Auftragsinhalt</p> }));
jest.mock('@/components/invoice/WorkSheetBoard', () => ({ WorkSheetBoard: ({ canManageTemplates }: { canManageTemplates: boolean }) => <div><input aria-label="Arbeitszettel-Entwurf" />{canManageTemplates && <button>Vorlage anlegen</button>}</div> }));

beforeEach(() => {
  localStorage.clear(); mockUser = { id: 'user-a', organizationId: 'company-a', role: 'MANAGER' };
  (getInvoices as jest.Mock).mockReset().mockResolvedValue([]);
  (projectsApi.getAll as jest.Mock).mockReset().mockResolvedValue([]);
  (queueInvoiceEmail as jest.Mock).mockReset(); (downloadInvoicePdf as jest.Mock).mockReset();
  jest.mocked(getInvoiceEInvoicePreflight).mockReset();
  jest.mocked(invoiceXmlPreviewApi.cancellationDraft).mockReset();
  jest.mocked(invoiceXmlPreviewApi.partialCancellation).mockReset();
  jest.mocked(invoiceXmlPreviewApi.partialCancellationDraft).mockReset();
  jest.mocked(invoiceXmlPreviewApi.savePartialCancellationDraft).mockReset();
  jest.mocked(invoiceXmlPreviewApi.checkPartialCancellationXml).mockReset();
  jest.mocked(invoiceXmlPreviewApi.approvePartialCancellation).mockReset();
  jest.mocked(invoiceXmlPreviewApi.bookPartialCancellation).mockReset();
  jest.mocked(getInvoicePayments).mockReset();
});
const selectTab = (name: string) => fireEvent.mouseDown(screen.getByRole('tab', { name }), { button: 0, ctrlKey: false });
it('opens the linked tab, preserves personal display settings and consumes the hint before later tab choices', async () => {
  const key = bookkeepingViewKey('company-a', 'user-a')!;
  saveBookkeepingView(key, { tab: 'invoices', density: 'compact', showHelp: false });
  const view = render(<CentralInvoices />, '/invoices?tab=confirmations');
  await act(async () => {});
  await screen.findByText('Auftragsinhalt');
  expect(screen.getByRole('tab', { name: 'Auftragsbestätigungen', exact: true })).toHaveAttribute('aria-selected', 'true');
  expect(readBookkeepingView(key)).toEqual({ tab: 'confirmations', density: 'compact', showHelp: false });
  selectTab('Arbeitszettel');
  expect(readBookkeepingView(key).tab).toBe('worksheets');
  view.unmount(); render(<CentralInvoices />);
  await act(async () => {});
  expect(screen.getByRole('tab', { name: 'Arbeitszettel', exact: true })).toHaveAttribute('aria-selected', 'true');
});
it('honors a direct link while already on the page and ignores unknown tab hints', async () => {
  render(<><Link to="/invoices?tab=confirmations">Bestätigung öffnen</Link><CentralInvoices /></>, '/invoices?tab=unknown');
  await screen.findByText('Noch keine zentrale Rechnung vorhanden.');
  expect(screen.getByRole('tab', { name: 'Rechnungen', exact: true })).toHaveAttribute('aria-selected', 'true');
  fireEvent.click(screen.getByRole('link', { name: 'Bestätigung öffnen' }));
  expect(await screen.findByRole('tab', { name: 'Auftragsbestätigungen', exact: true })).toHaveAttribute('aria-selected', 'true');
});
const more = (number: string) => fireEvent.keyDown(screen.getByRole('button', { name: `Weitere Aktionen für Rechnung ${number}` }), { key: 'Enter' });
const invoice = (changes: Partial<InvoiceRecord> = {}): InvoiceRecord => ({
  id: 'r1', number: 'RE-1', status: 'sent', customerId: 'customer-a', customerName: 'Müller GmbH', projectId: 'project-a', projectName: 'Werkhalle Nord', dueDate: '2026-10-20', issueDate: '2026-10-01', currency: 'EUR', totalAmount: 185.5678, subtotalAmount: 155.94, taxAmount: 29.63, taxTreatment: 'standard', lineItems: [], ...changes,
});

it('opens the invoice list filtered to the sidebar suggestion', async () => {
  jest.mocked(getInvoices).mockResolvedValue([invoice(), invoice({ id: 'r2', number: 'RE-2' })]);
  render(<CentralInvoices />, '/invoices?tab=invoices&search=RE-2');
  expect(await screen.findByRole('article', { name: 'Rechnung RE-2' })).toBeInTheDocument();
  expect(screen.queryByRole('article', { name: 'Rechnung RE-1' })).not.toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Rechnungen durchsuchen' })).toHaveValue('RE-2');
});

const paymentReview=():InvoicePayments=>({
  schemaVersion:1,organizationId:'company-a',invoiceId:'r1',number:'RE-1',currency:'EUR',status:'SENT',
  grossAmount:'119.00',receivedAmount:'19.00',balanceAmount:'100.00',legacyPaid:false,canRecord:true,
  entries:[{id:'p1',kind:'RECEIPT',amount:'19.00',paymentDate:'2026-11-01',method:'BANK_TRANSFER',
    reference:'Kontoauszug 1',note:null,reversalOfId:null,recordedBy:'manager',createdAt:'2026-11-01T12:00:00.000Z',reversed:false}],
});
it('previews a subset of released positions and clears the figures when the selection changes',async()=>{
  mockUser.role='ADMIN';
  jest.mocked(getInvoices).mockResolvedValue([invoice({released:true})]);
  jest.mocked(invoiceXmlPreviewApi.cancellationDraft).mockResolvedValue({schemaVersion:1,invoiceId:'r1',invoiceNumber:'RE-1',originalIssueDate:'2026-10-01',
    exportAvailable:false,output:null,blocked:null,totals:{currency:'EUR',net:'-150.00',tax:'-28.50',gross:'-178.50'},
    draft:null,approval:null,approvalAvailable:false,booking:null,bookingAvailable:false,refundDueAmount:'0.00'});
  const source='a'.repeat(64);
  const original={invoiceId:'r1',invoiceNumber:'RE-1',source,originalGross:'178.50',reviewHash:null,positions:[
    {position:1,label:'Material',quantity:'1',unit:'Stk.',net:'100.00'},
    {position:2,label:'Montage',quantity:'1',unit:'Std.',net:'50.00'},
  ]};
  jest.mocked(invoiceXmlPreviewApi.partialCancellation).mockResolvedValueOnce({...original,preview:null})
    .mockResolvedValueOnce({...original,reviewHash:source,preview:{selected:[1],net:'100.00',tax:'19.00',gross:'119.00',remainingGross:'59.50'}});
  render(preflightSurface());
  fireEvent.click(await screen.findByRole('button',{name:'Stornoentwurf',exact:true}));
  fireEvent.click(await screen.findByRole('button',{name:'Teilstorno-Vorschau öffnen'}));
  fireEvent.click(await screen.findByRole('checkbox',{name:/Material/}));
  const check=screen.getByRole('button',{name:'Korrekturbetrag prüfen'});
  fireEvent.click(check);
  expect(await screen.findByText('59,50 €')).toBeVisible();
  expect(invoiceXmlPreviewApi.partialCancellation).toHaveBeenLastCalledWith('r1',expect.any(AbortSignal),{source,selected:[1]});
  expect(screen.queryByRole('button',{name:'Stornoentwurf anlegen'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox',{name:/Montage/}));
  expect(check).toBeDisabled();
  expect(screen.queryByText('59,50 €')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Zurück zum Vollstorno'}));
  expect(screen.getByRole('button',{name:'Stornoentwurf anlegen'})).toBeDisabled();
});
it('recovers a saved partial draft after an unconfirmed response and reopens it from the invoice',async()=>{
  mockUser.role='ADMIN';
  jest.mocked(getInvoices).mockResolvedValue([invoice({released:true})]);
  const full:CancellationDraftView={schemaVersion:1,invoiceId:'r1',invoiceNumber:'RE-1',originalIssueDate:'2026-10-01',
    exportAvailable:false,output:null,blocked:null,totals:{currency:'EUR',net:'-150.00',tax:'-28.50',gross:'-178.50'},
    draft:null,approval:null,approvalAvailable:false,booking:null,bookingAvailable:false,refundDueAmount:'0.00'};
  jest.mocked(invoiceXmlPreviewApi.cancellationDraft).mockResolvedValueOnce(full).mockResolvedValue({...full,partialDraftExists:true});
  const source='a'.repeat(64),reason='Montage entfällt nach Prüfung';
  const first={position:1,label:'Montage',quantity:'1',unit:'Std.',net:'100.00'};
  const base={invoiceId:'r1',invoiceNumber:'RE-1',source,originalGross:'178.50',positions:[first,{position:2,label:'Material',quantity:'1',unit:'Stk.',net:'50.00'}]};
  const preview={selected:[1],net:'100.00',tax:'19.00',gross:'119.00',remainingGross:'59.50'};
  jest.mocked(invoiceXmlPreviewApi.partialCancellation).mockResolvedValueOnce({...base,reviewHash:null,preview:null})
    .mockResolvedValueOnce({...base,reviewHash:source,preview});
  jest.mocked(invoiceXmlPreviewApi.savePartialCancellationDraft).mockRejectedValueOnce(new Error('Antwort verloren'));
  const saved={...base,positions:[first],reviewHash:source,preview,approvalAvailable:true,
    draft:{id:'partial-draft',reason,createdAt:'2026-11-09T12:00:00.000Z'}};
  jest.mocked(invoiceXmlPreviewApi.partialCancellationDraft).mockResolvedValue(saved);
  render(preflightSurface());
  fireEvent.click(await screen.findByRole('button',{name:'Stornoentwurf',exact:true}));
  fireEvent.click(await screen.findByRole('button',{name:'Teilstorno-Vorschau öffnen'}));
  fireEvent.click(await screen.findByRole('checkbox',{name:/Montage/}));
  fireEvent.click(screen.getByRole('button',{name:'Korrekturbetrag prüfen'}));
  fireEvent.change(await screen.findByRole('textbox',{name:'Grund für das Teilstorno'}),{target:{value:reason}});
  fireEvent.click(screen.getByRole('button',{name:'Teilstornoentwurf speichern'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Speichern wurde nicht bestätigt');
  fireEvent.click(screen.getByRole('button',{name:'Gespeicherten Entwurf prüfen'}));
  expect(await screen.findByText('Teilstornoentwurf gespeichert')).toBeVisible();
  expect(screen.getByText(reason)).toBeVisible();
  expect(screen.queryByRole('button',{name:'Zurück zum Vollstorno'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Dialog schließen'}));
  fireEvent.click(await screen.findByRole('button',{name:'Stornoentwurf',exact:true}));
  expect(await screen.findByText('Teilstornoentwurf gespeichert')).toBeVisible();
  expect(invoiceXmlPreviewApi.savePartialCancellationDraft).toHaveBeenCalledTimes(1);
  jest.mocked(invoiceXmlPreviewApi.checkPartialCancellationXml)
    .mockResolvedValueOnce({accepted:false,errors:1,warnings:0,diagnostics:[{code:'BR-CO-16',severity:'error',message:'Zahlbetrag prüfen.'}],document:null,approvalFingerprint:null})
    .mockResolvedValueOnce({accepted:true,errors:0,warnings:0,diagnostics:[],document:new Blob(['test']),approvalFingerprint:source});
  const check=screen.getByRole('button',{name:'Korrektur-XML prüfen'});
  fireEvent.click(check);
  expect(await screen.findByText('Korrektur-XML abgewiesen')).toBeVisible();
  expect(screen.getByText('Zahlbetrag prüfen.')).toBeVisible();
  expect(screen.queryByRole('button',{name:'Geprüften XML-Entwurf herunterladen'})).not.toBeInTheDocument();
  expect(screen.queryByRole('link',{name:'Service-BW-Validator öffnen'})).not.toBeInTheDocument();
  fireEvent.click(check);
  expect(await screen.findByRole('button',{name:'Geprüften XML-Entwurf herunterladen'})).toBeVisible();
  expect(screen.getByRole('link',{name:'Service-BW-Validator öffnen'})).toHaveAttribute('href','https://erechnungsvalidator.service-bw.de/');
  expect(invoiceXmlPreviewApi.checkPartialCancellationXml).toHaveBeenCalledWith(expect.objectContaining({invoiceId:'r1',reviewHash:source}),expect.any(AbortSignal));
  jest.mocked(invoiceXmlPreviewApi.approvePartialCancellation).mockRejectedValueOnce(new Error('Antwort verloren'));
  const approved={...saved,approvalAvailable:false,bookingAvailable:true,
    approval:{number:'ST-TEIL-partial-draft',approvedAt:'2026-11-09T12:01:00.000Z',xmlSha256:source}};
  jest.mocked(invoiceXmlPreviewApi.partialCancellationDraft).mockResolvedValue(approved);
  const approve=screen.getByRole('button',{name:'Teilstorno intern freigeben'});
  expect(approve).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox',{name:/Ich bestätige die interne Freigabe/}));
  fireEvent.click(approve);
  expect(await screen.findByRole('alert')).toHaveTextContent('Die Freigabe wurde nicht bestätigt');
  fireEvent.click(screen.getByRole('button',{name:'Freigabestand neu laden'}));
  expect(await screen.findByText('Teilstorno intern freigegeben')).toBeVisible();
  expect(screen.getByText('Belegnummer ST-TEIL-partial-draft')).toBeVisible();
  expect(screen.queryByRole('button',{name:'Teilstorno intern freigeben'})).not.toBeInTheDocument();
  expect(invoiceXmlPreviewApi.approvePartialCancellation).toHaveBeenCalledTimes(1);
  jest.mocked(invoiceXmlPreviewApi.bookPartialCancellation).mockRejectedValueOnce(new Error('Antwort verloren'));
  jest.mocked(invoiceXmlPreviewApi.partialCancellationDraft).mockResolvedValue({...approved,bookingAvailable:false,exportAvailable:true,
    booking:{date:'2026-11-09',bookedAt:'2026-11-09T12:02:00.000Z'}});
  const book=screen.getByRole('button',{name:'Teilstorno buchen'});
  expect(book).toBeDisabled();
  expect(screen.queryByRole('button',{name:'Teilstorno-XML herunterladen'})).not.toBeInTheDocument();
  expect(screen.queryByRole('link',{name:'Service-BW-Validator öffnen'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox',{name:/Ich bestätige die Korrektur der Forderung/}));
  fireEvent.click(book);
  expect(await screen.findByRole('alert')).toHaveTextContent('Die Buchung wurde nicht bestätigt');
  fireEvent.click(screen.getByRole('button',{name:'Buchungsstand neu laden'}));
  expect(await screen.findByText('Teilstorno gebucht')).toBeVisible();
  expect(screen.getByRole('button',{name:'Teilstorno-XML herunterladen'})).toBeVisible();
  expect(screen.getByRole('link',{name:'Service-BW-Validator öffnen'})).toHaveAttribute('target','_blank');
  expect(screen.getByRole('button',{name:'Teilstorno-PDF herunterladen'})).toBeVisible();
  expect(screen.getByRole('checkbox',{name:'Mit Briefpapier'})).toBeChecked();
  expect(screen.queryByRole('button',{name:'Teilstorno buchen'})).not.toBeInTheDocument();
  expect(invoiceXmlPreviewApi.bookPartialCancellation).toHaveBeenCalledTimes(1);
}, 15000);

it.each([false,true])('only offers the external check for a booked full cancellation if XML output is available (%s)',async exportAvailable=>{
  const bookedAt='2026-11-17T10:00:00.000Z';
  jest.mocked(getInvoices).mockResolvedValue([invoice({status:'cancelled',released:true})]);
  jest.mocked(invoiceXmlPreviewApi.cancellationDraft).mockResolvedValue({
    schemaVersion:1,invoiceId:'r1',invoiceNumber:'RE-1',originalIssueDate:'2026-10-01',exportAvailable,
    blocked:null,output:exportAvailable?{xmlSha256:'a'.repeat(64)}:null,totals:{currency:'EUR',net:'-100.00',tax:'-19.00',gross:'-119.00'},
    draft:{id:'draft-full',reason:'Fiktive doppelte Rechnung',createdAt:bookedAt},approval:{number:'ST-TEST',approvedAt:bookedAt},
    approvalAvailable:false,booking:{bookingDate:'2026-11-17',bookedAt},bookingAvailable:false,
  });
  render(preflightSurface());
  fireEvent.click(await screen.findByRole('button',{name:'Stornobeleg',exact:true}));
  await screen.findByText('Storno intern gebucht');
  const link=screen.queryByRole('link',{name:'Service-BW-Validator öffnen'});
  if(exportAvailable){
    expect(link).toHaveAttribute('href','https://erechnungsvalidator.service-bw.de/');
    expect(screen.getByRole('button',{name:'Storno-XML herunterladen'})).toBeVisible();
  }else expect(link).not.toBeInTheDocument();
});
async function openPaymentReview(){
  const blocked:CancellationDraftView={schemaVersion:1,invoiceId:'r1',invoiceNumber:'RE-1',originalIssueDate:'2026-10-01',
    exportAvailable:false,output:null,blocked:'PAYMENT_EXISTS',totals:null,draft:null,approval:null,approvalAvailable:false,booking:null,bookingAvailable:false};
  mockUser.role='ADMIN';
  jest.mocked(getInvoices).mockResolvedValue([invoice({released:true})]);
  jest.mocked(invoiceXmlPreviewApi.cancellationDraft).mockResolvedValue(blocked);
  const mounted=render(preflightSurface());
  await screen.findByRole('article',{name:'Rechnung RE-1'});
  fireEvent.click(screen.getByRole('button',{name:'Stornoentwurf',exact:true}));
  return mounted;
}
it.each(['partial','paid','reversed','legacy'] as const)('explains %s payment evidence before a correction and opens the existing history',async kind=>{
  const payments=paymentReview();
  let heading='Teilzahlung erfasst';
  if(kind==='paid'){
    payments.status='PAID';payments.receivedAmount='119.00';payments.balanceAmount='0.00';payments.canRecord=false;
    payments.entries[0].amount='119.00';heading='Vollständige Zahlung erfasst';
  }else if(kind==='reversed'){
    payments.receivedAmount='0.00';payments.balanceAmount='119.00';payments.entries[0].reversed=true;
    payments.entries.push({...payments.entries[0],id:'reverse',kind:'REVERSAL',reversalOfId:'p1',note:'Falsch erfasst',reversed:false});
    heading='Zahlungserfassung vollständig korrigiert';
  }else if(kind==='legacy'){
    payments.status='PAID';payments.receivedAmount='0.00';payments.balanceAmount='0.00';payments.canRecord=false;
    payments.entries=[];payments.legacyPaid=true;heading='Als bezahlt übernommener Altbeleg';
  }
  jest.mocked(getInvoicePayments).mockResolvedValue(payments);
  await openPaymentReview();
  const review=await screen.findByRole('region',{name:'Zahlungsprüfung vor Rechnungskorrektur'});
  expect(within(review).getByRole('heading',{name:heading})).toBeVisible();
  expect(review).toHaveTextContent('119,00');
  if(kind==='legacy'){
    expect(review).toHaveTextContent('Nachweis fehlt');
    expect(within(review).queryByText('0,00 €')).not.toBeInTheDocument();
  }else expect(review).toHaveTextContent(kind==='partial'?'19,00':kind==='reversed'?'0 aktive Zahlungseingänge':'119,00');
  expect(screen.queryByRole('button',{name:'Stornoentwurf anlegen'})).not.toBeInTheDocument();
  expect(queueInvoiceEmail).not.toHaveBeenCalled();expect(downloadInvoicePdf).not.toHaveBeenCalled();
  expect(getInvoicePayments).toHaveBeenCalledWith('company-a','r1',{signal:expect.any(AbortSignal)});
  fireEvent.click(within(review).getByRole('button',{name:'Zahlungshistorie öffnen'}));
  expect(screen.getByRole('dialog')).toHaveTextContent('Zentraler Zahlungsstand');
  expect(screen.queryByRole('region',{name:'Zahlungsprüfung vor Rechnungskorrektur'})).not.toBeInTheDocument();
});
it('does not substitute list amounts after a failed or mismatched payment read and allows an explicit retry',async()=>{
  jest.mocked(getInvoicePayments).mockResolvedValueOnce({...paymentReview(),number:'RE-OTHER'}).mockRejectedValueOnce(new Error('network'))
    .mockResolvedValueOnce(paymentReview());
  await openPaymentReview();
  const failure=await screen.findByRole('alert');
  expect(failure).toHaveTextContent('Zahlungsnachweise konnten nicht sicher geladen');
  const review=screen.getByRole('region',{name:'Zahlungsprüfung vor Rechnungskorrektur'});
  expect(review).not.toHaveTextContent('185,57');
  fireEvent.click(within(review).getByRole('button',{name:'Zahlungsprüfung erneut laden'}));
  await screen.findByRole('alert');
  expect(getInvoicePayments).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button',{name:'Zahlungsprüfung erneut laden'}));
  await screen.findByRole('heading',{name:'Teilzahlung erfasst'});
  expect(getInvoicePayments).toHaveBeenCalledTimes(3);
});
it('aborts a pending correction review when the account changes',async()=>{
  let complete!:(value:InvoicePayments)=>void;
  jest.mocked(getInvoicePayments).mockImplementation(()=>new Promise(resolve=>{complete=resolve;}));
  const mounted=await openPaymentReview();
  await screen.findByText('Zahlungsnachweise werden geprüft …');
  const signal=jest.mocked(getInvoicePayments).mock.calls[0][2]!.signal!;
  mockUser={id:'other',organizationId:'company-b',role:'ADMIN'};
  jest.mocked(getInvoices).mockResolvedValue([]);
  mounted.rerender(preflightSurface());
  expect(signal.aborted).toBe(true);
  await act(async()=>{complete(paymentReview());});
  expect(screen.queryByText('Teilzahlung erfasst')).not.toBeInTheDocument();
});
it('offers a fresh draft check after complete payment corrections and keeps the history reachable',async()=>{
  const payments=paymentReview();
  payments.entries[0].reversed=true;
  payments.entries.push({...payments.entries[0],id:'reversal',kind:'REVERSAL',reversalOfId:'p1',reversed:false,note:'Doppelt erfasst'});
  payments.receivedAmount='0.00';payments.balanceAmount='119.00';
  jest.mocked(getInvoicePayments).mockResolvedValue(payments);
  await openPaymentReview();
  await screen.findByRole('heading',{name:'Zahlungserfassung vollständig korrigiert'});
  jest.mocked(invoiceXmlPreviewApi.cancellationDraft).mockResolvedValue({
    schemaVersion:1,invoiceId:'r1',invoiceNumber:'RE-1',originalIssueDate:'2026-10-01',exportAvailable:false,output:null,
    blocked:null,totals:{currency:'EUR',net:'-100.00',tax:'-19.00',gross:'-119.00'},draft:null,approval:null,
    approvalAvailable:false,booking:null,bookingAvailable:false,paymentHistoryEntries:2,
  });
  fireEvent.click(screen.getByRole('button',{name:'Stornoentwurf neu prüfen'}));
  await screen.findByText(/2 Einträge bleiben in der Zahlungshistorie erhalten/);
  expect(screen.getByRole('button',{name:'Stornoentwurf anlegen'})).toBeDisabled();
  expect(getInvoicePayments).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button',{name:'Zahlungshistorie öffnen'}));
  expect(screen.getByRole('dialog')).toHaveTextContent('Zentraler Zahlungsstand');
});

const preflight:InvoiceEInvoicePreflight={ schemaVersion:1,invoiceId:'r1',invoiceNumber:'RE-1',profile:'XRECHNUNG',dataSource:'SAVED_INVOICE',exportAvailable:false,validation:'NOT_RUN',totals:{ currency:'EUR',net:'371.14',tax:'70.52',gross:'441.66' },checks:[
  { code:'saved_calculation',area:'invoice',state:'present',message:'Gespeicherte Summen stimmen überein.' },{ code:'service_date',area:'invoice',state:'missing',message:'Leistungsdatum fehlt.' },{ code:'buyer_address',area:'parties',state:'present',message:'Gespeicherte Kundenanschrift.' },{ code:'unit_codes',area:'positions',state:'present',message:'Bekannte Einheiten.' },{ code:'xml_validation',area:'implementation',state:'blocked',message:'XML wurde nicht validiert.' },
] };
const preflightSurface=()=><DialogManagerProvider><CentralInvoices /></DialogManagerProvider>;
async function openPreflight(){ await screen.findByRole('article',{ name:'Rechnung RE-1' });more('RE-1');await act(async()=>{ fireEvent.click(screen.getByRole('menuitem',{ name:'E-Rechnung: Daten prüfen' })); }); }
it('only explicitly reads preflight, with saved amounts, clear gaps and no XML/send/payment action',async()=>{
  jest.mocked(getInvoices).mockResolvedValue([invoice()]);jest.mocked(getInvoiceEInvoicePreflight).mockResolvedValue(preflight);render(preflightSurface());
  await screen.findByRole('article',{ name:'Rechnung RE-1' });expect(getInvoiceEInvoicePreflight).not.toHaveBeenCalled();await openPreflight();
  await screen.findByText('Leistungsdatum fehlt.');expect(screen.getByRole('dialog')).toHaveTextContent('441,66');expect(screen.getByRole('dialog')).toHaveTextContent('Rechnungsdaten, XML-Prüfkopien und Freigabestand.');expect(screen.getByRole('button',{name:'Prüfen und Prüfkopie speichern',exact:true})).toBeDisabled();
  expect(screen.queryByRole('button',{ name:/XML herunterladen/ })).not.toBeInTheDocument();expect(queueInvoiceEmail).not.toHaveBeenCalled();expect(downloadInvoicePdf).not.toHaveBeenCalled();
});
it('does not show stale data after failure and permits only an explicit retry',async()=>{
  jest.mocked(getInvoices).mockResolvedValue([invoice()]);jest.mocked(getInvoiceEInvoicePreflight).mockRejectedValueOnce(new Error('Lost')).mockResolvedValue(preflight);render(preflightSurface());await openPreflight();
  await screen.findByText(/Prüfstand konnte nicht sicher geladen/);expect(screen.queryByLabelText('Gespeicherte Rechnungssummen')).not.toBeInTheDocument();expect(getInvoiceEInvoicePreflight).toHaveBeenCalledTimes(1);
  await act(async()=>{ fireEvent.click(screen.getByRole('button',{ name:'Erneut prüfen' })); });await screen.findByText('Leistungsdatum fehlt.');expect(getInvoiceEInvoicePreflight).toHaveBeenCalledTimes(2);
});
it.each(['account','role','close'])('ignores a late preflight after %s change',async change=>{
  jest.mocked(getInvoices).mockResolvedValue([invoice()]);let resolve!:(value:InvoiceEInvoicePreflight)=>void;jest.mocked(getInvoiceEInvoicePreflight).mockImplementation(()=>new Promise(done=>{ resolve=done; }));const view=render(preflightSurface());await openPreflight();
  const signal=jest.mocked(getInvoiceEInvoicePreflight).mock.calls[0][1]!;
  if(change==='close')fireEvent.click(screen.getByRole('button',{ name:'Schließen',exact:true }));else{ mockUser=change==='role'?{ ...mockUser,role:'USER' }:{ id:'other',organizationId:'company-b',role:'MANAGER' };view.rerender(preflightSurface()); }
  await act(async()=>{ resolve(preflight); });expect(signal.aborted).toBe(true);expect(screen.queryByText('Leistungsdatum fehlt.')).not.toBeInTheDocument();expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('does not offer the commercial preflight to USER',async()=>{
  mockUser={ ...mockUser,role:'USER' };jest.mocked(getInvoices).mockResolvedValue([invoice()]);render(preflightSurface());await screen.findByRole('article',{ name:'Rechnung RE-1' });more('RE-1');expect(screen.queryByRole('menuitem',{ name:'E-Rechnung: Daten prüfen' })).not.toBeInTheDocument();expect(getInvoiceEInvoicePreflight).not.toHaveBeenCalled();
});

it('does not offer central creation to USER but preserves the existing invoice overview', async () => {
  mockUser.role = 'USER'; (getInvoices as jest.Mock).mockResolvedValue([invoice()]); render(<CentralInvoices />);
  await screen.findByRole('article', { name: 'Rechnung RE-1' });
  expect(screen.queryByRole('button', { name: 'Rechnung erstellen', exact: true })).not.toBeInTheDocument();
  expect(screen.queryByLabelText('Projekt für neue Rechnung auswählen')).not.toBeInTheDocument();
});

it('separates work areas and retains an unsaved draft across tab switches', async () => {
  render(<CentralInvoices />);
  await screen.findByText('Noch keine zentrale Rechnung vorhanden.');
  expect(screen.getByRole('tab', { name: 'Rechnungen' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.queryByRole('button', { name: 'Vorlage anlegen' })).not.toBeInTheDocument();
  selectTab('Arbeitszettel');
  fireEvent.change(screen.getByLabelText('Arbeitszettel-Entwurf'), { target: { value: 'Nicht verlieren' } });
  selectTab('Firmenkatalog');
  expect(screen.getByText('Kataloginhalt')).toBeVisible();
  expect(screen.getByLabelText('Arbeitszettel-Entwurf')).not.toBeVisible();
  selectTab('Arbeitszettel');
  expect(screen.getByLabelText('Arbeitszettel-Entwurf')).toHaveValue('Nicht verlieren');
});

it('persists local display choices per user and organization, without granting template rights', async () => {
  const firstKey = bookkeepingViewKey('company-a', 'user-a');
  saveBookkeepingView(firstKey, { tab: 'worksheets', density: 'compact', showHelp: false });
  const rendered = render(<CentralInvoices />);
  await screen.findByRole('button', { name: 'Vorlage anlegen' });
  expect(screen.getByRole('tab', { name: 'Arbeitszettel' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByLabelText('Dichte der Rechnungskarten')).toHaveValue('compact');
  mockUser = { id: 'user-b', organizationId: 'company-b', role: 'USER' };
  rendered.rerender(<CentralInvoices />);
  await screen.findByText('Noch keine zentrale Rechnung vorhanden.');
  expect(screen.getByRole('tab', { name: 'Rechnungen' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByLabelText('Dichte der Rechnungskarten')).toHaveValue('comfortable');
  selectTab('Arbeitszettel');
  expect(screen.queryByRole('button', { name: 'Vorlage anlegen' })).not.toBeInTheDocument();
  expect(readBookkeepingView(firstKey)).toEqual({ tab: 'worksheets', density: 'compact', showHelp: false });
});

it('validates corrupted preferences and tolerates disabled browser storage', () => {
  const key = bookkeepingViewKey('a', 'b')!;
  expect(bookkeepingViewKey()).toBeNull();
  localStorage.setItem(key, '{bad');
  expect(readBookkeepingView(key)).toEqual({ tab: 'invoices', density: 'comfortable', showHelp: true });
  localStorage.setItem(key, JSON.stringify({ tab: 'admin', density: 'tiny', showHelp: 'false' }));
  expect(readBookkeepingView(key)).toEqual({ tab: 'invoices', density: 'comfortable', showHelp: true });
  const read = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Blocked'); });
  const write = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Blocked'); });
  expect(() => saveBookkeepingView(key, readBookkeepingView(key))).not.toThrow();
  read.mockRestore(); write.mockRestore();
});
it('offers central payments to managers and removes an open payment dialog immediately when rights are lost', async () => {
  (getInvoices as jest.Mock).mockResolvedValueOnce([{ id: 'r1', number: 'RE-1', status: 'sent', customerName: 'Testkunde', projectName: 'Testprojekt', dueDate: '2026-10-10', totalAmount: 119 }]);
  const rendered = render(<CentralInvoices />); await screen.findByRole('article', { name: 'Rechnung RE-1' });
  more('RE-1'); fireEvent.click(screen.getByRole('menuitem', { name: 'Zahlungseingänge & Restbetrag' })); expect(screen.getByRole('dialog')).toBeInTheDocument();
  mockUser = { ...mockUser, role: 'USER' }; rendered.rerender(<CentralInvoices />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Zahlungseingänge & Restbetrag' })).not.toBeInTheDocument();
});

it('shows one PDF main action and one more menu, with exact amount and collapsed customer references', async () => {
  (getInvoices as jest.Mock).mockResolvedValue([invoice({ customerOrderNumber: 'BE-789', customerReference: 'Bauleiter Nord' })]);
  render(<CentralInvoices />); const card = await screen.findByRole('article', { name: 'Rechnung RE-1' });
  expect(within(card).getAllByRole('button')).toHaveLength(2);
  expect(within(card).getByText('185,57 €')).toBeVisible(); expect(within(card).getByText('20.10.2026')).toBeVisible();
  expect(within(card).getByText('BE-789')).not.toBeVisible();
  fireEvent.click(within(card).getByText('Kundenreferenzen')); expect(within(card).getByText('BE-789')).toBeVisible();
  expect(screen.queryByRole('menu')).not.toBeInTheDocument(); more('RE-1');
  expect(screen.getByRole('menuitem', { name: 'Zahlungseingänge & Restbetrag' })).toBeVisible();
  expect(screen.getByRole('menuitem', { name: 'Per E-Mail senden' })).toBeVisible();
  expect(downloadInvoicePdf).not.toHaveBeenCalled(); expect(queueInvoiceEmail).not.toHaveBeenCalled();
});

it.each(['re-1', 'mÜLLER', 'customer-a', 'werkhalle', 'project-a', 'bestell-789', 'Bauleiter Nord'])('searches only loaded invoice metadata by %s without requests or writes', async query => {
  (getInvoices as jest.Mock).mockResolvedValue([invoice({ customerOrderNumber: 'BESTELL-789', customerReference: 'Bauleiter Nord' }), invoice({ id: 'other', number: 'RE-2', customerId: 'other', customerName: 'Andere Firma', projectId: 'other', projectName: 'Anderes Projekt' })]);
  render(<CentralInvoices />); await screen.findByRole('article', { name: 'Rechnung RE-1' });
  fireEvent.change(screen.getByRole('textbox', { name: 'Rechnungen durchsuchen' }), { target: { value: ` ${query} ` } });
  expect(screen.getAllByRole('article')).toHaveLength(1); expect(screen.getByRole('article', { name: 'Rechnung RE-1' })).toBeVisible();
  expect(screen.getByText(/1 von 2 geladenen Rechnungen/)).toBeVisible(); expect(getInvoices).toHaveBeenCalledTimes(1);
  expect(downloadInvoicePdf).not.toHaveBeenCalled(); expect(queueInvoiceEmail).not.toHaveBeenCalled();
});

it('combines text and persisted status, distinguishes no matches from no records and resets both', async () => {
  (getInvoices as jest.Mock).mockResolvedValue([invoice({ dueDate: '2020-01-01' }), invoice({ id: 'paid', number: 'RE-PAID', status: 'paid' })]);
  render(<CentralInvoices />); await screen.findByRole('article', { name: 'Rechnung RE-1' });
  fireEvent.change(screen.getByLabelText('Rechnungsstatus filtern'), { target: { value: 'overdue' } });
  expect(screen.getByText('Keine Rechnungen passen zu diesen Filtern.')).toBeVisible();
  expect(screen.queryByText('Noch keine zentrale Rechnung vorhanden.')).not.toBeInTheDocument();
  // A past due date alone must not invent a changed accounting status.
  fireEvent.change(screen.getByLabelText('Rechnungsstatus filtern'), { target: { value: 'paid' } });
  expect(screen.getAllByRole('article')).toHaveLength(1);
  fireEvent.change(screen.getByLabelText('Rechnungen durchsuchen'), { target: { value: 'not-present' } });
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Filter zurücksetzen' }));
  expect(screen.getAllByRole('article')).toHaveLength(2); expect(screen.getByLabelText('Rechnungsstatus filtern')).toHaveValue('all');
  expect(screen.getByLabelText('Rechnungen durchsuchen')).toHaveValue('');
});

it.each([undefined, 'not-a-date', '2026-02-31'])('never invents a due date for %s', async dueDate => {
  (getInvoices as jest.Mock).mockResolvedValue([invoice({ dueDate })]); render(<CentralInvoices />);
  const card = await screen.findByRole('article', { name: 'Rechnung RE-1' });
  expect(within(card).getByText('Nicht angegeben')).toBeVisible(); expect(within(card).queryByText(/Invalid Date/)).not.toBeInTheDocument();
});

it('does not expose payment actions to USER and disables sending cancelled invoices, but permits their saved PDF', async () => {
  mockUser = { ...mockUser, role: 'USER' }; (getInvoices as jest.Mock).mockResolvedValue([invoice({ status: 'cancelled' })]);
  render(<CentralInvoices />); await screen.findByRole('article', { name: 'Rechnung RE-1' }); more('RE-1');
  expect(screen.queryByRole('menuitem', { name: 'Zahlungseingänge & Restbetrag' })).not.toBeInTheDocument();
  const send = screen.getByRole('menuitem', { name: 'Per E-Mail senden' }); expect(send).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(send); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(queueInvoiceEmail).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Gespeicherten Beleg als PDF laden' })).not.toBeDisabled();
});

it('opens the existing email preparation only on selection, without sending immediately', async () => {
  (getInvoices as jest.Mock).mockResolvedValue([invoice()]); render(<CentralInvoices />);
  await screen.findByRole('article', { name: 'Rechnung RE-1' }); more('RE-1');
  fireEvent.click(screen.getByRole('menuitem', { name: 'Per E-Mail senden' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Versand für RE-1'); expect(queueInvoiceEmail).not.toHaveBeenCalled();
});

it('resets transient search and open evidence on an account switch without persisting invoice metadata', async () => {
  (getInvoices as jest.Mock).mockResolvedValue([invoice()]); const view = render(<CentralInvoices />);
  await screen.findByRole('article', { name: 'Rechnung RE-1' }); more('RE-1'); fireEvent.click(screen.getByRole('menuitem', { name: 'Per E-Mail senden' }));
  fireEvent.change(screen.getByLabelText('Rechnungen durchsuchen'), { target: { value: 'Müller' } });
  fireEvent.change(screen.getByLabelText('Rechnungsstatus filtern'), { target: { value: 'sent' } });
  mockUser = { id: 'other', organizationId: 'other', role: 'USER' }; (getInvoices as jest.Mock).mockResolvedValue([]); view.rerender(<CentralInvoices />);
  await screen.findByText('Noch keine zentrale Rechnung vorhanden.');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Rechnungen durchsuchen')).toHaveValue(''); expect(screen.getByLabelText('Rechnungsstatus filtern')).toHaveValue('all');
  for (let index = 0; index < localStorage.length; index++) expect(localStorage.getItem(localStorage.key(index)!)).not.toMatch(/Müller|RE-1/);
});

it('drops stale invoices and blocks starting another invoice if a refresh fails', async () => {
  (getInvoices as jest.Mock).mockResolvedValueOnce([invoice()]).mockRejectedValueOnce(new Error('Verbindung unterbrochen'));
  render(<CentralInvoices />); await screen.findByRole('article', { name: 'Rechnung RE-1' });
  fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' })); await screen.findByRole('alert');
  expect(screen.queryByRole('article')).not.toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Rechnung erstellen' })).toBeDisabled();
});

it('keeps an already open invoice form and its inputs mounted when a background refresh fails', async () => {
  (getInvoices as jest.Mock).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('Verbindung unterbrochen'));
  (projectsApi.getAll as jest.Mock).mockResolvedValue([{ id: 'project-a', name: 'Werkhalle', customerId: 'customer-a', customerName: 'Kunde GmbH' }]);
  render(<CentralInvoices />); await screen.findByText('Noch keine zentrale Rechnung vorhanden.');
  fireEvent.change(screen.getByLabelText('Projekt für neue Rechnung auswählen'), { target: { value: 'project-a' } });
  fireEvent.click(screen.getByRole('button', { name: 'Rechnung erstellen' }));
  fireEvent.change(screen.getByLabelText('Ungesicherter Rechnungsentwurf'), { target: { value: 'Nicht verlieren' } });
  fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' })); await screen.findByRole('alert');
  expect(screen.getByRole('dialog', { name: 'Rechnungsentwurf' })).toHaveTextContent('project-a');
  expect(screen.getByLabelText('Ungesicherter Rechnungsentwurf')).toHaveValue('Nicht verlieren');
});

it('does not transfer a delayed old account response into the newly selected firm', async () => {
  let complete!: (value: InvoiceRecord[]) => void;
  (getInvoices as jest.Mock).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; })).mockResolvedValueOnce([]);
  const view = render(<CentralInvoices />); mockUser = { id: 'other', organizationId: 'other', role: 'USER' }; view.rerender(<CentralInvoices />);
  await screen.findByText('Noch keine zentrale Rechnung vorhanden.');
  await act(async () => { complete([invoice()]); });
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
});
it('bank import is role-gated and a permission change immediately hides already opened evidence', async () => {
  const rendered = render(<CentralInvoices />); await screen.findByText('Noch keine zentrale Rechnung vorhanden.');
  fireEvent.click(screen.getByRole('button', { name: 'Bankimport · Prüfliste' })); expect(screen.getByText('Zentrale Bankprüfliste')).toBeInTheDocument();
  mockUser = { ...mockUser, role: 'USER' }; rendered.rerender(<CentralInvoices />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Bankimport · Prüfliste' })).not.toBeInTheDocument();
});
it('reloads central invoice status when closing the bank workflow, rather than retaining the pre-receipt status', async () => {
  (getInvoices as jest.Mock).mockResolvedValueOnce([{ id: 'bank', number: 'RE-BANK', status: 'sent', currency: 'EUR', totalAmount: '119.00' }]).mockResolvedValueOnce([{ id: 'bank', number: 'RE-BANK', status: 'paid', currency: 'EUR', totalAmount: '119.00' }]);
  render(<CentralInvoices />); const original = await screen.findByRole('article', { name: 'Rechnung RE-BANK' }); expect(within(original).getByText('Versendet')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Bankimport · Prüfliste' })); fireEvent.click(screen.getByRole('button', { name: 'Bankprüfliste schließen' }));
  const refreshed = await screen.findByRole('article', { name: 'Rechnung RE-BANK' }); expect(within(refreshed).getByText('Bezahlt')).toBeVisible(); expect(within(refreshed).queryByText('Versendet')).not.toBeInTheDocument(); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('shows the actual invoice currency and does not invent an EUR amount when currency or amount is missing', async () => {
  (getInvoices as jest.Mock).mockResolvedValueOnce([
    { id: 'usd', number: 'USD-1', currency: 'USD', status: 'sent', totalAmount: '119.00' },
    { id: 'unknown', number: 'UNKNOWN-1', status: 'sent', totalAmount: '119.00' },
    { id: 'missing', number: 'MISSING-1', currency: 'EUR', status: 'sent' },
  ]);
  render(<CentralInvoices />); await screen.findByRole('article', { name: 'Rechnung USD-1' });
  expect(screen.getByText('119,00 USD')).toBeInTheDocument(); expect(screen.getByText('119,00 Währung fehlt')).toBeInTheDocument(); expect(screen.getByText('Betrag nicht verfügbar')).toBeInTheDocument(); expect(screen.queryByText('119,00 €')).not.toBeInTheDocument();
});
