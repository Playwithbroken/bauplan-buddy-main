import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import DocumentTemplateSettings from './DocumentTemplateSettings';
import DocumentTemplateOverrideEditor from './DocumentTemplateOverrideEditor';
import { defaultDocumentTemplate, documentKinds, type DocumentKind } from '@/domain/documentTemplates';
import { ApiError } from '@/services/apiClient';
import { documentTemplatesApi, type TemplateProfile } from '@/services/api/documentTemplates.api';
import { procurementApi } from '@/services/api/procurement.api';
import { importLetterhead } from '@/domain/letterheadImport';
jest.mock('@/domain/letterheadImport', () => ({ importLetterhead: jest.fn(), loadHoefelmeyerLetterhead: jest.fn() }));
let mockOrganization = 'a'; let mockRole = 'MANAGER';
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'actor', organizationId: mockOrganization, role: mockRole }, hasRole: (roles: string[]) => roles.includes(mockRole) }) }));
jest.mock('@/utils/env', () => ({ getEnvVar: () => 'true' }));
jest.mock('@/services/api/documentTemplates.api', () => ({ documentTemplatesApi: { get: jest.fn(), save: jest.fn(), saveCompanyStationery: jest.fn() } }));
jest.mock('@/services/api/procurement.api', () => ({ procurementApi: { getBusinessPartnerOptions: jest.fn().mockResolvedValue([{ id: 'customer', number: 'K1', legalName: 'Synthetic customer' }]) } }));
const profile = (beforeText = 'Firm A'): TemplateProfile => ({ template: { ...defaultDocumentTemplate('quote'), beforeText }, version: 4, inherited: false, source: 'company' });
const testPaper = { name: 'Own sheet', dataUrl: 'data:image/png;base64,AAAA', widthMm: 210, heightMm: 297 };
const companyProfiles = (letterhead = testPaper, layout = defaultDocumentTemplate('quote').layout) => ({ profiles: Object.fromEntries(documentKinds.map(kind => [kind, { ...profile(), template: { ...defaultDocumentTemplate(kind), letterhead, layout }, version: 5 }])) as Record<DocumentKind, TemplateProfile> });
beforeEach(() => { jest.clearAllMocks(); jest.spyOn(window, 'confirm').mockReturnValue(true); mockOrganization = 'a'; mockRole = 'MANAGER'; jest.mocked(documentTemplatesApi.get).mockReset().mockResolvedValue(profile()); jest.mocked(documentTemplatesApi.save).mockReset().mockResolvedValue({ ...profile(), version: 5 }); jest.mocked(documentTemplatesApi.saveCompanyStationery).mockReset().mockImplementation(async input => companyProfiles(input.letterhead, input.layout)); });
afterEach(() => jest.restoreAllMocks());

