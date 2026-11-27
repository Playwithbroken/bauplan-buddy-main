import {act,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {QuoteOverviewPresence,QuotePresence,QuotePresenceField,QuotePositionPresence} from './QuotePresence';
import {quotePresenceApi as api,type QuotePresenceData} from '@/services/api/quotePresence.api';
let mockCompany='company-a',mockRole='MANAGER',mockToken='real-session-test',hidden=false,serial=0;
jest.mock('@/contexts/AuthContext',()=>({useAuth:()=>({user:{id:'self',organizationId:mockCompany,role:mockRole},accessToken:mockToken,hasRole:(roles:string[])=>roles.includes(mockRole)})}));
jest.mock('@/services/apiClient', () => ({ apiClient: {}, ApiError: Error }));
jest.mock('@/services/api/quotePresence.api', () => ({ ...jest.requireActual('@/services/api/quotePresence.api'), quotePresenceApi: { captureIdentity: () => () => true, join: jest.fn(), heartbeat: jest.fn(), leave: jest.fn(), overview: jest.fn() }, presenceNeedsNewSession: () => false }));
const result=(id:string,sessionId:string):QuotePresenceData=>({schemaVersion:1,quoteId:id,quoteNumber:'RE-1',advisoryOnly:true,serverTime:'2026-11-04T10:00:00.000Z',pollMs:5000,ttlMs:30000,lease:{sessionId,sequence:0,mode:'viewing',expiresAt:'2026-11-04T10:00:30.000Z'},peers:[{userId:'mara',name:'Mara Beispiel',mode:'editing',expiresAt:'2026-11-04T10:00:30.000Z'}],truncated:false});
beforeEach(()=>{jest.useFakeTimers();jest.clearAllMocks();mockCompany='company-a';mockRole='MANAGER';mockToken='real-session-test';hidden=false;serial=0;Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});Object.defineProperty(crypto,'randomUUID',{configurable:true,value:()=>`00000000-0000-4000-8000-${String(++serial).padStart(12,'0')}`});jest.mocked(api.join).mockReset().mockImplementation(async(id,session)=>result(id,session));jest.mocked(api.heartbeat).mockReset().mockImplementation(async(id,session,sequence,mode)=>({...result(id,session),lease:{...result(id,session).lease,sequence,mode}}));jest.mocked(api.leave).mockResolvedValue();});
afterEach(()=>{jest.clearAllTimers();jest.useRealTimers();Reflect.deleteProperty(document,'hidden');});
it('removes an unconfirmed overview hint during a pending poll and discards a reply from the previous company', async () => {
  const roster = { serverTime: '2026-11-04T10:00:00.000Z', documents: [{
    id: 'quote', editors: [{ userId: 'peer', name: 'Mara Beispiel', expiresAt: '2026-11-04T10:00:30.000Z' }],
  }] };
  let finish!: (value: typeof roster) => void;
  jest.mocked(api.overview).mockReset().mockResolvedValueOnce(roster)
    .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValue({ ...roster, documents: [] });
  const overview = () => <QuoteOverviewPresence quoteIds={['quote']} active>{editors => editors.get('quote')?.join(', ')}</QuoteOverviewPresence>;
  const view = render(overview());
  await act(async () => {});
  expect(screen.getByText('Mara Beispiel')).toBeVisible();
  expect(api.join).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(10001));
  expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();
  const previousRequest = jest.mocked(api.overview).mock.calls[1][1];
  mockCompany = 'company-b';
  view.rerender(overview());
  expect(previousRequest?.aborted).toBe(true);
  await act(async () => finish(roster));
  expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();
});
it('shows real response names and modes, with names as well as a colored marker',async()=>{
  render(<QuotePresence quoteId="quote" number="RE-1"/>);expect(screen.getByText(/Anwesenheit derzeit nicht bestätigt/)).toBeVisible();expect(screen.queryByText(/kein weiterer Mitarbeiter/)).not.toBeInTheDocument();await screen.findByText('Mara Beispiel');expect(screen.getByText(/bearbeitet den Entwurf/)).toBeVisible();expect(screen.getByText('Mara Beispiel').parentElement).toHaveClass('border-l-4');expect(api.join).toHaveBeenCalledWith('quote',expect.any(String),'viewing',expect.any(AbortSignal),null);
});
it('only says no further employee after a confirmed empty response',async()=>{
  jest.mocked(api.join).mockImplementationOnce(async(id,session)=>({...result(id,session),peers:[]}));render(<QuotePresence quoteId="quote" number="RE-1"/>);await screen.findByText(/kein weiterer Mitarbeiter/);expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();
});
it('does not infer absence from an offline request and recovers on the next renewal',async()=>{
  jest.mocked(api.join).mockRejectedValueOnce(new Error('offline'));render(<QuotePresence quoteId="quote" number="RE-1"/>);await act(async()=>{});expect(screen.getByText(/Anwesenheit derzeit nicht bestätigt/)).toBeVisible();expect(screen.queryByText(/kein weiterer Mitarbeiter/)).not.toBeInTheDocument();await act(async()=>{jest.advanceTimersByTime(5000);});await screen.findByText('Mara Beispiel');
});
it('expires a previously confirmed display even while the next request is still pending',async()=>{
  jest.mocked(api.heartbeat).mockImplementation(()=>new Promise(()=>undefined));render(<QuotePresence quoteId="quote" number="RE-1"/>);await screen.findByText('Mara Beispiel');await act(async()=>{jest.advanceTimersByTime(11000);});expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();expect(screen.getByText(/Anwesenheit derzeit nicht bestätigt/)).toBeVisible();
});
it('renews the mode with a monotonic sequence without changing sibling inputs',async()=>{
  const view=render(<><input aria-label="Eigene Notiz" defaultValue="Nicht verlieren"/><QuotePresence quoteId="quote" number="RE-1"/></>);await screen.findByText('Mara Beispiel');view.rerender(<><input aria-label="Eigene Notiz" defaultValue="Nicht verlieren"/><QuotePresence quoteId="quote" number="RE-1" mode="editing"/></>);await waitFor(()=>expect(api.heartbeat).toHaveBeenCalledWith('quote',expect.any(String),1,'editing',expect.any(AbortSignal),null));expect(screen.getByLabelText('Eigene Notiz')).toHaveValue('Nicht verlieren');
});
it('drops previous-company peers immediately and ignores their late response',async()=>{
  let done!:(data:QuotePresenceData)=>void;jest.mocked(api.heartbeat).mockImplementationOnce(()=>new Promise(resolve=>{done=resolve;}));const view=render(<QuotePresence quoteId="quote" number="RE-1"/>);await screen.findByText('Mara Beispiel');await act(async()=>{jest.advanceTimersByTime(5000);});const session=jest.mocked(api.join).mock.calls[0][1];jest.mocked(api.join).mockImplementation(()=>new Promise(()=>undefined));mockCompany='company-b';view.rerender(<QuotePresence quoteId="quote" number="RE-1"/>);expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();await act(async()=>done(result('quote',session)));expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();
});
it('leaves when hidden and joins with a new nonce on return, with cleanup on close',async()=>{
  const view=render(<QuotePresence quoteId="quote" number="RE-1"/>);await screen.findByText('Mara Beispiel');const first=jest.mocked(api.join).mock.calls[0][1];hidden=true;act(()=>document.dispatchEvent(new Event('visibilitychange')));expect(api.leave).toHaveBeenCalledWith('quote',first,expect.any(Function));expect(screen.queryByText('Mara Beispiel')).not.toBeInTheDocument();hidden=false;await act(async()=>document.dispatchEvent(new Event('visibilitychange')));expect(jest.mocked(api.join).mock.calls[1][1]).not.toBe(first);view.unmount();expect(api.leave).toHaveBeenCalledTimes(2);
});
it('does not connect an offline local account or a role without quote access',()=>{
  mockToken='';const view=render(<QuotePresence quoteId="quote" number="RE-1"/>);expect(screen.getByText(/bei verbundener Firmenanmeldung/)).toBeVisible();expect(api.join).not.toHaveBeenCalled();mockRole='GUEST';view.rerender(<QuotePresence quoteId="quote" number="RE-1"/>);expect(screen.queryByRole('region')).not.toBeInTheDocument();
});
it('does not claim an empty roster when undisplayed employees are known to exist',async()=>{
  jest.mocked(api.join).mockImplementationOnce(async(id,session)=>({...result(id,session),peers:[],truncated:true}));render(<QuotePresence quoteId="quote" number="RE-1"/>);await screen.findByText(/Anzeige weiterer Mitarbeiter/);expect(screen.queryByText(/kein weiterer Mitarbeiter/)).not.toBeInTheDocument();
});

