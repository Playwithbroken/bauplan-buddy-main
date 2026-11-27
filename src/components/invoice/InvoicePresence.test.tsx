import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {InvoicePresence,InvoicePresenceField} from './InvoicePresence';
import {invoicePresenceApi as api,type InvoicePresenceData} from '@/services/api/invoicePresence.api';
let mockCompany='company-a',mockRole='MANAGER',mockToken='real-session-test',hidden=false,serial=0;
jest.mock('@/contexts/AuthContext',()=>({useAuth:()=>({user:{id:'self',organizationId:mockCompany,role:mockRole},accessToken:mockToken,hasRole:(roles:string[])=>roles.includes(mockRole)})}));
jest.mock('@/services/api/invoicePresence.api',()=>({INVOICE_PRESENCE_FIELD_LABELS:{service:'Leistung',buyer_reference:'Käuferreferenz',payment:'Zahlung',electronic_addresses:'Elektronische Adressen',seller_contact:'Kontaktstelle'},invoicePresenceApi:{captureIdentity:()=>()=>true,join:jest.fn(),heartbeat:jest.fn(),leave:jest.fn()},presenceNeedsNewSession:()=>false}));
const result=(id:string,sessionId:string):InvoicePresenceData=>({schemaVersion:1,invoiceId:id,invoiceNumber:'RE-1',advisoryOnly:true,serverTime:'2026-11-04T10:00:00.000Z',pollMs:5000,ttlMs:30000,lease:{sessionId,sequence:0,mode:'viewing',expiresAt:'2026-11-04T10:00:30.000Z'},peers:[{userId:'mara',name:'Mara Beispiel',mode:'editing',expiresAt:'2026-11-04T10:00:30.000Z'}],truncated:false});
beforeEach(()=>{jest.useFakeTimers();jest.clearAllMocks();mockCompany='company-a';mockRole='MANAGER';mockToken='real-session-test';hidden=false;serial=0;Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=>`00000000-0000-4000-8000-${String(++serial).padStart(12,'0')}`});jest.mocked(api.join).mockReset().mockImplementation(async(id,session)=>result(id,session));jest.mocked(api.heartbeat).mockReset().mockImplementation(async(id,session,sequence,mode)=>({...result(id,session),lease:{...result(id,session).lease,sequence,mode}}));jest.mocked(api.leave).mockResolvedValue();});
afterEach(()=>{jest.clearAllTimers();jest.useRealTimers();Reflect.deleteProperty(document,'hidden');});
it('shows real response names and modes, with names as well as a colored marker',async()=>{
  render(<InvoicePresence invoiceId="invoice" number="RE-1"/>);expect(screen.getByText(/Anwesenheit derzeit nicht bestätigt/)).toBeVisible();expect(screen.queryByText(/kein weiterer Mitarbeiter/)).not.toBeInTheDocument();await screen.findByText('Mara Beispiel');expect(screen.getByText(/bearbeitet Grunddaten/)).toBeVisible();expect(screen.getByText('Mara Beispiel').parentElement).toHaveClass('border-l-4');expect(api.join).toHaveBeenCalledWith('invoice',expect.any(String),'viewing',expect.any(AbortSignal),null);
});
it('only says no further employee after a confirmed empty response',async()=>{
  jest.mocked(api.join).mockImplementationOnce(async(id,session)=>({...result(id,session),peers:[]}));render(<InvoicePresence invoiceId="invoice" number="RE-1"/>);await screen.findByText(/kein weiterer Mitarbeiter/);expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();
});
it('does not infer absence from an offline request and recovers on the next renewal',async()=>{
  jest.mocked(api.join).mockRejectedValueOnce(new Error('offline'));render(<InvoicePresence invoiceId="invoice" number="RE-1"/>);await act(async()=>{});expect(screen.getByText(/Anwesenheit derzeit nicht bestätigt/)).toBeVisible();expect(screen.queryByText(/kein weiterer Mitarbeiter/)).not.toBeInTheDocument();await act(async()=>{jest.advanceTimersByTime(5000);});await screen.findByText('Mara Beispiel');
});
it('expires a previously confirmed display even while the next request is still pending',async()=>{
  jest.mocked(api.heartbeat).mockImplementation(()=>new Promise(()=>undefined));render(<InvoicePresence invoiceId="invoice" number="RE-1"/>);await screen.findByText('Mara Beispiel');await act(async()=>{jest.advanceTimersByTime(11000);});expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();expect(screen.getByText(/Anwesenheit derzeit nicht bestätigt/)).toBeVisible();
});
it('renews the mode with a monotonic sequence without changing sibling inputs',async()=>{
  const view=render(<><input aria-label="Eigene Notiz" defaultValue="Nicht verlieren"/><InvoicePresence invoiceId="invoice" number="RE-1"/></>);await screen.findByText('Mara Beispiel');view.rerender(<><input aria-label="Eigene Notiz" defaultValue="Nicht verlieren"/><InvoicePresence invoiceId="invoice" number="RE-1" mode="editing"/></>);await waitFor(()=>expect(api.heartbeat).toHaveBeenCalledWith('invoice',expect.any(String),1,'editing',expect.any(AbortSignal),null));expect(screen.getByLabelText('Eigene Notiz')).toHaveValue('Nicht verlieren');
});
it('drops previous-company peers immediately and ignores their late response',async()=>{
  let done!:(data:InvoicePresenceData)=>void;jest.mocked(api.heartbeat).mockImplementationOnce(()=>new Promise(resolve=>{done=resolve;}));const view=render(<InvoicePresence invoiceId="invoice" number="RE-1"/>);await screen.findByText('Mara Beispiel');await act(async()=>{jest.advanceTimersByTime(5000);});const session=jest.mocked(api.join).mock.calls[0][1];jest.mocked(api.join).mockImplementation(()=>new Promise(()=>undefined));mockCompany='company-b';view.rerender(<InvoicePresence invoiceId="invoice" number="RE-1"/>);expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();await act(async()=>done(result('invoice',session)));expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();
});
it('leaves when hidden and joins with a new nonce on return, with cleanup on close',async()=>{
  const view=render(<InvoicePresence invoiceId="invoice" number="RE-1"/>);await screen.findByText('Mara Beispiel');const first=jest.mocked(api.join).mock.calls[0][1];hidden=true;act(()=>document.dispatchEvent(new Event('visibilitychange')));expect(api.leave).toHaveBeenCalledWith('invoice',first,expect.any(Function));expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();hidden=false;await act(async()=>document.dispatchEvent(new Event('visibilitychange')));expect(jest.mocked(api.join).mock.calls[1][1]).not.toBe(first);view.unmount();expect(api.leave).toHaveBeenCalledTimes(2);
});
it('does not connect an offline local account or a role without invoice access',()=>{
  mockToken='';const view=render(<InvoicePresence invoiceId="invoice" number="RE-1"/>);expect(screen.getByText(/bei verbundener Firmenanmeldung/)).toBeVisible();expect(api.join).not.toHaveBeenCalled();mockRole='USER';view.rerender(<InvoicePresence invoiceId="invoice" number="RE-1"/>);expect(screen.queryByRole('region')).not.toBeInTheDocument();
});
it('does not claim an empty roster when undisplayed employees are known to exist',async()=>{
  jest.mocked(api.join).mockImplementationOnce(async(id,session)=>({...result(id,session),peers:[],truncated:true}));render(<InvoicePresence invoiceId="invoice" number="RE-1"/>);await screen.findByText(/Anzeige weiterer Mitarbeiter/);expect(screen.queryByText(/kein weiterer Mitarbeiter/)).not.toBeInTheDocument();
});

