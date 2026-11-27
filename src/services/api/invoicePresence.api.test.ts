import {invoicePresenceApi as api,presenceNeedsNewSession} from './invoicePresence.api';
import {apiClient,ApiError} from '@/services/apiClient';
let mockCurrent=true;
jest.mock('@/services/apiClient',()=>({ApiError:class extends Error{constructor(message:string,public statusCode:number,public code:string){super(message);}},apiClient:{post:jest.fn(),patch:jest.fn(),delete:jest.fn(),captureIdentity:()=>()=>mockCurrent}}));
const session='00000000-0000-4000-8000-000000000001',now='2026-11-04T10:00:00.000Z';
const data={schemaVersion:1,invoiceId:'invoice',invoiceNumber:'RE-1',advisoryOnly:true,serverTime:now,pollMs:5000,ttlMs:30000,lease:{sessionId:session,sequence:0,mode:'viewing',expiresAt:'2026-11-04T10:00:30.000Z'},peers:[{userId:'peer',name:'Mara Beispiel',mode:'editing',expiresAt:'2026-11-04T10:00:20.000Z'}],truncated:false};
it('uses only invoice IDs in the overview request and binds each returned editor to its invoice', async () => {
  const { userId, name, expiresAt } = data.peers[0];
  const editors = [{ userId, name, expiresAt }];
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: {
    schemaVersion: 1, serverTime: now, invoices: [{ invoiceId: 'invoice', editors }],
  } });
  expect(await api.overview(['invoice'])).toEqual({ serverTime: now, documents: [{ id: 'invoice', editors }] });
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/presence-overview',
    { invoiceIds: ['invoice'] }, expect.objectContaining({ retries: 0 }));
  jest.mocked(apiClient.post).mockResolvedValueOnce({ data: {
    schemaVersion: 1, serverTime: now, invoices: [{ invoiceId: 'unrequested', editors }],
  } });
  await expect(api.overview(['invoice'])).rejects.toThrow('nicht bestätigt');
});
beforeEach(()=>{jest.clearAllMocks();mockCurrent=true;});
it('joins and renews only scoped metadata without retries, names or invoice contents',async()=>{
  jest.mocked(apiClient.post).mockResolvedValue({data});expect(await api.join('invoice',session,'viewing')).toEqual(data);
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/invoice/presence',{sessionId:session,mode:'viewing'},expect.objectContaining({retries:0,timeout:8000}));
  jest.mocked(apiClient.patch).mockResolvedValue({data:{...data,lease:{...data.lease,sequence:1,mode:'editing'}}});await api.heartbeat('invoice',session,1,'editing');
  expect(apiClient.patch).toHaveBeenCalledWith(`/invoices/invoice/presence/${session}`,{sequence:1,mode:'editing'},expect.objectContaining({retries:0}));
});
it('sends an allowlisted active area and clears it by omission without sending entered values',async()=>{
  const detailed={...data,lease:{...data.lease,mode:'editing',activeField:'payment'},peers:[{...data.peers[0],activeFields:[{field:'buyer_reference',expiresAt:'2026-11-04T10:00:15.000Z'}]}]};
  jest.mocked(apiClient.post).mockResolvedValue({data:detailed});expect(await api.join('invoice',session,'editing',undefined,'payment')).toEqual(detailed);
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/invoice/presence',{sessionId:session,mode:'editing',activeField:'payment'},expect.any(Object));
  jest.mocked(apiClient.patch).mockResolvedValue({data:{...detailed,lease:{...detailed.lease,sequence:1,activeField:null}}});await api.heartbeat('invoice',session,1,'editing');
  expect(apiClient.patch).toHaveBeenCalledWith(`/invoices/invoice/presence/${session}`,{sequence:1,mode:'editing'},expect.any(Object));
  await expect(api.join('invoice',session,'viewing',undefined,'payment')).rejects.toThrow();await expect(api.heartbeat('invoice',session,2,'editing',undefined,'PRIVATE' as any)).rejects.toThrow();expect(apiClient.post).toHaveBeenCalledTimes(1);expect(apiClient.patch).toHaveBeenCalledTimes(1);
});
it.each([
  {lease:{...data.lease,activeField:'payment'}},
  {lease:{...data.lease,mode:'editing',activeField:'PRIVATE'}},
  {peers:[{...data.peers[0],activeFields:[{field:'PRIVATE',expiresAt:'2026-11-04T10:00:10.000Z'}]}]},
  {peers:[{...data.peers[0],mode:'viewing',activeFields:[{field:'payment',expiresAt:'2026-11-04T10:00:10.000Z'}]}]},
  {peers:[{...data.peers[0],activeFields:[{field:'payment',expiresAt:now}]}]},
  {peers:[{...data.peers[0],activeFields:[{field:'payment',expiresAt:'2026-11-04T10:00:25.000Z'}]}]},
  {peers:[{...data.peers[0],activeFields:[{field:'payment',expiresAt:'2026-11-04T10:00:10.000Z'},{field:'payment',expiresAt:'2026-11-04T10:00:15.000Z'}]}]},
])('rejects invalid, duplicate, expired or contradictory area metadata %j',async patch=>{
  jest.mocked(apiClient.post).mockResolvedValue({data:{...data,...patch}});await expect(api.join('invoice',session,'viewing')).rejects.toThrow();
});
it.each([{invoiceId:'other'},{advisoryOnly:false},{pollMs:20000},{ttlMs:120000},{truncated:'no'},{peers:[data.peers[0],data.peers[0]]},{peers:[{...data.peers[0],name:''}]},{peers:[{...data.peers[0],mode:'typing'}]},{lease:{...data.lease,sessionId:'different'}},{lease:{...data.lease,expiresAt:now}}])('rejects unbound or contradictory roster %j',async patch=>{
  jest.mocked(apiClient.post).mockResolvedValue({data:{...data,...patch}});await expect(api.join('invoice',session,'viewing')).rejects.toThrow();
});
it('does not use invalid client input or a response from the previous account',async()=>{
  await expect(api.join('invoice','not-a-session','viewing')).rejects.toThrow();await expect(api.heartbeat('invoice',session,0,'viewing')).rejects.toThrow();expect(apiClient.post).not.toHaveBeenCalled();expect(apiClient.patch).not.toHaveBeenCalled();
  jest.mocked(apiClient.post).mockImplementationOnce(async()=>{mockCurrent=false;return{data};});await expect(api.join('invoice',session,'viewing')).rejects.toThrow();
});
it('releases only using the original identity and keeps cleanup alive without retrying',async()=>{
  const guard=api.captureIdentity();mockCurrent=false;await api.leave('invoice',session,guard);expect(apiClient.delete).not.toHaveBeenCalled();mockCurrent=true;await api.leave('invoice',session,guard);expect(apiClient.delete).toHaveBeenCalledWith(`/invoices/invoice/presence/${session}`,expect.objectContaining({keepalive:true,retries:0}));
  expect(presenceNeedsNewSession(new ApiError('expired',409,'invoice_presence_expired'))).toBe(true);expect(presenceNeedsNewSession(new Error('network'))).toBe(false);
});
