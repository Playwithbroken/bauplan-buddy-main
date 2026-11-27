import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TextEncoder, TextDecoder } from 'node:util';
import { BankStatementImportDialog } from './BankStatementImportDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { ApiError } from '@/services/apiClient';
import { getBankImport, getBankImportReconciliation, importBankStatement, listBankImports, previewBankStatement } from '@/services/api/bankStatementApi';
import { bookCamtCustomerReceipt, bookCamtSupplierPayment, checkCamtSupplierDiscount, getCamtDetailReview, saveCamtDetailDecision, type CamtDetailReview } from '@/services/api/bankCamtDetailApi';
import { reverseInvoiceReceipt, type InvoicePayments } from '@/services/api/invoicePaymentsApi';
import { bankImportFixture, bankPreviewFixture, bankSourceFixture } from '@/services/api/bankStatementApi.fixture';
import { listBankProfiles } from '@/services/api/bankCsvProfileApi';
import { bankProfileFixture } from '@/services/api/bankCsvProfileApi.fixture';
import { checkSupplierAllocation, getSupplierBankReview, writeSupplierAllocation, writeSupplierPayment, type SupplierAllocationGroup, type SupplierAllocationReview, type SupplierBankPayment, type SupplierBankReview } from '@/services/api/supplierBankReviewApi';
import { confirmSupplierPayable, getManagementDocument, type ManagementDocument } from '@/services/api/managementReportApi';
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
jest.mock('@/services/api/bankCsvProfileApi', () => ({ ...jest.requireActual('@/services/api/bankCsvProfileApi'), listBankProfiles: jest.fn(), createBankProfile: jest.fn() }));
jest.mock('./BankPaymentMatchDialog', () => ({ BankPaymentMatchDialog: ({ entryId, onClose }: { entryId: string; onClose: () => void }) => <section aria-label="Zuordnungsprüfung"><p>{entryId}</p><button onClick={onClose}>Zur Importliste</button></section> }));
jest.mock('@/services/api/bankStatementApi', () => ({ ...jest.requireActual('@/services/api/bankStatementApi'), getBankImport: jest.fn(), getBankImportReconciliation: jest.fn(), importBankStatement: jest.fn(), listBankImports: jest.fn(), previewBankStatement: jest.fn() }));
jest.mock('@/services/api/bankCamtDetailApi', () => ({ bookCamtCustomerReceipt: jest.fn(), bookCamtSupplierPayment: jest.fn(), checkCamtSupplierDiscount: jest.fn(), getCamtDetailReview: jest.fn(), saveCamtDetailDecision: jest.fn() }));
jest.mock('@/services/api/invoicePaymentsApi', () => ({ ...jest.requireActual('@/services/api/invoicePaymentsApi'), reverseInvoiceReceipt: jest.fn() }));
jest.mock('@/services/api/supplierBankReviewApi', () => ({ ...jest.requireActual('@/services/api/supplierBankReviewApi'), getSupplierBankReview: jest.fn(), writeSupplierPayment: jest.fn(), checkSupplierAllocation: jest.fn(), writeSupplierAllocation: jest.fn() }));
jest.mock('@/services/api/managementReportApi', () => ({ getManagementDocument: jest.fn(), confirmSupplierPayable: jest.fn() }));
jest.mock('./InvoicePdfControls', () => ({ __esModule: true, default: () => null }));
const props = { organizationId: 'org-a', onClose: jest.fn() };
const view = () => <DialogManagerProvider><BankStatementImportDialog {...props} /></DialogManagerProvider>;
beforeEach(() => {
  jest.resetAllMocks(); Object.assign(globalThis, { TextDecoder });
  Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: jest.fn(() => 'bank-import-test-uuid') });
  (listBankImports as jest.Mock).mockResolvedValue({ schemaVersion: 1, organizationId: 'org-a', page: 0, total: 0, imports: [] });
  (listBankProfiles as jest.Mock).mockResolvedValue([]);
  (previewBankStatement as jest.Mock).mockResolvedValue(bankPreviewFixture());
  (importBankStatement as jest.Mock).mockResolvedValue({ data: bankImportFixture(), replayed: false });
  jest.mocked(getBankImportReconciliation).mockImplementation(async saved => saved.entries.map(entry => ({
    entryId: entry.entryId!, confirmedAmount: '0.00', remainingAmount: entry.amount.replace(/^-/, ''),
  })));
});
it('filters a saved import by live remaining amounts and retains the search after returning from review', async () => {
  const saved = bankImportFixture();
  const original = saved.entries[0];
  const fixture = { ...saved, rowCount: 2, newCount: 2, creditsAmount: '75.00', entries: [
    { ...original, entryId: 'open-entry', bookingId: 'TX-REPAIR', purpose: 'RE-101 Reparatur', amount: '50.00' },
    { ...original, entryId: 'confirmed-entry', bookingId: 'TX-STEEL', purpose: 'RE-102 Stahl', amount: '25.00' },
  ] };
  jest.mocked(listBankImports).mockResolvedValue({ schemaVersion: 1, organizationId: 'org-a', page: 0, total: 1, imports: [fixture] });
  jest.mocked(getBankImport).mockResolvedValue(fixture);
  jest.mocked(getBankImportReconciliation)
    .mockResolvedValueOnce([
      { entryId: 'open-entry', confirmedAmount: '20.00', remainingAmount: '30.00' },
      { entryId: 'confirmed-entry', confirmedAmount: '25.00', remainingAmount: '0.00' },
    ])
    .mockResolvedValue([
      { entryId: 'open-entry', confirmedAmount: '50.00', remainingAmount: '0.00' },
      { entryId: 'confirmed-entry', confirmedAmount: '25.00', remainingAmount: '0.00' },
    ]);
  render(view());
  fireEvent.click(await screen.findByRole('button', { name: 'Import ansehen' }));
  expect(await screen.findByText(/20,00.*bestätigt.*Rest 30,00/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Abgleichstand'), { target: { value: 'remaining' } });
  expect(screen.queryByText('RE-102 Stahl')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Buchung suchen'), { target: { value: 'reparatur' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zuordnung prüfen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Zur Importliste' }));
  expect(await screen.findByText('Keine Buchungen für diese Auswahl.')).toBeInTheDocument();
  expect(screen.getByLabelText('Buchung suchen')).toHaveValue('reparatur');
  fireEvent.change(screen.getByLabelText('Abgleichstand'), { target: { value: 'confirmed' } });
  expect(screen.getByText('RE-101 Reparatur')).toBeInTheDocument();
  expect(screen.queryByText('RE-102 Stahl')).not.toBeInTheDocument();
});
it('switching CSV profiles invalidates the reviewed file and binds the next preview to the chosen immutable definition', async () => {
  const profile = bankProfileFixture(); (listBankProfiles as jest.Mock).mockResolvedValue([profile]);
  render(view()); await preview(); fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.change(screen.getByLabelText('Spaltenprofil'), { target: { value: profile.id } });
  expect(screen.queryByRole('button', { name: 'Zur Prüfung in der Firma speichern' })).not.toBeInTheDocument();
  (previewBankStatement as jest.Mock).mockResolvedValue({ ...bankPreviewFixture(), profile: { id: profile.id, name: profile.name, sha256: profile.sha256 } });
  fireEvent.click(screen.getByRole('button', { name: 'Datei prüfen – noch nicht speichern' })); await screen.findByText(`Gelesen mit: ${profile.name}`);
  expect(previewBankStatement).toHaveBeenLastCalledWith('org-a', { ...bankSourceFixture, profileId: profile.id, expectedProfileSha256: profile.sha256 });
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Zur Prüfung in der Firma speichern' }));
  await screen.findByLabelText('Gespeicherter Import'); expect((importBankStatement as jest.Mock).mock.calls[0][1].profileId).toBe(profile.id);
});
async function preview() {
  fireEvent.change(screen.getByLabelText('IBAN des importierten Kontos'), { target: { value: bankSourceFixture.accountIban } });
  const file = { name: 'labor.csv', size: 200, arrayBuffer: async () => new TextEncoder().encode(bankSourceFixture.sourceCsv).buffer };
  fireEvent.change(screen.getByLabelText('Bankdatei · CSV oder CAMT'), { target: { files: [file] } });
  await screen.findByText('Gewählt: labor.csv'); fireEvent.click(screen.getByRole('button', { name: 'Datei prüfen – noch nicht speichern' }));
  await screen.findByText('2. Vorschau prüfen und bestätigen');
}
it('requires preview and an explicit review-only confirmation; importing cannot mark an invoice paid', async () => {
  render(view()); await preview();
  const scrollTo = jest.fn(); Object.defineProperty(screen.getByLabelText('Bankdatei importieren').parentElement!, 'scrollTo', { configurable: true, value: scrollTo });
  const submit = screen.getByRole('button', { name: 'Zur Prüfung in der Firma speichern' }); expect(submit).toBeDisabled(); expect(importBankStatement).not.toHaveBeenCalled();
  expect(screen.getByText(/Noch keine|Keine Bankverbindung/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(submit);
  await screen.findByText('Zur Prüfung gespeichert. Rechnungen und Zahlungsstände wurden nicht verändert.');
  expect(importBankStatement).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Gespeicherter Import')).toBeInTheDocument(); expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
});
it('editing the account invalidates a previously checked file and its confirmation', async () => {
  render(view()); await preview(); fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.change(screen.getByLabelText('IBAN des importierten Kontos'), { target: { value: 'another' } });
  expect(screen.queryByRole('button', { name: 'Zur Prüfung in der Firma speichern' })).not.toBeInTheDocument(); expect(importBankStatement).not.toHaveBeenCalled();
});
it('keeps one bank movement and records a reviewed CAMT detail association separately', async () => {
  const fixture = bankImportFixture();
  const camt = {
    ...fixture, sourceFormat: 'CAMT_053' as const, fileName: 'konto.xml', creditsAmount: '0.00', debitsAmount: '-30.00',
    entries: [{
      ...fixture.entries[0], name: '', purpose: '', amount: '-30.00',
      camtBatch: { detailStatus: 'partial' as const, transactionCount: 3, details: [
        { amount: '-10.00', name: 'Stahlhandel', purpose: 'RE-20' },
        { amount: '-15.00', name: 'Lackiererei', purpose: 'RE-21' },
        { amount: null, name: '', purpose: 'RE-22' },
      ] },
    }],
  };
  const original = '\uFEFF<?xml version="1.0"?><Document/>';
  const file = { name: camt.fileName, size: original.length, arrayBuffer: async () => new TextEncoder().encode(original).buffer };
  const profile = bankProfileFixture();
  jest.mocked(listBankProfiles).mockResolvedValue([profile]);
  jest.mocked(previewBankStatement).mockResolvedValue(camt);
  jest.mocked(importBankStatement).mockResolvedValue({ data: camt, replayed: false });
  render(view());
  await screen.findByRole('option', { name: profile.name });
  fireEvent.change(await screen.findByLabelText('Spaltenprofil'), { target: { value: profile.id } });
  fireEvent.change(screen.getByLabelText('IBAN des importierten Kontos'), { target: { value: camt.accountIban } });
  fireEvent.change(screen.getByLabelText('Bankdatei · CSV oder CAMT'), { target: { files: [file] } });
  await screen.findByText('Gewählt: konto.xml');
  expect(screen.queryByLabelText('Spaltenprofil')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Datei prüfen – noch nicht speichern' }));
  await screen.findByText(/stimmt mit der XML-Datei überein/);
  expect(screen.getByText('Gelesen mit: camt.053 · Version 08')).toBeInTheDocument();
  expect(screen.getByText('1 Buchung · 1 neu · 0 bereits vorhanden')).toBeInTheDocument();
  expect(screen.getByText('Teilweise aufgeschlüsselt · 3 Einzelumsätze laut Bank')).toBeInTheDocument();
  const details = screen.getByText('Einzelumsätze anzeigen (3)').closest('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  expect(await screen.findByText('Lackiererei')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Belegzuordnung für Einzelumsatz/ })).not.toBeInTheDocument();
  const expected = { accountIban: camt.accountIban, fileName: camt.fileName, sourceXml: original };
  expect(previewBankStatement).toHaveBeenCalledWith('org-a', expected);
  const save = screen.getByRole('button', { name: 'Zur Prüfung in der Firma speichern' });
  expect(save).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(save);
  await screen.findByLabelText('Gespeicherter Import');
  expect(importBankStatement).toHaveBeenCalledWith('org-a', expected, camt.sourceSha256, expect.any(String));
  expect(screen.getByText('Bank-Sammelposten')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Zuordnung prüfen' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Lieferantenrechnung prüfen' })).not.toBeInTheDocument();
  const savedDetails = screen.getByText('Einzelumsätze anzeigen (3)').closest('details')!;
  savedDetails.open = true;
  fireEvent(savedDetails, new Event('toggle'));
  const scope = { organizationId: 'org-a', entryId: 'entry-1', detailNumber: 2, contentSha256: camt.entries[0].contentSha256, documentType: 'SUPPLIER' as const };
  const candidate = { id: 'invoice-21', invoiceNumber: 'RE-21', partyName: 'Lackiererei', date: '2026-10-03', amount: '15.00', sha256: 'a'.repeat(64), nameMatches: true, referenceInPurpose: true };
  const initial: CamtDetailReview = { ...scope, schemaVersion: 1, revision: 0, history: [], candidates: [candidate], candidatesTruncated: false };
  const linked = { ...initial, revision: 1, candidates: [], history: [{ id: 'link-1', revision: 1, kind: 'LINK' as const, documentId: candidate.id,
    invoiceNumber: candidate.invoiceNumber, partyName: candidate.partyName, reason: 'Beleg geprüft', recordedBy: 'manager-id', createdAt: fixture.createdAt }] };
  jest.mocked(getCamtDetailReview).mockResolvedValue(initial);
  jest.mocked(saveCamtDetailDecision).mockResolvedValueOnce(linked);
  expect(await screen.findByText('Betrag fehlt')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Belegzuordnung für Einzelumsatz 3 öffnen' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Belegzuordnung für Einzelumsatz 2 öffnen' }));
  fireEvent.click(await screen.findByRole('radio', { name: /RE-21/ }));
  expect(getCamtDetailReview).toHaveBeenCalledWith(scope, '');
  const confirm = screen.getByRole('button', { name: 'Zuordnung speichern' });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Begründung'), { target: { value: 'Beleg geprüft' } });
  fireEvent.click(confirm);
  await screen.findByText('Belegzuordnung gespeichert.');
  expect(saveCamtDetailDecision).toHaveBeenCalledWith(scope, 0, { confirmation: 'LINK_CAMT_DETAIL', documentId: candidate.id, expectedTargetSha256: candidate.sha256, reason: 'Beleg geprüft' });
  jest.mocked(saveCamtDetailDecision).mockRejectedValueOnce(new ApiError('Conflict', 409, '409'));
  fireEvent.change(screen.getByLabelText('Begründung'), { target: { value: 'Falscher Beleg' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zuordnung aufheben' }));
  await screen.findByText(/Lade den aktuellen Stand/);
  expect(screen.queryByRole('button', { name: 'Zuordnung aufheben' })).not.toBeInTheDocument();
  const reviewed: CamtDetailReview = { ...linked, supplierReview: { linkId: 'link-1', invoiceId: candidate.id,
    bookingId: camt.entries[0].bookingId, bookingDate: camt.entries[0].bookingDate, amount: '15.00', payableAmount: '15.00',
    fingerprint: 'c'.repeat(64), activePaymentId: null, blockedReason: null, canReverse: false } };
  const paid: CamtDetailReview = { ...reviewed, supplierReview: { ...reviewed.supplierReview!, fingerprint: null, activePaymentId: 'payment-1', blockedReason: 'already_recorded', canReverse: true } };
  jest.mocked(getCamtDetailReview).mockResolvedValue(reviewed);
  jest.mocked(bookCamtSupplierPayment).mockResolvedValue(paid);
  fireEvent.click(screen.getByRole('button', { name: 'Stand neu laden' }));
  expect(await screen.findByText('Zugeordnete Rechnung')).toBeInTheDocument();
  expect(screen.getByText(/Bestätigter Zahlbetrag 15,00/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Begründung'), { target: { value: 'Zahlbetrag geprüft' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zahlung erfassen' }));
  await screen.findByText('Lieferantenzahlung erfasst.');
  expect(bookCamtSupplierPayment).toHaveBeenCalledWith(scope, reviewed.supplierReview, 'Zahlbetrag geprüft', expect.any(String));
  expect(screen.queryByRole('button', { name: 'Zuordnung aufheben' })).not.toBeInTheDocument();
  jest.mocked(writeSupplierPayment).mockResolvedValueOnce({ camtDetailNumber: 2 } as SupplierBankPayment);
  fireEvent.change(screen.getByLabelText('Begründung'), { target: { value: 'Zahlung korrigiert' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zahlung korrigieren' }));
  await screen.findByText('Zahlung korrigiert.');
  expect(writeSupplierPayment).toHaveBeenCalledWith('org-a', { id: 'entry-1', bookingId: reviewed.supplierReview!.bookingId,
    bookingDate: reviewed.supplierReview!.bookingDate, amount: '-15.00' }, {
    kind: 'reverse', payment: { id: 'payment-1', invoiceId: candidate.id }, reason: 'Zahlung korrigiert',
  }, expect.any(String));
  expect(screen.getByRole('button', { name: 'Zuordnung aufheben' })).toBeInTheDocument();
});
it('blocks booking for edited discount terms and reverses the checked CAMT allocation', async () => {
  const fixture = bankImportFixture();
  const row = { ...fixture.entries[0], amount: '-100.00', camtBatch: { detailStatus: 'complete' as const, transactionCount: 2, details: [
    { amount: '-98.00', name: 'Stahlhandel', purpose: 'SUP-1' }, { amount: '-2.00', name: 'Anderer Lieferant', purpose: 'SUP-2' },
  ] } };
  const saved = { ...fixture, sourceFormat: 'CAMT_053' as const, fileName: 'sammelposten.xml', creditsAmount: '0.00', debitsAmount: '-100.00', entries: [row] };
  jest.mocked(listBankImports).mockResolvedValue({ schemaVersion: 1, organizationId: 'org-a', page: 0, total: 1, imports: [saved] });
  jest.mocked(getBankImport).mockResolvedValue(saved);
  const scope = { organizationId: 'org-a', entryId: 'entry-1', detailNumber: 1, contentSha256: row.contentSha256, documentType: 'SUPPLIER' as const };
  const supplierReview = { linkId: 'link-1', invoiceId: 'supplier-1', amount: '98.00', bookingId: row.bookingId, bookingDate: row.bookingDate,
    payableAmount: '100.00', openAmount: '100.00', openAfterAmount: '2.00', blockedReason: null, fingerprint: 'c'.repeat(64),
    activePaymentId: null, activeAllocationId: null, canReverse: false };
  const initial: CamtDetailReview = { ...scope, schemaVersion: 1, revision: 1, history: [
    { id: 'link-1', revision: 1, kind: 'LINK', documentId: 'supplier-1', invoiceNumber: 'SUP-1', partyName: 'Stahlhandel', reason: 'Beleg geprüft', recordedBy: 'manager-id', createdAt: fixture.createdAt },
  ], candidates: [], candidatesTruncated: false, supplierReview };
  const terms = { percent: '2.00', baseAmount: '100.00', deadline: row.bookingDate, confirmedOnOriginal: true as const };
  const checked: CamtDetailReview = { ...initial, supplierReview: { ...supplierReview, openAfterAmount: '0.00', fingerprint: 'd'.repeat(64), discount: {
    terms, status: 'matches', discountAmount: '2.00', expectedPayment: '98.00', difference: '0.00',
  } } };
  const paid: CamtDetailReview = { ...initial, supplierReview: { ...supplierReview, openAmount: '0.00', openAfterAmount: null,
    activeAllocationId: 'alloc-1', bookedDiscountAmount: '2.00', blockedReason: 'already_recorded', fingerprint: null, canReverse: true } };
  jest.mocked(getCamtDetailReview).mockResolvedValue(initial);
  jest.mocked(checkCamtSupplierDiscount).mockResolvedValue(checked);
  jest.mocked(bookCamtSupplierPayment).mockResolvedValue(paid);
  jest.mocked(writeSupplierAllocation).mockResolvedValue({ camtDetailNumber: 1, lines: [{ invoiceId: 'supplier-1' }] } as SupplierAllocationGroup);
  render(view());
  fireEvent.click(await screen.findByRole('button', { name: 'Import ansehen' }));
  const details = (await screen.findByText('Einzelumsätze anzeigen (2)')).closest('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  fireEvent.click(await screen.findByRole('button', { name: 'Belegzuordnung für Einzelumsatz 1 öffnen' }));
  expect(await screen.findByText(/Nach Buchung 2,00/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Skonto erfassen' }));
  fireEvent.change(screen.getByLabelText('Begründung'), { target: { value: 'Bankbetrag geprüft' } });
  const book = screen.getByRole('button', { name: 'Zahlung erfassen' });
  expect(book).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Skontosatz in %'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Skontofrist'), { target: { value: row.bookingDate } });
  expect(screen.getByRole('button', { name: 'Skonto prüfen' })).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Bedingungen am Rechnungsoriginal geprüft' }));
  fireEvent.click(screen.getByRole('button', { name: 'Skonto prüfen' }));
  await screen.findByText(/Nach Buchung 0,00/);
  expect(checkCamtSupplierDiscount).toHaveBeenCalledWith(scope, supplierReview, terms);
  expect(book).toBeEnabled();
  fireEvent.change(screen.getByLabelText('Skontosatz in %'), { target: { value: '3' } });
  expect(book).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Skontosatz in %'), { target: { value: '2' } });
  fireEvent.click(book);
  await screen.findByText(/Gebuchtes Skonto 2,00/);
  expect(bookCamtSupplierPayment).toHaveBeenCalledWith(scope, checked.supplierReview, 'Bankbetrag geprüft', expect.any(String));
  expect(screen.queryByRole('button', { name: 'Zuordnung aufheben' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Begründung'), { target: { value: 'Zahlung korrigiert' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zahlung korrigieren' }));
  await screen.findByText('Zahlung korrigiert.');
  expect(writeSupplierAllocation).toHaveBeenCalledWith('org-a', { id: 'entry-1', bookingId: row.bookingId, bookingDate: row.bookingDate, amount: '-98.00' },
    { kind: 'reverse', group: { id: 'alloc-1' }, reason: 'Zahlung korrigiert' }, expect.any(String));
});
it('books and reverses the customer payment only for the reviewed CAMT detail', async () => {
  const fixture = bankImportFixture();
  const row = { ...fixture.entries[0], amount: '40.00', camtBatch: { detailStatus: 'complete' as const, transactionCount: 2, details: [
    { amount: '25.00', name: 'Baupartner', purpose: 'RE-1' },
    { amount: '15.00', name: 'Anderer Kunde', purpose: 'RE-2' },
  ] } };
  const saved = { ...fixture, sourceFormat: 'CAMT_053' as const, fileName: 'sammelposten.xml', creditsAmount: '40.00', entries: [row] };
  jest.mocked(listBankImports).mockResolvedValue({ schemaVersion: 1, organizationId: 'org-a', page: 0, total: 1, imports: [saved] });
  jest.mocked(getBankImport).mockResolvedValue(saved);
  const scope = { organizationId: 'org-a', entryId: 'entry-1', detailNumber: 1, contentSha256: row.contentSha256, documentType: 'CUSTOMER' as const };
  const initial: CamtDetailReview = { ...scope, schemaVersion: 1, revision: 1, history: [
    { id: 'link-1', revision: 1, kind: 'LINK', documentId: 'invoice-1', invoiceNumber: 'RE-1', partyName: 'Baupartner', reason: 'Beleg geprüft', recordedBy: 'manager-id', createdAt: fixture.createdAt },
  ], candidates: [], candidatesTruncated: false, receiptReview: {
    linkId: 'link-1', invoiceId: 'invoice-1', amount: '25.00', bookingDate: '2026-10-03', balanceAmount: '50.00', balanceAfterAmount: '25.00',
    blockedReason: null, fingerprint: 'c'.repeat(64), activePaymentId: null, canReverse: false,
  } };
  const booked: CamtDetailReview = { ...initial, receiptReview: { ...initial.receiptReview!, balanceAmount: '25.00', balanceAfterAmount: null,
    blockedReason: 'already_recorded', fingerprint: null, activePaymentId: 'payment-1', canReverse: true } };
  jest.mocked(getCamtDetailReview).mockResolvedValue(initial);
  jest.mocked(bookCamtCustomerReceipt).mockResolvedValue(booked);
  jest.mocked(reverseInvoiceReceipt).mockResolvedValue({ entries: [{ id: 'payment-1', reversed: true }] } as InvoicePayments);
  render(view());
  fireEvent.click(await screen.findByRole('button', { name: 'Import ansehen' }));
  const details = (await screen.findByText('Einzelumsätze anzeigen (2)')).closest('details')!;
  details.open = true;
  fireEvent(details, new Event('toggle'));
  fireEvent.click(await screen.findByRole('button', { name: 'Belegzuordnung für Einzelumsatz 1 öffnen' }));
  const book = await screen.findByRole('button', { name: 'Zahlung erfassen' });
  expect(book).toBeDisabled();
  expect(screen.getByText(/Nach Buchung 25,00/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Begründung'), { target: { value: 'Bankumsatz geprüft' } });
  fireEvent.click(book);
  await screen.findByText('Kundenzahlung erfasst.');
  expect(bookCamtCustomerReceipt).toHaveBeenCalledWith(scope, initial.receiptReview, 'Bankumsatz geprüft', expect.any(String));
  expect(screen.queryByRole('button', { name: 'Zuordnung aufheben' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Begründung'), { target: { value: 'Zahlung korrigiert' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zahlung korrigieren' }));
  await screen.findByText('Zahlung korrigiert.');
  expect(reverseInvoiceReceipt).toHaveBeenCalledWith('org-a', 'invoice-1', 'payment-1', 'Zahlung korrigiert', expect.any(String));
  expect(screen.getByRole('button', { name: 'Zuordnung aufheben' })).toBeInTheDocument();
});
it('uncertain storage keeps the same file and key for safe retry and permits closing', async () => {
  (importBankStatement as jest.Mock).mockRejectedValueOnce(new Error('network interruption')).mockResolvedValueOnce({ data: bankImportFixture(), replayed: true });
  render(view()); await preview(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Zur Prüfung in der Firma speichern' }));
  await screen.findByRole('button', { name: 'Speicherung sicher erneut prüfen' }); expect(screen.getByLabelText('IBAN des importierten Kontos')).toBeDisabled();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Schließen', exact: true })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Speicherung sicher erneut prüfen' })); await screen.findByText(/Dieser Import ist bereits gespeichert/);
  expect((importBankStatement as jest.Mock).mock.calls[0]).toEqual((importBankStatement as jest.Mock).mock.calls[1]);
});
it('conflicting booking IDs show a clear blocking error without a false saved state', async () => {
  (importBankStatement as jest.Mock).mockRejectedValueOnce(new ApiError('Conflict', 409, '409', { error: 'bank_booking_id_conflict', row: 2 }));
  render(view()); await preview(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Zur Prüfung in der Firma speichern' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('abweichende Daten'); expect(screen.queryByLabelText('Gespeicherter Import')).not.toBeInTheDocument(); expect(screen.queryByText(/Ausgang der Speicherung/)).not.toBeInTheDocument();
});
it('history retrieves stored evidence; unavailable sources do not appear as an empty successful list', async () => {
  (listBankImports as jest.Mock).mockResolvedValueOnce({ schemaVersion: 1, organizationId: 'org-a', page: 0, total: 1, imports: [bankImportFixture()] }); (getBankImport as jest.Mock).mockResolvedValue(bankImportFixture());
  render(view()); fireEvent.click(await screen.findByRole('button', { name: 'Import ansehen' })); await screen.findByLabelText('Gespeicherter Import');
  expect(getBankImport).toHaveBeenCalledWith('org-a', 'import-1');
  (listBankImports as jest.Mock).mockRejectedValueOnce(new Error('503')); fireEvent.click(screen.getByRole('button', { name: 'Neu laden' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('kein Erfolg')); expect(screen.queryByText('Noch kein Import in dieser Firma.')).not.toBeInTheDocument();
});
it('opens matching only for a stored entry, replacing the import dialog without losing its state', async () => {
  render(view()); await preview(); expect(screen.queryByRole('button', { name: 'Zuordnung prüfen' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Zur Prüfung in der Firma speichern' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Zuordnung prüfen' })); expect(screen.getByLabelText('Zuordnungsprüfung')).toHaveTextContent('entry-1'); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Zur Importliste' })); expect(screen.getByLabelText('Gespeicherter Import')).toBeInTheDocument(); expect(screen.queryByText(/Nicht zugeordnet/)).not.toBeInTheDocument();
});

it('confirms the amount from the supplier original and compares it without offering a payment action', async () => {
  const saved = bankImportFixture();
  const outgoing = { ...saved.entries[0], entryId: 'entry-1', amount: '-119.00', name: 'Werkstoff GmbH', purpose: 'RE-42' };
  (importBankStatement as jest.Mock).mockResolvedValue({ data: { ...saved, creditsAmount: '0.00', debitsAmount: '-119.00', entries: [outgoing] }, replayed: false });
  const review: SupplierBankReview = {
    schemaVersion: 1, organizationId: 'org-a',
    entry: { ...outgoing, id: outgoing.entryId, sourceFileName: saved.fileName, sourceSha256: saved.sourceSha256 },
    filters: { invoiceNumber: null, supplierName: null }, occupiedByCustomerRefund: false, candidatesTruncated: false,
    candidates: [{ id: 'supplier-1', number: 'ER-1', invoiceNumber: 'RE-42', supplierName: 'Werkstoff GmbH', invoiceDate: '2026-10-03', dueDate: '2026-10-15',
      status: 'APPROVED', paidOn: null, netAmount: '100.00', originalAvailable: true, recipientMatches: true, referenceInPurpose: true }],
  };
  const filtered = { ...review, filters: { invoiceNumber: 'RE-42', supplierName: null } };
  (getSupplierBankReview as jest.Mock).mockResolvedValueOnce(review).mockResolvedValueOnce(filtered)
    .mockResolvedValueOnce({ ...filtered, candidates: [{ ...review.candidates[0], payableAmount: '119.00' }] });
  const document: ManagementDocument = {
    schemaVersion: 1, organizationId: 'org-a', type: 'supplier_invoice', id: 'supplier-1', number: 'ER-1', reference: 'RE-42', partnerName: 'Werkstoff GmbH',
    status: 'APPROVED', currency: 'EUR', date: '2026-10-03', dueDate: '2026-10-15', updatedAt: '2026-10-03T12:00:00Z', netAmount: '100.00', taxAmount: null,
    grossAmount: null, taxTreatment: 'STANDARD', taxNote: null, projectName: null, orderNumber: null, customerOrderNumber: null, customerReference: null,
    original: { fileName: 'lieferant-original.pdf', byteSize: 10, sha256: 'c'.repeat(64) }, payableConfirmation: null, canConfirmPayable: true, lines: [], ancillaryCosts: [],
  };
  (getManagementDocument as jest.Mock).mockResolvedValue(document);
  (confirmSupplierPayable as jest.Mock).mockResolvedValue({ amount: '119.00', revision: 1, confirmedAt: '2026-10-03T12:00:00.000Z', reason: null });

  render(view()); await preview();
  const supplierAction = 'Lieferantenrechnung prüfen';
  expect(screen.queryByRole('button', { name: supplierAction })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Zur Prüfung in der Firma speichern' }));
  fireEvent.click(await screen.findByRole('button', { name: supplierAction }));
  expect(await screen.findByLabelText('Bankausgang')).toHaveTextContent(/-119,00/);
  expect(screen.getByLabelText('Belegvorschläge')).toHaveTextContent(/100,00\s*€ netto/);
  expect(screen.getByText('Nummer im Verwendungszweck')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /als bezahlt markieren|buchen/i })).not.toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Genaue Rechnungsnummer'), { target: { value: ' RE-42 ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Belege suchen' }));
  await screen.findByRole('heading', { name: 'Suchergebnisse' });
  expect(getSupplierBankReview).toHaveBeenLastCalledWith('org-a', expect.objectContaining({ id: 'entry-1', bookingId: 'TX1', amount: '-119.00' }), { invoiceNumber: 'RE-42', supplierName: '' }, expect.any(AbortSignal));
  fireEvent.click(screen.getByRole('button', { name: 'Beleg und Original ansehen' }));
  expect(await screen.findByText('lieferant-original.pdf')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Originaldatei herunterladen' })).toBeEnabled();
  expect(getManagementDocument).toHaveBeenCalledWith('supplier_invoice', 'supplier-1', { signal: expect.any(AbortSignal) });
  fireEvent.click(screen.getByRole('button', { name: 'Zahlbetrag erfassen' }));
  const confirm = screen.getByRole('button', { name: 'Zahlbetrag bestätigen' });
  fireEvent.change(screen.getByLabelText('Zahlbetrag in EUR'), { target: { value: '119,00' } });
  expect(confirm).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ich habe den Zahlbetrag im Original geprüft.' }));
  fireEvent.click(confirm);
  await screen.findByText(/Bestätigt · 119,00/);
  expect(confirmSupplierPayable).toHaveBeenCalledWith('org-a', 'supplier-1', { amount: '119.00', expectedRevision: 0, originalSha256: 'c'.repeat(64) }, expect.any(AbortSignal));
  expect(screen.getByRole('button', { name: 'Zahlbetrag korrigieren' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zur Lieferantenprüfung' }));
  expect(await screen.findByRole('heading', { name: 'Suchergebnisse' })).toBeInTheDocument();
  expect(screen.getByLabelText('Belegvorschläge')).toHaveTextContent('Bankbetrag stimmt überein');
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zur Importliste' }));
  expect(screen.getByLabelText('Gespeicherter Import')).toBeInTheDocument();
});

it('records a reviewed supplier transfer and preserves its reasoned reversal in the import history', async () => {
  const saved = bankImportFixture();
  const outgoing = { ...saved.entries[0], entryId: 'entry-1', amount: '-119.00', name: 'Werkstoff GmbH', purpose: 'RE-42' };
  (importBankStatement as jest.Mock).mockResolvedValue({ data: { ...saved, creditsAmount: '0.00', debitsAmount: '-119.00', entries: [outgoing] }, replayed: false });
  const candidate = { id: 'supplier-1', number: 'ER-1', invoiceNumber: 'RE-42', supplierName: 'Werkstoff GmbH', invoiceDate: '2026-10-03', dueDate: '2026-10-15',
    status: 'APPROVED' as const, paidOn: null, netAmount: '100.00', payableAmount: '119.00', originalAvailable: true, recipientMatches: true, referenceInPurpose: true,
    bookingReview: { invoiceVersion: 1, payableRevision: 2 } };
  const initial: SupplierBankReview = {
    schemaVersion: 1, organizationId: 'org-a', entry: { ...outgoing, id: outgoing.entryId, sourceFileName: saved.fileName, sourceSha256: saved.sourceSha256 },
    filters: { invoiceNumber: null, supplierName: null }, occupiedByCustomerRefund: false, candidatesTruncated: false, candidates: [candidate], payments: [], paymentsTruncated: false,
  };
  const payment: SupplierBankPayment = { id: 'payment-1', invoiceId: candidate.id, invoiceNumber: candidate.number, supplierInvoiceNumber: candidate.invoiceNumber, entryId: outgoing.entryId,
    bookingId: outgoing.bookingId, amount: '119.00', paymentDate: outgoing.bookingDate, bookedAt: '2026-10-03T12:00:00.000Z', bookedBy: 'Labor Admin', reversal: null };
  const reason = 'Überweisung gehört zu einem anderen Beleg';
  const reversed = { ...payment, reversal: { reversedAt: '2026-10-03T12:02:00.000Z', reversedBy: 'Labor Admin', reason } };
  jest.mocked(getSupplierBankReview).mockResolvedValueOnce(initial)
    .mockResolvedValueOnce({ ...initial, candidates: [{ ...candidate, status: 'PAID', paidOn: outgoing.bookingDate, bookingReview: null }], payments: [payment], canReversePayment: true })
    .mockResolvedValueOnce({ ...initial, payments: [reversed] });
  jest.mocked(writeSupplierPayment).mockResolvedValueOnce(payment).mockResolvedValueOnce(reversed);
  render(view()); await preview();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Zur Prüfung in der Firma speichern' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Lieferantenrechnung prüfen' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Zahlung erfassen', exact: true }));
  const confirm = screen.getByRole('button', { name: 'Zahlung erfassen', exact: true });
  expect(confirm).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ich habe Empfänger, Zahlbetrag und Rechnung geprüft.' }));
  fireEvent.click(confirm);
  expect(await screen.findByText('Lieferantenzahlung erfasst.')).toBeInTheDocument();
  expect(writeSupplierPayment).toHaveBeenNthCalledWith(1, 'org-a', initial.entry, { kind: 'book', invoiceId: candidate.id, review: candidate.bookingReview, sourceSha256: initial.entry.sourceSha256 }, expect.any(String), expect.any(AbortSignal));
  fireEvent.click(await screen.findByRole('button', { name: 'Zahlungszuordnung aufheben' }));
  const reverse = screen.getByRole('button', { name: 'Aufhebung speichern' });
  expect(reverse).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Grund der Aufhebung'), { target: { value: reason } });
  fireEvent.click(reverse);
  expect(await screen.findByText('Zahlungszuordnung aufgehoben.')).toBeInTheDocument();
  expect(await screen.findByLabelText('Zahlungshistorie')).toHaveTextContent(reason);
  expect(screen.queryByRole('button', { name: 'Zahlungszuordnung aufheben' })).not.toBeInTheDocument();
});

it('checks, books and reverses the verified split of a supplier transfer', async () => {
  const saved = bankImportFixture();
  const outgoing = { ...saved.entries[0], entryId: 'entry-1', amount: '-119.00', name: 'Werkstoff GmbH', purpose: 'RE-42' };
  (importBankStatement as jest.Mock).mockResolvedValue({ data: { ...saved, creditsAmount: '0.00', debitsAmount: '-119.00', entries: [outgoing] }, replayed: false });
  const first = { id: 'supplier-1', number: 'ER-1', invoiceNumber: 'RE-42', supplierName: 'Werkstoff GmbH', invoiceDate: '2026-10-03', dueDate: '2026-10-15',
    status: 'APPROVED' as const, paidOn: null, netAmount: '100.00', payableAmount: '119.00', originalAvailable: true, recipientMatches: true, referenceInPurpose: true };
  const second = { ...first, id: 'supplier-2', number: 'ER-2', invoiceNumber: 'RE-46', payableAmount: '39.00', referenceInPurpose: false };
  const review: SupplierBankReview = { schemaVersion: 1, organizationId: 'org-a', entry: { ...outgoing, id: outgoing.entryId, sourceFileName: saved.fileName, sourceSha256: saved.sourceSha256 },
    filters: { invoiceNumber: null, supplierName: null }, occupiedByCustomerRefund: false, candidatesTruncated: false, candidates: [first] };
  const checked: SupplierAllocationReview = { schemaVersion: 1, organizationId: 'org-a', entryId: review.entry.id, paymentDate: review.entry.bookingDate, sourceSha256: review.entry.sourceSha256,
    bankAmount: '119.00', allocatedAmount: '119.00', bankDifference: '0.00', sameSupplier: true, openAfterAmount: '39.00', fingerprint: 'b'.repeat(64), bookAvailable: true,
    rows: [{ invoiceId: first.id, invoiceNumber: first.invoiceNumber, supplierName: first.supplierName, amount: '100.00', openAmount: '119.00', openAfterAmount: '19.00', issue: null },
      { invoiceId: second.id, invoiceNumber: second.invoiceNumber, supplierName: second.supplierName, amount: '19.00', openAmount: '39.00', openAfterAmount: '20.00', issue: null }] };
  const group: SupplierAllocationGroup = { id: 'group-1', entryId: outgoing.entryId, bookingId: outgoing.bookingId, amount: '119.00', paymentDate: outgoing.bookingDate,
    bookedAt: '2026-10-03T12:00:00.000Z', bookedBy: 'Labor Admin', reversal: null,
    lines: [{ invoiceId: first.id, invoiceNumber: first.number, supplierInvoiceNumber: first.invoiceNumber, amount: '100.00' },
      { invoiceId: second.id, invoiceNumber: second.number, supplierInvoiceNumber: second.invoiceNumber, amount: '19.00' }] };
  const reason = 'Gehört zu anderer Lieferantenrechnung';
  const reversed = { ...group, reversal: { reversedAt: '2026-10-03T13:00:00.000Z', reversedBy: 'Labor Admin', reason } };
  jest.mocked(getSupplierBankReview).mockResolvedValueOnce(review).mockResolvedValueOnce({ ...review, filters: { invoiceNumber: 'RE-46', supplierName: null }, candidates: [second] })
    .mockResolvedValueOnce({ ...review, allocations: [group], canReverseAllocation: true }).mockResolvedValueOnce({ ...review, allocations: [reversed], canReverseAllocation: false });
  jest.mocked(checkSupplierAllocation).mockResolvedValue(checked);
  jest.mocked(writeSupplierAllocation).mockResolvedValueOnce(group).mockResolvedValueOnce(reversed);
  render(view()); await preview();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Zur Prüfung in der Firma speichern' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Lieferantenrechnung prüfen' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Teil- und Sammelzahlung prüfen' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Rechnung auswählen' }), { target: { value: first.id } });
  fireEvent.click(screen.getByRole('button', { name: 'Rechnung hinzufügen' }));
  const firstAmount = screen.getByLabelText(/Betrag für RE-42/);
  expect(firstAmount).toHaveValue('119,00');
  fireEvent.change(firstAmount, { target: { value: '100' } });
  fireEvent.change(screen.getByLabelText('Weitere Rechnung per Nummer suchen'), { target: { value: 'RE-46' } });
  fireEvent.click(screen.getByRole('button', { name: 'Suchen', exact: true }));
  await screen.findByText('1 passende Rechnung zur Auswahl.');
  fireEvent.click(screen.getByRole('button', { name: 'Rechnung hinzufügen' }));
  expect(screen.getByLabelText(/Betrag für RE-46/)).toHaveValue('19,00');
  fireEvent.click(screen.getByRole('button', { name: 'Verteilung prüfen' }));
  expect(await screen.findByLabelText('Geprüfte Verteilung')).toHaveTextContent('Bankbetrag vollständig verteilt');
  expect(screen.getByText(/39,00\s*€ bleiben in der Vorschau offen/)).toBeInTheDocument();
  expect(checkSupplierAllocation).toHaveBeenCalledWith('org-a', review.entry, [{ invoiceId: first.id, amount: '100.00' }, { invoiceId: second.id, amount: '19.00' }], expect.any(AbortSignal));
  expect(writeSupplierPayment).not.toHaveBeenCalled();
  const terms = { percent: '2.00', baseAmount: '119.00', deadline: outgoing.bookingDate, confirmedOnOriginal: true } as const;
  jest.mocked(checkSupplierAllocation).mockResolvedValueOnce({ ...checked, bookAvailable: false, rows: [{ ...checked.rows[0], discount: {
    terms, status: 'amount_mismatch', discountAmount: '2.38', expectedPayment: '116.62', difference: '16.62',
  } }, checked.rows[1]] });
  fireEvent.click(screen.getAllByRole('button', { name: 'Skonto prüfen' })[0]);
  fireEvent.change(screen.getByLabelText('Skontosatz in %'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Skontofrist'), { target: { value: outgoing.bookingDate } });
  const checkButton = screen.getByRole('button', { name: 'Verteilung prüfen' });
  expect(checkButton).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ich habe Satz, Basis und Frist im Original geprüft.' }));
  fireEvent.click(checkButton);
  expect(await screen.findByText(/Zahlbetrag mit Skonto 116,62/)).toBeInTheDocument();
  expect(screen.getByText(/16,62\s*€ unter dem Skontozahlbetrag/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Verteilung buchen' })).not.toBeInTheDocument();
  expect(checkSupplierAllocation).toHaveBeenLastCalledWith('org-a', review.entry, [{ invoiceId: first.id, amount: '100.00', discount: terms }, { invoiceId: second.id, amount: '19.00' }], expect.any(AbortSignal));
  fireEvent.click(screen.getByRole('button', { name: 'Skontoprüfung entfernen' }));
  fireEvent.change(firstAmount, { target: { value: '99' } });
  expect(screen.queryByLabelText('Geprüfte Verteilung')).not.toBeInTheDocument();
  fireEvent.change(firstAmount, { target: { value: '100' } });
  fireEvent.click(screen.getByRole('button', { name: 'Verteilung prüfen' }));
  const book = await screen.findByRole('button', { name: 'Verteilung buchen' });
  expect(book).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ich habe den Bankausgang und die Teilbeträge geprüft.' }));
  fireEvent.click(book);
  expect(await screen.findByText('Zahlungsverteilung gebucht.')).toBeInTheDocument();
  expect(await screen.findByLabelText('Historie der Zahlungsverteilungen')).toHaveTextContent('RE-46');
  fireEvent.click(screen.getByRole('button', { name: 'Verteilung aufheben' }));
  fireEvent.change(screen.getByLabelText('Grund der Aufhebung'), { target: { value: reason } });
  fireEvent.click(screen.getByRole('button', { name: 'Aufhebung speichern' }));
  expect(await screen.findByLabelText('Historie der Zahlungsverteilungen')).toHaveTextContent(reason);
  expect(writeSupplierAllocation).toHaveBeenCalledTimes(2);
});

it('shows the discount booking only after review and displays the booked deduction separately', async () => {
  const saved = bankImportFixture();
  const outgoing = { ...saved.entries[0], entryId: 'entry-1', amount: '-116.62', name: 'Werkstoff GmbH', purpose: 'RE-42' };
  (importBankStatement as jest.Mock).mockResolvedValue({ data: { ...saved, creditsAmount: '0.00', debitsAmount: '-116.62', entries: [outgoing] }, replayed: false });
  const invoice = { id: 'supplier-1', number: 'ER-1', invoiceNumber: 'RE-42', supplierName: 'Werkstoff GmbH', invoiceDate: '2026-10-03', dueDate: '2026-10-15',
    status: 'APPROVED' as const, paidOn: null, netAmount: '100.00', payableAmount: '119.00', originalAvailable: true, recipientMatches: true, referenceInPurpose: true };
  const review: SupplierBankReview = { schemaVersion: 1, organizationId: 'org-a', entry: { ...outgoing, id: outgoing.entryId, sourceFileName: saved.fileName, sourceSha256: saved.sourceSha256 },
    filters: { invoiceNumber: null, supplierName: null }, occupiedByCustomerRefund: false, candidatesTruncated: false, candidates: [invoice] };
  const terms = { percent: '2.00', baseAmount: '119.00', deadline: outgoing.bookingDate, confirmedOnOriginal: true } as const;
  const checked: SupplierAllocationReview = { schemaVersion: 1, organizationId: 'org-a', entryId: review.entry.id, paymentDate: review.entry.bookingDate, sourceSha256: review.entry.sourceSha256,
    bankAmount: '116.62', allocatedAmount: '116.62', bankDifference: '0.00', sameSupplier: true, openAfterAmount: '2.38', fingerprint: 'b'.repeat(64), bookAvailable: true,
    rows: [{ invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, supplierName: invoice.supplierName, amount: '116.62', openAmount: '119.00', openAfterAmount: '2.38', issue: null,
      discount: { terms, status: 'matches', discountAmount: '2.38', expectedPayment: '116.62', difference: '0.00' } }] };
  const group: SupplierAllocationGroup = { id: 'group-1', entryId: outgoing.entryId, bookingId: outgoing.bookingId, amount: '116.62', paymentDate: outgoing.bookingDate,
    bookedAt: '2026-10-03T12:00:00.000Z', bookedBy: 'Labor Admin', reversal: null, lines: [{ invoiceId: invoice.id, invoiceNumber: invoice.number,
      supplierInvoiceNumber: invoice.invoiceNumber, amount: '116.62', discount: { amount: '2.38', percent: '2.00', baseAmount: '119.00', deadline: terms.deadline } }] };
  jest.mocked(getSupplierBankReview).mockResolvedValueOnce(review).mockResolvedValueOnce({ ...review, allocations: [group], canReverseAllocation: true });
  jest.mocked(checkSupplierAllocation).mockResolvedValueOnce(checked);
  jest.mocked(writeSupplierAllocation).mockResolvedValueOnce(group);
  render(view()); await preview();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Zur Prüfung in der Firma speichern' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Lieferantenrechnung prüfen' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Teil- und Sammelzahlung prüfen' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Rechnung auswählen' }), { target: { value: invoice.id } });
  fireEvent.click(screen.getByRole('button', { name: 'Rechnung hinzufügen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Skonto prüfen' }));
  fireEvent.change(screen.getByLabelText('Skontosatz in %'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Skontofrist'), { target: { value: outgoing.bookingDate } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ich habe Satz, Basis und Frist im Original geprüft.' }));
  fireEvent.click(screen.getByRole('button', { name: 'Verteilung prüfen' }));
  const book = await screen.findByRole('button', { name: 'Verteilung mit Skonto buchen' });
  expect(book).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Ich bestätige den Bankausgang und die angezeigten Skontoabzüge.' }));
  fireEvent.click(book);
  expect(await screen.findByText('Zahlungsverteilung mit Skonto gebucht.')).toBeInTheDocument();
  const history = await screen.findByLabelText('Historie der Zahlungsverteilungen');
  expect(history).toHaveTextContent(/Überwiesen 116,62/);
  expect(history).toHaveTextContent(/Skonto 2,38/);
  expect(writeSupplierAllocation).toHaveBeenCalledWith('org-a', review.entry, { kind: 'book', preview: checked, allocations: [{ invoiceId: invoice.id, amount: '116.62', discount: terms }] }, expect.any(String), expect.any(AbortSignal));
});
