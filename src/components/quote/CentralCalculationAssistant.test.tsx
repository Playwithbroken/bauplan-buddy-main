import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CentralCalculationAssistant } from "./CentralCalculationAssistant";
import { quotesApi } from "@/services/api/quotes.api";
import { dialogDraftKey, readDialogDraft, writeDialogDraft } from '@/domain/dialogDraftFields';
import { createCalculationAssistantPosition } from '@/domain/calculationAssistantDraft';
import {fieldServiceApi} from '@/services/api/fieldServiceApi';
import { calculationCatalogApi } from '@/services/api/calculationCatalogApi';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { searchCalculationPurchasePrices } from '@/services/api/projectCosts.api';
import { searchLaborExperience } from '@/services/api/laborExperience.api';
import { searchMaterialExperience } from '@/services/api/materialExperience.api';

let account = { id: "user-a", organizationId: "company-a" };
let permitted = true;
let mockRole='MANAGER';
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: {...account,role:mockRole}, hasRole: (roles:string[]) => permitted&&roles.includes(mockRole) }) }));
jest.mock("@/services/api/quotes.api", () => ({ quotesApi: { getCalculationHistory: jest.fn(), create: jest.fn() } }));
jest.mock('@/services/api/fieldServiceApi',()=>({fieldServiceApi:{getTemplates:jest.fn()}}));
jest.mock('@/services/api/calculationCatalogApi', () => ({ calculationCatalogApi: { listServiceRecipes: jest.fn(), listWageGroups: jest.fn() } }));
jest.mock('@/services/api/projectCosts.api', () => ({ searchCalculationPurchasePrices: jest.fn() }));
jest.mock('@/services/api/laborExperience.api', () => ({ searchLaborExperience: jest.fn() }));
jest.mock('@/services/api/materialExperience.api', () => ({ searchMaterialExperience: jest.fn() }));
jest.mock('@/components/dashboard/ManagementDocumentDialog', () => ({ ManagementDocumentDialog: () => null }));
jest.mock("@/components/business-partner/BusinessPartnerCustomerSelect", () => ({ BusinessPartnerCustomerSelect: ({ onChange, disabled }: any) => <button disabled={disabled} onClick={() => onChange({ id: "customer-a", legalName: "Firma A", displayName: null })}>Testkunde auswählen</button> }));
const record = { id: "central-quote-1", kind: "experience", origin: "central-quote", sourceProjectId: "q1", sourceProjectName: "ANG-ALT-1", lineItem: { ordinal: "1", title: "Geländer Stahl", description: "Feuerverzinkt", quantity: 2, unit: "m", type: "normal" }, recipe: { explicitUnitPrice: 140 }, acceptedAt: new Date().toISOString() };
beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  jest.clearAllMocks(); permitted = true;mockRole='MANAGER'; account = { id: "user-a", organizationId: "company-a" };
  jest.mocked(quotesApi.getCalculationHistory).mockResolvedValue({ records: [record] as any, nextCursor: null, basis: "accepted-quote-sales-prices" });
  jest.mocked(quotesApi.create).mockResolvedValue({ number: "ANG-NEU" } as any);
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([{id:'m1',code:'MAT-1',name:'Internes Profil',title:'Profil nach Zeichnung',description:'Lieferung Profil',type:'material',unit:'kg',unitPrice:0.5678,taxRate:19,costPrice:0.4321,costNote:'PRIVATE-NOTE',active:true,version:3}]);
  jest.mocked(calculationCatalogApi.listServiceRecipes).mockResolvedValue([]);
  jest.mocked(calculationCatalogApi.listWageGroups).mockResolvedValue([]);
});
const recoveryKey = () => dialogDraftKey(account.organizationId, account.id, 'form:calculation-assistant')!;
const unloadPrevented = () => { const event = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(event); return event.defaultPrevented; };
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
it('uses a released material experience only after unit and scope confirmation', async () => {
  const source = { id: 'memory-a', fingerprint: 'b'.repeat(64), title: 'Geländer', unit: 'm', projectNumber: 'BV-1', quoteNumber: 'ANG-1',
    position: 1, quantity: '2', materialNet: '25.00', materialPerUnit: '12.5000', evidenceCount: 2, approvedAt: '2026-11-24T11:00:00Z' };
  jest.mocked(searchMaterialExperience).mockResolvedValueOnce({ results: [source, { ...source, id: 'memory-b', unit: 'kg' }], hasMore: false });
  render(<DialogManagerProvider><CentralCalculationAssistant /></DialogManagerProvider>);
  await screen.findByText('1 historische Positionen dieser Firma geladen.');
  fill('Positionsüberschrift 1', 'Geländer');
  fireEvent.click(screen.getByRole('button', { name: 'Materialwerte für Position 1 suchen' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Freigegebene Materialwerte suchen' }));
  fireEvent.click(await dialog.findByRole('button', { name: 'Erfahrungswert auswählen' }));
  expect(dialog.getByText('Einheit weicht von der aktuellen Position ab.')).toBeVisible();
  const apply = dialog.getByRole('button', { name: 'Als Materialkosten übernehmen' });
  expect(apply).toBeDisabled();
  fireEvent.click(dialog.getByRole('checkbox', { name: /Leistung, Einheit und Umfang passen/ }));
  fireEvent.click(apply);
  expect(screen.getByLabelText('Material €/Einheit · 1')).toHaveValue('12,5000');
  fireEvent.click(screen.getByRole('button', { name: 'Testkunde auswählen' }));
  fill('Bauvorhaben', 'Neuer Entwurf');
  fireEvent.click(screen.getByRole('checkbox', { name: /Mengen, Leistungsumfang/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Angebotsentwurf speichern' }));
  await screen.findByText(/Angebotsentwurf ANG-NEU gespeichert/);
  const [payload] = jest.mocked(quotesApi.create).mock.calls[0];
  expect(payload.positions[0]).toMatchObject({ unitPrice: 12.5, materialExperience: { id: source.id, fingerprint: source.fingerprint } });
  expect(payload.positions[0].purchaseCostSource).toBeUndefined();
  expect(payload.positions[0].metadata?.calculationReference).toBeUndefined();
});
it('applies only the confirmed historical time and uses the current labor rate', async () => {
  const source = { id: 'experience-a', fingerprint: 'a'.repeat(64), title: 'Geländer montieren', unit: 'm', projectNumber: 'BV-1',
    quoteNumber: 'ANG-1', position: 1, quantity: '2', bookingCount: 1, bookedMinutes: 90, hoursPerUnit: '0.750', approvedAt: '2026-11-24T11:00:00Z' };
  jest.mocked(searchLaborExperience).mockResolvedValueOnce({ results: [source, { ...source, id: 'experience-b', unit: 'kg' }], hasMore: false });
  render(<DialogManagerProvider><CentralCalculationAssistant /></DialogManagerProvider>);
  await screen.findByText('1 historische Positionen dieser Firma geladen.');
  fill('Positionsüberschrift 1', 'Geländer montieren');
  fireEvent.click(screen.getByRole('button', { name: 'Arbeitszeiten für Position 1 suchen' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Freigegebene Arbeitszeiten suchen' }));
  fireEvent.click(await dialog.findByRole('button', { name: 'Erfahrungswert auswählen' }));
  expect(dialog.getByText('Einheit weicht von der aktuellen Position ab.')).toBeVisible();
  const apply = dialog.getByRole('button', { name: 'Als Stunden je Einheit übernehmen' });
  expect(apply).toBeDisabled();
  fireEvent.click(dialog.getByRole('checkbox', { name: /Leistung, Einheit und Umfang passen/ }));
  fireEvent.click(apply);
  expect(screen.getByLabelText('Arbeitsstunden/Einheit · 1')).toHaveValue('0,750');
  fill('Abweichender Lohnkostensatz €/h · 1', '60');
  fireEvent.click(screen.getByRole('button', { name: 'Testkunde auswählen' }));
  fill('Bauvorhaben', 'Neues Geländer');
  fireEvent.click(screen.getByRole('checkbox', { name: /Mengen, Leistungsumfang/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Angebotsentwurf speichern' }));
  await screen.findByText(/Angebotsentwurf ANG-NEU gespeichert/);
  const [payload] = jest.mocked(quotesApi.create).mock.calls[0];
  expect(payload.positions[0]).toMatchObject({ unitPrice: 45, laborExperience: { id: source.id, fingerprint: source.fingerprint } });
  expect(payload.positions[0].metadata?.calculationReference).toBeUndefined();
});
it('uses a verified purchase price only as material cost after unit matching and confirmation', async () => {
  const source = { id: 'line-1', invoiceId: 'inv-1', invoiceNumber: 'ER-1', supplierInvoiceNumber: 'RE-1', supplierName: 'Testlieferant',
    invoiceDate: '2026-10-01', originalSha256: 'a'.repeat(64), description: 'Stahlprofil', unit: 'm', quantity: '3',
    lineNet: '10.00', effectiveUnitNet: '3.3333', item: { sku: 'A101', name: 'Stahlprofil' }, project: null };
  jest.mocked(searchCalculationPurchasePrices).mockResolvedValue({
    asOfDate: '2026-11-23', hasMore: false, entries: [source, { ...source, id: 'line-2', unit: 'kg' }],
  });
  render(<DialogManagerProvider><CentralCalculationAssistant /></DialogManagerProvider>);
  await screen.findByText('1 historische Positionen dieser Firma geladen.');
  fill('Positionsüberschrift 1', 'A101');
  fireEvent.click(screen.getByRole('button', { name: 'Einkaufspreise für Position 1 suchen' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Belegte Einkaufspreise' }));
  const choose = await dialog.findByRole('button', { name: 'Für Kalkulation auswählen' });
  expect(dialog.getByText('Andere Einheit als in der Kalkulation.')).toBeVisible();
  fireEvent.click(choose);
  expect(dialog.getByRole('button', { name: 'Als Materialkosten übernehmen' })).toBeDisabled();
  fireEvent.click(dialog.getByRole('checkbox', { name: /Material, Einheit und aktuelle Konditionen geprüft/ }));
  fireEvent.click(dialog.getByRole('button', { name: 'Als Materialkosten übernehmen' }));
  expect(screen.getByLabelText('Material €/Einheit · 1')).toHaveValue('3,3333');
  expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 1')).toHaveValue('');
  expect(screen.getByText(/Materialansatz aus RE-1/)).toBeVisible();
  expect(quotesApi.create).not.toHaveBeenCalled();
  fill('Arbeitsstunden/Einheit · 1', '0,5');
  fill('Abweichender Lohnkostensatz €/h · 1', '40');
  expect(screen.getByText(/Materialansatz aus RE-1/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Testkunde auswählen' }));
  fill('Bauvorhaben', 'Halle A');
  fireEvent.click(screen.getByRole('checkbox', { name: /Mengen, Leistungsumfang/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Angebotsentwurf speichern' }));
  await screen.findByText(/Angebotsentwurf ANG-NEU gespeichert/);
  const { positions } = jest.mocked(quotesApi.create).mock.calls[0][0];
  expect(positions[0].purchaseCostSource).toEqual({ lineId: 'line-1', originalSha256: 'a'.repeat(64), effectiveUnitNet: '3.3333' });
  expect(positions[0].calculationBasis?.materialCost).toBe('3.3333');
  expect(positions[0].metadata).toBeUndefined();
  expect(JSON.stringify(positions)).not.toMatch(/Testlieferant|RE-1/);
});
it('loads the company catalog only on request and appends a copied sales position without overwriting inputs or fabricating cost basis',async()=>{
  render(<CentralCalculationAssistant/>);await screen.findByText('1 historische Positionen dieser Firma geladen.');fill('Positionsüberschrift 1','Bestehender Entwurf');expect(fieldServiceApi.getTemplates).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Firmenkatalog öffnen'}));await screen.findByRole('option',{name:/MAT-1/});fireEvent.change(screen.getByLabelText('Firmenposition einsetzen'),{target:{value:'m1'}});
  expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('Bestehender Entwurf');expect(screen.getByLabelText('Positionsüberschrift 2')).toHaveValue('Profil nach Zeichnung');expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 2')).toHaveValue('0.5678');expect(screen.getByLabelText('Material €/Einheit · 2')).toHaveValue('');
  expect(screen.getByText(/Aus Firmenkatalog MAT-1 · Version 3/)).toBeVisible();expect(screen.getByText('Kostenbasis unvollständig')).toBeVisible();expect(screen.queryByText('PRIVATE-NOTE')).not.toBeInTheDocument();expect(quotesApi.create).not.toHaveBeenCalled();
});

it('inserts an active central service recipe into the calculation draft without overwriting existing positions', async () => {
  jest.mocked(calculationCatalogApi.listServiceRecipes).mockResolvedValueOnce([
    {
      id: 'rec-1',
      code: 'REZ-STAHL-01',
      name: 'Stahlträger Montage',
      positionTitle: 'Stahlträger HEA 160',
      description: 'Lieferung und Montage',
      unit: 'm',
      taxRate: '19.00',
      validFrom: null,
      validTo: null,
      sourceNote: null,
      active: true,
      version: 2,
      updatedAt: '2026-11-12T00:00:00Z',
      items: [],
      unitSummary: {
        targetQuantity: '1.0000',
        taxRate: '19.00',
        unitCostTotal: '60.00',
        unitSellTotal: '90.00',
        setupCostTotal: '0.00',
        setupSellTotal: '0.00',
        totalCostAmount: '60.00',
        totalSellAmount: '90.00',
        marginAmount: '30.00',
        marginPercent: '33.33',
        taxAmount: '17.10',
        grossAmount: '107.10',
        lines: [],
      },
    },
  ]);

  render(<CentralCalculationAssistant />);
  await screen.findByText('1 historische Positionen dieser Firma geladen.');
  fill('Positionsüberschrift 1', 'Vorhandene Position');
  fireEvent.click(screen.getByRole('button', { name: 'Firmenkatalog öffnen' }));
  await screen.findByRole('option', { name: /REZ-STAHL-01/ });
  fireEvent.change(screen.getByLabelText('Leistungsrezept einsetzen'), { target: { value: 'rec-1' } });

  expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('Vorhandene Position');
  expect(screen.getByLabelText('Positionsüberschrift 2')).toHaveValue('Stahlträger HEA 160');
  expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 2')).toHaveValue('90.00');
  expect(screen.getByText(/Aus Firmenkatalog REZ-STAHL-01 · Version 2/)).toBeVisible();
});
it('keeps existing inputs when catalog tax does not match and hides priced adoption for USER',async()=>{
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValueOnce([{id:'m1',code:'MAT-7',name:'Andere Steuer',description:'Profil',type:'material',unit:'kg',unitPrice:10,taxRate:7,active:true,version:1}]);const view=render(<CentralCalculationAssistant/>);await screen.findByText('1 historische Positionen dieser Firma geladen.');fill('Positionsüberschrift 1','Erhalten');fireEvent.click(screen.getByRole('button',{name:'Firmenkatalog öffnen'}));await screen.findByRole('option',{name:/MAT-7/});fireEvent.change(screen.getByLabelText('Firmenposition einsetzen'),{target:{value:'m1'}});
  expect(screen.getByRole('alert')).toHaveTextContent('Steuersatz');expect(screen.queryByLabelText('Positionsüberschrift 2')).not.toBeInTheDocument();expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('Erhalten');mockRole='USER';view.rerender(<CentralCalculationAssistant/>);expect(screen.queryByRole('button',{name:'Firmenkatalog öffnen'})).not.toBeInTheDocument();expect(screen.queryByLabelText('Firmenposition einsetzen')).not.toBeInTheDocument();
});
it('sends distinct labor rates only in dedicated calculation inputs for a manager',async()=>{
  render(<CentralCalculationAssistant/>);await screen.findByText('1 historische Positionen dieser Firma geladen.');fill('Positionsüberschrift 1','Helfer');fill('Menge 1','2');fill('Arbeitsstunden/Einheit · 1','1');fill('Abweichender Lohnkostensatz €/h · 1','35');fireEvent.click(screen.getByRole('button',{name:'Position hinzufügen'}));fill('Positionsüberschrift 2','Meister');fill('Arbeitsstunden/Einheit · 2','1');fill('Abweichender Lohnkostensatz €/h · 2','65');
  fireEvent.click(screen.getByRole('button',{name:'Testkunde auswählen'}));fill('Bauvorhaben','Unterschiedliche Lohngruppen');fireEvent.click(screen.getByRole('checkbox',{name:/Mengen, Leistungsumfang/}));fireEvent.click(screen.getByRole('button',{name:'Angebotsentwurf speichern'}));await screen.findByText(/Angebotsentwurf ANG-NEU gespeichert/);
  const payload=jest.mocked(quotesApi.create).mock.calls[0][0];expect(payload.positions.map(row=>row.unitPrice)).toEqual([35,65]);
  expect(payload.positions.map(row => row.calculationBasis?.laborRate)).toEqual(['35.00', '65.00']);
  expect(payload.positions.map(row => row.metadata)).toEqual([undefined, undefined]);
});
async function position() {
  await screen.findByText("1 historische Positionen dieser Firma geladen.");
  fill("Positionsüberschrift 1", "Geländer Stahl"); fill("Leistungsbeschreibung 1", "Feuerverzinkt"); fill("Menge 1", "2");
}

it("offers historical company prices but never invents costs/profit or automatically saves", async () => {
  render(<CentralCalculationAssistant />); await position();
  expect(screen.getByText(/ANG-ALT-1/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Als Preisreferenz übernehmen" }));
  expect(screen.getByLabelText("Verkaufspreis direkt €/Einheit · 1")).toHaveValue("140");
  expect(screen.getByText("Kostenbasis unvollständig")).toBeInTheDocument();
  expect(screen.getByText("Nicht belastbar berechenbar")).toBeInTheDocument();
  expect(quotesApi.create).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Angebotsentwurf speichern" })).toBeDisabled();
});

it("requires review, clears stale price provenance, and lets ordinary staff save once without a private calculation", async () => {
  mockRole = 'USER';
  const created = jest.fn(); render(<CentralCalculationAssistant onCreated={created} />); await position();
  fireEvent.click(screen.getByRole("button", { name: "Als Preisreferenz übernehmen" }));
  fill("Positionsüberschrift 1", "Angepasstes Geländer");
  fill("Bauvorhaben", "Halle A"); fireEvent.click(screen.getByText("Testkunde auswählen"));
  fireEvent.click(screen.getByRole("checkbox"));
  const save = screen.getByRole("button", { name: "Angebotsentwurf speichern" });
  fireEvent.click(save); fireEvent.click(save);
  await screen.findByText(/Angebotsentwurf ANG-NEU gespeichert/);
  expect(quotesApi.create).toHaveBeenCalledTimes(1);
  const [payload, options] = jest.mocked(quotesApi.create).mock.calls[0];
  expect(options).toEqual({ retries: 0 });
  expect(payload.positions[0].metadata).toBeUndefined();
  expect(payload.positions[0].calculationBasis).toBeUndefined();
  expect(JSON.stringify(payload)).not.toContain("laborRate");
  expect(created).toHaveBeenCalledTimes(1);
});

it("keeps an unchanged historical source snapshot and requires re-review after cost changes", async () => {
  render(<CentralCalculationAssistant />); await position();
  fireEvent.click(screen.getByRole("button", { name: "Als Preisreferenz übernehmen" }));
  fill("Bauvorhaben", "Halle A"); fireEvent.click(screen.getByText("Testkunde auswählen"));
  fireEvent.click(screen.getByRole("checkbox"));
  fill("Risiko %", "5");
  expect(screen.getByRole("checkbox")).not.toBeChecked();
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Angebotsentwurf speichern" }));
  await screen.findByText(/Angebotsentwurf ANG-NEU gespeichert/);
  expect(jest.mocked(quotesApi.create).mock.calls[0][0].positions[0].metadata.calculationReference).toMatchObject({ origin: "central-quote", sourceRecordId: record.id, suggestedUnitPrice: 140 });
});

it("provides explicit error feedback and allows a manual calculation without historical data", async () => {
  jest.mocked(quotesApi.getCalculationHistory).mockRejectedValue(new Error("offline"));
  render(<CentralCalculationAssistant />);
  await screen.findByRole("alert");
  fill("Positionsüberschrift 1", "Reparatur"); fill("Arbeitsstunden/Einheit · 1", "2"); fill("Interner Lohnkostensatz €/h", "60");
  expect(screen.getAllByText(/120,00\s*€/).length).toBeGreaterThan(0);
  expect(screen.queryByText("Kostenbasis unvollständig")).not.toBeInTheDocument();
});

it("blocks guests without loading history", async () => {
  permitted = false; render(<CentralCalculationAssistant />);
  expect(screen.getByText(/Keine Berechtigung/)).toBeInTheDocument();
  expect(quotesApi.getCalculationHistory).not.toHaveBeenCalled();
});

it("discards late responses from the previous company and clears its input", async () => {
  let resolveOld: (value: any) => void;
  jest.mocked(quotesApi.getCalculationHistory).mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
  const { rerender } = render(<CentralCalculationAssistant />);
  fill("Positionsüberschrift 1", "Privat Firma A");
  account = { id: "user-b", organizationId: "company-b" };
  jest.mocked(quotesApi.getCalculationHistory).mockResolvedValue({ records: [], nextCursor: null, basis: "accepted-quote-sales-prices" });
  rerender(<CentralCalculationAssistant />);
  await screen.findByText("0 historische Positionen dieser Firma geladen.");
  await act(async () => resolveOld({ records: [record], nextCursor: null }));
  expect(screen.getByLabelText("Positionsüberschrift 1")).toHaveValue("");
  expect(screen.queryByText(/ANG-ALT-1/)).not.toBeInTheDocument();
});

it('restores device drafts after the session is gone without restoring review, customer or price provenance', async () => {
  const view = render(<CentralCalculationAssistant />); await position();
  fireEvent.click(screen.getByRole('button', { name: 'Als Preisreferenz übernehmen' }));
  fill('Bauvorhaben', 'Halle Entwurf'); fill('Interner Lohnkostensatz €/h', '65,50');
  fireEvent.click(screen.getByText('Testkunde auswählen')); fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Position hinzufügen' }));
  fill('Positionsüberschrift 2', 'Reparatur'); fill('Material €/Einheit · 2', '12,50');
  expect(unloadPrevented()).toBe(true);
  const saved: any = readDialogDraft(recoveryKey(), window.localStorage);
  expect(saved.positions).toHaveLength(2);
  expect(saved.customerId).toBeUndefined(); expect(saved.references).toBeUndefined(); expect(saved.reviewed).toBeUndefined();
  view.unmount();
  window.sessionStorage.clear();
  window.localStorage.setItem(recoveryKey(), JSON.stringify({ version: 1, savedAt: Date.now() - 12 * 86400000, data: saved }));
  render(<CentralCalculationAssistant />);
  await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' });
  expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('');
  expect(screen.getByLabelText('Positionsüberschrift 1')).toBeDisabled();
  expect(screen.queryByLabelText('Positionsüberschrift 2')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
  expect(screen.getByLabelText('Positionsüberschrift 2')).toHaveValue('Reparatur');
  expect(screen.getByLabelText('Material €/Einheit · 2')).toHaveValue('12,50');
  expect(screen.getByLabelText('Interner Lohnkostensatz €/h')).toHaveValue('65,50');
  expect(screen.getByRole('checkbox')).not.toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Position hinzufügen' }));
  expect(screen.getByLabelText('Positionsüberschrift 3')).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'Position 3 entfernen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Position 2 entfernen' }));
  fireEvent.click(screen.getByRole('checkbox'));
  expect(screen.getByRole('button', { name: 'Angebotsentwurf speichern' })).toBeDisabled();
  expect(quotesApi.create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Testkunde auswählen'));
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Angebotsentwurf speichern' }));
  await screen.findByText(/Angebotsentwurf ANG-NEU gespeichert/);
  expect(jest.mocked(quotesApi.create).mock.calls[0][0].positions[0].metadata).toBeUndefined();
  expect(window.sessionStorage.getItem(recoveryKey())).toBeNull();
  expect(window.localStorage.getItem(recoveryKey())).toBeNull();
  expect(unloadPrevented()).toBe(false);
});

it('never exposes or copies the previous company/user draft into a new account', async () => {
  const view = render(<CentralCalculationAssistant />); await position();
  const oldKey = recoveryKey();
  for (const next of [{ id: 'user-b', organizationId: 'company-a' }, { id: 'user-a', organizationId: 'company-b' }]) {
    account = next; view.rerender(<CentralCalculationAssistant />);
    await screen.findByText('1 historische Positionen dieser Firma geladen.');
    expect(screen.queryByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('');
    expect(window.localStorage.getItem(recoveryKey())).toBeNull();
  }
  expect(window.localStorage.getItem(oldKey)).not.toBeNull();
  permitted = false; view.rerender(<CentralCalculationAssistant />);
  expect(screen.queryByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).not.toBeInTheDocument();
});

it('keeps the draft after an unconfirmed save and does not retry on restoration', async () => {
  jest.mocked(quotesApi.create).mockRejectedValue(new Error('response lost'));
  const view = render(<CentralCalculationAssistant />); await position();
  fill('Verkaufspreis direkt €/Einheit · 1', '140'); fill('Bauvorhaben', 'Halle A');
  fireEvent.click(screen.getByText('Testkunde auswählen')); fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Angebotsentwurf speichern' }));
  await screen.findByText(/Speichern nicht bestätigt/);
  expect(window.localStorage.getItem(recoveryKey())).not.toBeNull();
  view.unmount(); render(<CentralCalculationAssistant />);
  await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' });
  fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
  expect(quotesApi.create).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('checkbox')).not.toBeChecked();
});

it('can discard an invalid old session draft and then protect the new calculation', async () => {
  writeDialogDraft(recoveryKey(), { schemaVersion: 1, projectName: 'foreign', positions: [], rates: {} }, window.sessionStorage);
  render(<CentralCalculationAssistant />);
  fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
  expect(screen.getByText(/Zwischensicherung fehlgeschlagen/)).toBeInTheDocument();
  expect(screen.getByLabelText('Bauvorhaben')).toHaveValue('');
  expect(screen.getByLabelText('Bauvorhaben')).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf verwerfen' }));
  expect(window.sessionStorage.getItem(recoveryKey())).toBeNull();
  fill('Bauvorhaben', 'Aktueller Entwurf');
  expect(readDialogDraft(recoveryKey(), window.localStorage)).toMatchObject({ projectName: 'Aktueller Entwurf' });
  expect(unloadPrevented()).toBe(true);
  expect(quotesApi.create).not.toHaveBeenCalled();
});

it('reports when both device and session storage are blocked without losing the entered calculation', async () => {
  const write = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  try {
    render(<CentralCalculationAssistant />); await position();
    expect(screen.getByText(/Zwischensicherung fehlgeschlagen/)).toBeInTheDocument();
    expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('Geländer Stahl');
    expect(unloadPrevented()).toBe(true);
  } finally { write.mockRestore(); }
});

it('keeps the other tab’s device draft and reports session-only backup for the current editing tab', async () => {
  const view = render(<CentralCalculationAssistant />); await position();
  const stored = JSON.parse(window.localStorage.getItem(recoveryKey())!);
  const anotherDraft = { ...stored.data, projectName: 'Entwurf in einem anderen Tab' };
  writeDialogDraft(recoveryKey(), anotherDraft, window.localStorage);
  fill('Bauvorhaben', 'Aktuelle Kalkulation');
  expect(screen.getByText(/konnte nur in dieser Sitzung gesichert werden/)).toBeVisible();
  expect(readDialogDraft(recoveryKey(), window.localStorage)).toEqual(anotherDraft);
  expect(readDialogDraft(recoveryKey(), window.sessionStorage)).toMatchObject({ projectName: 'Aktuelle Kalkulation' });
  view.unmount(); render(<CentralCalculationAssistant />);
  fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
  expect(screen.getByLabelText('Bauvorhaben')).toHaveValue('Aktuelle Kalkulation');
  expect(readDialogDraft(recoveryKey(), window.localStorage)).toEqual(anotherDraft);
});

it('explains a historical match and compares original wording without changing the draft or writing', async () => {
  render(<CentralCalculationAssistant />); await position();
  fill('Leistungsbeschreibung 1', 'Feuerverzinkt mit Montage auf der Baustelle');
  const comparison = screen.getByRole('article', { name: 'Preisvergleich ANG-ALT-1 · Position 1' });
  expect(within(comparison).getByText('Ähnliche Leistung – Umfang prüfen')).toBeInTheDocument();
  expect(within(comparison).getByText(/Textähnlichkeit \d+\/100 Punkte/)).toBeInTheDocument();
  expect(screen.getByText(/Textähnlichkeit ist keine technische Freigabe/)).toBeInTheDocument();
  expect(within(comparison).getByText('Langtext, Maße, Oberfläche und Montageumfang fachlich vergleichen.')).toBeInTheDocument();
  fireEvent.click(within(comparison).getByText('Originalposition vergleichen'));
  expect(within(comparison).getByText('Feuerverzinkt')).toBeInTheDocument();
  expect(within(comparison).getByText('Feuerverzinkt mit Montage auf der Baustelle')).toBeInTheDocument();
  expect(within(comparison).getByText('Angebot erstellt am')).toBeInTheDocument();
  expect(within(comparison).getByText(/Historischer Verkaufspreis, kein Einkaufspreis/)).toBeInTheDocument();
  expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 1')).toHaveValue('');
  expect(quotesApi.create).not.toHaveBeenCalled();
});

it('shows the existing median and absolute outlier deviation only with three eligible offer sources', async () => {
  jest.mocked(quotesApi.getCalculationHistory).mockResolvedValue({ records: [100, 110, 220].map((price, index) => ({ ...record, id: `central-quote-${index}`, sourceProjectId: `q${index}`, sourceProjectName: `ANG-VERGLEICH-${index}`, recipe: { explicitUnitPrice: price } })) as any, nextCursor: null, basis: 'accepted-quote-sales-prices' });
  render(<CentralCalculationAssistant />);
  await screen.findByText('3 historische Positionen dieser Firma geladen.');
  fill('Positionsüberschrift 1', 'Geländer Stahl'); fill('Leistungsbeschreibung 1', 'Feuerverzinkt'); fill('Menge 1', '2');
  const outlier = screen.getByRole('article', { name: 'Preisvergleich ANG-VERGLEICH-2 · Position 1' });
  expect(within(outlier).getByText(/Vergleichsmedian: 110,00\s*€ je m/)).toBeInTheDocument();
  expect(within(outlier).getByText(/Vergleichbare Angebotsquellen: 3\..*Jedes Angebot zählt einmal; kein Marktpreis/)).toBeInTheDocument();
  expect(within(outlier).getByText(/Preisausreißer: absolute Abweichung 100 %/)).toBeInTheDocument();
  expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 1')).toHaveValue('');
  expect(quotesApi.create).not.toHaveBeenCalled();
});

it('does not present repeated positions from one offer as independent price evidence', async () => {
  jest.mocked(quotesApi.getCalculationHistory).mockResolvedValue({ records: [100, 110, 220].map((price, index) => ({ ...record, id: `duplicate-project-${index}`, recipe: { explicitUnitPrice: price } })) as any, nextCursor: null, basis: 'accepted-quote-sales-prices' });
  render(<CentralCalculationAssistant />);
  await screen.findByText('3 historische Positionen dieser Firma geladen.');
  fill('Positionsüberschrift 1', 'Geländer Stahl'); fill('Leistungsbeschreibung 1', 'Feuerverzinkt'); fill('Menge 1', '2');
  expect(screen.getAllByText(/^Vergleichbare Angebotsquellen: 1\. Noch kein Vergleichsmedian\./)).toHaveLength(3);
  expect(screen.queryByText(/^Vergleichsmedian:/)).not.toBeInTheDocument();
  expect(screen.queryByText(/^Preisausreißer:/)).not.toBeInTheDocument();
});

it('warns about quantity differences and preserves description, quantity, unit and internal costs on price adoption', async () => {
  render(<CentralCalculationAssistant />); await position();
  fill('Menge 1', '5'); fill('Material €/Einheit · 1', '12,50');
  expect(screen.getByText(/Abweichende Menge: Rüstkosten und Mengenstaffeln prüfen/)).toBeInTheDocument();
  expect(screen.getByText('Aktuell: 5 m')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Als Preisreferenz übernehmen' }));
  expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 1')).toHaveValue('140');
  expect(screen.getByLabelText('Menge 1')).toHaveValue('5');
  expect(screen.getByLabelText('Einheit 1')).toHaveValue('m');
  expect(screen.getByLabelText('Leistungsbeschreibung 1')).toHaveValue('Feuerverzinkt');
  expect(screen.getByLabelText('Material €/Einheit · 1')).toHaveValue('12,50');
  expect(screen.getByText('Preisreferenz für diese Position übernommen')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Als Preisreferenz übernehmen' })).toBeDisabled();
  fill('Verkaufspreis direkt €/Einheit · 1', '150');
  expect(screen.queryByText('Preisreferenz für diese Position übernommen')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Als Preisreferenz übernehmen' })).toBeEnabled();
});

it.each([
  ['aging', new Date(Date.now() - 200 * 86400000).toISOString(), 'Preisstand älter als 180 Tage.'],
  ['stale', new Date(Date.now() - 400 * 86400000).toISOString(), 'Preisstand älter als ein Jahr.'],
])('makes %s price dates explicit rather than describing them as current', async (_freshness, acceptedAt, warning) => {
  jest.mocked(quotesApi.getCalculationHistory).mockResolvedValue({ records: [{ ...record, acceptedAt }] as any, nextCursor: null, basis: 'accepted-quote-sales-prices' });
  render(<CentralCalculationAssistant />); await position();
  expect(screen.getByText(new RegExp(warning))).toBeInTheDocument();
  expect(screen.getByText(/^Vergleichbare Angebotsquellen: 0\. Noch kein Vergleichsmedian\./)).toBeInTheDocument();
  expect(screen.queryByText(/^Vergleichsmedian:/)).not.toBeInTheDocument();
});

it('treats an absent reference quantity as unknown, not zero or a comparable quantity', async () => {
  jest.mocked(quotesApi.getCalculationHistory).mockResolvedValue({ records: [{ ...record, lineItem: { ...record.lineItem, quantity: undefined } }] as any, nextCursor: null, basis: 'accepted-quote-sales-prices' });
  render(<CentralCalculationAssistant />); await position();
  expect(screen.getByText('Nicht hinterlegt')).toBeInTheDocument();
  expect(screen.getByText(/Referenzmenge unbekannt: Rüstkosten und Mengenstaffeln prüfen/)).toBeInTheDocument();
  expect(screen.getByText(/^Vergleichbare Angebotsquellen: 0\. Noch kein Vergleichsmedian\./)).toBeInTheDocument();
});

it('keeps technically conflicting material and unit references out of the comparison', async () => {
  render(<CentralCalculationAssistant />); await position();
  fill('Positionsüberschrift 1', 'Geländer Aluminium');
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(screen.getByText(/Keine passende frühere Position gefunden/)).toBeInTheDocument();
  fill('Positionsüberschrift 1', 'Geländer Stahl'); fill('Einheit 1', 'kg');
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 1')).toHaveValue('');
});

it('identifies incomplete loaded history and refreshes the evidence without automatically adopting it', async () => {
  jest.mocked(quotesApi.getCalculationHistory)
    .mockResolvedValueOnce({ records: [record] as any, nextCursor: 'cursor-1', basis: 'accepted-quote-sales-prices' })
    .mockResolvedValueOnce({ records: [{ ...record, id: 'second', sourceProjectId: 'q2', sourceProjectName: 'ANG-ALT-2' }] as any, nextCursor: null, basis: 'accepted-quote-sales-prices' });
  render(<CentralCalculationAssistant />); await position();
  expect(screen.getByText(/Weitere Erfahrungswerte sind noch nicht geladen/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Weitere Erfahrungswerte laden' }));
  await screen.findByText('2 historische Positionen dieser Firma geladen.');
  expect(quotesApi.getCalculationHistory).toHaveBeenLastCalledWith('cursor-1');
  expect(screen.queryByText(/Weitere Erfahrungswerte sind noch nicht geladen/)).not.toBeInTheDocument();
  expect(screen.getAllByRole('article')).toHaveLength(2);
  expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 1')).toHaveValue('');
  expect(quotesApi.create).not.toHaveBeenCalled();
});

it('renders source text as literal text and never as executable source markup', async () => {
  const description = 'Feuerverzinkt <img src=x onerror=alert(1)> & Montage';
  jest.mocked(quotesApi.getCalculationHistory).mockResolvedValue({ records: [{ ...record, lineItem: { ...record.lineItem, description } }] as any, nextCursor: null, basis: 'accepted-quote-sales-prices' });
  render(<CentralCalculationAssistant />); await position();
  fireEvent.click(screen.getByText('Originalposition vergleichen'));
  expect(screen.getByText(description)).toBeInTheDocument();
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
});

it('organizes the editable workflow in three named sections with one final save action', async () => {
  render(<CentralCalculationAssistant />); await position();
  expect(within(screen.getByRole('region', { name: 'Kunde und Bauvorhaben', exact: true })).getByLabelText('Bauvorhaben')).toBeVisible();
  expect(within(screen.getByRole('region', { name: 'Positionen kalkulieren', exact: true })).getByLabelText('Material €/Einheit · 1')).toBeVisible();
  const review = screen.getByRole('region', { name: 'Prüfen und speichern', exact: true });
  expect(within(review).getByRole('button', { name: 'Angebotsentwurf speichern' })).toBeDisabled();
  expect(screen.getAllByRole('button', { name: 'Angebotsentwurf speichern' })).toHaveLength(1);
  for (const name of ['1. Kunde und Bauvorhaben', '2. Positionen kalkulieren', '3. Prüfen und speichern']) {
    expect(screen.getByRole('heading', { name, level: 4 })).toBeVisible();
  }
});

it('keeps reference cards compact by default while retaining visible identity, price and match qualification', async () => {
  render(<CentralCalculationAssistant />); await position();
  const comparison = screen.getByRole('article');
  expect(within(comparison).getByText('ANG-ALT-1')).toBeVisible();
  expect(within(comparison).getByText(/140,00\s*€ je m/)).toBeVisible();
  expect(within(comparison).getByText('Gleicher Leistungswortlaut')).toBeVisible();
  expect(within(comparison).getByText('Textähnlichkeit 100/100 Punkte')).not.toBeVisible();
  expect(within(comparison).getByText('Angebot erstellt am')).not.toBeVisible();
  expect(comparison.querySelector('details')).not.toHaveAttribute('open');
  expect(screen.getByRole('region', { name: 'Preisreferenzen für Position 1' }).closest('details')).toBeNull();
});

it('opening and closing reference details never changes reviewed inputs, active provenance or the saved session draft', async () => {
  render(<CentralCalculationAssistant />); await position();
  fill('Bauvorhaben', 'Geprüfte Halle'); fireEvent.click(screen.getByText('Testkunde auswählen'));
  fireEvent.click(screen.getByRole('button', { name: 'Als Preisreferenz übernehmen' }));
  fireEvent.click(screen.getByRole('checkbox'));
  const savedDraft = window.localStorage.getItem(recoveryKey());
  fireEvent.click(screen.getByText('Originalposition vergleichen'));
  expect(screen.getByText('Textähnlichkeit 100/100 Punkte')).toBeVisible();
  fireEvent.click(screen.getByText('Originalposition vergleichen'));
  expect(screen.getByText('Textähnlichkeit 100/100 Punkte')).not.toBeVisible();
  expect(screen.getByRole('checkbox')).toBeChecked();
  expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 1')).toHaveValue('140');
  expect(screen.getByText('Preisreferenz für diese Position übernommen')).toBeVisible();
  expect(window.localStorage.getItem(recoveryKey())).toBe(savedDraft);
  expect(quotesApi.create).not.toHaveBeenCalled();
});

it('keeps quantity, age and technical scope warnings visible without expanding price details', async () => {
  jest.mocked(quotesApi.getCalculationHistory).mockResolvedValue({ records: [{ ...record, acceptedAt: new Date(Date.now() - 400 * 86400000).toISOString() }] as any, nextCursor: null, basis: 'accepted-quote-sales-prices' });
  render(<CentralCalculationAssistant />); await position();
  fill('Leistungsbeschreibung 1', 'Feuerverzinkt mit Montage'); fill('Menge 1', '5');
  const comparison = screen.getByRole('article');
  expect(comparison.querySelector('details')).not.toHaveAttribute('open');
  for (const expression of [/Abweichende Menge: Rüstkosten/, /Preisstand älter als ein Jahr/, /Langtext, Maße, Oberfläche/]) {
    expect(within(comparison).getByText(expression)).toBeVisible();
  }
  expect(within(comparison).getByText('Ähnliche Leistung – Umfang prüfen')).toBeVisible();
});

it('never hides an outlier warning behind the compact reference disclosure', async () => {
  jest.mocked(quotesApi.getCalculationHistory).mockResolvedValue({ records: [100, 110, 220].map((price, index) => ({ ...record, id: `outlier-${index}`, sourceProjectId: `offer-${index}`, sourceProjectName: `ANG-${index}`, recipe: { explicitUnitPrice: price } })) as any, nextCursor: null, basis: 'accepted-quote-sales-prices' });
  render(<CentralCalculationAssistant />); await screen.findByText('3 historische Positionen dieser Firma geladen.');
  fill('Positionsüberschrift 1', 'Geländer Stahl'); fill('Leistungsbeschreibung 1', 'Feuerverzinkt'); fill('Menge 1', '2');
  const comparison = screen.getByRole('article', { name: 'Preisvergleich ANG-2 · Position 1' });
  expect(comparison.querySelector('details')).not.toHaveAttribute('open');
  expect(within(comparison).getByText(/Vergleichsmedian: 110,00\s*€ je m/)).toBeVisible();
  expect(within(comparison).getByText(/Preisausreißer: absolute Abweichung 100 %/)).toBeVisible();
  expect(within(comparison).getByText(/Grundlage: gleicher Leistungswortlaut/)).not.toBeVisible();
});

it('does not carry another account’s expanded reference details into the new account', async () => {
  const view = render(<CentralCalculationAssistant />); await position();
  fireEvent.click(screen.getByText('Originalposition vergleichen'));
  expect(screen.getByText('Textähnlichkeit 100/100 Punkte')).toBeVisible();
  account = { id: 'user-b', organizationId: 'company-b' }; view.rerender(<CentralCalculationAssistant />);
  await position();
  expect(screen.getByText('Textähnlichkeit 100/100 Punkte')).not.toBeVisible();
  expect(screen.getByRole('checkbox')).not.toBeChecked();
});

it('reading explanatory disclosure text does not dirty an empty form or create a form recovery draft', async () => {
  render(<CentralCalculationAssistant />); await screen.findByText('1 historische Positionen dieser Firma geladen.');
  const help = screen.getByText('Preisgrundlage und Zwischensicherung');
  expect(unloadPrevented()).toBe(false);
  fireEvent.click(help);
  expect(screen.getByText(/Die Zwischensicherung bleibt in diesem Browserprofil/)).toBeVisible();
  fireEvent.click(help);
  expect(screen.getByText(/Die Zwischensicherung bleibt in diesem Browserprofil/)).not.toBeVisible();
  expect(unloadPrevented()).toBe(false);
  expect(window.localStorage.getItem(recoveryKey())).toBeNull();
  expect(quotesApi.create).not.toHaveBeenCalled();
});

describe('calculation input layout', () => {
  it('groups firm rates and position costs in intrinsic grids with persistent, associated field labels', async () => {
    render(<CentralCalculationAssistant />);
    await screen.findByText('1 historische Positionen dieser Firma geladen.');
    for (const [name, count] of [['Firmenwerte', 4], ['Kosten und Verkaufspreis Position 1', 6]] as const) {
      const group = screen.getByRole('group', { name, exact: true });
      expect(group.querySelectorAll('input')).toHaveLength(count);
      const grid = group.querySelector('[data-calculation-field-grid]');
      expect(grid?.className).toContain('auto-fit');
      expect(grid?.className).not.toContain('dialog-xl:grid-cols-5');
      for (const control of group.querySelectorAll('input')) {
        const label = control.closest('label');
        expect(label?.control).toBe(control);
        expect(label).toHaveClass('min-w-0', 'text-sm');
        expect(label?.querySelector('span')).toHaveTextContent(/\S/);
        expect(control.id).toBe(''); expect(control.name).toBe('');
      }
    }
    expect(unloadPrevented()).toBe(false);
    expect(window.localStorage.getItem(recoveryKey())).toBeNull();
  });

  it.each([
    ['Positionsüberschrift 1', 'Geländer Nord'],
    ['Leistungsbeschreibung 1', 'Feuerverzinkt\nMontage nach Zeichnung'],
    ['Menge 1', '2,5'], ['Einheit 1', 'm²'],
    ['Material €/Einheit · 1', '25,50'], ['Arbeitsstunden/Einheit · 1', '1,75'],
    ['Geräte €/Einheit · 1', '12,50'], ['Fremdleistung €/Einheit · 1', '55,75'],
    ['Verkaufspreis direkt €/Einheit · 1', '185,5678'],
    ['Interner Lohnkostensatz €/h', '65,50'], ['Gemeinkosten %', '12,50'],
    ['Risiko %', '3,25'], ['Gewinnzuschlag auf Kosten %', '10,50'],
  ])('keeps the %s input name, raw string, visible caption and recovery behavior', async (name, value) => {
    render(<CentralCalculationAssistant />);
    await screen.findByText('1 historische Positionen dieser Firma geladen.');
    const input = screen.getByLabelText(name, { exact: true });
    fill(name, value);
    expect(input).toHaveValue(value);
    const label = input.closest('label');
    expect(label?.control).toBe(input);
    expect(label).toHaveClass('min-w-0', 'text-sm');
    const caption = label?.querySelector('span')?.textContent?.trim();
    expect(caption).toBeTruthy();
    expect(name.toLocaleLowerCase('de-DE')).toContain(caption!.toLocaleLowerCase('de-DE'));
    expect(unloadPrevented()).toBe(true);
    expect(readDialogDraft(recoveryKey(), window.localStorage)).not.toBeNull();
    if (name === 'Verkaufspreis direkt €/Einheit · 1') expect(screen.getByText(/Direkter Verkaufspreis übersteuert/)).toHaveClass('dark:text-amber-300');
    expect(quotesApi.create).not.toHaveBeenCalled();
  });

  it('keeps the position net result separate from editable values and names removal without enabling the last-row delete', async () => {
    render(<CentralCalculationAssistant />); await position();
    fill('Material €/Einheit · 1', '45,50');
    const row = screen.getByRole('region', { name: 'Kalkulationsposition 1', exact: true });
    expect(within(row).getByRole('heading', { name: 'Position 1', level: 5 })).toBeVisible();
    expect(within(row).getByLabelText('Positionssumme netto 1')).toHaveTextContent(/91,00\s*€/);
    const remove = within(row).getByRole('button', { name: 'Position 1 entfernen' });
    expect(remove).toHaveTextContent('Entfernen'); expect(remove).toBeDisabled();
    expect(within(row).getByLabelText('Positionsüberschrift 1')).toHaveAttribute('maxLength', '200');
    expect(within(row).getByLabelText('Leistungsbeschreibung 1')).toHaveAttribute('maxLength', '4000');
    expect(within(row).getByLabelText('Menge 1')).toHaveAttribute('inputMode', 'decimal');
    expect(within(row).getByLabelText('Einheit 1')).toHaveAttribute('maxLength', '20');
    expect(quotesApi.create).not.toHaveBeenCalled();
  });

  it('keeps labels and cost edits scoped to the correct row after a position is removed', async () => {
    render(<CentralCalculationAssistant />); await position();
    fireEvent.click(screen.getByRole('button', { name: 'Position hinzufügen' }));
    fill('Positionsüberschrift 2', 'Reparatur Süd'); fill('Material €/Einheit · 2', '80,25');
    fireEvent.click(screen.getByRole('button', { name: 'Position 1 entfernen' }));
    const remaining = screen.getByRole('region', { name: 'Kalkulationsposition 1', exact: true });
    expect(within(remaining).getByLabelText('Positionsüberschrift 1')).toHaveValue('Reparatur Süd');
    expect(within(remaining).getByRole('group', { name: 'Kosten und Verkaufspreis Position 1' })).toContainElement(screen.getByLabelText('Material €/Einheit · 1'));
    expect(screen.getByLabelText('Material €/Einheit · 1')).toHaveValue('80,25');
    expect(screen.queryByLabelText('Material €/Einheit · 2')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Position 1 entfernen' })).toBeDisabled();
    expect(quotesApi.create).not.toHaveBeenCalled();
  });
});

describe('CentralCalculationAssistant customer LV import', () => {
  it('filters the position overview without hiding editors and jumps to the first outstanding field', async () => {
    render(<CentralCalculationAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV importieren' }));
    fill('Kunden-LV-Text einfügen', '1.1.10 . Geländer\n2,000 m .................\n1.1.20 . Handlauf\n2,000 m .................\n1.1.30 . Treppe\n1,000 St .................');
    fireEvent.click(screen.getByRole('button', { name: 'LV-Text prüfen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Geeignete Treffer auswählen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ausgewählte übernehmen (3)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV schließen' }));
    fill('Material €/Einheit · 1', '120');
    fill('Verkaufspreis direkt €/Einheit · 2', '50');
    fill('Menge 3', '');
    const summary = screen.getByText('Positionsübersicht', { selector: 'summary' });
    expect(summary).toHaveTextContent('3 gesamt · 1 zu prüfen');
    fireEvent.click(summary);
    const overview = within(summary.closest('details')!);
    expect(overview.getByRole('button', { name: 'Mit Kostenbasis (1)' })).toBeVisible();
    expect(overview.getByRole('button', { name: 'Nur Verkaufspreis (1)' })).toBeVisible();
    expect(overview.getByText(/240,00\s*€ netto/)).toBeVisible();
    fireEvent.click(overview.getByRole('button', { name: 'Zu prüfen (1)' }));
    expect(overview.queryByRole('button', { name: /Position 1 bearbeiten/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Positionsüberschrift 1')).toBeVisible();
    expect(overview.getByText(/Gültige Menge fehlt/)).toBeVisible();
    fireEvent.click(overview.getByRole('button', { name: /Position 3 bearbeiten/ }));
    expect(screen.getByLabelText('Menge 3')).toHaveFocus();
    fill('Menge 3', '1');
    expect(summary).toHaveTextContent('1 zu prüfen');
    fireEvent.click(overview.getByRole('button', { name: /Position 3 bearbeiten/ }));
    expect(screen.getByRole('group', { name: 'Kosten und Verkaufspreis Position 3' })).toHaveFocus();
    fill('Material €/Einheit · 3', '300');
    expect(summary).toHaveTextContent('0 zu prüfen');
    expect(overview.getByText('Keine Positionen für diese Auswahl.')).toBeVisible();
    fireEvent.click(overview.getByRole('button', { name: 'Alle (3)' }));
    fill('Positionsüberschrift 3', 'Angepasste Treppe');
    fill('Kalkulationspositionen suchen', '1.1.30');
    expect(overview.getByRole('button', { name: /Position 3 bearbeiten · Angepasste Treppe/ })).toBeVisible();
    expect(overview.queryByRole('button', { name: /Position 2 bearbeiten/ })).not.toBeInTheDocument();
    expect(quotesApi.create).not.toHaveBeenCalled();
  });

  it('lets the user review and apply several exact LV price references with their sources and original precision', async () => {
    const second = { ...record, id: 'central-quote-2', sourceProjectName: 'ANG-ALT-2',
      comparisonTitle: 'Handlauf Stahl', lineItem: { ...record.lineItem, title: '7.5.10 · Handlauf Stahl' }, recipe: { explicitUnitPrice: 185.567 } };
    jest.mocked(quotesApi.getCalculationHistory).mockResolvedValue({ records: [record, second] as any, nextCursor: null, basis: 'accepted-quote-sales-prices' });
    render(<CentralCalculationAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV importieren' }));
    fill('Kunden-LV-Text einfügen', '1.1.10 . Geländer Stahl\nFeuerverzinkt\n2,000 m .................\n1.1.20 . Handlauf Stahl\nFeuerverzinkt\n2,000 m .................');
    fireEvent.click(screen.getByRole('button', { name: 'LV-Text prüfen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Geeignete Treffer auswählen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ausgewählte übernehmen (2)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV schließen' }));
    const summary = await screen.findByText('LV-Preisvorschläge prüfen (2)');
    fireEvent.click(summary);
    const choices = within(summary.closest('details')!);
    expect(choices.getByText(/185,567\s*€ je m netto/)).toBeVisible();
    expect(choices.getByText(/ANG-ALT-2/)).toBeVisible();
    const first = choices.getByRole('checkbox', { name: /1\.1\.10/ });
    const next = choices.getByRole('checkbox', { name: /1\.1\.20/ });
    expect(first).not.toBeChecked();
    expect(next).not.toBeChecked();
    expect(choices.getByRole('button', { name: 'Ausgewählte Preise übernehmen (0)' })).toBeDisabled();
    fireEvent.click(first);
    fireEvent.click(next);
    expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 1')).toHaveValue('');
    fireEvent.click(choices.getByRole('button', { name: 'Ausgewählte Preise übernehmen (2)' }));
    expect(screen.getByText('2 Preisreferenzen übernommen.')).toBeVisible();
    expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 1')).toHaveValue('140');
    expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 2')).toHaveValue('185,567');
    expect(screen.getByText('Kostenbasis unvollständig')).toBeVisible();
    expect(quotesApi.create).not.toHaveBeenCalled();
    fill('Bauvorhaben', 'Halle A');
    fireEvent.click(screen.getByText('Testkunde auswählen'));
    fireEvent.click(screen.getByRole('checkbox', { name: /Mengen, Leistungsumfang/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Angebotsentwurf speichern' }));
    await screen.findByText(/Angebotsentwurf ANG-NEU gespeichert/);
    const saved = jest.mocked(quotesApi.create).mock.calls[0][0].positions;
    expect(saved.map(row => [row.unitPrice, row.total, row.metadata?.calculationReference?.sourceRecordId, row.tenderOrigin?.ordinal]))
      .toEqual([[140, 280, record.id, '1.1.10'], [185.567, 371.13, second.id, '1.1.20']]);
  });

  it('leaves different quantities, conflicting prices and edited LV positions for individual review', async () => {
    const handrail = { ...record, id: 'rail', lineItem: { ...record.lineItem, title: 'Handlauf Stahl' }, recipe: { explicitUnitPrice: 110.001 } };
    const contradicted = { ...handrail, id: 'rail-other', sourceProjectId: 'other', recipe: { explicitUnitPrice: 110.002 } };
    jest.mocked(quotesApi.getCalculationHistory).mockResolvedValue({ records: [record, handrail, contradicted] as any, nextCursor: null, basis: 'accepted-quote-sales-prices' });
    render(<CentralCalculationAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV importieren' }));
    fill('Kunden-LV-Text einfügen', '1.1.10 . Geländer Stahl\nFeuerverzinkt\n2,000 m .................\n1.1.20 . Geländer Stahl\nFeuerverzinkt\n4,000 m .................\n1.1.30 . Handlauf Stahl\nFeuerverzinkt\n2,000 m .................');
    fireEvent.click(screen.getByRole('button', { name: 'LV-Text prüfen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Geeignete Treffer auswählen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ausgewählte übernehmen (3)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV schließen' }));
    fireEvent.click(await screen.findByText('LV-Preisvorschläge prüfen (1)'));
    fireEvent.click(screen.getByRole('checkbox', { name: /Preisvorschlag für 1\.1\.10/ }));
    fill('Leistungsbeschreibung 1', 'Feuerverzinkt mit Montage');
    expect(screen.queryByText(/LV-Preisvorschläge prüfen/)).not.toBeInTheDocument();
    fill('Leistungsbeschreibung 1', 'Feuerverzinkt');
    fireEvent.click(screen.getByText('LV-Preisvorschläge prüfen (1)'));
    expect(screen.getByRole('checkbox', { name: /Preisvorschlag für 1\.1\.10/ })).not.toBeChecked();
    fill('Material €/Einheit · 1', '30');
    expect(screen.queryByText(/LV-Preisvorschläge prüfen/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 1')).toHaveValue('');
  });

  it('adopts the checked selection in document order across filters and flags it after recovery', async () => {
    const text = '1.1.10 . Geländer\n4,000 m .................\n1.1.20 . Handlauf\n2,000 m .................\n1.1.30 . Bedarfsposition Treppe\n1,000 St .................';
    const loadLv = async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV importieren' }));
      fill('Kunden-LV-Text einfügen', text);
      fireEvent.click(screen.getByRole('button', { name: 'LV-Text prüfen' }));
      await screen.findByText('1.1.10 · Geländer', { selector: 'article p' });
    };
    const view = render(<CentralCalculationAssistant />);
    await loadLv();
    expect(screen.getByRole('checkbox', { name: 'LV-Position 1.1.30 auswählen' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Geeignete Treffer auswählen' }));
    fill('LV-Positionen suchen', 'Handlauf');
    expect(screen.getByText('2 ausgewählt · 1 außerhalb des Filters')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Ausgewählte übernehmen (2)' }));
    expect(screen.getByText('2 LV-Positionen übernommen.')).toBeVisible();
    expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('1.1.10 · Geländer');
    expect(screen.getByLabelText('Positionsüberschrift 2')).toHaveValue('1.1.20 · Handlauf');
    expect(screen.queryByLabelText('Positionsüberschrift 3')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Diktat / Textvorschau' }));
    fill('Diktat-Transkript', 'vier Meter aus LV-Position 1.1.10');
    expect(screen.getByText('Diese LV-Position steht bereits im Entwurf.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'LV-Position mit Diktat übernehmen' })).toBeDisabled();

    view.unmount();
    render(<CentralCalculationAssistant />);
    fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    await loadLv();
    expect(screen.getAllByText('Bereits im Entwurf')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Position 1 entfernen' }));
    expect(screen.getAllByText('Bereits im Entwurf')).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: 'LV-Position 1.1.10 auswählen' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'LV-Position 1.1.10 auswählen' })).not.toBeChecked();
  });

  it('keeps the existing draft entirely intact when a selection exceeds the remaining capacity', async () => {
    render(<CentralCalculationAssistant />);
    fill('Positionsüberschrift 1', 'Eigene Position');
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV importieren' }));
    fill('Kunden-LV-Text einfügen', Array.from({ length: 100 }, (_, index) => `1.1.${index + 10} . Position ${index + 10}\n1,000 m .................`).join('\n'));
    fireEvent.click(screen.getByRole('button', { name: 'LV-Text prüfen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Geeignete Treffer auswählen' }));
    expect(screen.getByRole('button', { name: 'Ausgewählte übernehmen (100)' })).toBeDisabled();
    expect(screen.getByText(/Noch 99 Plätze im Entwurf/)).toBeVisible();
    expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('Eigene Position');
    expect(screen.queryByLabelText('Positionsüberschrift 2')).not.toBeInTheDocument();
  });

  it('requires the exact original for a restored draft and links all its positions to one upload', async () => {
    const tenderFile = { fileName: 'Kunden-LV.x83', byteSize: 3, sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad' };
    const positions = ['1.1.10', '1.1.20'].map((ordinal, index) => {
      const base = createCalculationAssistantPosition(String(index + 1));
      return { ...base, title: `${ordinal} · Geländer`, description: 'RAL 7016', costs: { ...base.costs, explicitUnitPrice: '50' }, tenderFile,
        tenderOrigin: { schemaVersion: 1, sourceLabel: tenderFile.fileName, format: 'gaeb', method: 'selection', ordinal, title: 'Geländer',
          description: 'RAL 7016', quantity: 1, unit: 'm', type: 'normal' } };
    });
    writeDialogDraft(recoveryKey(), { schemaVersion: 1, projectName: 'Halle', positions,
      rates: { laborRate: '', overheadPercent: '', riskPercent: '', marginPercent: '' } }, window.sessionStorage);
    render(<CentralCalculationAssistant />);
    fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Testkunde auswählen' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Mengen, Leistungsumfang/ }));
    const save = screen.getByRole('button', { name: 'Angebotsentwurf speichern' });
    expect(save).toBeDisabled();
    const pick = (text: string) => {
      const file = new File([text], tenderFile.fileName);
      const content = Uint8Array.from(text, character => character.charCodeAt(0)).buffer;
      Object.defineProperty(file, 'arrayBuffer', { value: async () => content });
      fireEvent.change(screen.getByLabelText('Original erneut auswählen · Kunden-LV.x83'), { target: { files: [file] } });
    };
    pick('xyz');
    expect(await screen.findByText(/stimmt nicht mit „Kunden-LV.x83“ überein/)).toBeVisible();
    expect(save).toBeDisabled();
    pick('abc');
    await screen.findByText('1 Datei wird mit dem Entwurf gespeichert.');
    fireEvent.click(save);
    await screen.findByText(/Angebotsentwurf ANG-NEU gespeichert/);
    const [payload] = jest.mocked(quotesApi.create).mock.calls[0];
    expect(payload.tenderOriginals).toEqual([{ ...tenderFile, contentBase64: 'YWJj' }]);
    expect(payload.positions.map(row => row.tenderOriginalKey)).toEqual(Array(2).fill(`${tenderFile.sha256}:${tenderFile.fileName}`));
  });

  it('links a dictated ordinal to the loaded LV and adopts the original wording, reviewed quantity and time', async () => {
    const view = render(<CentralCalculationAssistant />);
    await screen.findByText('1 historische Positionen dieser Firma geladen.');
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV importieren' }));
    fill('Kunden-LV-Text einfügen', '0.03.02 . Geländer liefern\nStahl S235, RAL 7016\n12,000 m .........................');
    fireEvent.click(screen.getByRole('button', { name: 'LV-Text prüfen' }));
    await screen.findByRole('button', { name: 'In Entwurf übernehmen' });
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV schließen' }));

    fireEvent.click(screen.getByRole('button', { name: 'Diktat / Textvorschau' }));
    fill('Diktat-Transkript', 'Projekt Müller, sechs Monteurstunden, zehn Meter, LV-Position 03 Punkt 02');
    const preview = within(screen.getByRole('region', { name: 'Abgleich mit dem Kunden-LV' }));
    expect(preview.getByText('0.03.02 · Geländer liefern')).toBeVisible();
    expect(preview.getByText('Stahl S235, RAL 7016')).toBeVisible();
    expect(preview.getByText('LV-Menge 12 m · Menge im Entwurf 10 m')).toBeVisible();
    expect(preview.getByText('Die diktierte Menge weicht vom LV ab.')).toBeVisible();
    const adopt = screen.getByRole('button', { name: 'LV-Position mit Diktat übernehmen' });
    expect(adopt).toBeDisabled();
    fireEvent.click(preview.getByRole('checkbox', { name: 'LV-Position, Menge und Leistungsumfang geprüft' }));
    fireEvent.click(adopt);

    expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('');
    expect(screen.getByLabelText('Positionsüberschrift 2')).toHaveValue('0.03.02 · Geländer liefern');
    expect(screen.getByLabelText('Leistungsbeschreibung 2')).toHaveValue('Stahl S235, RAL 7016');
    expect(screen.getByLabelText('Menge 2')).toHaveValue('10');
    expect(screen.getByLabelText('Arbeitsstunden/Einheit · 2')).toHaveValue('0,6');
    expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 2')).toHaveValue('');
    expect(screen.getByLabelText('Diktat-Transkript')).toHaveValue('');
    fireEvent.click(screen.getByText('LV-Quelle · 0.03.02'));
    expect(screen.getByText('Eingefügter LV-Text · Über Diktat zugeordnet')).toBeVisible();
    expect(screen.getByText('Abweichend vom LV · Menge')).toBeVisible();

    view.unmount();
    render(<CentralCalculationAssistant />);
    fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    fireEvent.click(screen.getByText('LV-Quelle · 0.03.02'));
    expect(screen.getByText('LV-Menge 12 m')).toBeVisible();
    expect(screen.getByText('Abweichend vom LV · Menge')).toBeVisible();
  });

  it('invalidates an LV confirmation when a different document is loaded and blocks conflicting units', async () => {
    render(<CentralCalculationAssistant />);
    await screen.findByText('1 historische Positionen dieser Firma geladen.');
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV importieren' }));
    const importText = (value: string) => {
      fill('Kunden-LV-Text einfügen', value);
      fireEvent.click(screen.getByRole('button', { name: 'LV-Text prüfen' }));
    };
    importText('0.03.02 . Geländer liefern\n12,000 m .........................');
    await screen.findByRole('button', { name: 'In Entwurf übernehmen' });
    fireEvent.click(screen.getByRole('button', { name: 'Diktat / Textvorschau' }));
    fill('Diktat-Transkript', 'zehn Meter aus LV-Position 03.02');
    fireEvent.click(screen.getByRole('checkbox', { name: 'LV-Position, Menge und Leistungsumfang geprüft' }));
    expect(screen.getByRole('button', { name: 'LV-Position mit Diktat übernehmen' })).toBeEnabled();

    importText('0.03.02 . Geländer montieren\n15,000 m .........................');
    await screen.findByText('LV-Menge 15 m · Menge im Entwurf 10 m');
    expect(screen.getByRole('button', { name: 'LV-Position mit Diktat übernehmen' })).toBeDisabled();
    fill('Diktat-Transkript', 'zehn Kilogramm aus LV-Position 03.02');
    expect(screen.getByText('Die diktierte Einheit (kg) weicht vom LV (m) ab. Bitte im Diktat korrigieren.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Diktat in Entwurf übernehmen' })).toBeDisabled();
    expect(screen.queryByLabelText('Positionsüberschrift 2')).not.toBeInTheDocument();
  });

  it('reviews both approved cost inputs for the imported position and saves their sources', async () => {
    const source = { title: 'Geländer liefern', description: 'Stahl S235, RAL 7016', unit: 'm', projectNumber: 'BV-1',
      quoteNumber: 'ANG-1', position: 1, quantity: '2', approvedAt: '2026-11-24T11:00:00Z' };
    const labor = { ...source, id: 'labor-a', fingerprint: 'a'.repeat(64), bookingCount: 1, bookedMinutes: 90, hoursPerUnit: '0.750' };
    const material = { ...source, id: 'material-a', fingerprint: 'b'.repeat(64), materialNet: '25.00',
      materialPerUnit: '12.5000', evidenceCount: 2 };
    jest.mocked(searchLaborExperience).mockResolvedValueOnce({ results: [labor, { ...labor, id: 'labor-kilograms', unit: 'kg' }], hasMore: false });
    jest.mocked(searchMaterialExperience).mockResolvedValueOnce({ results: [material, { ...material, id: 'material-red', description: 'Stahl S235, RAL 3000' }], hasMore: false });
    render(<DialogManagerProvider><CentralCalculationAssistant /></DialogManagerProvider>);
    await screen.findByText('1 historische Positionen dieser Firma geladen.');

    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV importieren' }));
    fill('Kunden-LV-Text einfügen', '1.1.10 . Geländer liefern\nStahl S235, RAL 7016\n3,000 m .........................');
    fireEvent.click(screen.getByRole('button', { name: 'LV-Text prüfen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'In Entwurf übernehmen' }));
    expect(searchLaborExperience).not.toHaveBeenCalled();
    expect(searchMaterialExperience).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Arbeitsstunden/Einheit · 2')).toHaveValue('');

    fireEvent.click(screen.getByRole('button', { name: 'Erfahrungswerte prüfen' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Erfahrungswerte zur Position' }));
    expect(dialog.getByLabelText('Leistung suchen')).toHaveValue('Geländer liefern');
    expect(await dialog.findByText('Einheit weicht von der aktuellen Position ab.')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Erfahrungswert auswählen' }));
    const confirm = () => fireEvent.click(dialog.getByRole('checkbox', { name: /Leistung, Einheit und Umfang passen/ }));
    confirm();
    fireEvent.click(dialog.getByRole('button', { name: 'Als Stunden je Einheit übernehmen' }));
    expect(dialog.getByText('Arbeitszeit übernommen.')).toBeVisible();

    fireEvent.click(dialog.getByRole('button', { name: 'Material', exact: true }));
    expect(await dialog.findByText(/Abweichende RAL-Farbe/)).toBeInTheDocument();
    expect(dialog.getAllByText('Leistungsbeschreibung der Quelle')).toHaveLength(2);
    const applyMaterial = dialog.getByRole('button', { name: 'Als Materialkosten übernehmen' });
    fireEvent.click(dialog.getByRole('button', { name: 'Erfahrungswert auswählen' }));
    expect(applyMaterial).toBeDisabled();
    confirm();
    fireEvent.click(applyMaterial);
    fireEvent.click(dialog.getByRole('button', { name: 'Schließen' }));
    expect(screen.getByLabelText('Arbeitsstunden/Einheit · 1')).toHaveValue('');
    expect(screen.getByLabelText('Arbeitsstunden/Einheit · 2')).toHaveValue('0,750');
    expect(screen.getByLabelText('Material €/Einheit · 2')).toHaveValue('12,5000');
    expect(screen.getByLabelText('Menge 2')).toHaveValue('3');
    expect(screen.getByText('Bereits im Entwurf')).toBeVisible();
    expect(screen.getByLabelText('Leistungsbeschreibung 2')).toHaveValue('Stahl S235, RAL 7016');

    fireEvent.click(screen.getByRole('button', { name: 'Position 1 entfernen' }));
    fill('Abweichender Lohnkostensatz €/h · 1', '60');
    fireEvent.click(screen.getByRole('button', { name: 'Testkunde auswählen' }));
    fill('Bauvorhaben', 'Geländer für Bauvorhaben');
    fireEvent.click(screen.getByRole('checkbox', { name: /Mengen, Leistungsumfang/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Angebotsentwurf speichern' }));
    await screen.findByText(/Angebotsentwurf ANG-NEU gespeichert/);
    expect(jest.mocked(quotesApi.create).mock.calls[0][0].positions[0]).toMatchObject({
      title: '1.1.10 · Geländer liefern', quantity: 3, unitPrice: 57.5,
      tenderOrigin: { ordinal: '1.1.10', title: 'Geländer liefern', method: 'selection', quantity: 3, unit: 'm',
        description: 'Stahl S235, RAL 7016' },
      laborExperience: { id: labor.id, fingerprint: labor.fingerprint },
      materialExperience: { id: material.id, fingerprint: material.fingerprint },
    });
  });

  it('switches between imported positions in the same experience dialog and keeps evidence with the confirmed position', async () => {
    const source = { title: 'Geländer liefern', description: 'Stahl S235, RAL 7016', unit: 'm', projectNumber: 'BV-1',
      quoteNumber: 'ANG-1', position: 1, quantity: '2', approvedAt: '2026-11-24T11:00:00Z' };
    const labor = { ...source, id: 'labor-a', fingerprint: 'a'.repeat(64), bookingCount: 1, bookedMinutes: 90, hoursPerUnit: '0.750' };
    const material = { ...source, title: 'Handlauf fertigen', id: 'material-b', fingerprint: 'b'.repeat(64), materialNet: '25.00',
      materialPerUnit: '12.5000', evidenceCount: 2 };
    let resolveOldSearch!: (result: { results: typeof labor[]; hasMore: boolean }) => void;
    const laborSearch = jest.mocked(searchLaborExperience)
      .mockResolvedValueOnce({ results: [labor], hasMore: false })
      .mockImplementationOnce(() => new Promise(resolve => { resolveOldSearch = resolve; }))
      .mockResolvedValueOnce({ results: [labor], hasMore: false })
      .mockResolvedValueOnce({ results: [], hasMore: false });
    jest.mocked(searchMaterialExperience).mockResolvedValueOnce({ results: [material], hasMore: false });
    render(<DialogManagerProvider><CentralCalculationAssistant /></DialogManagerProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV importieren' }));
    fill('Kunden-LV-Text einfügen', '1.1.10 . Geländer liefern\nStahl S235, RAL 7016\n3,000 m .........................\n1.1.20 . Handlauf fertigen\nStahl S235, RAL 7016\n2,000 m .........................');
    fireEvent.click(screen.getByRole('button', { name: 'LV-Text prüfen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Geeignete Treffer auswählen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ausgewählte übernehmen (2)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV schließen' }));
    expect(laborSearch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Erfahrungswerte prüfen' }));
    const window = screen.getByRole('dialog', { name: 'Erfahrungswerte zur Position' });
    const dialog = within(window);
    const confirmChoice = () => fireEvent.click(dialog.getByRole('checkbox', { name: /Leistung, Einheit und Umfang passen/ }));
    expect(dialog.getByText('LV-Position 1 von 2')).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Vorherige Position' })).toBeDisabled();
    expect(dialog.getByText('Menge im Entwurf · 3 m')).toBeVisible();
    expect(await dialog.findByText('Referenzmenge · 2 m')).toBeVisible();
    expect(dialog.getByText(/Abweichende Menge/)).toBeVisible();
    fireEvent.click(dialog.getByRole('button', { name: 'Erfahrungswert auswählen' }));
    confirmChoice();

    fireEvent.click(dialog.getByRole('button', { name: 'Nächste Position' }));
    expect(screen.getByRole('dialog')).toBe(window);
    expect(dialog.getByText('LV-Position 2 von 2')).toBeVisible();
    expect(dialog.getByLabelText('Leistung suchen')).toHaveValue('Handlauf fertigen');
    expect(dialog.getByRole('button', { name: 'Als Stunden je Einheit übernehmen' })).toBeDisabled();
    expect(dialog.queryByRole('checkbox', { name: /Leistung, Einheit und Umfang passen/ })).not.toBeInTheDocument();
    const previousSearch = laborSearch.mock.calls[1][2]?.signal;
    const picker = dialog.getByRole('combobox', { name: 'LV-Position wechseln' });
    const first = dialog.getByRole('option', { name: /1\.1\.10/ }) as HTMLOptionElement;
    fireEvent.change(picker, { target: { value: first.value } });
    expect(previousSearch?.aborted).toBe(true);
    await act(async () => resolveOldSearch({ results: [{ ...labor, title: 'Veraltetes Suchergebnis' }], hasMore: false }));
    expect(dialog.queryByText(/Veraltetes Suchergebnis/)).not.toBeInTheDocument();

    fireEvent.click(await dialog.findByRole('button', { name: 'Erfahrungswert auswählen' }));
    confirmChoice();
    fireEvent.click(dialog.getByRole('button', { name: 'Als Stunden je Einheit übernehmen' }));
    expect(dialog.getByText('Ein Nachweis ist bereits hinterlegt.')).toBeVisible();
    fireEvent.click(dialog.getByRole('button', { name: 'Nächste Position' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Material', exact: true }));
    fireEvent.click(await dialog.findByRole('button', { name: 'Erfahrungswert auswählen' }));
    confirmChoice();
    fireEvent.click(dialog.getByRole('button', { name: 'Als Materialkosten übernehmen' }));
    fireEvent.click(dialog.getByRole('button', { name: 'Schließen' }));
    expect(screen.getByLabelText('Arbeitsstunden/Einheit · 1')).toHaveValue('0,750');
    expect(screen.getByLabelText('Material €/Einheit · 1')).toHaveValue('');
    expect(screen.getByLabelText('Arbeitsstunden/Einheit · 2')).toHaveValue('');
    expect(screen.getByLabelText('Material €/Einheit · 2')).toHaveValue('12,5000');
    fill('Interner Lohnkostensatz €/h', '60');
    fill('Bauvorhaben', 'Halle A');
    fireEvent.click(screen.getByText('Testkunde auswählen'));
    fireEvent.click(screen.getByRole('checkbox', { name: /Mengen, Leistungsumfang/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Angebotsentwurf speichern' }));
    await screen.findByText(/Angebotsentwurf ANG-NEU gespeichert/);
    const saved = jest.mocked(quotesApi.create).mock.calls[0][0].positions;
    expect(saved.map(row => [row.laborExperience?.id, row.materialExperience?.id])).toEqual([[labor.id, undefined], [undefined, material.id]]);
  });

  it('parses customer LV text, matches service recipes, guards optional items, and adopts without overwriting existing positions', async () => {
    render(<CentralCalculationAssistant />);
    await screen.findByText('1 historische Positionen dieser Firma geladen.');
    fill('Positionsüberschrift 1', 'Bestehende Position');

    fireEvent.click(screen.getByRole('button', { name: 'Kunden-LV importieren' }));
    fireEvent.change(screen.getByLabelText('Kunden-LV-Text einfügen'), {
      target: {
        value: [
          '1.1.10 . Stahltreppe feuerverzinkt liefern',
          '3,000 St .........................',
          '1.1.20 . *** Bedarfsposition ohne GB',
          'Zusatzgeländer nach Aufmaß',
          '4,000 m ......................... Nur Einh.-Pr.',
        ].join('\n'),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'LV-Text prüfen' }));

    expect(await screen.findByText(/1\.1\.10 · Stahltreppe feuerverzinkt liefern/)).toBeInTheDocument();
    const adoptButtons = screen.getAllByRole('button', { name: 'In Entwurf übernehmen' });
    expect(adoptButtons[0]).toBeEnabled();
    expect(adoptButtons[1]).toBeDisabled();

    fireEvent.click(adoptButtons[0]);
    expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('Bestehende Position');
    expect(screen.getByLabelText('Positionsüberschrift 2')).toHaveValue('1.1.10 · Stahltreppe feuerverzinkt liefern');
    expect(screen.getByLabelText('Menge 2')).toHaveValue('3');

    fireEvent.click(screen.getByRole('checkbox', { name: /Bedarfs-\/Alternativposition bewusst/ }));
    expect(screen.getByRole('button', { name: 'In Entwurf übernehmen' })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: 'LV-Position 1.1.20 auswählen' })).toBeEnabled();
  });

  it('previews dictation transcript, warns if microphone is unavailable, and adopts recognized quantities without inventing prices', async () => {
    jest.mocked(searchLaborExperience).mockResolvedValueOnce({ results: [], hasMore: false });
    render(<DialogManagerProvider><CentralCalculationAssistant /></DialogManagerProvider>);
    await screen.findByText('1 historische Positionen dieser Firma geladen.');

    fireEvent.click(screen.getByRole('button', { name: 'Diktat / Textvorschau' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mikrofon starten' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Spracherkennung wird in dieser Umgebung nicht unterstützt/);

    fireEvent.change(screen.getByLabelText('Diktat-Transkript'), {
      target: { value: 'Projekt Müller, sechs Monteurstunden und zehn Meter aus LV-Position 03.02' },
    });
    expect(screen.getByText('Projekt: Müller')).toBeInTheDocument();
    expect(screen.getByText('OZ: 03.02')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Diktat in Entwurf übernehmen' }));
    expect(screen.getByLabelText('Bauvorhaben')).toHaveValue('Projekt Müller');
    expect(screen.getByLabelText('Menge 2')).toHaveValue('10');
    expect(screen.getByLabelText('Einheit 2')).toHaveValue('m');
    expect(screen.getByLabelText('Arbeitsstunden/Einheit · 2')).toHaveValue('0,6');
    expect(screen.getByLabelText('Verkaufspreis direkt €/Einheit · 2')).toHaveValue('');
    expect(searchLaborExperience).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Erfahrungswerte prüfen' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Erfahrungswerte zur Position' }));
    expect(dialog.getByText('Im Entwurf steht bereits 0,6 h je Einheit. Die Übernahme ersetzt diesen Wert.')).toBeVisible();
    expect(await dialog.findByText('Keine passenden freigegebenen Erfahrungswerte gefunden.')).toBeVisible();
    expect(dialog.getByRole('button', { name: 'Als Stunden je Einheit übernehmen' })).toBeDisabled();
  });
});
