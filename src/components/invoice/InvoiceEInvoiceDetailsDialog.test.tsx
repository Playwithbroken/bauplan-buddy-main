import {act,fireEvent,render as renderUi,screen,waitFor} from '@testing-library/react';
import {DialogManagerProvider} from '@/contexts/DialogManagerContext';
import {InvoiceEInvoiceDetailsDialog} from './InvoiceEInvoiceDetailsDialog';
import {invoiceEInvoiceDetailsApi as api,type EInvoiceDetailsView} from '@/services/api/invoiceEInvoiceDetails.api';
let mockOrganization='a',mockRole='MANAGER';
jest.mock('@/contexts/AuthContext',()=>({useAuth:()=>({user:{id:'u1',organizationId:mockOrganization,role:mockRole},hasRole:(roles:string[])=>roles.includes(mockRole)})}));
jest.mock('@/services/api/invoiceEInvoiceDetails.api',()=>({invoiceEInvoiceDetailsApi:{get:jest.fn(),save:jest.fn()},eInvoiceDetailsErrorMessage:()=> 'Speicherung nicht bestätigt.'}));
jest.mock('./InvoicePresence',()=>({InvoicePresence:({children}:any)=>children,InvoicePresenceField:({children}:any)=>children}));
const blank:EInvoiceDetailsView={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',version:0,details:null,savedAt:null,editable:true,lockedReason:null,savedIban:'DE89370400440532013000'};
const saved:EInvoiceDetailsView={...blank,version:1,savedAt:'2026-10-29T10:00:00.000Z',details:{schemaVersion:1,service:{kind:'date',date:'2026-10-20'},buyerReference:'BUYER-REF',payment:{meansCode:'58',iban:blank.savedIban}}};
const electronic={sellerEndpoint:{scheme:'EM',value:'seller@example.test'},buyerEndpoint:{scheme:'EM',value:'buyer@example.test'},sellerContact:{name:'Buchhaltung',phone:'+49 561 123456',email:'contact@example.test'}} as const;
const contactSaved:EInvoiceDetailsView={...saved,version:3,details:{...saved.details!,schemaVersion:2,electronic}};
const render=(changed=jest.fn())=>renderUi(<InvoiceEInvoiceDetailsDialog invoiceId="i1" number="RE-1" onClose={jest.fn()} onSaved={changed}/>,{wrapper:DialogManagerProvider});
const fill=async()=>{fireEvent.change(await screen.findByLabelText('Leistungsdatum',{exact:true}),{target:{value:'2026-10-20'}});fireEvent.change(screen.getByLabelText('Käuferreferenz / Leitweg-ID'),{target:{value:'BUYER-REF'}});fireEvent.change(screen.getByLabelText('Zahlungsart'),{target:{value:'58'}});};
const review=()=>fireEvent.click(screen.getByRole('checkbox',{name:'Leistungsangaben, Käuferreferenz und Zahlungsart für diesen Beleg geprüft.'}));
beforeEach(()=>{jest.clearAllMocks();mockOrganization='a';mockRole='MANAGER';jest.mocked(api.get).mockResolvedValue(blank);jest.mocked(api.save).mockResolvedValue(saved);Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=> 'owned-details-attempt'});});
it('starts with explicit blank fields, preserves the frozen IBAN and saves only after renewed review',async()=>{
  const changed=jest.fn();render(changed);await screen.findByLabelText('Leistungsdatum',{exact:true});expect(screen.getByLabelText('Leistungsdatum',{exact:true})).toHaveValue('');expect(screen.getByLabelText('Käuferreferenz / Leitweg-ID')).toHaveValue('');
  expect(screen.getByText(/werden in neuen PDF-Ausgaben berücksichtigt/)).toBeVisible();
  const button=screen.getByRole('button',{name:'Grunddaten speichern',exact:true});expect(button).toBeDisabled();await fill();review();fireEvent.change(screen.getByLabelText('Käuferreferenz / Leitweg-ID'),{target:{value:'FINAL-REF'}});expect(button).toBeDisabled();review();fireEvent.click(button);
  await screen.findByText(/Grunddaten sind gespeichert/);expect(api.save).toHaveBeenCalledWith('i1',{...saved.details,buyerReference:'FINAL-REF'},0,'owned-details-attempt');expect(changed).toHaveBeenCalledTimes(1);
});