const fields=(mode:'viewing'|'editing'='editing')=><QuotePresence quoteId="quote" number="RE-1" mode={mode}><QuotePresenceField field="reference"><input aria-label="Referenz" defaultValue="Eigener Entwurf"/><input aria-label="Zweite Referenz"/></QuotePresenceField><QuotePresenceField field="positions"><select aria-label="Positionen"><option>Überweisung</option></select></QuotePresenceField><button>Prüfen</button></QuotePresence>;
const marked=(id:string,session:string,field:'positions'|'reference'='reference',expiresAt='2026-11-04T10:00:30.000Z'):QuotePresenceData=>({...result(id,session),peers:[{...result(id,session).peers[0],activeFields:[{field,expiresAt}]}]});
it('publishes only the fixed focus key, keeps it within a group and clears on leaving',async()=>{
  render(fields());await screen.findByText('Mara Beispiel');const reference=screen.getByLabelText('Referenz'),second=screen.getByLabelText('Zweite Referenz');
  await act(async()=>reference.focus());expect(api.heartbeat).toHaveBeenLastCalledWith('quote',expect.any(String),1,'editing',expect.any(AbortSignal),'reference');
  fireEvent.change(reference,{target:{value:'PRIVATE QUOTE TEXT'}});expect(api.heartbeat).toHaveBeenCalledTimes(1);
  await act(async()=>second.focus());expect(api.heartbeat).toHaveBeenCalledTimes(1);
  await act(async()=>screen.getByRole('button',{name:'Prüfen'}).focus());expect(api.heartbeat).toHaveBeenLastCalledWith('quote',expect.any(String),2,'editing',expect.any(AbortSignal),null);
  expect(JSON.stringify(jest.mocked(api.heartbeat).mock.calls)).not.toContain('PRIVATE');
});
it('moves a named marker without replacing the input, its value, focus or selection',async()=>{
  jest.mocked(api.join).mockImplementationOnce(async(id,session)=>marked(id,session));jest.mocked(api.heartbeat).mockImplementation(async(id,session,sequence,mode)=>({...marked(id,session,'positions'),lease:{...result(id,session).lease,sequence,mode}}));
  render(fields());await screen.findByRole('group',{name:'Angebotsbezug · Mara Beispiel arbeitet hier'});const reference=screen.getByLabelText('Referenz') as HTMLInputElement;
  await act(async()=>{reference.focus();reference.setSelectionRange(2,5);});
  expect(screen.getByRole('group',{name:'Positionen · Mara Beispiel arbeitet hier'})).toHaveAttribute('data-presence-active','true');expect(screen.getByRole('group',{name:'Angebotsbezug',exact:true})).not.toHaveAttribute('data-presence-active');
  expect(screen.getByLabelText('Referenz')).toBe(reference);expect(reference).toHaveValue('Eigener Entwurf');expect(reference).toHaveFocus();expect([reference.selectionStart,reference.selectionEnd]).toEqual([2,5]);
});
it('expires an individual area while the employee remains confirmed',async()=>{
  jest.mocked(api.join).mockImplementationOnce(async(id,session)=>marked(id,session,'reference','2026-11-04T10:00:03.000Z'));render(fields());await screen.findByRole('group',{name:'Angebotsbezug · Mara Beispiel arbeitet hier'});
  await act(async()=>jest.advanceTimersByTime(4000));expect(screen.getByRole('group',{name:'Angebotsbezug',exact:true})).not.toHaveAttribute('data-presence-active');expect(screen.getByText('Mara Beispiel')).toBeVisible();
});
it('drops markers on connection loss and identity change without losing the form',async()=>{
  jest.mocked(api.join).mockImplementation(async(id,session)=>marked(id,session));jest.mocked(api.heartbeat).mockRejectedValue(new Error('offline'));const view=render(fields());await screen.findByRole('group',{name:'Angebotsbezug · Mara Beispiel arbeitet hier'});
  await act(async()=>jest.advanceTimersByTime(5000));expect(screen.getByRole('group',{name:'Angebotsbezug',exact:true})).not.toHaveAttribute('data-presence-active');expect(screen.getByLabelText('Referenz')).toHaveValue('Eigener Entwurf');
  jest.mocked(api.join).mockImplementation(()=>new Promise(()=>undefined));mockCompany='company-b';view.rerender(fields());expect(screen.getByRole('group',{name:'Angebotsbezug',exact:true})).not.toHaveAttribute('data-presence-active');expect(api.join).toHaveBeenLastCalledWith('quote',expect.any(String),'editing',expect.any(AbortSignal),null);
});
it('serializes rapid focus changes during an in-flight update and clears focus when viewing',async()=>{
  let done!:(value:QuotePresenceData)=>void;jest.mocked(api.heartbeat).mockImplementationOnce(()=>new Promise(resolve=>{done=resolve;}));const view=render(fields());await screen.findByText('Mara Beispiel');await act(async()=>screen.getByLabelText('Referenz').focus());await act(async()=>screen.getByRole('combobox',{name:'Positionen',exact:true}).focus());
  expect(api.heartbeat).toHaveBeenCalledTimes(1);const session=jest.mocked(api.join).mock.calls[0][1];await act(async()=>done(result('quote',session)));expect(api.heartbeat).toHaveBeenLastCalledWith('quote',session,2,'editing',expect.any(AbortSignal),'positions');
  view.rerender(fields('viewing'));await waitFor(()=>expect(api.heartbeat).toHaveBeenLastCalledWith('quote',session,3,'viewing',expect.any(AbortSignal),null));
});
it('can show two active areas for one employee without requiring metadata from old clients',async()=>{
  jest.mocked(api.join).mockImplementationOnce(async(id,session)=>{const value=marked(id,session);value.peers[0].activeFields!.push({field:'positions',expiresAt:'2026-11-04T10:00:20.000Z'});return value;});render(fields('viewing'));expect(await screen.findAllByRole('group',{name:/Mara Beispiel arbeitet hier/})).toHaveLength(2);
});