const fields=(mode:'viewing'|'editing'='editing')=><InvoicePresence invoiceId="invoice" number="RE-1" mode={mode}><InvoicePresenceField field="buyer_reference"><input aria-label="Referenz" defaultValue="Eigener Entwurf"/><input aria-label="Zweite Referenz"/></InvoicePresenceField><InvoicePresenceField field="payment"><select aria-label="Zahlung"><option>Überweisung</option></select></InvoicePresenceField><button>Prüfen</button></InvoicePresence>;
const marked=(id:string,session:string,field:'payment'|'buyer_reference'='buyer_reference',expiresAt='2026-11-04T10:00:30.000Z'):InvoicePresenceData=>({...result(id,session),peers:[{...result(id,session).peers[0],activeFields:[{field,expiresAt}]}]});
it('publishes only the fixed focus key, keeps it within a group and clears on leaving',async()=>{
  render(fields());await screen.findByText('Mara Beispiel');const reference=screen.getByLabelText('Referenz'),second=screen.getByLabelText('Zweite Referenz');
  await act(async()=>reference.focus());expect(api.heartbeat).toHaveBeenLastCalledWith('invoice',expect.any(String),1,'editing',expect.any(AbortSignal),'buyer_reference');
  fireEvent.change(reference,{target:{value:'PRIVATE INVOICE TEXT'}});expect(api.heartbeat).toHaveBeenCalledTimes(1);
  await act(async()=>second.focus());expect(api.heartbeat).toHaveBeenCalledTimes(1);
  await act(async()=>screen.getByRole('button',{name:'Prüfen'}).focus());expect(api.heartbeat).toHaveBeenLastCalledWith('invoice',expect.any(String),2,'editing',expect.any(AbortSignal),null);
  expect(JSON.stringify(jest.mocked(api.heartbeat).mock.calls)).not.toContain('PRIVATE');
});
it('moves a named marker without replacing the input, its value, focus or selection',async()=>{
  jest.mocked(api.join).mockImplementationOnce(async(id,session)=>marked(id,session));jest.mocked(api.heartbeat).mockImplementation(async(id,session,sequence,mode)=>({...marked(id,session,'payment'),lease:{...result(id,session).lease,sequence,mode}}));
  render(fields());await screen.findByRole('group',{name:'Käuferreferenz · Mara Beispiel arbeitet hier'});const reference=screen.getByLabelText('Referenz') as HTMLInputElement;
  await act(async()=>{reference.focus();reference.setSelectionRange(2,5);});
  expect(screen.getByRole('group',{name:'Zahlung · Mara Beispiel arbeitet hier'})).toHaveAttribute('data-presence-active','true');expect(screen.getByRole('group',{name:'Käuferreferenz',exact:true})).not.toHaveAttribute('data-presence-active');
  expect(screen.getByLabelText('Referenz')).toBe(reference);expect(reference).toHaveValue('Eigener Entwurf');expect(reference).toHaveFocus();expect([reference.selectionStart,reference.selectionEnd]).toEqual([2,5]);
});
it('expires an individual area while the employee remains confirmed',async()=>{
  jest.mocked(api.join).mockImplementationOnce(async(id,session)=>marked(id,session,'buyer_reference','2026-11-04T10:00:03.000Z'));render(fields());await screen.findByRole('group',{name:'Käuferreferenz · Mara Beispiel arbeitet hier'});
  await act(async()=>jest.advanceTimersByTime(4000));expect(screen.getByRole('group',{name:'Käuferreferenz',exact:true})).not.toHaveAttribute('data-presence-active');expect(screen.getByText('Mara Beispiel')).toBeVisible();
});
it('drops markers on connection loss and identity change without losing the form',async()=>{
  jest.mocked(api.join).mockImplementation(async(id,session)=>marked(id,session));jest.mocked(api.heartbeat).mockRejectedValue(new Error('offline'));const view=render(fields());await screen.findByRole('group',{name:'Käuferreferenz · Mara Beispiel arbeitet hier'});
  await act(async()=>jest.advanceTimersByTime(5000));expect(screen.getByRole('group',{name:'Käuferreferenz',exact:true})).not.toHaveAttribute('data-presence-active');expect(screen.getByLabelText('Referenz')).toHaveValue('Eigener Entwurf');
  jest.mocked(api.join).mockImplementation(()=>new Promise(()=>undefined));mockCompany='company-b';view.rerender(fields());expect(screen.getByRole('group',{name:'Käuferreferenz',exact:true})).not.toHaveAttribute('data-presence-active');expect(api.join).toHaveBeenLastCalledWith('invoice',expect.any(String),'editing',expect.any(AbortSignal),null);
});
it('serializes rapid focus changes during an in-flight update and clears focus when viewing',async()=>{
  let done!:(value:InvoicePresenceData)=>void;jest.mocked(api.heartbeat).mockImplementationOnce(()=>new Promise(resolve=>{done=resolve;}));const view=render(fields());await screen.findByText('Mara Beispiel');await act(async()=>screen.getByLabelText('Referenz').focus());await act(async()=>screen.getByRole('combobox',{name:'Zahlung',exact:true}).focus());
  expect(api.heartbeat).toHaveBeenCalledTimes(1);const session=jest.mocked(api.join).mock.calls[0][1];await act(async()=>done(result('invoice',session)));expect(api.heartbeat).toHaveBeenLastCalledWith('invoice',session,2,'editing',expect.any(AbortSignal),'payment');
  view.rerender(fields('viewing'));await waitFor(()=>expect(api.heartbeat).toHaveBeenLastCalledWith('invoice',session,3,'viewing',expect.any(AbortSignal),null));
});
it('can show two active areas for one employee without requiring metadata from old clients',async()=>{
  jest.mocked(api.join).mockImplementationOnce(async(id,session)=>{const value=marked(id,session);value.peers[0].activeFields!.push({field:'payment',expiresAt:'2026-11-04T10:00:20.000Z'});return value;});render(fields('viewing'));expect(await screen.findAllByRole('group',{name:/Mara Beispiel arbeitet hier/})).toHaveLength(2);
});