it('keeps the editor available after malformed customer options and recovers on reload', async () => {
  jest.mocked(procurementApi.getBusinessPartnerOptions).mockResolvedValueOnce(undefined as unknown as Awaited<ReturnType<typeof procurementApi.getBusinessPartnerOptions>>);
  render(<DocumentTemplateSettings />);
  await screen.findByText(/Die Kundenauswahl konnte nicht geladen werden/);
  expect(screen.getByLabelText('Text vor den Positionen')).toHaveValue('Firm A');
  expect(screen.getByRole('button', { name: 'Vorlage zentral speichern' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherte Vorlage neu laden' }));
  await screen.findByRole('option', { name: 'K1 · Synthetic customer' });
  await waitFor(() => expect(screen.queryByText(/Die Kundenauswahl konnte nicht geladen werden/)).not.toBeInTheDocument());
});

it('shares stationery across document kinds while retaining their individual texts and versions', async () => {
  const letterhead = { name: 'Synthetic', dataUrl: 'data:image/jpeg;base64,/9j/2Q==', widthMm: 210, heightMm: 297 };
  jest.mocked(documentTemplatesApi.get).mockImplementation(async kind => ({ ...profile(), template: { ...defaultDocumentTemplate(kind), letterhead }, version: kind === 'invoice' ? 7 : 4 }));
  render(<DocumentTemplateSettings />);
  await screen.findByRole('button', { name: 'Briefpapier für alle Belegarten speichern' });
  fireEvent.change(screen.getByLabelText('Text vor den Positionen'), { target: { value: 'Noch ungespeicherter eigener Belegtext' } });
  fireEvent.click(screen.getByRole('button', { name: 'Briefpapier für alle Belegarten speichern' }));
  await screen.findByText(/Briefpapier für alle vier Belegarten gemeinsam gespeichert/);
  expect(documentTemplatesApi.saveCompanyStationery).toHaveBeenCalledTimes(1);
  expect(documentTemplatesApi.saveCompanyStationery).toHaveBeenCalledWith({ letterhead, layout: defaultDocumentTemplate('quote').layout }, { organizationId: 'a', kind: 'quote', expectedVersion: 4 });
  expect(documentTemplatesApi.save).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Text vor den Positionen')).toHaveValue('Noch ungespeicherter eigener Belegtext');
});
it('saves editable company/customer text and millimeter layout with optimistic version, not local storage', async () => {
  render(<DocumentTemplateSettings />); await screen.findByDisplayValue('Firm A');
  const spacingField = screen.getByLabelText('Rand links (mm)'); expect(spacingField.closest('fieldset')).toHaveClass('dialog-container', 'min-w-0');
  expect(spacingField.closest('label')?.parentElement).toHaveClass('dialog-sm:grid-cols-2', 'dialog-md:grid-cols-3');
  fireEvent.change(screen.getByLabelText('Text vor den Positionen'), { target: { value: 'Guten Tag, Bauleitung' } });
  fireEvent.change(screen.getByLabelText('Rand links (mm)'), { target: { value: '20' } }); fireEvent.click(screen.getByRole('button', { name: 'Vorlage zentral speichern' }));
  await screen.findByText(/Zentral gespeichert/); expect(documentTemplatesApi.save).toHaveBeenCalledWith('quote', expect.objectContaining({ beforeText: 'Guten Tag, Bauleitung', layout: expect.objectContaining({ leftMm: 20 }) }), 4, undefined);
  fireEvent.change(screen.getByLabelText('Geltungsbereich der Vorlage'), { target: { value: 'customer' } });
  await waitFor(() => expect(documentTemplatesApi.get).toHaveBeenLastCalledWith('quote', 'customer'));
});
it('does not silently save invalid spacing or expose previous firm data after identity changes', async () => {
  const view = render(<DocumentTemplateSettings />); await screen.findByDisplayValue('Firm A');
  fireEvent.change(screen.getByLabelText('Rand links (mm)'), { target: { value: '999' } }); expect(screen.getByRole('button', { name: 'Vorlage zentral speichern' })).toBeDisabled();
  let resolve!: (value: TemplateProfile) => void; jest.mocked(documentTemplatesApi.get).mockImplementation(() => new Promise(done => { resolve = done; }));
  mockOrganization = 'b'; view.rerender(<DocumentTemplateSettings />); expect(screen.queryByDisplayValue('Firm A')).not.toBeInTheDocument();
  await act(async () => resolve(profile('Firm B'))); await screen.findByDisplayValue('Firm B'); expect(documentTemplatesApi.save).not.toHaveBeenCalled();
});
it('read-only profiles have no template write controls', () => {
  mockRole = 'USER'; render(<DocumentTemplateSettings />); expect(screen.getByText(/nur von Administratoren/)).toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Vorlage zentral speichern' })).not.toBeInTheDocument();
});
it('ignores a delayed per-document template for a different customer', async () => {
  let resolve!: (value: TemplateProfile) => void; jest.mocked(documentTemplatesApi.get).mockImplementation(() => new Promise(done => { resolve = done; })); const change = jest.fn();
  const view = render(<DocumentTemplateOverrideEditor kind="quote" customerId="c1" scopeKey="firm-a" onChange={change} />); fireEvent.click(screen.getByRole('button', { name: 'Texte und Abstände für diesen Beleg anpassen' }));
  await waitFor(() => expect(documentTemplatesApi.get).toHaveBeenCalledWith('quote', 'c1'));
  view.rerender(<DocumentTemplateOverrideEditor kind="quote" customerId="c2" scopeKey="firm-b" onChange={change} />); await act(async () => resolve(profile('Wrong customer'))); expect(change).not.toHaveBeenCalled();
});

it('waits for a selected paper before saving while preserving newly edited text', async () => {
  const letterhead = { name: 'Own sheet', dataUrl: 'data:image/jpeg;base64,/9j/2Q==', widthMm: 210, heightMm: 297 };
  let finish!: (value: typeof letterhead) => void; jest.mocked(importLetterhead).mockImplementation(() => new Promise(resolve => { finish = resolve; })); render(<DocumentTemplateSettings />); await screen.findByDisplayValue('Firm A');
  fireEvent.change(screen.getByLabelText('Eigenes Briefpapier laden'), { target: { files: [new File(['test'], 'firma.pdf', { type: 'application/pdf' })] } }); await waitFor(() => expect(importLetterhead).toHaveBeenCalled());
  expect(screen.getByRole('button', { name: 'Vorlage zentral speichern' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Gespeicherte Vorlage neu laden' })).toBeDisabled(); expect(screen.getByLabelText('Belegart der Vorlage')).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Text vor den Positionen'), { target: { value: 'Text waehrend der Bildpruefung ergaenzt' } });
  await act(async () => finish(letterhead)); expect(screen.getByRole('button', { name: 'Vorlage zentral speichern' })).toBeEnabled(); fireEvent.click(screen.getByRole('button', { name: 'Vorlage zentral speichern' }));
  await screen.findByText(/Zentral gespeichert/); expect(documentTemplatesApi.save).toHaveBeenCalledWith('quote', expect.objectContaining({ letterhead, beforeText: 'Text waehrend der Bildpruefung ergaenzt' }), 4, undefined);
});

it('does not insert a selected sheet into the next company after an account switch', async () => {
  const letterhead = { name: 'Old company sheet', dataUrl: 'data:image/jpeg;base64,/9j/2Q==', widthMm: 210, heightMm: 297 };
  let finish!: (value: typeof letterhead) => void; jest.mocked(importLetterhead).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const view = render(<DocumentTemplateSettings />); await screen.findByDisplayValue('Firm A');
  fireEvent.change(screen.getByLabelText('Eigenes Briefpapier laden'), { target: { files: [new File(['test'], 'alt.pdf', { type: 'application/pdf' })] } }); await waitFor(() => expect(importLetterhead).toHaveBeenCalled());
  mockOrganization = 'b'; jest.mocked(documentTemplatesApi.get).mockResolvedValue(profile('Firm B')); view.rerender(<DocumentTemplateSettings />); await screen.findByDisplayValue('Firm B'); await act(async () => finish(letterhead)); expect(screen.queryByText('Aktiv: Old company sheet')).not.toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Vorlage zentral speichern' })).toBeEnabled(); expect(documentTemplatesApi.save).not.toHaveBeenCalled();
});

it('does not repeat an atomic operation after leaving the settings', async () => {
  const letterhead = { name: 'Own sheet', dataUrl: 'data:image/jpeg;base64,/9j/2Q==', widthMm: 210, heightMm: 297 };
  jest.mocked(documentTemplatesApi.get).mockResolvedValue({ ...profile(), template: { ...profile().template, letterhead } });
  let finish!: (value: ReturnType<typeof companyProfiles>) => void; jest.mocked(documentTemplatesApi.saveCompanyStationery).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = render(<DocumentTemplateSettings />); fireEvent.click(await screen.findByRole('button', { name: 'Briefpapier für alle Belegarten speichern' })); await waitFor(() => expect(documentTemplatesApi.saveCompanyStationery).toHaveBeenCalledTimes(1)); view.unmount(); await act(async () => finish(companyProfiles())); expect(documentTemplatesApi.saveCompanyStationery).toHaveBeenCalledTimes(1); expect(documentTemplatesApi.save).not.toHaveBeenCalled();
});

it('ignores a late save after an A B A company change', async () => {
  let finish!: (value: TemplateProfile) => void; jest.mocked(documentTemplatesApi.save).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = render(<DocumentTemplateSettings />); await screen.findByDisplayValue('Firm A'); fireEvent.click(screen.getByRole('button', { name: 'Vorlage zentral speichern' }));
  mockOrganization = 'b'; jest.mocked(documentTemplatesApi.get).mockResolvedValue(profile('Firm B')); view.rerender(<DocumentTemplateSettings />); await screen.findByDisplayValue('Firm B');
  mockOrganization = 'a'; jest.mocked(documentTemplatesApi.get).mockResolvedValue(profile('Neu geladen A')); view.rerender(<DocumentTemplateSettings />); await screen.findByDisplayValue('Neu geladen A'); await act(async () => finish(profile('Alte Rueckmeldung A'))); expect(screen.getByDisplayValue('Neu geladen A')).toBeInTheDocument(); expect(screen.queryByDisplayValue('Alte Rueckmeldung A')).not.toBeInTheDocument();
});

it('ignores an override load after an A B A document scope change', async () => {
  let finish!: (value: TemplateProfile) => void; jest.mocked(documentTemplatesApi.get).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const change = jest.fn();
  const surface = (customerId: string) => <DocumentTemplateOverrideEditor kind="quote" customerId={customerId} scopeKey="firm-a" onChange={change} />;
  const view = render(surface('c1')); fireEvent.click(screen.getByRole('button', { name: 'Texte und Abstände für diesen Beleg anpassen' })); await waitFor(() => expect(documentTemplatesApi.get).toHaveBeenCalledTimes(1)); view.rerender(surface('c2')); view.rerender(surface('c1')); await act(async () => finish(profile('Old template'))); expect(change).not.toHaveBeenCalled();
});

it('does not insert an override response after the editor unmounts', async () => {
  let finish!: (value: TemplateProfile) => void; jest.mocked(documentTemplatesApi.get).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const change = jest.fn();
  const view = render(<DocumentTemplateOverrideEditor kind="quote" scopeKey="firm-a" onChange={change} />); fireEvent.click(screen.getByRole('button', { name: 'Texte und Abstände für diesen Beleg anpassen' })); await waitFor(() => expect(documentTemplatesApi.get).toHaveBeenCalledTimes(1)); view.unmount(); await act(async () => finish(profile())); expect(change).not.toHaveBeenCalled();
});

it('does not insert an old override after the document was disabled and enabled again', async () => {
  let finish!: (value: TemplateProfile) => void; jest.mocked(documentTemplatesApi.get).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const change = jest.fn();
  const surface = (disabled: boolean) => <DocumentTemplateOverrideEditor kind="quote" scopeKey="firm-a" disabled={disabled} onChange={change} />;
  const view = render(surface(false)); fireEvent.click(screen.getByRole('button', { name: 'Texte und Abstände für diesen Beleg anpassen' })); await waitFor(() => expect(documentTemplatesApi.get).toHaveBeenCalledTimes(1)); view.rerender(surface(true)); view.rerender(surface(false)); await act(async () => finish(profile())); expect(change).not.toHaveBeenCalled();
});

const withPaper = () => {
  const letterhead = { name: 'Own sheet', dataUrl: 'data:image/png;base64,AAAA', widthMm: 210, heightMm: 297 };
  jest.mocked(documentTemplatesApi.get).mockResolvedValue({ ...profile(), template: { ...profile().template, letterhead } });
};
it('keeps an atomic operation single and locked until acknowledgement', async () => {
  withPaper(); let finish!: (value: ReturnType<typeof companyProfiles>) => void; jest.mocked(documentTemplatesApi.saveCompanyStationery).mockImplementation(() => new Promise(resolve => { finish = resolve; })); render(<DocumentTemplateSettings />);
  const action = await screen.findByRole('button', { name: 'Briefpapier für alle Belegarten speichern' }); fireEvent.click(action); fireEvent.click(action); expect(documentTemplatesApi.saveCompanyStationery).toHaveBeenCalledTimes(1); expect(action).toBeDisabled(); expect(screen.getByRole('button', { name: 'Wird gespeichert…' })).toBeDisabled(); expect(screen.getByLabelText('Belegart der Vorlage')).toBeDisabled();
  await act(async () => finish(companyProfiles())); expect(await screen.findByText(/gemeinsam gespeichert/)).toBeInTheDocument(); expect(action).toBeEnabled();
});
it('requires a deliberate reload after a confirmed conflict without losing the draft', async () => {
  withPaper(); jest.mocked(documentTemplatesApi.saveCompanyStationery).mockRejectedValueOnce(new ApiError('private_conflict', 409, 'document_template_version_conflict')); render(<DocumentTemplateSettings />);
  fireEvent.click(await screen.findByRole('button', { name: 'Briefpapier für alle Belegarten speichern' })); expect(await screen.findByRole('alert')).toHaveTextContent('Keine Vorlage übernommen'); expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('Text vor den Positionen')).toHaveValue('Firm A'); expect(screen.getByRole('button', { name: 'Briefpapier für alle Belegarten speichern' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherte Vorlage neu laden' })); await screen.findByDisplayValue('Firm A'); expect(screen.getByRole('button', { name: 'Briefpapier für alle Belegarten speichern' })).toBeEnabled(); expect(documentTemplatesApi.saveCompanyStationery).toHaveBeenCalledTimes(1);
});
it('does not retry or falsely report rollback after an unconfirmed response', async () => {
  withPaper(); jest.mocked(documentTemplatesApi.saveCompanyStationery).mockRejectedValueOnce(new Error('private_network')); render(<DocumentTemplateSettings />); await screen.findByDisplayValue('Firm A'); fireEvent.change(screen.getByLabelText('Text vor den Positionen'), { target: { value: 'Eigener noch offener Text' } }); fireEvent.click(screen.getByRole('button', { name: 'Briefpapier für alle Belegarten speichern' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('nicht bestätigt'); expect(screen.getByRole('alert')).not.toHaveTextContent('private_network'); expect(screen.getByRole('alert')).not.toHaveTextContent('Keine Vorlage übernommen'); expect(documentTemplatesApi.saveCompanyStationery).toHaveBeenCalledTimes(1);
  jest.mocked(window.confirm).mockReturnValueOnce(false); fireEvent.click(screen.getByRole('button', { name: 'Gespeicherte Vorlage neu laden' })); expect(documentTemplatesApi.get).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Text vor den Positionen')).toHaveValue('Eigener noch offener Text');
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherte Vorlage neu laden' })); await screen.findByDisplayValue('Firm A'); expect(documentTemplatesApi.get).toHaveBeenCalledTimes(2); expect(documentTemplatesApi.saveCompanyStationery).toHaveBeenCalledTimes(1);
});
it('protects unsaved input before changing the document kind', async () => {
  render(<DocumentTemplateSettings />); await screen.findByDisplayValue('Firm A'); fireEvent.change(screen.getByLabelText('Text vor den Positionen'), { target: { value: 'Eigener Entwurf' } }); jest.mocked(window.confirm).mockReturnValueOnce(false);
  fireEvent.change(screen.getByLabelText('Belegart der Vorlage'), { target: { value: 'invoice' } }); expect(screen.getByLabelText('Belegart der Vorlage')).toHaveValue('quote'); expect(screen.getByLabelText('Text vor den Positionen')).toHaveValue('Eigener Entwurf'); expect(documentTemplatesApi.get).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('Belegart der Vorlage'), { target: { value: 'invoice' } }); await waitFor(() => expect(documentTemplatesApi.get).toHaveBeenLastCalledWith('invoice', undefined));
});
it('keeps an unconfirmed ordinary save out of blind retries too', async () => {
  jest.mocked(documentTemplatesApi.save).mockRejectedValueOnce(new Error('timeout')); render(<DocumentTemplateSettings />); await screen.findByDisplayValue('Firm A'); fireEvent.click(screen.getByRole('button', { name: 'Vorlage zentral speichern' })); expect(await screen.findByRole('alert')).toHaveTextContent('nicht bestätigt'); expect(screen.getByRole('button', { name: 'Vorlage zentral speichern' })).toBeDisabled(); expect(documentTemplatesApi.save).toHaveBeenCalledTimes(1);
});
