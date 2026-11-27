import { apiClient } from '@/services/apiClient';
import { createProjectInvoice, downloadInvoicePdf, findInvoiceCreationAttempt, getInvoiceEInvoicePreflight, getReleasedInvoiceEmail, queueInvoiceEmail, type InvoiceEInvoicePreflight } from './invoiceWorkflowApi';
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn(),captureIdentity:()=>()=>true } }));
beforeEach(() => jest.clearAllMocks());
const preflight:InvoiceEInvoicePreflight={ schemaVersion:1,invoiceId:'saved/id',invoiceNumber:'RE-1',profile:'XRECHNUNG',dataSource:'SAVED_INVOICE',exportAvailable:false,validation:'NOT_RUN',totals:{ currency:'EUR',net:'371.14',tax:'70.52',gross:'441.66' },checks:[{ code:'saved_calculation',area:'invoice',state:'present',message:'Saved amounts' },{ code:'xml_validation',area:'implementation',state:'blocked',message:'Not validated' }] };
it('reads an uncertain released send without a write and rejects contradictory confirmations',async()=>{
  const dispatch={id:'mail',invoiceId:'saved/id',recipient:'account@example.test',status:'UNCERTAIN',attempts:1,
    createdAt:'2026-11-06T12:00:00.000Z',sentAt:null,nextAttemptAt:null};
  jest.mocked(apiClient.get).mockResolvedValue({data:{invoiceId:'saved/id',available:true,dispatch}});
  expect((await getReleasedInvoiceEmail('saved/id')).dispatch).toEqual(dispatch);
  expect(apiClient.post).not.toHaveBeenCalled();
  for(const patch of [{status:'SENT'},{invoiceId:'other'},{nextAttemptAt:dispatch.createdAt}]){
    jest.mocked(apiClient.get).mockResolvedValue({data:{invoiceId:'saved/id',available:true,dispatch:{...dispatch,...patch}}});
    await expect(getReleasedInvoiceEmail('saved/id')).rejects.toThrow();
  }
  const payload={confirmation:'SEND_RELEASED_INVOICE_EMAIL' as const,idempotencyKey:'mail-attempt',recipient:dispatch.recipient};
  jest.mocked(apiClient.post).mockResolvedValue({data:dispatch});
  await expect(queueInvoiceEmail('saved/id',payload)).resolves.toEqual(dispatch);
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/saved%2Fid/email-dispatches',payload,{retries:0});
});
it('reads saved preflight with an encoded ID, cancellation and no writes or automatic retries',async()=>{
  const controller=new AbortController();jest.mocked(apiClient.get).mockResolvedValue({ data:preflight });
  await expect(getInvoiceEInvoicePreflight('saved/id',controller.signal)).resolves.toEqual(preflight);
  expect(apiClient.get).toHaveBeenCalledWith('/invoices/saved%2Fid/e-invoice-preflight',{ retries:0,signal:controller.signal });expect(apiClient.post).not.toHaveBeenCalled();
});
it.each([false,true])('binds cancellation mail to its own number and avoids automatic retries (partial=%s)',async partial=>{
  const number=`${partial?'ST-TEIL':'ST'}-e4c9001c-21b6-4319-952a-c9cf73dbdb11`;
  const data={invoiceId:'saved/id',number,available:true,dispatch:null};
  const path=`/invoices/saved%2Fid/cancellation-draft/${partial?'partial-draft/':''}email`;
  jest.mocked(apiClient.get).mockResolvedValueOnce({data:{...data,number:'ST-foreign'}}).mockResolvedValueOnce({data});
  await expect(getReleasedInvoiceEmail('saved/id',undefined,number)).rejects.toThrow();
  await expect(getReleasedInvoiceEmail('saved/id',undefined,number)).resolves.toEqual(data);
  expect(apiClient.get).toHaveBeenCalledWith(path,{params:{number},signal:undefined,retries:0});
  const payload={confirmation:partial?'SEND_BOOKED_PARTIAL_CANCELLATION_EMAIL' as const:'SEND_BOOKED_CANCELLATION_EMAIL' as const,orientation:'landscape' as const,number,
    idempotencyKey:'storno-mail-attempt',recipient:'account@example.test'};
  const saved={id:'mail',invoiceId:'saved/id',recipient:payload.recipient,status:'QUEUED',attempts:0,
    createdAt:'2026-11-06T12:00:00.000Z',sentAt:null,nextAttemptAt:null};
  jest.mocked(apiClient.post).mockResolvedValue({data:saved});
  await expect(queueInvoiceEmail('saved/id',payload)).resolves.toEqual(saved);
  expect(apiClient.post).toHaveBeenCalledWith(path,payload,{retries:0});
});
it.each([{ invoiceId:'foreign' },{ exportAvailable:true },{ validation:'VALIDATED' },{ totals:{ ...preflight.totals,gross:'441.65' } },{ checks:[] },{ checks:[preflight.checks[0],preflight.checks[0]] }])('rejects inconsistent or falsely exportable preflight %j',async patch=>{
  jest.mocked(apiClient.get).mockResolvedValue({ data:{ ...preflight,...patch } });await expect(getInvoiceEInvoicePreflight('saved/id')).rejects.toThrow('invoice_einvoice_preflight_response_invalid');expect(apiClient.post).not.toHaveBeenCalled();
});
it('creates a central draft with original terms and no automatic POST retry', async () => {
  const record = { id: 'r1' }; jest.mocked(apiClient.post).mockResolvedValue({ data: record });
  const lineItems = [{ description: 'Montage', quantity: 2.12345678, unit: 'Std.', unitPrice: 185.5678, taxRate: 0 }];
  await expect(createProjectInvoice('project-a', { idempotencyKey: 'invoice-attempt-a', customerId: 'customer-a', issueDate: '2026-10-18', dueDate: '2026-11-18', lineItems, taxTreatment: 'reverse_charge_13b', taxNote: 'Pflichttext', taxEvidence: 'Geprüft', reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B' })).resolves.toBe(record);
  expect(apiClient.post).toHaveBeenCalledWith('/invoices', expect.objectContaining({ idempotencyKey: 'invoice-attempt-a', projectId: 'project-a', customerId: 'customer-a', issueDate: '2026-10-18', dueDate: '2026-11-18', items: lineItems, taxTreatment: 'REVERSE_CHARGE_13B', reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B', taxEvidence: 'Geprüft' }), { retries: 0 });
});
it('propagates an unconfirmed creation without a local fallback or second call', async () => {
  jest.mocked(apiClient.post).mockRejectedValue(new Error('Connection lost'));
  await expect(createProjectInvoice('project-a', { idempotencyKey: 'invoice-attempt-a', customerId: 'customer-a', issueDate: '2026-10-18', dueDate: '2026-11-18', lineItems: [] })).rejects.toThrow('Connection lost'); expect(apiClient.post).toHaveBeenCalledTimes(1); expect(apiClient.get).not.toHaveBeenCalled();
});
it('reloads the same saved PDF with encoded ID and selected orientation/paper, never another invoice', async () => {
  jest.mocked(apiClient.get).mockResolvedValue(new Blob(['%PDF'])); await downloadInvoicePdf('saved/id', 'landscape', 'letterhead');
  expect(apiClient.get).toHaveBeenCalledWith('/invoices/saved%2Fid/pdf', { params: { orientation: 'landscape', paper: 'letterhead' }, retries: 0 }); expect(apiClient.post).not.toHaveBeenCalled();
});
it('preserves the caller-owned key on an explicit retry rather than inventing another attempt', async () => {
  const payload = { idempotencyKey: 'same-invoice-attempt', customerId: 'customer-a', issueDate: '2026-10-18', dueDate: '2026-11-18', lineItems: [] };
  jest.mocked(apiClient.post).mockRejectedValueOnce(new Error('Reply lost')).mockResolvedValueOnce({ data: { id: 'committed' }, replayed: true });
  await expect(createProjectInvoice('project-a', payload)).rejects.toThrow('Reply lost');
  await expect(createProjectInvoice('project-a', payload)).resolves.toEqual({ id: 'committed' });
  expect(apiClient.post).toHaveBeenCalledTimes(2);
  for (const call of jest.mocked(apiClient.post).mock.calls) expect(call).toEqual(['/invoices', expect.objectContaining({ idempotencyKey: payload.idempotencyKey }), { retries: 0 }]);
});
it('looks up an encoded attempt with explicit project/customer scope and no write or automatic retry', async () => {
  const invoice = { id: 'saved' }; jest.mocked(apiClient.get).mockResolvedValue({ data: invoice });
  await expect(findInvoiceCreationAttempt('key:with/slash', 'project-a', 'customer-a')).resolves.toBe(invoice);
  expect(apiClient.get).toHaveBeenCalledWith('/invoices/creation-attempts/key%3Awith%2Fslash', { params: { projectId: 'project-a', customerId: 'customer-a' }, retries: 0 });
  expect(apiClient.post).not.toHaveBeenCalled();
});
it('propagates a missing attempt rather than creating a replacement invoice', async () => {
  const missing = new Error('Not found'); jest.mocked(apiClient.get).mockRejectedValue(missing);
  await expect(findInvoiceCreationAttempt('missing-attempt', 'project-a', 'customer-a')).rejects.toBe(missing);
  expect(apiClient.get).toHaveBeenCalledTimes(1); expect(apiClient.post).not.toHaveBeenCalled();
});