const contactsToggle=()=>screen.getByRole('checkbox',{name:'Elektronische Rechnungsadressen und Kontaktstelle ergänzen',exact:true});
const contactReview=()=>fireEvent.click(screen.getByRole('checkbox',{name:'Alle Leistungs-, Referenz-, Zahlungs- und Kontaktdaten für diesen Beleg geprüft.',exact:true}));
const fillContacts=()=>{
  fireEvent.click(contactsToggle());
  for(const [label,value] of [['Elektronische Absenderadresse · E-Mail','seller@example.test'],['Elektronische Empfängeradresse · E-Mail','buyer@example.test'],['Name oder Abteilung','Buchhaltung'],['Telefon der Kontaktstelle','+49 561 123456'],['E-Mail der Kontaktstelle','contact@example.test']])fireEvent.change(screen.getByLabelText(label,{exact:true}),{target:{value}});
};
it('requires an explicitly enabled complete contact group and renewed review after every contact edit',async()=>{
  jest.mocked(api.save).mockResolvedValue(contactSaved);render();await fill();fireEvent.click(contactsToggle());
  expect(screen.getByLabelText('Elektronische Absenderadresse · E-Mail',{exact:true})).toHaveValue('');contactReview();const save=screen.getByRole('button',{name:'Grunddaten speichern',exact:true});expect(save).toBeDisabled();
  fireEvent.click(contactsToggle());fillContacts();fireEvent.change(screen.getByLabelText('Telefon der Kontaktstelle'),{target:{value:'wrong'}});contactReview();expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Telefon der Kontaktstelle'),{target:{value:'+49 561 123456'}});contactReview();expect(save).toBeEnabled();fireEvent.change(screen.getByLabelText('Name oder Abteilung'),{target:{value:'Buchhaltung Nord'}});expect(save).toBeDisabled();contactReview();fireEvent.click(save);
  await screen.findByText(/Grunddaten sind gespeichert/);expect(api.save).toHaveBeenCalledWith('i1',{...contactSaved.details,electronic:{...electronic,sellerContact:{...electronic.sellerContact,name:'Buchhaltung Nord'}}},0,'owned-details-attempt');
});
it('loads V2 contact facts without exposing a control that drops them to V1',async()=>{
  jest.mocked(api.get).mockResolvedValue(contactSaved);jest.mocked(api.save).mockResolvedValue(contactSaved);render();await screen.findByText('Gespeicherte Version 3');
  expect(contactsToggle()).toBeChecked();expect(contactsToggle()).toBeDisabled();expect(screen.getByLabelText('Elektronische Empfängeradresse · E-Mail')).toHaveValue('buyer@example.test');
  fireEvent.change(screen.getByLabelText('E-Mail der Kontaktstelle'),{target:{value:'new-contact@example.test'}});contactReview();fireEvent.click(screen.getByRole('button',{name:'Grunddaten speichern'}));
  await waitFor(()=>expect(api.save).toHaveBeenCalledWith('i1',expect.objectContaining({schemaVersion:2,electronic:expect.objectContaining({sellerContact:expect.objectContaining({email:'new-contact@example.test'})})}),3,'owned-details-attempt'));
});
it('retains and locks V2 inputs after an unknown write and a failed read, then adopts the actual saved contacts',async()=>{
  jest.mocked(api.save).mockRejectedValueOnce(new Error('lost reply'));render();await fill();fillContacts();contactReview();fireEvent.click(screen.getByRole('button',{name:'Grunddaten speichern'}));await screen.findByRole('alert');
  expect(screen.getByLabelText('Elektronische Empfängeradresse · E-Mail')).toHaveValue('buyer@example.test');expect(screen.getByLabelText('Telefon der Kontaktstelle')).toBeDisabled();expect(contactsToggle()).toBeDisabled();
  jest.mocked(api.get).mockRejectedValueOnce(new Error('offline'));fireEvent.click(screen.getByRole('button',{name:'Gespeicherten Stand prüfen'}));await screen.findByText(/Bearbeitung bleibt gesperrt/);expect(screen.getByLabelText('E-Mail der Kontaktstelle')).toHaveValue('contact@example.test');
  jest.mocked(api.get).mockResolvedValueOnce(contactSaved);fireEvent.click(screen.getByRole('button',{name:'Gespeicherten Stand prüfen'}));await screen.findByText('Gespeicherte Version 3');expect(screen.getByLabelText('Name oder Abteilung')).toHaveValue('Buchhaltung');expect(screen.getByRole('button',{name:'Grunddaten speichern'})).toBeDisabled();expect(api.save).toHaveBeenCalledTimes(1);
});
it('requires an ordered complete service period and does not permit transfer without a frozen valid IBAN',async()=>{
  jest.mocked(api.get).mockResolvedValue({...blank,savedIban:null});render();await fill();review();expect(screen.getByRole('button',{name:'Grunddaten speichern'})).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Art der Leistungsangabe'),{target:{value:'period'}});fireEvent.change(screen.getByLabelText('Leistung von'),{target:{value:'2026-10-21'}});fireEvent.change(screen.getByLabelText('Leistung bis'),{target:{value:'2026-10-20'}});fireEvent.change(screen.getByLabelText('Zahlungsart'),{target:{value:'10'}});review();expect(screen.getByRole('button',{name:'Grunddaten speichern'})).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Leistung bis'),{target:{value:'2026-10-22'}});review();expect(screen.getByRole('button',{name:'Grunddaten speichern'})).toBeEnabled();expect(api.save).not.toHaveBeenCalled();
});
it('locks uncertain writes, retains inputs through failed recovery and reads the saved version without another write',async()=>{
  jest.mocked(api.save).mockRejectedValueOnce(new Error('lost reply'));render();await fill();review();fireEvent.click(screen.getByRole('button',{name:'Grunddaten speichern'}));await screen.findByRole('alert');expect(screen.getByLabelText('Käuferreferenz / Leitweg-ID')).toHaveValue('BUYER-REF');expect(screen.getByLabelText('Käuferreferenz / Leitweg-ID')).toBeDisabled();
  jest.mocked(api.get).mockRejectedValueOnce(new Error('offline'));fireEvent.click(screen.getByRole('button',{name:'Gespeicherten Stand prüfen'}));await screen.findByText(/Bearbeitung bleibt gesperrt/);expect(screen.getByLabelText('Käuferreferenz / Leitweg-ID')).toBeDisabled();
  jest.mocked(api.get).mockResolvedValueOnce(saved);fireEvent.click(screen.getByRole('button',{name:'Gespeicherten Stand prüfen'}));await screen.findByText('Gespeicherte Version 1');expect(api.save).toHaveBeenCalledTimes(1);expect(screen.getByRole('button',{name:'Grunddaten speichern'})).toBeDisabled();
});
it.each(['not_draft','dispatch_exists','unsupported_currency'] as const)('shows %s facts without edit controls or a save operation',async reason=>{
  jest.mocked(api.get).mockResolvedValue({...saved,editable:false,lockedReason:reason});render();await screen.findByText('Gespeicherte Version 1');expect(screen.getByLabelText('Käuferreferenz / Leitweg-ID')).toBeDisabled();expect(screen.queryByRole('button',{name:'Grunddaten speichern'})).not.toBeInTheDocument();expect(api.save).not.toHaveBeenCalled();
});
it('protects entered data on accidental close and ignores an old company read',async()=>{
  const confirm=jest.spyOn(window,'confirm').mockReturnValue(false);const view=render();await fill();fireEvent.click(screen.getByRole('button',{name:'Zur Vorprüfung',exact:true}));expect(confirm).toHaveBeenCalled();expect(screen.getByLabelText('Käuferreferenz / Leitweg-ID')).toHaveValue('BUYER-REF');confirm.mockRestore();view.unmount();
  let complete!:(value:EInvoiceDetailsView)=>void;jest.mocked(api.get).mockImplementationOnce(()=>new Promise(resolve=>{complete=resolve;}));const next=render();mockOrganization='b';jest.mocked(api.get).mockResolvedValueOnce(blank);next.rerender(<InvoiceEInvoiceDetailsDialog invoiceId="i1" number="RE-1" onClose={jest.fn()} onSaved={jest.fn()}/>);await act(async()=>{complete({...saved,details:{...saved.details!,buyerReference:'OLD-FIRM'}});});await waitFor(()=>expect(screen.getByLabelText('Käuferreferenz / Leitweg-ID')).toHaveValue(''));
});
