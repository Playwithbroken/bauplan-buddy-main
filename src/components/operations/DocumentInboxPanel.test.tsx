import { fireEvent, render, screen, within } from '@testing-library/react';
import DocumentInboxPanel from './DocumentInboxPanel';
import type { DocumentInboxEmailRecord, DocumentInboxRecord } from '@/services/api/procurement.api';

const item = (changes: Partial<DocumentInboxRecord> = {}): DocumentInboxRecord => ({
  id: 'doc-1', source: 'UPLOAD', status: 'REVIEW_REQUIRED', fileName: 'rechnung.pdf', mimeType: 'application/pdf', byteSize: 2048, sha256: 'a'.repeat(64),
  senderEmail: 'lieferant@example.test', emailSubject: 'Material für Baustelle Nord', documentType: 'SUPPLIER_INVOICE', extractionScore: 0.9,
  linkedEntityType: null, linkedEntityId: null, createdBy: 'u1', receivedAt: '2026-10-16T09:00:00Z', updatedAt: '2026-10-16T09:01:00Z', ...changes,
});
const email = (changes: Partial<DocumentInboxEmailRecord> = {}): DocumentInboxEmailRecord => ({ id: 'mail-1', messageId: '<1@example.test>', senderEmail: 'sender@example.test', subject: 'Rechnung Nord', receivedAt: '2026-10-16T09:00:00Z', status: 'PROCESSED', rawSha256: 'b'.repeat(64), rawByteSize: 2048, rejectionReason: null, processedAt: '2026-10-16T09:01:00Z', attachmentCount: 1, ...changes });
const setup = (changes: Partial<React.ComponentProps<typeof DocumentInboxPanel>> = {}) => {
  const props = { documents: [item()], emails: [], loading: false, failed: false, busy: false, canWrite: true, canReprocess: true, showRefresh: true,
    onRefresh: jest.fn(), onUpload: jest.fn(), onInvoiceReview: jest.fn(), onDeliveryReview: jest.fn(), onOrderReview: jest.fn(), onReprocess: jest.fn(), onDownload: jest.fn(), onEmailDownload: jest.fn(), ...changes };
  const view = render(<DocumentInboxPanel {...props} />); return { props, ...view };
};
const card = (name = 'rechnung.pdf') => screen.getByRole('article', { name: `Dokument ${name}`, exact: true });
const search = (value: string) => fireEvent.change(screen.getByLabelText('Dokumente suchen'), { target: { value } });
const filter = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

