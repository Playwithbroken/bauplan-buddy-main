import { ApiError, apiClient } from '@/services/apiClient';
import { defaultDocumentTemplate, documentKinds } from '@/domain/documentTemplates';
import { documentTemplatesApi, type TemplateProfile } from './documentTemplates.api';

jest.mock('@/utils/env', () => ({ getEnvVar: () => '/api' }));
const paper = { name: 'Own sheet', dataUrl: 'data:image/png;base64,AAAA', widthMm: 210, heightMm: 297 };
const stationery = { letterhead: paper, layout: { ...defaultDocumentTemplate('quote').layout, leftMm: 20 } };
const source = { organizationId: 'firm-a', kind: 'quote' as const, expectedVersion: 4 };
const profile = (kind: typeof documentKinds[number]): TemplateProfile => ({ template: { ...defaultDocumentTemplate(kind), beforeText: `${kind}:own-before`, afterText: `${kind}:own-after` }, version: 4, inherited: false, source: 'company' });
const versions = { quote: 5, orderConfirmation: 5, invoice: 5, deliveryNote: 5 };
beforeEach(() => { apiClient.setOrganizationId('firm-a'); apiClient.setAccessToken('token-a'); });
afterEach(() => jest.restoreAllMocks());
const reads = () => jest.spyOn(apiClient, 'get').mockImplementation(async endpoint => ({ data: profile(documentKinds.find(kind => endpoint.endsWith('/' + kind))!) }));

it('reads all company versions and performs one PUT without sending any document text', async () => {
  const get = reads(), put = jest.spyOn(apiClient, 'put').mockResolvedValue({ data: { versions } }); const result = await documentTemplatesApi.saveCompanyStationery(stationery, source);
  expect(get).toHaveBeenCalledTimes(4); expect(put).toHaveBeenCalledTimes(1); expect(put).toHaveBeenCalledWith('/invoices/document-templates/company-stationery', { ...stationery, expectedVersions: { quote: 4, orderConfirmation: 4, invoice: 4, deliveryNote: 4 } }, { retries: 0 });
  for (const kind of documentKinds) { expect(result.profiles[kind]).toMatchObject({ version: 5, inherited: false, source: 'company', template: { beforeText: `${kind}:own-before`, afterText: `${kind}:own-after`, letterhead: paper, layout: stationery.layout } }); }
  expect(put.mock.calls[0][1]).not.toHaveProperty('beforeText'); expect(put.mock.calls[0][1]).not.toHaveProperty('customerId');
});

