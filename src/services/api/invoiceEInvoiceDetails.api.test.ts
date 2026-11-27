import {invoiceEInvoiceDetailsApi as api} from './invoiceEInvoiceDetails.api';
import {apiClient} from '@/services/apiClient';
let mockCurrent=true;
jest.mock('@/services/apiClient',()=>({ApiError:class extends Error{},apiClient:{get:jest.fn(),post:jest.fn(),captureIdentity:()=>()=>mockCurrent}}));
const details={schemaVersion:1 as const,service:{kind:'date' as const,date:'2026-10-20'},buyerReference:'BUYER-REF',payment:{meansCode:'58' as const,iban:'DE89370400440532013000'}};
const view={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',version:1,details,savedAt:'2026-10-29T10:00:00.000Z',editable:true,lockedReason:null,savedIban:details.payment.iban};
beforeEach(()=>{jest.clearAllMocks();mockCurrent=true;});
it('reads only the named invoice and sends reviewed writes once with version and attempt key',async()=>{
  jest.mocked(apiClient.get).mockResolvedValue({data:view});expect(await api.get('i1')).toEqual(view);expect(apiClient.post).not.toHaveBeenCalled();
  jest.mocked(apiClient.post).mockResolvedValue({data:view});await api.save('i1',details,0,'owned-attempt-123');
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/i1/e-invoice-details',{details,expectedVersion:0,idempotencyKey:'owned-attempt-123',confirmation:'SAVE_INVOICE_EINVOICE_DETAILS'},expect.objectContaining({retries:0}));
});
it.each([{invoiceId:'other'},{version:0},{details:{...details,buyerReference:''}},{savedIban:'invalid'},{editable:false},{savedAt:'bad-date'},{details:{...details,payment:{meansCode:'10',iban:details.payment.iban}}}])('rejects unsafe response %j',async patch=>{
  jest.mocked(apiClient.get).mockResolvedValue({...view,...patch});await expect(api.get('i1')).rejects.toThrow();
});
it('never sends invalid input or exposes a late previous-session result',async()=>{
  await expect(api.save('i1',{...details,buyerReference:''},0,'owned-attempt-123')).rejects.toThrow();expect(apiClient.post).not.toHaveBeenCalled();
  jest.mocked(apiClient.get).mockImplementationOnce(async()=>{mockCurrent=false;return view;});await expect(api.get('i1')).rejects.toThrow(/Firmensitzung/);
});

const electronic={sellerEndpoint:{scheme:'EM',value:'seller@example.test'},buyerEndpoint:{scheme:'EM',value:'buyer@example.test'},sellerContact:{name:'Buchhaltung',phone:'+49 561 123456',email:'contact@example.test'}} as const;
it('reads and writes explicit V2 facts using the unchanged versioned endpoint',async()=>{
  const v2={...details,schemaVersion:2 as const,electronic};jest.mocked(apiClient.get).mockResolvedValue({data:{...view,version:3,details:v2}});
  expect((await api.get('i1')).details).toEqual(v2);jest.mocked(apiClient.post).mockResolvedValue({data:{...view,version:3,details:v2}});
  await api.save('i1',v2,2,'owned-contact-attempt');expect(apiClient.post).toHaveBeenCalledWith('/invoices/i1/e-invoice-details',expect.objectContaining({details:v2,expectedVersion:2}),expect.objectContaining({retries:0}));
});
it.each([{...electronic,buyerEndpoint:{scheme:'0204',value:'12345'}},{...electronic,sellerContact:{...electronic.sellerContact,phone:''}},{...electronic,sellerEndpoint:{scheme:'EM',value:'invalid'}}])('rejects unsupported or incomplete V2 response facts %j',async group=>{
  jest.mocked(apiClient.get).mockResolvedValue({data:{...view,details:{...details,schemaVersion:2,electronic:group}}});await expect(api.get('i1')).rejects.toThrow();
});