it.each([' RECHNUNG.PDF ', 'LIEFERANT@EXAMPLE.TEST', 'baustelle nord', 'Eingangsrechnung'])('searches loaded filenames, senders, subjects and translated types: %s', query => {
  setup(); search(query); expect(card()).toBeInTheDocument(); expect(screen.getByText('1 von 1 geladenen Dokumenten')).toBeInTheDocument();
});
it('combines status and type filters without inventing an empty database and resets them together', () => {
  setup({ documents: [item(), item({ id: 'linked', fileName: 'alt.pdf', status: 'LINKED', linkedEntityId: 'invoice-1' }), item({ id: 'cad', fileName: 'plan.step', documentType: 'CAD_STEP', mimeType: 'model/step', status: 'RECEIVED' })] });
  filter('Dokumentenstatus', 'REVIEW_REQUIRED'); filter('Dokumentart filtern', 'SUPPLIER_INVOICE');
  expect(screen.getAllByRole('article')).toHaveLength(1); expect(screen.getByText('1 von 3 geladenen Dokumenten')).toBeInTheDocument();
  search('fehlt'); expect(screen.getByText(/Keine Dokumente passen/)).toBeInTheDocument(); expect(screen.queryByText('Noch keine Dokumente eingegangen.')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Filter zurücksetzen' })); expect(screen.getAllByRole('article')).toHaveLength(3);
  expect(screen.getByLabelText('Dokumente suchen')).toHaveValue(''); expect(screen.getByLabelText('Dokumentenstatus')).toHaveValue('all'); expect(screen.getByLabelText('Dokumentart filtern')).toHaveValue('all');
  expect(screen.getByText(/200 zuletzt geladenen Dokumente/)).toBeInTheDocument();
});
it.each([null, 'OTHER_BUSINESS_DOCUMENT', 'EXTRACTION_FAILED', 'UNRECOGNIZED_FUTURE_TYPE'])('keeps unclassified/failed/unknown document types findable: %s', documentType => {
  setup({ documents: [item({ documentType }), item({ id: 'cad', fileName: 'plan.step', documentType: 'CAD_STEP' })] }); filter('Dokumentart filtern', 'other');
  expect(screen.getAllByRole('article')).toHaveLength(1); expect(card()).toBeInTheDocument();
  expect(screen.queryByText('UNRECOGNIZED_FUTURE_TYPE')).not.toBeInTheDocument();
});
it.each([['RECEIVED', 'Eingegangen'], ['PROCESSING', 'Wird ausgelesen'], ['REVIEW_REQUIRED', 'Prüfung erforderlich'], ['LINKED', 'Übernommen / verknüpft'], ['REJECTED', 'Abgelehnt']] as const)('translates and filters the %s status', (status, label) => {
  setup({ documents: [item({ status })] }); filter('Dokumentenstatus', status);
  expect(within(card()).getByText(label, { exact: true })).toBeInTheDocument(); expect(within(card()).queryByText(status, { exact: true })).not.toBeInTheDocument();
});
it('retains filters when refreshed documents arrive and rerenders actual loaded counts', () => {
  const { props, rerender } = setup(); filter('Dokumentenstatus', 'REVIEW_REQUIRED');
  rerender(<DocumentInboxPanel {...props} loading />); expect(screen.getByLabelText('Dokumentenstatus')).toBeDisabled(); expect(screen.queryByRole('article')).not.toBeInTheDocument();
  rerender(<DocumentInboxPanel {...props} documents={[item({ status: 'LINKED', linkedEntityId: 'booked' })]} />);
  expect(screen.getByLabelText('Dokumentenstatus')).toHaveValue('REVIEW_REQUIRED'); expect(screen.getByText('0 von 1 geladenen Dokumenten')).toBeInTheDocument(); expect(screen.getByText(/Keine Dokumente passen/)).toBeInTheDocument();
});
it('never exposes stale documents, counts or original emails on a failed read', () => {
  setup({ failed: true, emails: [email()] }); expect(screen.getByRole('alert')).toHaveTextContent('ein leerer Bestand ist nicht bestätigt');
  expect(screen.queryByRole('article')).not.toBeInTheDocument(); expect(screen.queryByText(/1 von 1/)).not.toBeInTheDocument(); expect(screen.queryByText(/Original-E-Mails/)).not.toBeInTheDocument();
  expect(screen.getByLabelText('Dokumente suchen')).toBeDisabled();
});
it('supports workspace-owned filters across controller remounts without local storage', () => {
  const changed = jest.fn(); const filters = { query: 'rechnung', status: 'REVIEW_REQUIRED', kind: 'all' };
  const { props, rerender } = setup({ filters, onFiltersChange: changed });
  filter('Dokumentart filtern', 'SUPPLIER_INVOICE'); expect(changed).toHaveBeenCalledWith({ ...filters, kind: 'SUPPLIER_INVOICE' });
  rerender(<DocumentInboxPanel key="reloaded" {...props} filters={{ ...filters, kind: 'SUPPLIER_INVOICE' }} />);
  expect(screen.getByLabelText('Dokumente suchen')).toHaveValue('rechnung'); expect(screen.getByLabelText('Dokumentenstatus')).toHaveValue('REVIEW_REQUIRED'); expect(screen.getByLabelText('Dokumentart filtern')).toHaveValue('SUPPLIER_INVOICE');
});
it('keeps the principal invoice review direct and moves download/reprocessing into details', () => {
  const { props } = setup(); fireEvent.click(screen.getByRole('button', { name: 'Erkannte Daten prüfen' })); expect(props.onInvoiceReview).toHaveBeenCalledWith(props.documents[0]);
  expect(screen.getByRole('button', { name: 'Erneut auslesen' })).not.toBeVisible();
  fireEvent.click(within(card()).getByText('Details & weitere Aktionen')); fireEvent.click(screen.getByRole('button', { name: 'Original herunterladen' })); fireEvent.click(screen.getByRole('button', { name: 'Erneut auslesen' }));
  expect(props.onDownload).toHaveBeenCalledWith(props.documents[0]); expect(props.onReprocess).toHaveBeenCalledWith(props.documents[0]);
  expect(screen.getByText('Auslesewert: 90 % · keine fachliche Freigabe')).toBeInTheDocument();
});
it.each([['PURCHASE_ORDER', 'Bestellung prüfen', 'onOrderReview'], ['SUPPLIER_ORDER_CONFIRMATION', 'Lieferanten-AB prüfen', 'onOrderReview'], ['DELIVERY_NOTE', 'Als Lieferschein prüfen', 'onDeliveryReview']] as const)('offers only the known %s review directly', (documentType, name, callback) => {
  const { props } = setup({ documents: [item({ documentType })] }); fireEvent.click(screen.getByRole('button', { name, exact: true })); expect(props[callback]).toHaveBeenCalledWith(props.documents[0]);
  expect(screen.queryByRole('button', { name: 'Erkannte Daten prüfen' })).not.toBeInTheDocument();
});
it('leaves ambiguous classification explicit and never converts a document automatically', () => {
  const { props } = setup({ documents: [item({ documentType: 'OTHER_BUSINESS_DOCUMENT' })] });
  expect(screen.getByRole('button', { name: 'Als Lieferschein prüfen' })).not.toBeVisible();
  fireEvent.click(screen.getByText('Belegart festlegen & Details'));
  fireEvent.click(screen.getByRole('button', { name: 'Als Lieferschein prüfen' })); fireEvent.click(screen.getByRole('button', { name: 'Bestellung / Lieferanten-AB prüfen' }));
  expect(props.onDeliveryReview).toHaveBeenCalledWith(props.documents[0]); expect(props.onOrderReview).toHaveBeenCalledWith(props.documents[0]); expect(props.onInvoiceReview).not.toHaveBeenCalled();
});
it.each([{ canWrite: false }, { canReprocess: false }, { documents: [item({ linkedEntityId: 'invoice-1' })] }, { documents: [item({ status: 'LINKED' })] }])('keeps reprocessing guards intact: %j', changes => {
  setup(changes); fireEvent.click(within(card()).getByText('Details & weitere Aktionen'));
  expect(screen.queryByRole('button', { name: 'Erneut auslesen' })).not.toBeInTheDocument();
});
it('disables all document actions while a mutation is pending', () => {
  const { props } = setup({ busy: true }); fireEvent.click(screen.getByText('Details & weitere Aktionen'));
  for (const name of ['Erkannte Daten prüfen', 'Original herunterladen', 'Erneut auslesen', 'Eingang aktualisieren']) { const button = screen.getByRole('button', { name }); expect(button).toBeDisabled(); fireEvent.click(button); }
  expect(props.onInvoiceReview).not.toHaveBeenCalled(); expect(props.onDownload).not.toHaveBeenCalled(); expect(props.onReprocess).not.toHaveBeenCalled(); expect(props.onRefresh).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Datei in den zentralen Dokumenteneingang hochladen')).toBeDisabled();
});
it('keeps quarantined email originals inaccessible even when document filters return no hits', () => {
  const good = email(); const bad = email({ id: 'bad', subject: 'Unsicherer Anhang', status: 'REJECTED', rejectionReason: 'malware_detected' });
  const { props } = setup({ emails: [good, bad] }); search('ohne Treffer'); expect(screen.getByText('· Quarantäne vorhanden')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Originalmail (.eml)' })).not.toBeVisible(); fireEvent.click(screen.getByText('Original-E-Mails (2)', { exact: false }));
  expect(screen.getByText('Unsicherer Anhang')).toBeInTheDocument(); expect(screen.getByText('Quarantäne', { exact: true })).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: 'Originalmail (.eml)' })).toHaveLength(1); fireEvent.click(screen.getByRole('button', { name: 'Originalmail (.eml)' }));
  expect(props.onEmailDownload).toHaveBeenCalledWith(good);
});
it('forwards an explicitly selected file once and clears the input for a deliberate later upload', () => {
  const { props } = setup(); const input = screen.getByLabelText('Datei in den zentralen Dokumenteneingang hochladen'); const file = new File(['pdf'], 'test.pdf', { type: 'application/pdf' });
  fireEvent.change(input, { target: { files: [file] } }); expect(props.onUpload).toHaveBeenCalledTimes(1); expect(props.onUpload).toHaveBeenCalledWith(file); expect(input).toHaveValue('');
});
it('removes upload when writing is disabled and avoids the duplicate page refresh in documents view', () => {
  setup({ canWrite: false, showRefresh: false }); expect(screen.queryByLabelText('Datei in den zentralen Dokumenteneingang hochladen')).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Eingang aktualisieren' })).not.toBeInTheDocument();
});
it('renders server-wide results and explicit next-page controls without filtering the returned page again', () => {
  const more = jest.fn(); setup({ filters: { query: 'server matched', status: 'all', kind: 'all' }, remote: { total: 250, hasMore: true, loadingMore: false, moreFailed: false, onLoadMore: more } });
  expect(card()).toBeInTheDocument(); expect(screen.getByText('Geladen: 1 · Treffer beim letzten Abruf: 250')).toBeInTheDocument();
  expect(screen.getByText(/alle eingegangenen Dokumente Ihrer Firma/)).toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: 'Weitere Dokumente laden' })); expect(more).toHaveBeenCalledTimes(1);
});
it('keeps server search editable during loading and distinguishes empty filtered results', () => {
  const remote = { total: 0, hasMore: false, loadingMore: false, moreFailed: false, onLoadMore: jest.fn() };
  const { props, rerender } = setup({ loading: true, remote }); expect(screen.getByLabelText('Dokumente suchen')).toBeEnabled();
  rerender(<DocumentInboxPanel {...props} loading={false} documents={[]} filters={{ query: 'fehlt', status: 'all', kind: 'all' }} />);
  expect(screen.getByText(/Keine Dokumente passen/)).toBeInTheDocument(); expect(screen.queryByText('Noch keine Dokumente eingegangen.')).not.toBeInTheDocument();
});
it('offers an explicit read-only retry after next-page failure and prevents double loading', () => {
  const remote = { total: 100, hasMore: true, loadingMore: false, moreFailed: true, onLoadMore: jest.fn() }; const { props, rerender } = setup({ remote });
  expect(screen.getByRole('alert')).toHaveTextContent('Bereits geladene Treffer bleiben erhalten'); expect(card()).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Erneut nachladen' })); expect(remote.onLoadMore).toHaveBeenCalledTimes(1);
  rerender(<DocumentInboxPanel {...props} remote={{ ...remote, loadingMore: true }} />); expect(screen.getByRole('button', { name: 'Weitere Dokumente werden geladen…' })).toBeDisabled();
});
it('opens linked references even in read-only mode but never offers links for unlinked documents', () => {
  const onLinks = jest.fn(); const linked = item({ status: 'LINKED', linkedEntityId: 'invoice-1', linkedEntityType: 'SupplierInvoice' });
  const { props, rerender } = setup({ documents: [linked], canWrite: false, onLinks }); fireEvent.click(screen.getByRole('button', { name: 'Beleg & Projektbezug' })); expect(onLinks).toHaveBeenCalledWith(linked);
  rerender(<DocumentInboxPanel {...props} busy />); expect(screen.getByRole('button', { name: 'Beleg & Projektbezug' })).toBeDisabled();
  rerender(<DocumentInboxPanel {...props} documents={[item()]} />); expect(screen.queryByRole('button', { name: 'Beleg & Projektbezug' })).not.toBeInTheDocument();
});
it.each(['DELIVERY_NOTE', 'SUPPLIER_DELIVERY_NOTE'])('keeps stored %s findable as Lieferschein, separate from other types', documentType => {
  setup({ documents: [item({ documentType, status: 'LINKED', linkedEntityId: 'receipt-1', linkedEntityType: 'GoodsReceipt' })] });
  expect(within(card()).getByText('Lieferschein', { exact: true })).toBeInTheDocument();
  search('LIEFERSCHEIN'); filter('Dokumentart filtern', 'DELIVERY_NOTE'); expect(card()).toBeInTheDocument();
  filter('Dokumentart filtern', 'other'); expect(screen.queryByRole('article')).not.toBeInTheDocument();
});
it.each(['DELIVERY_NOTE', 'SUPPLIER_DELIVERY_NOTE'])('offers only the matching receipt review for unlinked %s', documentType => {
  const { props } = setup({ documents: [item({ documentType })] });
  fireEvent.click(screen.getByRole('button', { name: 'Als Lieferschein prüfen' })); expect(props.onDeliveryReview).toHaveBeenCalledWith(props.documents[0]);
  expect(screen.queryByRole('button', { name: 'Bestellung / Lieferanten-AB prüfen' })).not.toBeInTheDocument();
});
it.each(['PROCESSING', 'LINKED', 'REJECTED'] as const)('never offers invoice, order or receipt processing for %s documents', status => {
  const { props } = setup({ documents: ['SUPPLIER_INVOICE', 'PURCHASE_ORDER', 'SUPPLIER_ORDER_CONFIRMATION', 'DELIVERY_NOTE', 'SUPPLIER_DELIVERY_NOTE', 'OTHER_BUSINESS_DOCUMENT'].map((documentType, index) => item({ id: `doc-${index}`, fileName: `beleg-${index}.pdf`, status, documentType })) });
  for (const element of screen.getAllByText('Details & weitere Aktionen')) fireEvent.click(element);
  for (const name of ['Erkannte Daten prüfen', 'Bestellung prüfen', 'Lieferanten-AB prüfen', 'Als Lieferschein prüfen', 'Bestellung / Lieferanten-AB prüfen', 'Erneut auslesen']) expect(screen.queryByRole('button', { name, exact: true })).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: 'Original herunterladen' })).toHaveLength(6); expect(props.onInvoiceReview).not.toHaveBeenCalled();
});
it.each([{ linkedEntityType: 'SupplierInvoice' }, { linkedEntityId: 'invoice-1' }, { linkedEntityId: '' }])('treats an incomplete saved link as non-bookable rather than a new document: %j', link => {
  setup({ documents: [item(link)] }); fireEvent.click(screen.getByText('Details & weitere Aktionen'));
  expect(screen.queryByRole('button', { name: 'Erkannte Daten prüfen' })).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Erneut auslesen' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Original herunterladen' })).toBeEnabled();
});
it.each(['application/xml', 'text/xml'])('preserves the explicit read-only review of a pending %s invoice', mimeType => {
  const { props } = setup({ canWrite: false, documents: [item({ mimeType })] }); fireEvent.click(screen.getByRole('button', { name: 'Erkannte Daten prüfen' })); expect(props.onInvoiceReview).toHaveBeenCalledWith(props.documents[0]);
});
it.each(['model/step', 'text/plain', 'application/octet-stream'])('does not offer an invoice workflow for unsupported invoice MIME %s', mimeType => {
  setup({ documents: [item({ mimeType })] }); expect(screen.queryByRole('button', { name: 'Erkannte Daten prüfen' })).not.toBeInTheDocument();
});
it('does not misroute a classified CAD document into order or receipt review even with PDF metadata', () => {
  setup({ documents: [item({ documentType: 'CAD_STEP' })] }); expect(screen.queryByRole('button', { name: 'Als Lieferschein prüfen' })).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Bestellung / Lieferanten-AB prüfen' })).not.toBeInTheDocument();
});
