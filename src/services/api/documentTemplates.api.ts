import { ApiError, apiClient } from '@/services/apiClient';
import { documentKinds, isDocumentKind, parseCompanyStationeryUpdate, parseDocumentTemplate, parseDocumentTemplateVersions, type CompanyStationery, type DocumentKind, type DocumentTemplate } from '@/domain/documentTemplates';
export type TemplateProfile = { template: DocumentTemplate; version: number; inherited: boolean; source: string };
type CompanyProfiles = Record<DocumentKind, TemplateProfile>;
const object = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const unwrap = (response: unknown) => object(response) && 'data' in response ? response.data : response;
const invalid = () => new ApiError('Die gespeicherte Vorlage konnte nicht sicher gelesen werden. Bitte neu laden.', 502, 'document_template_response_invalid');
const sessionChanged = () => new ApiError('Die Firmensitzung hat gewechselt. Bitte die aktuellen Vorlagen neu laden.', 409, 'document_template_session_changed');
const profile = (value: unknown): TemplateProfile => {
  const source = unwrap(value); if (!object(source)) throw invalid();
  const template = parseDocumentTemplate(source.template);
  if (!template || !Number.isSafeInteger(source.version) || (source.version as number) < 0 || typeof source.inherited !== 'boolean' || typeof source.source !== 'string') throw invalid();
  return { template, version: source.version as number, inherited: source.inherited, source: source.source };
};
export const documentTemplatesApi = {
  get: async (kind: DocumentKind, customerId?: string) => {
    const current = apiClient.captureIdentity();
    const response = await apiClient.get(`/invoices/document-templates/${kind}`, { params: { customerId }, retries: 0 });
    if (!current()) throw sessionChanged();
    return profile(response);
  },
  save: async (kind: DocumentKind, template: DocumentTemplate, expectedVersion: number, customerId?: string) => {
    const current = apiClient.captureIdentity();
    const response = await apiClient.put(`/invoices/document-templates/${kind}`, { template, expectedVersion, customerId }, { retries: 0 });
    if (!current()) throw sessionChanged();
    return profile(response);
  },
  saveCompanyStationery: async (stationery: CompanyStationery, source: { organizationId: string; kind: DocumentKind; expectedVersion: number }): Promise<{ profiles: CompanyProfiles }> => {
    const { organizationId, kind: sourceKind, expectedVersion } = source;
    if (!organizationId || organizationId !== apiClient.getOrganizationId()) throw sessionChanged();
    if (!isDocumentKind(sourceKind) || !Number.isSafeInteger(expectedVersion) || expectedVersion < 0) throw invalid();
    const prepared = parseCompanyStationeryUpdate({ ...stationery, expectedVersions: Object.fromEntries(documentKinds.map(kind => [kind, 0])) });
    if (!prepared) throw new ApiError('Bitte das Briefpapier und die Abstände prüfen.', 400, 'document_template_input_invalid');
    const current = apiClient.captureIdentity();
    const profiles = await Promise.all(documentKinds.map(kind => documentTemplatesApi.get(kind)));
    if (!current()) throw sessionChanged();
    if (profiles.some(item => !['company', 'default'].includes(item.source))) throw invalid();
    if (profiles[documentKinds.indexOf(sourceKind)].version !== expectedVersion) throw new ApiError('Die Ausgangsvorlage wurde inzwischen geändert. Bitte neu laden.', 409, 'document_template_version_conflict');
    const expectedVersions = Object.fromEntries(documentKinds.map((kind, index) => [kind, profiles[index].version]));
    const input = parseCompanyStationeryUpdate({ ...prepared, expectedVersions });
    if (!input) throw new ApiError('Bitte das Briefpapier und die Abstände prüfen.', 400, 'document_template_input_invalid');
    const response = unwrap(await apiClient.put('/invoices/document-templates/company-stationery', input, { retries: 0 }));
    if (!current()) throw sessionChanged();
    const versions = object(response) ? parseDocumentTemplateVersions(response.versions) : null;
    if (!versions || documentKinds.some(kind => versions[kind] !== input.expectedVersions[kind] + 1)) throw invalid();
    return { profiles: Object.fromEntries(documentKinds.map((kind, index) => [kind, { ...profiles[index], template: { ...profiles[index].template, letterhead: input.letterhead, layout: { ...input.layout } }, version: versions[kind], inherited: false, source: 'company' }])) as CompanyProfiles };
  },
};