it('permits an active USER quote editor while invoice-only roles stay independent',async()=>{
 mockRole='USER';render(fields());await screen.findByText('Mara Beispiel');await act(async()=>screen.getByLabelText('Referenz').focus());expect(api.heartbeat).toHaveBeenLastCalledWith('quote',expect.any(String),1,'editing',expect.any(AbortSignal),'reference');
});
it('names all editors of one area without depending only on color',async()=>{
 jest.mocked(api.join).mockImplementationOnce(async(id,session)=>{const value=marked(id,session);value.peers.push({...value.peers[0],userId:'lina',name:'Lina Beispiel'});return value;});render(fields());expect(await screen.findByRole('group',{name:'Angebotsbezug · Mara Beispiel, Lina Beispiel arbeiten hier'})).toHaveAttribute('data-presence-active','true');
});

it('reports a nested saved input by its identity and a new row by the shared area', async () => {
  render(<QuotePresence quoteId="quote" number="RE-1" mode="editing">
    <QuotePresenceField field="positions">
      <QuotePositionPresence id="item-a" number={1}>
        <QuotePositionPresence id="item-a" number={1} field="title"><input aria-label="Saved title" /></QuotePositionPresence>
        <QuotePositionPresence id="item-a" number={1} field="quantity"><input aria-label="Saved quantity" /></QuotePositionPresence>
      </QuotePositionPresence>
      <QuotePositionPresence number={2}><input aria-label="Unsaved title" /></QuotePositionPresence>
    </QuotePresenceField>
    <button>Outside the rows</button>
  </QuotePresence>);
  await screen.findByText('Mara Beispiel');
  await act(async () => screen.getByLabelText('Saved title').focus());
  expect(api.heartbeat).toHaveBeenLastCalledWith('quote', expect.any(String), 1, 'editing', expect.any(AbortSignal), 'position-field:title:item-a');
  await act(async () => screen.getByLabelText('Saved quantity').focus());
  expect(api.heartbeat).toHaveBeenLastCalledWith('quote', expect.any(String), 2, 'editing', expect.any(AbortSignal), 'position-field:quantity:item-a');
  await act(async () => screen.getByLabelText('Unsaved title').focus());
  expect(api.heartbeat).toHaveBeenLastCalledWith('quote', expect.any(String), 3, 'editing', expect.any(AbortSignal), 'positions');
  await act(async () => screen.getByRole('button', { name: 'Outside the rows' }).focus());
  expect(api.heartbeat).toHaveBeenLastCalledWith('quote', expect.any(String), 4, 'editing', expect.any(AbortSignal), null);
});