it('does not send even a read under a different active company', async () => { apiClient.setOrganizationId('firm-b'); const get = reads(), put = jest.spyOn(apiClient, 'put'); await expect(documentTemplatesApi.saveCompanyStationery(stationery, source)).rejects.toMatchObject({ code: 'document_template_session_changed' }); expect(get).not.toHaveBeenCalled(); expect(put).not.toHaveBeenCalled(); });
it('rejects a changed source version before the combined write', async () => { reads(); const put = jest.spyOn(apiClient, 'put'); await expect(documentTemplatesApi.saveCompanyStationery(stationery, { ...source, expectedVersion: 3 })).rejects.toMatchObject({ statusCode: 409, code: 'document_template_version_conflict' }); expect(put).not.toHaveBeenCalled(); });
it('does not write when one company profile cannot be read', async () => { const get = reads(); get.mockRejectedValueOnce(new Error('offline')); const put = jest.spyOn(apiClient, 'put'); await expect(documentTemplatesApi.saveCompanyStationery(stationery, source)).rejects.toThrow('offline'); expect(put).not.toHaveBeenCalled(); });
it('keeps an invalid spacing draft out of the write request', async () => { reads(); const put = jest.spyOn(apiClient, 'put'); await expect(documentTemplatesApi.saveCompanyStationery({ ...stationery, layout: { ...stationery.layout, leftMm: 999 } }, source)).rejects.toMatchObject({ statusCode: 400 }); expect(put).not.toHaveBeenCalled(); });
it('propagates an optimistic conflict with no automatic retry', async () => { reads(); const put = jest.spyOn(apiClient, 'put').mockRejectedValue(new ApiError('conflict', 409, 'document_template_version_conflict')); await expect(documentTemplatesApi.saveCompanyStationery(stationery, source)).rejects.toMatchObject({ statusCode: 409 }); expect(put).toHaveBeenCalledTimes(1); expect(put.mock.calls[0][2]).toEqual({ retries: 0 }); });
it('does not replay an unconfirmed write', async () => { reads(); const put = jest.spyOn(apiClient, 'put').mockRejectedValue(new Error('timeout')); await expect(documentTemplatesApi.saveCompanyStationery(stationery, source)).rejects.toThrow('timeout'); expect(put).toHaveBeenCalledTimes(1); });
it.each([{}, { ...versions, invoice: 0 }, { ...versions, invoice: 9 }, { ...versions, invoice: '5' }, { ...versions, extra: 5 }])('does not claim success from invalid returned versions %p', async value => { reads(); jest.spyOn(apiClient, 'put').mockResolvedValue({ data: { versions: value } }); await expect(documentTemplatesApi.saveCompanyStationery(stationery, source)).rejects.toMatchObject({ code: 'document_template_response_invalid' }); });
it('does not send a PUT after A B A while company reads are pending', async () => {
  const finish: Array<(value: unknown) => void> = []; jest.spyOn(apiClient, 'get').mockImplementation(endpoint => new Promise(resolve => { finish.push(value => resolve(value)); })); const put = jest.spyOn(apiClient, 'put');
  const pending = documentTemplatesApi.saveCompanyStationery(stationery, source); const rejected = expect(pending).rejects.toMatchObject({ code: 'document_template_session_changed' }); apiClient.setOrganizationId('firm-b'); apiClient.setOrganizationId('firm-a'); finish.forEach((done, index) => done(profile(documentKinds[index]))); await rejected; expect(put).not.toHaveBeenCalled();
});
it('rejects a late acknowledged write after token change', async () => {
  reads(); let finish!: (value: unknown) => void; const put = jest.spyOn(apiClient, 'put').mockImplementation(() => new Promise(resolve => { finish = resolve; })); const pending = documentTemplatesApi.saveCompanyStationery(stationery, source); const rejected = expect(pending).rejects.toMatchObject({ code: 'document_template_session_changed' });
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); expect(put).toHaveBeenCalledTimes(1); apiClient.setAccessToken('token-b'); finish({ data: { versions } }); await rejected;
});
it('keeps the existing customer GET and PUT contracts and guards their identity', async () => {
  const get = jest.spyOn(apiClient, 'get').mockResolvedValue({ data: profile('invoice') }), put = jest.spyOn(apiClient, 'put').mockResolvedValue(profile('invoice'));
  expect(await documentTemplatesApi.get('invoice', 'customer-a')).toEqual(profile('invoice')); expect(await documentTemplatesApi.save('invoice', profile('invoice').template, 4, 'customer-a')).toEqual(profile('invoice'));
  expect(get).toHaveBeenCalledWith('/invoices/document-templates/invoice', { params: { customerId: 'customer-a' }, retries: 0 }); expect(put).toHaveBeenCalledWith('/invoices/document-templates/invoice', { template: profile('invoice').template, expectedVersion: 4, customerId: 'customer-a' }, { retries: 0 });
});
it('rejects an invalid stored profile before it can feed a batch', async () => { jest.spyOn(apiClient, 'get').mockResolvedValue({ data: { ...profile('quote'), version: -1 } }); await expect(documentTemplatesApi.get('quote')).rejects.toMatchObject({ code: 'document_template_response_invalid' }); });
it('does not use a customer override returned from a company read', async () => { jest.spyOn(apiClient, 'get').mockResolvedValue({ data: { ...profile('quote'), source: 'customer:other' } }); const put = jest.spyOn(apiClient, 'put'); await expect(documentTemplatesApi.saveCompanyStationery(stationery, source)).rejects.toMatchObject({ code: 'document_template_response_invalid' }); expect(put).not.toHaveBeenCalled(); });
