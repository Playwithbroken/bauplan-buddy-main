import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ServerMasterDataDialog from "@/components/operations/ServerMasterDataDialog";
import { ServerProcurementView } from "@/components/operations/OperationsBoard";
jest.mock('@/components/operations/ServerDeliveryNotesPanel', () => ({ __esModule: true, default: () => null }));
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import { procurementApi, type ProcurementMasterData } from "@/services/api/procurement.api";

jest.mock("@/utils/env", () => ({ getEnvVar: jest.fn() }));
jest.mock("@/services/api/procurement.api", () => ({ procurementApi: {
  getMasterData: jest.fn(), getMasterDataHistory: jest.fn(), createBusinessPartner: jest.fn(), updateBusinessPartner: jest.fn(), createSupplier: jest.fn(), createInventoryItem: jest.fn(), changeSupplierStatus: jest.fn(), changeInventoryPrice: jest.fn(), getOverview: jest.fn(), getDocumentInboxPage: jest.fn(), getDocumentInboxEmails: jest.fn(),
} }));
const data: ProcurementMasterData = {
  businessPartners: [{ id: "bp1", number: "K-1", legalName: "Altbau GmbH", displayName: null, roles: ["CUSTOMER"], status: "NEEDS_REVIEW", version: 3, vatId: null, taxNumber: null, email: null, phone: null, website: null, eInvoiceAddress: null, eInvoiceAddressScheme: null, leitwegId: null, paymentTermsDays: null, paymentTermsText: null, addresses: [], contacts: [], createdAt: "2026-09-03T10:00:00.000Z", updatedAt: "2026-09-03T10:00:00.000Z" }],
  suppliers: [{ id: "s1", code: "L-1", name: "Baustoffe", status: "ACTIVE", updatedAt: "2026-09-03T10:00:00.000Z", contactPerson: null, email: null, phone: null, address: null, paymentTerms: null },
    { id: "s2", code: "L-2", name: "Gesperrt", status: "BLOCKED", updatedAt: "2026-09-03T10:00:00.000Z", contactPerson: null, email: null, phone: null, address: null, paymentTerms: null }],
  inventoryItems: [{ id: "i1", sku: "A-1", name: "Träger", category: "Stahl", unit: "m", unitPrice: "5", supplierId: "s1", updatedAt: "2026-09-03T10:00:00.000Z" }],
};
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fillSupplier = () => { change("Lieferantennummer", " L-3 "); change("Name", " Neuer Lieferant "); };
const fillItem = () => { change("Stammdatenart", "item"); change("Artikelnummer", " A-2 "); change("Name", " Platten "); change("Kategorie", " Holz "); change("Einheit", " St "); change("Nettopreis je Einheit (EUR)", "5,1234"); };
const submit = (kind = "supplier") => fireEvent.click(screen.getByRole("button", { name: kind === "supplier" ? "Lieferant zentral anlegen" : "Artikel zentral anlegen" }));
const setup = (save = jest.fn().mockResolvedValue(undefined)) => {
  render(<DialogManagerProvider><ServerMasterDataDialog data={data} onClose={jest.fn()} onSave={save} /></DialogManagerProvider>); return save;
};
beforeEach(() => { jest.spyOn(window, 'confirm').mockReturnValue(true); });
afterEach(() => { jest.restoreAllMocks(); });
describe("ServerMasterDataDialog", () => {
  const duplicateApproval='Vorhandene Kontakthinweise geprüft und neue Anlage bestätigen';
  it('reviews complete stored partner facts without replacing the new form or its signature and never approves a duplicate by viewing it', () => {
    const save=jest.fn();const partner={...data.businessPartners[0],email:'kontakt@example.test',addresses:[{id:'a1',type:'BILLING' as const,label:null,street:'Bestandsstraße 1',additionalLine:'Haus A',postalCode:'54321',city:'Kassel',region:null,countryCode:'DE',isDefault:true}],contacts:[{id:'c1',firstName:'Anna',lastName:'Muster',role:'Büro',email:'anna@example.test',phone:'030 111111',isPrimary:true},{id:'c2',firstName:'Paul',lastName:'Muster',role:null,email:'paul@example.test',phone:'030 222222',isPrimary:false}]};
    render(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={{...data,businessPartners:[partner]}} onClose={jest.fn()} onSave={save}/></DialogManagerProvider>);
    change('Partnernummer','K-NEU');previewSignature();applySignature();fireEvent.click(screen.getByLabelText(duplicateApproval));fireEvent.click(screen.getByRole('button',{name:'Vorhandenen Kontakt K-1 prüfen · Geschäftspartner'}));
    const review=screen.getByRole('region',{name:'Gespeicherten Kontakt prüfen'});expect(review).toHaveTextContent('Bestandsstraße 1');expect(review).toHaveTextContent('Haus A');expect(review).toHaveTextContent('Anna Muster');expect(review).toHaveTextContent('Paul Muster');expect(screen.getByLabelText('Rechtlicher Firmenname')).not.toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'Zum begonnenen Formular zurück'}));expect(screen.getByLabelText('Rechtlicher Firmenname')).toHaveValue('Muster Metallbau GmbH');expect(screen.getByLabelText('Partnernummer')).toHaveValue('K-NEU');expect(screen.getByLabelText('E-Mail-Signatur als Text')).toHaveValue(signatureText);expect(screen.getByLabelText(duplicateApproval)).not.toBeChecked();expect(save).not.toHaveBeenCalled();expect(window.confirm).not.toHaveBeenCalled();
  });
  it('can inspect a cross-kind supplier from a customer draft without changing its role or enabling editing', () => {
    const save=jest.fn();render(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={{...data,suppliers:[{...data.suppliers[1],email:'gleich@example.test',address:'Lagerstraße 7',contactPerson:'Anna Einkauf'}]}} onClose={jest.fn()} onSave={save}/></DialogManagerProvider>);
    change('Rechtlicher Firmenname','Neuer Kunde');change('Firmen-E-Mail (optional)','gleich@example.test');fireEvent.click(screen.getByRole('button',{name:'Vorhandenen Kontakt L-2 prüfen · Einkauf'}));
    const review=screen.getByRole('region',{name:'Gespeicherten Kontakt prüfen'});expect(review).toHaveTextContent('Gesperrt');expect(review).toHaveTextContent('Anna Einkauf');expect(review).toHaveTextContent('Lagerstraße 7');expect(review.querySelectorAll('input,textarea,select')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button',{name:'Zum begonnenen Formular zurück'}));expect(screen.getByLabelText('Rolle')).toHaveValue('CUSTOMER');expect(screen.getByLabelText('Rechtlicher Firmenname')).toHaveValue('Neuer Kunde');expect(save).not.toHaveBeenCalled();
  });
  it('uses refreshed loaded data in the review and handles a missing record without falling back to its old facts', () => {
    const view=render(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={data} onClose={jest.fn()} onSave={jest.fn()}/></DialogManagerProvider>);
    change('Rechtlicher Firmenname','Begonnener Kunde');fireEvent.click(screen.getByRole('button',{name:'Bestandseintrag K-1 ansehen'}));
    view.rerender(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={{...data,businessPartners:[{...data.businessPartners[0],legalName:'Aktualisierte Firma',status:'ARCHIVED',version:4}]}} onClose={jest.fn()} onSave={jest.fn()}/></DialogManagerProvider>);expect(screen.getByRole('region',{name:'Gespeicherten Kontakt prüfen'})).toHaveTextContent('Aktualisierte Firma');
    view.rerender(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={{...data,businessPartners:[]}} onClose={jest.fn()} onSave={jest.fn()}/></DialogManagerProvider>);expect(screen.getByRole('alert')).toHaveTextContent('nicht mehr verfügbar');expect(screen.getByRole('region',{name:'Gespeicherten Kontakt prüfen'})).not.toHaveTextContent('Aktualisierte Firma');fireEvent.click(screen.getByRole('button',{name:'Zum begonnenen Formular zurück'}));expect(screen.getByLabelText('Rechtlicher Firmenname')).toHaveValue('Begonnener Kunde');
  });
  it('keeps a signature-only draft after denied type/edit changes and discards it only after deliberate confirmation', () => {
    const save=setup();change('E-Mail-Signatur als Text','Firma: Ungespeicherte Signatur');jest.mocked(window.confirm).mockReturnValue(false);change('Stammdatenart','partner');expect(screen.getByLabelText('Stammdatenart')).toHaveValue('supplier');expect(screen.getByLabelText('E-Mail-Signatur als Text')).toHaveValue('Firma: Ungespeicherte Signatur');
    jest.mocked(window.confirm).mockReturnValue(true);change('Stammdatenart','partner');expect(screen.getByLabelText('E-Mail-Signatur als Text')).toHaveValue('');change('E-Mail-Signatur als Text','Firma: Zweiter Entwurf');jest.mocked(window.confirm).mockReturnValue(false);fireEvent.click(screen.getByRole('button',{name:'Bearbeiten K-1'}));expect(screen.getByLabelText('E-Mail-Signatur als Text')).toHaveValue('Firma: Zweiter Entwurf');expect(screen.getByLabelText('Rechtlicher Firmenname')).toHaveValue('');
    jest.mocked(window.confirm).mockReturnValue(true);fireEvent.click(screen.getByRole('button',{name:'Bearbeiten K-1'}));expect(screen.getByLabelText('Rechtlicher Firmenname')).toHaveValue('Altbau GmbH');expect(screen.queryByLabelText('E-Mail-Signatur als Text')).not.toBeInTheDocument();expect(save).not.toHaveBeenCalled();
  });
  it.each(['supplier','item'])('retains the pending %s creation when an existing-record change is cancelled instead of discarding it silently', kind => {
    const save=setup();if(kind==='supplier'){fillSupplier();change('E-Mail-Signatur als Text','Firma: Offener Lieferant');}else fillItem();const name=(screen.getByLabelText('Name') as HTMLInputElement).value;
    fireEvent.click(screen.getByRole('button',{name:kind==='supplier'?'Status ändern L-1':'Preis ändern A-1'}));if(kind==='item')change('Neuer Nettopreis (EUR)','6');change('Begründung','Geprüfter Bestand');fireEvent.click(screen.getByRole('checkbox'));jest.mocked(window.confirm).mockReturnValue(false);fireEvent.click(screen.getByRole('button',{name:kind==='supplier'?'Lieferantenstatus speichern':'Artikelpreis speichern'}));expect(save).not.toHaveBeenCalled();expect(window.confirm).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:kind==='supplier'?'Statusänderung abbrechen':'Preisänderung abbrechen'}));expect(screen.getByLabelText('Name')).toHaveValue(name);if(kind==='supplier')expect(screen.getByLabelText('E-Mail-Signatur als Text')).toHaveValue('Firma: Offener Lieferant');
  });
  it('guards signature-derived duplicate creation even on direct form submit and sends no duplicate approval metadata', async () => {
    const save=jest.fn().mockResolvedValue(undefined);const existing={...data.businessPartners![0],email:'kontakt@example.test',status:'ACTIVE' as const};
    render(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={{...data,businessPartners:[existing]}} onClose={jest.fn()} onSave={save}/></DialogManagerProvider>);
    change('Partnernummer','K-NEU');previewSignature();applySignature();
    const button=screen.getByRole('button',{name:'Geschäftspartner anlegen'});expect(button).toBeDisabled();
    expect(screen.getByRole('article',{name:'Möglicher vorhandener Kontakt K-1 · Geschäftspartner'})).toHaveTextContent('Gleiche E-Mail');
    fireEvent.submit(button.closest('form')!);expect(save).not.toHaveBeenCalled();expect(screen.getByRole('alert')).toHaveTextContent('Kontakthinweise prüfen');
    fireEvent.click(screen.getByRole('button',{name:'Vorhandenen Kontakt K-1 prüfen · Geschäftspartner'}));fireEvent.click(screen.getByRole('button',{name:'Zum begonnenen Formular zurück'}));expect(screen.getByLabelText('Rechtlicher Firmenname')).toHaveValue('Muster Metallbau GmbH');expect(button).toBeDisabled();
    fireEvent.click(screen.getByLabelText(duplicateApproval));fireEvent.click(button);await waitFor(()=>expect(save).toHaveBeenCalledTimes(1));expect(JSON.stringify(save.mock.calls[0][0])).not.toMatch(/duplicate|Confirmed|Hinweise/);
  });
  it('shows a cross-kind blocked supplier while creating a customer and invalidates approval after form changes', () => {
    render(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={{...data,businessPartners:[{...data.businessPartners![0],number:'L-ONLY',roles:['SUPPLIER'],email:'geteilt@example.test'}],suppliers:[{...data.suppliers[1],email:'geteilt@example.test'}]}} onClose={jest.fn()} onSave={jest.fn()}/></DialogManagerProvider>);
    change('Partnernummer','K-NEU');change('Rechtlicher Firmenname','Neue Firma');change('Firmen-E-Mail (optional)','geteilt@example.test');
    expect(screen.getByRole('article',{name:'Möglicher vorhandener Kontakt L-2 · Einkauf'})).toHaveTextContent('Gesperrt');
    expect(screen.getByRole('article',{name:'Möglicher vorhandener Kontakt L-ONLY · Geschäftspartner'})).toHaveTextContent('Lieferant');expect(screen.queryByRole('button',{name:'In der Bestandsliste anzeigen L-ONLY'})).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(duplicateApproval));expect(screen.getByRole('button',{name:'Geschäftspartner anlegen'})).toBeEnabled();
    change('Telefon (optional)','030 123456');expect(screen.getByLabelText(duplicateApproval)).not.toBeChecked();expect(screen.getByRole('button',{name:'Geschäftspartner anlegen'})).toBeDisabled();
  });
  it('invalidates a previous decision when the loaded matching contact version or status changes', () => {
    const record={...data.suppliers[0],email:'bestand@example.test'};const save=jest.fn();const view=render(<DialogManagerProvider><ServerMasterDataDialog data={{...data,suppliers:[record]}} onClose={jest.fn()} onSave={save}/></DialogManagerProvider>);
    fillSupplier();change('E-Mail (optional)','bestand@example.test');fireEvent.click(screen.getByLabelText(duplicateApproval));
    view.rerender(<DialogManagerProvider><ServerMasterDataDialog data={{...data,suppliers:[{...record,status:'BLOCKED',updatedAt:'2026-11-01T10:00:00.000Z'}]}} onClose={jest.fn()} onSave={save}/></DialogManagerProvider>);
    expect(screen.getByLabelText(duplicateApproval)).not.toBeChecked();expect(screen.getByRole('article',{name:'Möglicher vorhandener Kontakt L-1 · Einkauf'})).toHaveTextContent('Gesperrt');expect(screen.getByLabelText('Name')).toHaveValue(' Neuer Lieferant ');
  });
  it('requires review for the same legal name with a different address but does not guess from the email domain', () => {
    setup();fillSupplier();change('E-Mail (optional)','neu@example.test');expect(screen.queryByLabelText(duplicateApproval)).not.toBeInTheDocument();
    change('Name',' Baustoffe ');expect(screen.getByRole('article',{name:'Möglicher vorhandener Kontakt L-1 · Einkauf'})).toHaveTextContent('Gleicher Firmenname');expect(screen.getByRole('button',{name:'Lieferant zentral anlegen'})).toBeDisabled();
  });
  const signatureText = ['Muster Metallbau GmbH','Werkstraße 7','12345 Berlin','Deutschland','kontakt@example.test','Tel: +49 30 123456','www.example.test'].join('\n');
  const previewSignature = (text=signatureText) => { change('E-Mail-Signatur als Text',text);fireEvent.click(screen.getByRole('button',{name:'Signatur prüfen'})); };
  const applySignature = () => { fireEvent.click(screen.getByLabelText('Angaben aus der Signatur geprüft'));fireEvent.click(screen.getByRole('button',{name:'Auswahl in den Entwurf übernehmen'})); };
  it('prepares reviewed source-backed partner fields without overwriting an existing email or saving automatically', async () => {
    const save=jest.fn().mockResolvedValue(undefined);render(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={data} onClose={jest.fn()} onSave={save}/></DialogManagerProvider>);
    change('Firmen-E-Mail (optional)','bestehend@example.test');previewSignature();
    expect(screen.getByRole('button',{name:'Auswahl in den Entwurf übernehmen'})).toBeDisabled();
    expect(screen.getByLabelText('Vorschlag für E-Mail')).toBeDisabled();expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Angaben aus der Signatur geprüft'));change('Telefon (optional)','+49 30 999999');expect(screen.getByLabelText('Angaben aus der Signatur geprüft')).not.toBeChecked();applySignature();
    expect(screen.getByLabelText('Rechtlicher Firmenname')).toHaveValue('Muster Metallbau GmbH');expect(screen.getByLabelText('Rechnungsadresse: Straße und Hausnummer')).toHaveValue('Werkstraße 7');expect(screen.getByLabelText('Firmen-E-Mail (optional)')).toHaveValue('bestehend@example.test');
    expect(save).not.toHaveBeenCalled();change('Partnernummer','K-SIG');fireEvent.click(screen.getByRole('button',{name:'Geschäftspartner anlegen'}));
    await waitFor(()=>expect(save).toHaveBeenCalledTimes(1));const request=save.mock.calls[0][0];expect(request.input.email).toBe('bestehend@example.test');expect(request.input.addresses[0]).toMatchObject({street:'Werkstraße 7',postalCode:'12345',city:'Berlin',countryCode:'DE'});expect(JSON.stringify(request)).not.toMatch(/signature|Fundstelle|source|reviewed/);
  });
  it('requires an explicit choice for ambiguous emails and clears preview/review when the source changes', () => {
    setup();previewSignature('erste@example.test\nzweite@example.test');expect(screen.getByLabelText('Vorschlag für E-Mail')).toHaveValue('');
    fireEvent.click(screen.getByLabelText('Angaben aus der Signatur geprüft'));expect(screen.getByRole('button',{name:'Auswahl in den Entwurf übernehmen'})).toBeDisabled();
    change('Vorschlag für E-Mail','1');expect(screen.getByLabelText('Angaben aus der Signatur geprüft')).not.toBeChecked();
    change('E-Mail-Signatur als Text','dritte@example.test');expect(screen.queryByLabelText('Vorschlag für E-Mail')).not.toBeInTheDocument();expect(screen.getByLabelText('E-Mail (optional)')).toHaveValue('');
  });
  it('preserves an entire partly filled address and requires a manually confirmed country when none is in the text', () => {
    render(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={data} onClose={jest.fn()} onSave={jest.fn()}/></DialogManagerProvider>);
    previewSignature('Werkstraße 7\n12345 Berlin');expect(screen.getByLabelText('Land für diese Anschrift')).toHaveValue('');fireEvent.click(screen.getByLabelText('Angaben aus der Signatur geprüft'));expect(screen.getByRole('button',{name:'Auswahl in den Entwurf übernehmen'})).toBeDisabled();
    change('Land für diese Anschrift','DE');expect(screen.getByLabelText('Angaben aus der Signatur geprüft')).not.toBeChecked();
    change('Rechnungsadresse: PLZ','99999');expect(screen.getByLabelText('Vorschlag für Anschrift')).toBeDisabled();
    expect(screen.getByLabelText('Rechnungsadresse: Straße und Hausnummer')).toHaveValue('');expect(screen.getByLabelText('Rechnungsadresse: PLZ')).toHaveValue('99999');
  });
  it('keeps a supplier address multiline and leaves creation and unsupported bank/tax data to the normal form', async () => {
    const save=setup();previewSignature(signatureText+'\nAnsprechpartner: Anna von Muster\nIBAN: DE02120300000000202051');applySignature();
    expect(screen.getByLabelText('Anschrift (optional)')).toHaveValue('Werkstraße 7\n12345 Berlin\nDE');expect(screen.getByLabelText('Ansprechpartner (optional)')).toHaveValue('Anna von Muster');expect(save).not.toHaveBeenCalled();
    change('Lieferantennummer','L-SIG');submit();await waitFor(()=>expect(save).toHaveBeenCalledTimes(1));expect(save.mock.calls[0][0].input.address).toBe('Werkstraße 7\n12345 Berlin\nDE');expect(JSON.stringify(save.mock.calls[0][0])).not.toContain('DE021203');
    expect(screen.getByRole('button',{name:'Signatur prüfen'})).toBeDisabled();
  });
  it('does not offer signature adoption for read-only records, existing partner edits or inventory items', () => {
    const view=render(<DialogManagerProvider><ServerMasterDataDialog readOnly data={data} onClose={jest.fn()} onSave={jest.fn()}/></DialogManagerProvider>);expect(screen.queryByLabelText('E-Mail-Signatur als Text')).not.toBeInTheDocument();view.unmount();
    setup();change('Stammdatenart','item');expect(screen.queryByLabelText('E-Mail-Signatur als Text')).not.toBeInTheDocument();change('Stammdatenart','partner');fireEvent.click(screen.getByRole('button',{name:'Bearbeiten K-1'}));expect(screen.queryByLabelText('E-Mail-Signatur als Text')).not.toBeInTheDocument();
  });
  it('previews both exact company/contact email candidates without choosing one or overwriting an unfinished new customer', () => {
    const save=jest.fn();
    const partners=[{...data.businessPartners![0],email:'office@example.test'}, {...data.businessPartners![0],id:'bp2',number:'K-2',legalName:'Andere Firma',email:null,contacts:[{id:'contact-2',firstName:'Anna',lastName:'Muster',email:'office@example.test',phone:null,role:null,isPrimary:true}]}];
    render(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={{...data,businessPartners:partners}} onClose={jest.fn()} onSave={save}/></DialogManagerProvider>);
    change('Rechtlicher Firmenname','Noch nicht gespeicherte Eingabe');
    change('E-Mail für Kontaktsuche',' OFFICE@example.test ');fireEvent.click(screen.getByRole('button',{name:'Kontakte prüfen'}));
    expect(screen.getByRole('article',{name:'Kontakthinweis K-1'})).toHaveTextContent('Altbau GmbH');
    expect(screen.getByRole('article',{name:'Kontakthinweis K-2'})).toHaveTextContent('Anna Muster');
    expect(screen.getByText(/2 mögliche Zuordnungen/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'Kontakthinweis K-2 ansehen'}));expect(screen.getByRole('region',{name:'Gespeicherten Kontakt prüfen'})).toHaveTextContent('Anna Muster');fireEvent.click(screen.getByRole('button',{name:'Zum begonnenen Formular zurück'}));
    expect(screen.getByLabelText('Stammdaten suchen')).toHaveValue('');
    expect(screen.getByLabelText('Rechtlicher Firmenname')).toHaveValue('Noch nicht gespeicherte Eingabe');
    expect(save).not.toHaveBeenCalled();
  });
  it('shows a blocked supplier as a review hint without changing its status or creating a new supplier', () => {
    const save=jest.fn();render(<DialogManagerProvider><ServerMasterDataDialog data={{...data,suppliers:[{...data.suppliers[1],email:'lieferung@example.test',address:'Werkstraße 8\n12345 Berlin'}]}} onClose={jest.fn()} onSave={save}/></DialogManagerProvider>);
    change('E-Mail für Kontaktsuche','lieferung@example.test');fireEvent.click(screen.getByRole('button',{name:'Kontakte prüfen'}));
    const hint=screen.getByRole('article',{name:'Kontakthinweis L-2'});expect(hint).toHaveTextContent('Gesperrt');expect(hint).toHaveTextContent('Werkstraße 8');
    expect(screen.getByLabelText('Name')).toHaveValue('');expect(save).not.toHaveBeenCalled();
  });
  it('rejects invalid email queries and never infers company identity from another address on the same domain', () => {
    const save=setup();change('E-Mail für Kontaktsuche','broken');fireEvent.click(screen.getByRole('button',{name:'Kontakte prüfen'}));
    expect(screen.getByRole('alert')).toHaveTextContent('gültige E-Mail');
    change('E-Mail für Kontaktsuche','unbekannt@example.test');fireEvent.click(screen.getByRole('button',{name:'Kontakte prüfen'}));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();expect(screen.getByText(/Kein Treffer im geladenen Bestand/)).toBeInTheDocument();
    expect(screen.queryByRole('article',{name:/Kontakthinweis/})).not.toBeInTheDocument();expect(screen.getByLabelText('Name')).toHaveValue('');expect(save).not.toHaveBeenCalled();
  });
  it('offers a focused customer editor without supplier/article actions while retaining all numbers for duplicate checks', () => {
    const save = jest.fn();
    const supplier = { ...data.businessPartners![0], id: 'only-supplier', number: 'L-ONLY', legalName: 'Nur Lieferant', roles: ['SUPPLIER'] as const };
    render(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={{ ...data, businessPartners: [...data.businessPartners!, { ...supplier, roles: ['SUPPLIER'] }] }} onClose={jest.fn()} onSave={save} /></DialogManagerProvider>);
    expect(screen.getByRole('heading', { name: 'Zentrale Kundenstammdaten' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Stammdatenart')).not.toBeInTheDocument();
    expect(screen.queryByText('Nur Lieferant')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Rolle')).toBeDisabled();
    change('Partnernummer', 'L-ONLY'); change('Rechtlicher Firmenname', 'Neukunde');
    fireEvent.click(screen.getByRole('button', { name: 'Geschäftspartner anlegen' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Partnernummer ist bereits vorhanden'); expect(save).not.toHaveBeenCalled();
  });
  it('preserves an existing combined customer/supplier role in the focused customer editor', () => {
    render(<DialogManagerProvider><ServerMasterDataDialog customersOnly data={{ ...data, businessPartners: [{ ...data.businessPartners![0], roles: ['CUSTOMER', 'SUPPLIER'] }] }} onClose={jest.fn()} onSave={jest.fn()} /></DialogManagerProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten K-1' }));
    expect(screen.getByLabelText('Rolle')).toHaveValue('BOTH'); expect(screen.getByLabelText('Rolle')).toBeDisabled();
  });
  const editPrice = () => { change("Stammdatenart", "item"); fireEvent.click(screen.getByRole("button", { name: "Preis ändern A-1" })); };
  const submitPrice = () => fireEvent.click(screen.getByRole("button", { name: "Artikelpreis speichern" }));
  it.each(["6,1234", "0"])("submits changed price %s with reason and captured item revision", async (price) => {
    const save = setup(); editPrice(); change("Neuer Nettopreis (EUR)", price); change("Begründung", " Neue Preisliste "); fireEvent.click(screen.getByRole("checkbox")); submitPrice();
    await waitFor(() => expect(save).toHaveBeenCalledWith({ kind: "item-price", id: "i1", input: { unitPrice: Number(price.replace(",", ".")), reason: "Neue Preisliste", expectedUpdatedAt: data.inventoryItems[0].updatedAt, confirmation: "CHANGE_INVENTORY_PRICE" } }));
  });
  it.each(["-1", "", "NaN", "1.00001", "Infinity"])("rejects invalid changed price %s", (price) => {
    const save = setup(); editPrice(); change("Neuer Nettopreis (EUR)", price); change("Begründung", "Test"); fireEvent.click(screen.getByRole("checkbox")); submitPrice();
    expect(save).not.toHaveBeenCalled(); expect(screen.getByRole("alert")).toHaveTextContent("Gültigen Nettopreis");
  });
  it("requires a different price, reason and confirmation, resetting confirmation when price changes", () => {
    const save = setup(); editPrice(); submitPrice(); expect(save).not.toHaveBeenCalled();
    change("Neuer Nettopreis (EUR)", "6"); submitPrice(); expect(save).not.toHaveBeenCalled();
    change("Begründung", "Test"); submitPrice(); expect(save).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox")); change("Neuer Nettopreis (EUR)", "7");
    expect(screen.getByRole("checkbox")).not.toBeChecked(); submitPrice(); expect(save).not.toHaveBeenCalled();
    change("Neuer Nettopreis (EUR)", "5.0000"); fireEvent.click(screen.getByRole("checkbox")); submitPrice(); expect(save).not.toHaveBeenCalled();
  });
  it("cancels price editing without changing the article creation draft", () => {
    const save = setup(); fillItem(); fireEvent.click(screen.getByRole("button", { name: "Preis ändern A-1" }));
    fireEvent.click(screen.getByRole("button", { name: "Preisänderung abbrechen" }));
    expect(screen.getByLabelText("Artikelnummer")).toHaveValue(" A-2 "); expect(save).not.toHaveBeenCalled();
  });
  it("guards duplicate price submissions and closing during a pending change", async () => {
    let finish!: () => void;
    const save = setup(jest.fn(() => new Promise<void>((resolve) => { finish = resolve; })));
    editPrice(); change("Neuer Nettopreis (EUR)", "6"); change("Begründung", "Test"); fireEvent.click(screen.getByRole("checkbox")); submitPrice();
    fireEvent.submit(screen.getByRole("button", { name: "Wird gespeichert…" }).closest("form")!);
    expect(save).toHaveBeenCalledTimes(1); expect(screen.getByRole("button", { name: "Schließen" })).toBeDisabled();
    await act(async () => { finish(); }); expect(screen.getByRole("button", { name: "Artikelpreis speichern" })).toBeDisabled();
  });
  it("keeps the proposed price but locks retries after an unconfirmed change", async () => {
    setup(jest.fn().mockRejectedValue(new Error("lost response"))); editPrice(); change("Neuer Nettopreis (EUR)", "6"); change("Begründung", "Test"); fireEvent.click(screen.getByRole("checkbox")); submitPrice();
    await screen.findByRole("alert"); expect(screen.getByRole("alert")).toHaveTextContent("Preisänderung nicht bestätigt");
    expect(screen.getByLabelText("Neuer Nettopreis (EUR)")).toHaveValue("6"); expect(screen.getByRole("button", { name: "Artikelpreis speichern" })).toBeDisabled();
  });
  it("requires a reason and explicit status confirmation", () => {
    const save = setup(); fireEvent.click(screen.getByRole("button", { name: "Status ändern L-1" }));
    fireEvent.click(screen.getByRole("button", { name: "Lieferantenstatus speichern" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Begründung"); expect(save).not.toHaveBeenCalled();
    change("Begründung", "Lieferprobleme");
    fireEvent.click(screen.getByRole("button", { name: "Lieferantenstatus speichern" }));
    expect(save).not.toHaveBeenCalled();
  });
  it.each([["L-1", "BLOCKED", "s1"], ["L-2", "ACTIVE", "s2"]])("changes status for %s with its captured revision", async (code, status, id) => {
    const save = setup(); fireEvent.click(screen.getByRole("button", { name: `Status ändern ${code}` }));
    expect(screen.getByLabelText("Neuer Lieferantenstatus")).toHaveValue(status);
    change("Begründung", " Geprüft "); fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Lieferantenstatus speichern" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ kind: "supplier-status", id, input: { status, reason: "Geprüft", expectedUpdatedAt: "2026-09-03T10:00:00.000Z", confirmation: "CHANGE_SUPPLIER_STATUS" } }));
  });
  it("does not submit an unchanged status", () => {
    const save = setup(); fireEvent.click(screen.getByRole("button", { name: "Status ändern L-1" }));
    change("Neuer Lieferantenstatus", "ACTIVE"); change("Begründung", "Test"); fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Lieferantenstatus speichern" })); expect(save).not.toHaveBeenCalled();
  });
  it("can cancel status editing without changing or losing a creation draft", () => {
    const save = setup(); fillSupplier(); fireEvent.click(screen.getByRole("button", { name: "Status ändern L-1" }));
    fireEvent.click(screen.getByRole("button", { name: "Statusänderung abbrechen" }));
    expect(screen.getByLabelText("Lieferantennummer")).toHaveValue(" L-3 "); expect(save).not.toHaveBeenCalled();
  });
  it("locks status retry after an unconfirmed update", async () => {
    const save = setup(jest.fn().mockRejectedValue(new Error("conflict")));
    fireEvent.click(screen.getByRole("button", { name: "Status ändern L-1" }));
    change("Begründung", "Prüfung"); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Lieferantenstatus speichern" }));
    await screen.findByRole("alert"); expect(screen.getByRole("alert")).toHaveTextContent("Statusänderung nicht bestätigt");
    expect(screen.getByRole("button", { name: "Lieferantenstatus speichern" })).toBeDisabled();
  });
  it("shows existing entries and requires name and code", () => {
    const save = setup(); expect(screen.getByText("L-1 · Baustoffe")).toBeInTheDocument();
    submit(); expect(screen.getByRole("alert")).toHaveTextContent("Name und eindeutige Nummer"); expect(save).not.toHaveBeenCalled();
  });
  it("filters existing entries by name or number", () => {
    setup(); change("Stammdaten suchen", "l-2");
    expect(screen.queryByText("L-1 · Baustoffe")).not.toBeInTheDocument(); expect(screen.getByText("L-2 · Gesperrt")).toBeInTheDocument();
  });
  it("submits trimmed supplier contacts without stock or status fields", async () => {
    const save = setup(); fillSupplier(); change("E-Mail (optional)", " office@example.test "); change("Zahlungsbedingungen (Notiz)", " 14 Tage "); submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith({ kind: "supplier", input: {
      code: "L-3", name: "Neuer Lieferant", contactPerson: undefined, email: "office@example.test", phone: undefined, address: undefined, paymentTerms: "14 Tage",
    } }));
  });
  it("submits a decimal item price and only offers active suppliers", async () => {
    const save = setup(); fillItem(); change("Standardlieferant (optional)", "s1");
    expect(screen.queryByRole("option", { name: "L-2 · Gesperrt" })).not.toBeInTheDocument(); submit("item");
    await waitFor(() => expect(save).toHaveBeenCalledWith({ kind: "item", input: { sku: "A-2", name: "Platten", category: "Holz", unit: "St", unitPrice: 5.1234, supplierId: "s1" } }));
  });
  it.each(["-1", "", "NaN", "Infinity", "1.00001"])("rejects invalid price %s", (price) => {
    const save = setup(); fillItem(); change("Nettopreis je Einheit (EUR)", price); submit("item");
    expect(screen.getByRole("alert")).toHaveTextContent("Nettopreis"); expect(save).not.toHaveBeenCalled();
  });
  it("allows an explicit zero price and no default supplier", async () => {
    const save = setup(); fillItem(); change("Nettopreis je Einheit (EUR)", "0"); submit("item");
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ input: expect.objectContaining({ unitPrice: 0, supplierId: undefined }) })));
  });
  it("rejects supplier and item numbers case-insensitively", () => {
    const save = setup(); fillSupplier(); change("Lieferantennummer", " l-1 "); submit();
    expect(screen.getByRole("alert")).toHaveTextContent("bereits vorhanden");
    fillItem(); change("Artikelnummer", " a-1 "); submit("item");
    expect(screen.getByRole("alert")).toHaveTextContent("bereits vorhanden"); expect(save).not.toHaveBeenCalled();
  });
  it("rejects invalid optional email", () => {
    const save = setup(); fillSupplier(); change("E-Mail (optional)", "broken"); submit();
    expect(screen.getByRole("alert")).toHaveTextContent("E-Mail-Adresse"); expect(save).not.toHaveBeenCalled();
  });
  it("prevents duplicate submissions and closing during save", async () => {
    let finish!: () => void;
    const save = setup(jest.fn(() => new Promise<void>((resolve) => { finish = resolve; })));
    fillSupplier(); submit(); fireEvent.submit(screen.getByRole("button", { name: "Wird angelegt…" }).closest("form")!);
    expect(save).toHaveBeenCalledTimes(1); expect(screen.getByRole("button", { name: "Schließen" })).toBeDisabled();
    await act(async () => { finish(); }); expect(screen.getByRole("button", { name: "Lieferant zentral anlegen" })).toBeDisabled();
  });
  it("creates a central customer with separate billing and delivery addresses", async () => {
    const save = setup(); change("Stammdatenart", "partner"); change("Partnernummer", " K-100 "); change("Rechtlicher Firmenname", " Musterbau GmbH ");
    change("USt-IdNr. (optional)", " DE123456789 "); change("Zahlungsziel in Tagen", "30"); change("Rechnungsadresse: Straße und Hausnummer", "Bauweg 1"); change("Rechnungsadresse: PLZ", "12345"); change("Rechnungsadresse: Ort", "Berlin");
    change("Bezeichnung, z. B. Baustelle oder Lager", "Baustelle Nord"); change("Lieferadresse: Straße und Hausnummer", "Montageweg 9"); change("Lieferadresse: PLZ", "14467"); change("Lieferadresse: Ort", "Potsdam");
    fireEvent.click(screen.getByRole("button", { name: "Geschäftspartner anlegen" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ kind: "partner", input: expect.objectContaining({
      number: "K-100", legalName: "Musterbau GmbH", roles: ["CUSTOMER"], vatId: "DE123456789", paymentTermsDays: 30,
      addresses: [
        expect.objectContaining({ type: "BILLING", street: "Bauweg 1", postalCode: "12345", city: "Berlin", countryCode: "DE" }),
        expect.objectContaining({ type: "DELIVERY", label: "Baustelle Nord", street: "Montageweg 9", postalCode: "14467", city: "Potsdam", countryCode: "DE" }),
      ],
    }) }));
  });
  it("preserves inputs and locks repeated creation after unconfirmed response", async () => {
    const save = setup(jest.fn().mockRejectedValue(new Error("offline"))); fillSupplier(); submit();
    await screen.findByRole("alert"); expect(screen.getByLabelText("Lieferantennummer")).toHaveValue(" L-3 ");
    expect(screen.getByRole("button", { name: "Lieferant zentral anlegen" })).toBeDisabled(); expect(screen.getByLabelText("Stammdatenart")).toBeDisabled();
  });
});
describe("master data integration", () => {
  it("lets admins read history in the read-only pilot without creation or edit controls", async () => {
    jest.mocked(procurementApi.getMasterData).mockResolvedValue(data);
    jest.mocked(procurementApi.getMasterDataHistory).mockResolvedValue({ entries: [], nextCursor: null });
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] }} runtimeMode="server-readonly" currentUserRole="Admin" onOverviewChange={jest.fn()} /></DialogManagerProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Firmen, Lieferanten und Artikel ansehen" })); await screen.findByRole("dialog");
    expect(screen.queryByRole("button", { name: "Lieferant zentral anlegen" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Status ändern L-1" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Historie L-1" })); await screen.findByText(/Keine protokollierten Ereignisse/);
    expect(procurementApi.getMasterDataHistory).toHaveBeenCalledWith("supplier", "s1", undefined);
    expect(procurementApi.createSupplier).not.toHaveBeenCalled();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(procurementApi.getDocumentInboxPage).mockImplementation(() => new Promise(() => undefined));
    jest.mocked(procurementApi.getDocumentInboxEmails).mockImplementation(() => new Promise(() => undefined));
  });
  const overview = { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] };
  const view = (role: "Admin" | "Projektleitung" | "Team" = "Admin", mode: "server-write" | "server-readonly" = "server-write") => {
    const changed = jest.fn();
    render(<DialogManagerProvider><ServerProcurementView overview={overview} runtimeMode={mode} currentUserRole={role} onOverviewChange={changed} /></DialogManagerProvider>); return changed;
  };
  const open = async () => {
    jest.mocked(procurementApi.getMasterData).mockResolvedValue(data);
    fireEvent.click(screen.getByRole("button", { name: "Firmen, Lieferanten und Artikel verwalten" })); await screen.findByRole("dialog");
  };
  it("updates an article price through the central API and refreshes", async () => {
    jest.mocked(procurementApi.changeInventoryPrice).mockResolvedValue({ ...data.inventoryItems[0], unitPrice: "6" });
    jest.mocked(procurementApi.getOverview).mockResolvedValue(overview); const changed = view(); await open();
    change("Stammdatenart", "item"); fireEvent.click(screen.getByRole("button", { name: "Preis ändern A-1" }));
    change("Neuer Nettopreis (EUR)", "6"); change("Begründung", "Neue Liste"); fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Artikelpreis speichern" }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(overview));
    expect(procurementApi.changeInventoryPrice).toHaveBeenCalledWith("i1", expect.objectContaining({ unitPrice: 6, expectedUpdatedAt: data.inventoryItems[0].updatedAt }));
    expect(procurementApi.createInventoryItem).not.toHaveBeenCalled(); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("sends a status update instead of creating a supplier and refreshes", async () => {
    jest.mocked(procurementApi.changeSupplierStatus).mockResolvedValue({ ...data.suppliers[0], status: "BLOCKED" });
    jest.mocked(procurementApi.getOverview).mockResolvedValue(overview);
    const changed = view(); await open(); fireEvent.click(screen.getByRole("button", { name: "Status ändern L-1" }));
    change("Begründung", "Lieferprobleme"); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Lieferantenstatus speichern" }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(overview));
    expect(procurementApi.changeSupplierStatus).toHaveBeenCalledWith("s1", expect.objectContaining({ status: "BLOCKED", expectedUpdatedAt: data.suppliers[0].updatedAt }));
    expect(procurementApi.createSupplier).not.toHaveBeenCalled(); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("disables approval of pending orders for blocked suppliers", () => {
    render(<DialogManagerProvider><ServerProcurementView runtimeMode="server-write" currentUserRole="Admin" onOverviewChange={jest.fn()} overview={{ ...overview, purchaseOrders: [{ id: "o1", status: "PENDING_APPROVAL", number: "BE-1", lines: [], totalAmount: "10", supplier: { id: "s1", name: "Baustoffe", status: "BLOCKED" } } as never] }} /></DialogManagerProvider>);
    expect(screen.getByRole("button", { name: "Bestellung freigeben" })).toBeDisabled(); expect(screen.getByText(/Freigabe gesperrt: Lieferant/)).toBeInTheDocument();
  });
  it.each(["supplier", "item"])("creates %s using the central API and refreshes", async (kind) => {
    jest.mocked(procurementApi.createSupplier).mockResolvedValue(data.suppliers[0]);
    jest.mocked(procurementApi.createInventoryItem).mockResolvedValue(data.inventoryItems[0]);
    jest.mocked(procurementApi.getOverview).mockResolvedValue(overview);
    const changed = view(); await open(); if (kind === "supplier") fillSupplier(); else fillItem(); submit(kind);
    await waitFor(() => expect(changed).toHaveBeenCalledWith(overview));
    expect(procurementApi.getMasterData).toHaveBeenCalledWith({ retries: 0 });
    expect(kind === "supplier" ? procurementApi.createSupplier : procurementApi.createInventoryItem).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("creates a customer through the central business-partner API and refreshes", async () => {
    jest.mocked(procurementApi.createBusinessPartner).mockResolvedValue({ id: "bp1" } as never);
    jest.mocked(procurementApi.getOverview).mockResolvedValue(overview);
    const changed = view(); await open(); change("Stammdatenart", "partner"); change("Partnernummer", "K-2"); change("Rechtlicher Firmenname", "Kunde GmbH");
    fireEvent.click(screen.getByRole("button", { name: "Geschäftspartner anlegen" }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(overview));
    expect(procurementApi.createBusinessPartner).toHaveBeenCalledWith(expect.objectContaining({ number: "K-2", legalName: "Kunde GmbH", roles: ["CUSTOMER"] }));
    expect(procurementApi.getMasterData).toHaveBeenCalledWith({ retries: 0 });
  });
  it("corrects a migrated customer through the central API with its captured revision", async () => {
    jest.mocked(procurementApi.updateBusinessPartner).mockResolvedValue(data.businessPartners[0]); jest.mocked(procurementApi.getOverview).mockResolvedValue(overview);
    const changed = view(); await open(); change("Stammdatenart", "partner"); fireEvent.click(screen.getByRole("button", { name: "Bearbeiten K-1" }));
    change("Rechtlicher Firmenname", "Altbau Holding GmbH"); fireEvent.click(screen.getByRole("button", { name: "Geschäftspartner speichern" }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(overview));
    expect(procurementApi.updateBusinessPartner).toHaveBeenCalledWith("bp1", expect.objectContaining({ legalName: "Altbau Holding GmbH", expectedVersion: 3, confirmation: "UPDATE_BUSINESS_PARTNER" }));
  });
  it("does not open a fallback when central master data cannot load", async () => {
    jest.mocked(procurementApi.getMasterData).mockRejectedValue(new Error("offline")); view();
    fireEvent.click(screen.getByRole("button", { name: "Firmen, Lieferanten und Artikel verwalten" }));
    await screen.findByText(/Einkaufsstammdaten konnten nicht geladen/); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("reports confirmed save separately from failed refresh", async () => {
    jest.mocked(procurementApi.createSupplier).mockResolvedValue(data.suppliers[0]);
    jest.mocked(procurementApi.getOverview).mockRejectedValue(new Error("offline")); view(); await open(); fillSupplier(); submit();
    await screen.findByText(/Stammdatensatz gespeichert, Übersicht nicht aktualisiert/);
    expect(screen.getByRole("button", { name: "Firmen, Lieferanten und Artikel verwalten" })).toBeDisabled();
  });
  it("requires explicit reload after unknown save outcome", async () => {
    jest.mocked(procurementApi.createSupplier).mockRejectedValue(new Error("offline"));
    jest.mocked(procurementApi.getOverview).mockResolvedValue(overview); view(); await open(); fillSupplier(); submit(); await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Schließen" }));
    expect(screen.getByRole("button", { name: "Firmen, Lieferanten und Artikel verwalten" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Serverbestand neu laden" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Firmen, Lieferanten und Artikel verwalten" })).toBeEnabled());
    expect(procurementApi.createSupplier).toHaveBeenCalledTimes(1);
  });
  it.each([["Team", "server-write"], ["Projektleitung", "server-write"], ["Admin", "server-readonly"]] as const)("hides management for %s in %s", (role, mode) => {
    view(role, mode); expect(screen.queryByRole("button", { name: "Firmen, Lieferanten und Artikel verwalten" })).not.toBeInTheDocument();
    expect(procurementApi.getMasterData).not.toHaveBeenCalled();
  });
});
