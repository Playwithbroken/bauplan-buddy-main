import {quotePresenceApi as api,presenceNeedsNewSession} from './quotePresence.api';
import {apiClient,ApiError} from '@/services/apiClient';
let mockCurrent=true;
jest.mock('@/services/apiClient',()=>({ApiError:class extends Error{constructor(message:string,public statusCode:number,public code:string){super(message);}},apiClient:{post:jest.fn(),patch:jest.fn(),delete:jest.fn(),captureIdentity:()=>()=>mockCurrent}}));
const session='00000000-0000-4000-8000-000000000001',now='2026-11-04T10:00:00.000Z';
const data={schemaVersion:1,quoteId:'quote',quoteNumber:'RE-1',advisoryOnly:true,serverTime:now,pollMs:5000,ttlMs:30000,lease:{sessionId:session,sequence:0,mode:'viewing',expiresAt:'2026-11-04T10:00:30.000Z'},peers:[{userId:'peer',name:'Mara Beispiel',mode:'editing',expiresAt:'2026-11-04T10:00:20.000Z'}],truncated:false};
beforeEach(()=>{jest.clearAllMocks();mockCurrent=true;});
it('accepts only distinct, fresh editors for quotes in the overview batch and rejects a previous account', async () => {
  const { userId, name, expiresAt } = data.peers[0];
  const editor = { userId, name, expiresAt };
  const entry = { quoteId: 'quote', editors: [editor] };
  const snapshot = { schemaVersion: 1, serverTime: now, quotes: [entry] };
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: snapshot });
  expect(await api.overview(['quote', 'another'])).toEqual({ serverTime: now, documents: [{ id: 'quote', editors: [editor] }] });
  expect(apiClient.post).toHaveBeenCalledWith('/quotes/presence-overview',
    { quoteIds: ['quote', 'another'] }, expect.objectContaining({ retries: 0 }));
  for (const quotes of [[entry, entry], [{ ...entry, quoteId: 'foreign' }],
    [{ ...entry, editors: [editor, editor] }], [{ ...entry, editors: [{ ...editor, expiresAt: now }] }]]) {
    jest.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...snapshot, quotes } });
    await expect(api.overview(['quote', 'another'])).rejects.toThrow('nicht bestätigt');
  }
  jest.mocked(apiClient.post).mockImplementationOnce(async () => { mockCurrent = false; return { data: snapshot }; });
  await expect(api.overview(['quote'])).rejects.toThrow('nicht bestätigt');
});
it('joins and renews only scoped metadata without retries, names or quote contents',async()=>{
  jest.mocked(apiClient.post).mockResolvedValue({data});expect(await api.join('quote',session,'viewing')).toEqual(data);
  expect(apiClient.post).toHaveBeenCalledWith('/quotes/quote/presence',{sessionId:session,mode:'viewing'},expect.objectContaining({retries:0,timeout:8000}));
  jest.mocked(apiClient.patch).mockResolvedValue({data:{...data,lease:{...data.lease,sequence:1,mode:'editing'}}});await api.heartbeat('quote',session,1,'editing');
  expect(apiClient.patch).toHaveBeenCalledWith(`/quotes/quote/presence/${session}`,{sequence:1,mode:'editing'},expect.objectContaining({retries:0}));
});
it('sends an allowlisted active area and clears it by omission without sending entered values',async()=>{
  const detailed={...data,lease:{...data.lease,mode:'editing',activeField:'positions'},peers:[{...data.peers[0],activeFields:[{field:'reference',expiresAt:'2026-11-04T10:00:15.000Z'}]}]};
  jest.mocked(apiClient.post).mockResolvedValue({data:detailed});expect(await api.join('quote',session,'editing',undefined,'positions')).toEqual(detailed);
  expect(apiClient.post).toHaveBeenCalledWith('/quotes/quote/presence',{sessionId:session,mode:'editing',activeField:'positions'},expect.any(Object));
  jest.mocked(apiClient.patch).mockResolvedValue({data:{...detailed,lease:{...detailed.lease,sequence:1,activeField:null}}});await api.heartbeat('quote',session,1,'editing');
  expect(apiClient.patch).toHaveBeenCalledWith(`/quotes/quote/presence/${session}`,{sequence:1,mode:'editing'},expect.any(Object));
  await expect(api.join('quote',session,'viewing',undefined,'positions')).rejects.toThrow();await expect(api.heartbeat('quote',session,2,'editing',undefined,'PRIVATE' as any)).rejects.toThrow();expect(apiClient.post).toHaveBeenCalledTimes(1);expect(apiClient.patch).toHaveBeenCalledTimes(1);
});
it('uses a saved position identifier and keeps the generic marker only for a separate area session', async () => {
  const expiry = '2026-11-04T10:00:15.000Z';
  const areaExpiry = '2026-11-04T10:00:10.000Z';
  const peer = { ...data.peers[0], activeFields: [{ field: 'positions', expiresAt: expiry }],
    activePositions: [{ positionId: 'item-a', expiresAt: expiry }] };
  const response = { ...data, peers: [peer] };
  jest.mocked(apiClient.post).mockResolvedValue({ data: response });
  const result = await api.join('quote', session, 'editing', undefined, 'position:item-a');
  expect(apiClient.post).toHaveBeenCalledWith('/quotes/quote/presence',
    { sessionId: session, mode: 'editing', activeField: 'positions', activePositionId: 'item-a' }, expect.any(Object));
  expect(result.peers[0].activeFields).toEqual([{ field: 'position:item-a', expiresAt: expiry }]);
  expect(response.peers[0].activeFields[0].field).toBe('positions');
  jest.mocked(apiClient.post).mockResolvedValue({ data: { ...data, peers: [{ ...peer, positionAreaExpiresAt: areaExpiry }] } });
  expect((await api.join('quote', session, 'viewing')).peers[0].activeFields).toEqual([
    { field: 'positions', expiresAt: areaExpiry }, { field: 'position:item-a', expiresAt: expiry },
  ]);
  for (const patch of [{ activePositions: [peer.activePositions[0], peer.activePositions[0]] },
    { activePositions: [{ positionId: 'item-a', expiresAt: '2026-11-04T10:00:19.000Z' }] },
    { activePositions: [{ positionId: 'item-a', expiresAt: now }] }, { activeFields: [] }]) {
    jest.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...data, peers: [{ ...peer, ...patch }] } });
    await expect(api.join('quote', session, 'viewing')).rejects.toThrow('nicht bestätigt');
  }
});
it('transports only the field key and chooses the precise marker for that lease', async () => {
  const expiresAt = '2026-11-04T10:00:15.000Z';
  const positions = { ...data.peers[0], activeFields: [{ field: 'positions', expiresAt }],
    activePositions: [{ positionId: 'item:a', expiresAt, fields: [{ field: 'price', expiresAt }] }] };
  jest.mocked(apiClient.post).mockResolvedValue({ data: { ...data, peers: [positions] } });
  const response = await api.join('quote', session, 'editing', undefined, 'position-field:price:item:a');
  expect(apiClient.post).toHaveBeenCalledWith('/quotes/quote/presence',
    { sessionId: session, mode: 'editing', activeField: 'positions', activePositionId: 'item:a', activePositionField: 'price' }, expect.any(Object));
  expect(response.peers[0].activeFields).toEqual([{ field: 'position-field:price:item:a', expiresAt }]);
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: { ...data, peers: [{
    ...positions, activePositions: [{ positionId: 'item:a', expiresAt, fields: [{ field: 'price', expiresAt: now }] }],
  }] } });
  await expect(api.join('quote', session, 'viewing')).rejects.toThrow('nicht bestätigt');
});
it.each([
  {lease:{...data.lease,activeField:'positions'}},
  {lease:{...data.lease,mode:'editing',activeField:'PRIVATE'}},
  {peers:[{...data.peers[0],activeFields:[{field:'PRIVATE',expiresAt:'2026-11-04T10:00:10.000Z'}]}]},
  {peers:[{...data.peers[0],mode:'viewing',activeFields:[{field:'positions',expiresAt:'2026-11-04T10:00:10.000Z'}]}]},
  {peers:[{...data.peers[0],activeFields:[{field:'positions',expiresAt:now}]}]},
  {peers:[{...data.peers[0],activeFields:[{field:'positions',expiresAt:'2026-11-04T10:00:25.000Z'}]}]},
  {peers:[{...data.peers[0],activeFields:[{field:'positions',expiresAt:'2026-11-04T10:00:10.000Z'},{field:'positions',expiresAt:'2026-11-04T10:00:15.000Z'}]}]},
])('rejects invalid, duplicate, expired or contradictory area metadata %j',async patch=>{
  jest.mocked(apiClient.post).mockResolvedValue({data:{...data,...patch}});await expect(api.join('quote',session,'viewing')).rejects.toThrow();
});
it.each([{quoteId:'other'},{advisoryOnly:false},{pollMs:20000},{ttlMs:120000},{truncated:'no'},{peers:[data.peers[0],data.peers[0]]},{peers:[{...data.peers[0],name:''}]},{peers:[{...data.peers[0],mode:'typing'}]},{lease:{...data.lease,sessionId:'different'}},{lease:{...data.lease,expiresAt:now}}])('rejects unbound or contradictory roster %j',async patch=>{
  jest.mocked(apiClient.post).mockResolvedValue({data:{...data,...patch}});await expect(api.join('quote',session,'viewing')).rejects.toThrow();
});
it('does not use invalid client input or a response from the previous account',async()=>{
  await expect(api.join('quote','not-a-session','viewing')).rejects.toThrow();await expect(api.heartbeat('quote',session,0,'viewing')).rejects.toThrow();expect(apiClient.post).not.toHaveBeenCalled();expect(apiClient.patch).not.toHaveBeenCalled();
  jest.mocked(apiClient.post).mockImplementationOnce(async()=>{mockCurrent=false;return{data};});await expect(api.join('quote',session,'viewing')).rejects.toThrow();
});
it('releases only using the original identity and keeps cleanup alive without retrying',async()=>{
  const guard=api.captureIdentity();mockCurrent=false;await api.leave('quote',session,guard);expect(apiClient.delete).not.toHaveBeenCalled();mockCurrent=true;await api.leave('quote',session,guard);expect(apiClient.delete).toHaveBeenCalledWith(`/quotes/quote/presence/${session}`,expect.objectContaining({keepalive:true,retries:0}));
  expect(presenceNeedsNewSession(new ApiError('expired',409,'quote_presence_expired'))).toBe(true);expect(presenceNeedsNewSession(new Error('network'))).toBe(false);
});
