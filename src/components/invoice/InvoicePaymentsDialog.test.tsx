import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { InvoicePaymentsDialog } from './InvoicePaymentsDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { ApiError } from '@/services/apiClient';
import { getBankPaymentMatches, getBankRefundMatches } from '@/services/api/bankPaymentMatchApi';
import { bankReceiptAllocationResultFixture, bankRefundAllocationResultFixture } from '@/services/api/bankPaymentMatchApi.fixture';
import { getInvoicePayments, recordInvoiceReceipt, reverseInvoiceReceipt, recordInvoiceRefund, reverseInvoiceRefund, type InvoicePayments } from '@/services/api/invoicePaymentsApi';
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
jest.mock('@/services/api/bankPaymentMatchApi', () => ({
  ...jest.requireActual('@/services/api/bankPaymentMatchApi'),
  getBankPaymentMatches: jest.fn(),
  getBankRefundMatches: jest.fn(),
}));
jest.mock('@/services/api/invoicePaymentsApi', () => ({ ...jest.requireActual('@/services/api/invoicePaymentsApi'), getInvoicePayments: jest.fn(), recordInvoiceReceipt: jest.fn(), reverseInvoiceReceipt: jest.fn(), recordInvoiceRefund:jest.fn(), reverseInvoiceRefund:jest.fn() }));
const get = getInvoicePayments as jest.Mock; const post = recordInvoiceReceipt as jest.Mock; const reverse = reverseInvoiceReceipt as jest.Mock;
const fixture = (): InvoicePayments => ({ schemaVersion: 1, organizationId: 'org-a', invoiceId: 'r1', number: 'RE-1', currency: 'EUR', status: 'SENT', grossAmount: '119.00', receivedAmount: '19.00', balanceAmount: '100.00', legacyPaid: false, canRecord: true,
  entries: [{ id: 'p1', kind: 'RECEIPT', amount: '19.00', paymentDate: '2026-10-03', method: 'BANK_TRANSFER', reference: 'Kontoauszug 1', note: null, reversalOfId: null, recordedBy: 'manager', createdAt: '2026-10-03T12:00:00Z', reversed: false }] });
const changed = jest.fn(); const close = jest.fn();
const view = () => <DialogManagerProvider><InvoicePaymentsDialog organizationId="org-a" invoiceId="r1" number="RE-1" onClose={close} onChanged={changed} /></DialogManagerProvider>;
beforeEach(() => { jest.clearAllMocks(); get.mockResolvedValue(fixture()); Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: jest.fn(() => 'payment-test-uuid') }); });
afterEach(() => { jest.restoreAllMocks(); });
it('shows the final-invoice reference and preserves receipt history without offering a second booking',async()=>{
  get.mockResolvedValue({...fixture(),canRecord:false,balanceAmount:'0.00',transferToFinal:{invoiceId:'final-1',number:'RE-FINAL-1',amount:'100.00',active:true}});
  render(view());
  await screen.findByText('RE-FINAL-1');
  expect(screen.getByText(/Weitere Zahlungen bitte auf der Schlussrechnung/)).toBeVisible();
  expect(screen.queryByRole('button',{name:'Geprüften Eingang speichern'})).not.toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Erfassung korrigieren'})).not.toBeInTheDocument();
  expect(screen.getByRole('region',{name:'Zahlungshistorie'})).toHaveTextContent('Kontoauszug 1');
});
it('cross-checks an active receipt allocation, opens its selected invoice read-only and preserves the draft on return', async () => {
  const bank = bankReceiptAllocationResultFixture().data;
  const group = bank.receiptAllocations![0];
  group.rows = group.rows.map((row, index) => index === 0 ? { ...row, invoiceId: 'r1' } : row);
  const allocation = { id: group.id, entryId: bank.entry.id, bookingId: bank.entry.bookingId };
  const first = { ...fixture(), entries: [{ ...fixture().entries[0], id: group.rows[0].paymentId, allocation }] };
  const other = group.rows[1];
  const second = { ...fixture(), invoiceId: other.invoiceId, number: other.invoiceNumber,
    entries: [{ ...fixture().entries[0], id: other.paymentId, allocation }, { ...fixture().entries[0], id: 'ordinary-payment' }] };
  let otherReads = 0;
  get.mockImplementation(async (_org, id) => {
    if (id !== second.invoiceId) return first;
    if (++otherReads > 1) return second;
    return { ...second, entries: [{ ...second.entries[0], allocation: { ...allocation, bookingId: 'OTHER-BOOKING' } }] };
  });
  const matches = getBankPaymentMatches as jest.Mock;
  matches.mockResolvedValueOnce({ ...bank, receiptAllocations: [{ ...group, rows: group.rows.map(row => ({ ...row, paymentId: `wrong-${row.paymentId}` })) }] }).mockResolvedValue(bank);
  render(view());
  const open = await screen.findByRole('button', { name: 'Sammelzahlung ansehen' });
  fireEvent.change(screen.getByLabelText('Betrag in Euro'), { target: { value: '7,50' } });
  fireEvent.click(open);
  expect(await screen.findByRole('alert')).toHaveTextContent('zugehörige Sammelzahlung konnte nicht bestätigt werden');
  expect(screen.queryByRole('button', { name: 'Sammelzahlung korrigieren' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Stand neu laden' }));
  expect(await screen.findByRole('heading', { name: 'Gebuchte Sammelzahlung' })).toHaveFocus();
  fireEvent.click(within(screen.getByRole('region', { name: 'Gebuchte Sammelzahlung' })).getByRole('button', { name: 'Zahlungen zu Rechnung RE-2 ansehen' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Zahlungseingang für diesen Teilbetrag konnte nicht bestätigt werden');
  fireEvent.click(screen.getByRole('button', { name: 'Erneut laden' }));
  expect(await screen.findByText('Ausgewählter Teilbetrag')).toHaveFocus();
  expect(screen.getByRole('dialog', { name: 'Zahlungseingänge · RE-2' })).toBeVisible();
  expect(screen.queryByRole('region', { name: 'Zahlung erfassen' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Erfassung korrigieren' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Bankabgleich' }));
  expect(await screen.findByRole('heading', { name: 'Gebuchte Sammelzahlung' })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zu den Zahlungseingängen' }));
  expect(await screen.findByRole('button', { name: 'Sammelzahlung ansehen' })).toHaveFocus();
  expect(screen.getByLabelText('Betrag in Euro')).toHaveValue('7,50');
  expect(post).not.toHaveBeenCalled(); expect(close).not.toHaveBeenCalled();
});

it('opens the original receipt group from a reversal and hides controls for a newer active group', async () => {
  const bank = bankReceiptAllocationResultFixture(true).data;
  const old = bank.receiptAllocations![0];
  old.rows = old.rows.map((row, index) => index === 0 ? { ...row, invoiceId: 'r1' } : row);
  const newer = { ...bankReceiptAllocationResultFixture().data.receiptAllocations![0], id: 'new-group' };
  const allocation = { id: old.id, entryId: bank.entry.id, bookingId: bank.entry.bookingId };
  const payment = { ...fixture().entries[0], id: old.rows[0].paymentId, allocation, reversed: true };
  get.mockResolvedValue({ ...fixture(), entries: [payment, { ...payment, id: 'undo', kind: 'REVERSAL', reversed: false, reversalOfId: payment.id }] });
  (getBankPaymentMatches as jest.Mock).mockResolvedValue({ ...bank, canLink: false, canCreateReceipt: false, receiptAllocations: [old, newer], activeReceiptAllocationId: newer.id });
  render(view());
  const historyLink = await screen.findAllByRole('button', { name: 'Sammelzahlung ansehen' });
  fireEvent.click(historyLink[0]);
  expect(await screen.findByText(/Aufhebung · Sammelzahlung begründet aufheben/)).toBeVisible();
  expect(screen.getByText(/Sammelzahlung aufgehoben ·/)).toHaveFocus();
  expect(screen.queryByRole('button', { name: 'Sammelzahlung korrigieren' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Neue Zahlung aus Bankbuchung' })).not.toBeInTheDocument();
});
const fill = async () => {
  await screen.findByText('Noch offen');
  fireEvent.change(screen.getByLabelText('Betrag in Euro'), { target: { value: '20,00' } });
  fireEvent.change(screen.getByLabelText('Zahlungsdatum'), { target: { value: '2026-10-03' } });
  fireEvent.change(screen.getByLabelText('Belegbezug / Referenz'), { target: { value: 'Kontoauszug 2' } });
  fireEvent.click(screen.getByLabelText('Tatsächlichen Zahlungseingang bestätigen'));
};
it('shows a simple exact balance with a clear manual-entry boundary', async () => {
  render(view()); await screen.findByText('Noch offen');
  expect(screen.getByText('119,00 €')).toBeInTheDocument(); expect(screen.getByText('100,00 €')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Geprüften Eingang speichern' })).toBeDisabled();
  expect(screen.getByText(/Eine Erfassung löst keine Überweisung aus/)).toBeInTheDocument();
});
it('saves normalized cents only after confirmation and refreshes the invoice without changing its amount', async () => {
  const next = fixture(); next.receivedAmount = '39.00'; next.balanceAmount = '80.00'; post.mockResolvedValue(next);
  render(view()); await fill(); fireEvent.click(screen.getByRole('button', { name: 'Geprüften Eingang speichern' }));
  await screen.findByText(/Gespeichert. Restbetrag/);
  expect(post).toHaveBeenCalledWith('org-a', 'r1', expect.objectContaining({ amount: '20.00', paymentDate: '2026-10-03', reference: 'Kontoauszug 2', idempotencyKey: 'payment-test-uuid', confirmation: 'RECORD_MANUAL_PAYMENT' }));
  expect(changed).toHaveBeenCalledTimes(1); expect(screen.getByText('80,00 €')).toBeInTheDocument(); expect(screen.getByLabelText('Betrag in Euro')).toHaveValue('');
});
it('rejects third decimal digits instead of silently rounding', async () => {
  render(view()); await fill(); fireEvent.change(screen.getByLabelText('Betrag in Euro'), { target: { value: '20,001' } });
  fireEvent.click(screen.getByRole('button', { name: 'Geprüften Eingang speichern' })); await screen.findByRole('alert'); expect(post).not.toHaveBeenCalled();
});
it('retains the same operation and key after an unconfirmed write, blocks editing but permits closing', async () => {
  post.mockRejectedValueOnce(new Error('Connection lost')).mockResolvedValueOnce(fixture()); render(view()); await fill();
  fireEvent.click(screen.getByRole('button', { name: 'Geprüften Eingang speichern' }));
  await screen.findByRole('button', { name: 'Vorgang erneut bestätigen' }); expect(screen.getByLabelText('Betrag in Euro')).toBeDisabled(); expect(screen.getByRole('button', { name: 'Dialog schließen' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: 'Vorgang erneut bestätigen' })); await screen.findByText(/Gespeichert. Restbetrag/);
  expect(post.mock.calls[1]).toEqual(post.mock.calls[0]); expect(changed).toHaveBeenCalledTimes(1);
});
it('corrects an entry only with a reason; never deletes it or initiates a refund', async () => {
  reverse.mockResolvedValue(fixture()); render(view()); await screen.findByText('Noch offen'); fireEvent.click(screen.getByRole('button', { name: 'Erfassung korrigieren' }));
  fireEvent.click(screen.getByRole('button', { name: 'Erfassung begründet aufheben' })); expect(reverse).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Korrekturgrund'), { target: { value: 'Falschem Beleg zugeordnet' } }); fireEvent.click(screen.getByRole('button', { name: 'Erfassung begründet aufheben' }));
  await screen.findByText(/Gespeichert. Restbetrag/); expect(reverse).toHaveBeenCalledWith('org-a', 'r1', 'p1', 'Falschem Beleg zugeordnet', 'payment-test-uuid');
});
it('explains that linked bank evidence must be unlinked before correcting a receipt', async () => {
  reverse.mockRejectedValueOnce(new ApiError('Conflict', 409, '409', { error: 'invoice_payment_unlink_bank_match_first' })); render(view()); await screen.findByText('Noch offen');
  fireEvent.click(screen.getByRole('button', { name: 'Erfassung korrigieren' })); fireEvent.change(screen.getByLabelText('Korrekturgrund'), { target: { value: 'Falsche Erfassung' } }); fireEvent.click(screen.getByRole('button', { name: 'Erfassung begründet aufheben' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Bankimport'); expect(changed).not.toHaveBeenCalled(); expect(screen.getByText('100,00 €')).toBeInTheDocument();
});
it('does not invent payment history for legacy paid invoices', async () => {
  get.mockResolvedValue({ ...fixture(), entries: [], status: 'PAID', receivedAmount: '0.00', balanceAmount: '0.00', legacyPaid: true, canRecord: false }); render(view());
  await screen.findByText(/Altdaten:/); expect(screen.queryByLabelText('Betrag in Euro')).not.toBeInTheDocument(); expect(screen.getByText('Noch keine zentralen Zahlungseinträge.')).toBeInTheDocument();
});
it('failed reads show no replacement zero, and late writes cannot refresh another workspace', async () => {
  get.mockRejectedValueOnce(new Error('Offline')); const first = render(view()); await screen.findByRole('alert'); expect(screen.queryByText('0,00 €')).not.toBeInTheDocument(); first.unmount();
  let complete: (value: InvoicePayments) => void = () => undefined; post.mockImplementation(() => new Promise<InvoicePayments>(resolve => { complete = resolve; }));
  const second = render(view()); await fill(); fireEvent.click(screen.getByRole('button', { name: 'Geprüften Eingang speichern' }));
  await waitFor(() => expect(post).toHaveBeenCalled()); second.unmount(); await act(async () => complete(fixture())); expect(changed).not.toHaveBeenCalled();
});

it('closes without a false dirty warning after asynchronous central load and reload', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  let loaded: (value: InvoicePayments) => void = () => undefined;
  get.mockImplementationOnce(() => new Promise<InvoicePayments>(resolve => { loaded = resolve; }));
  render(view()); expect(screen.getByRole('status')).toHaveTextContent('Zahlungsstand wird geladen');
  await act(async () => loaded(fixture())); await screen.findByText('Noch offen');
  fireEvent.click(screen.getByRole('button', { name: 'Stand neu laden' })); await screen.findByText('Noch offen');
  fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
  expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); expect(post).not.toHaveBeenCalled(); expect(reverse).not.toHaveBeenCalled();
});

it('guards each editable payment field, clears reverted changes and protects correction input', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  render(view()); await screen.findByText('Noch offen');
  for (const [name, value] of [['Betrag in Euro', '20'], ['Zahlungsdatum', '2026-10-03'], ['Zahlungsart', 'CASH'], ['Belegbezug / Referenz', 'Beleg 2'], ['Zahlungsnotiz', 'Prüfen']] as const) {
    const field = screen.getByLabelText(name) as HTMLInputElement; const original = field.value;
    fireEvent.change(field, { target: { value } }); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(confirm).toHaveBeenCalled(); expect(close).not.toHaveBeenCalled(); expect(field).toHaveValue(value);
    confirm.mockClear(); fireEvent.change(field, { target: { value: original } });
  }
  fireEvent.click(screen.getByLabelText('Tatsächlichen Zahlungseingang bestätigen')); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText('Tatsächlichen Zahlungseingang bestätigen')); confirm.mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); close.mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'Erfassung korrigieren' })); fireEvent.change(screen.getByLabelText('Korrekturgrund'), { target: { value: 'Falsch zugeordnet' } });
  fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).not.toHaveBeenCalled(); expect(confirm).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Korrekturgrund')).toHaveValue('Falsch zugeordnet');
  expect(post).not.toHaveBeenCalled(); expect(reverse).not.toHaveBeenCalled();
});

it('still asks before closing an uncertain payment and never retries by closing', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); post.mockRejectedValue(new Error('Connection lost'));
  render(view()); await fill(); fireEvent.click(screen.getByRole('button', { name: 'Geprüften Eingang speichern' })); await screen.findByRole('button', { name: 'Vorgang erneut bestätigen' });
  fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).not.toHaveBeenCalled(); expect(confirm).toHaveBeenCalledTimes(1);
  confirm.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).toHaveBeenCalledTimes(1); expect(post).toHaveBeenCalledTimes(1); expect(changed).not.toHaveBeenCalled();
});

it('records a checked refund with the exact loaded credit and reuses the request after an unknown result',async()=>{
  const refund={...fixture(),status:'CANCELLED' as const,cancellationBooked:true as const,balanceAmount:'0.00',canRecord:false,refundDueAmount:'19.00',refunds:{originalAmount:'19.00',refundedAmount:'0.00',outstandingAmount:'19.00',enabled:true,canRecord:true,entries:[]}};
  get.mockResolvedValue(refund);
  const save=recordInvoiceRefund as jest.Mock;save.mockRejectedValueOnce(new Error('Lost response')).mockResolvedValueOnce({...refund,refunds:{...refund.refunds,refundedAmount:'5.00',outstandingAmount:'14.00'}});
  render(view());await screen.findByRole('heading',{name:'Erfolgte Rückzahlung erfassen'});
  expect(screen.queryByRole('button',{name:'Erfassung korrigieren'})).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Betrag in Euro'),{target:{value:'5,00'}});fireEvent.change(screen.getByLabelText('Belegbezug / Referenz'),{target:{value:'Auszug refund 1'}});
  fireEvent.click(screen.getByLabelText('Tatsächliche Rückzahlung bestätigen'));fireEvent.click(screen.getByRole('button',{name:'Geprüfte Rückzahlung speichern'}));
  await screen.findByRole('alert');expect(screen.getByLabelText('Betrag in Euro')).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'Vorgang erneut bestätigen'}));await screen.findByText(/Gespeichert. Restbetrag/);
  expect(save.mock.calls[0]).toEqual(save.mock.calls[1]);expect(save.mock.calls[0][2]).toMatchObject({amount:'5.00',confirmation:'RECORD_MANUAL_REFUND',expectedOutstandingAmount:'19.00'});expect(post).not.toHaveBeenCalled();
});
it('corrects an incorrect refund with a reason and the current remaining credit',async()=>{
  const refund={...fixture(),status:'CANCELLED' as const,cancellationBooked:true as const,balanceAmount:'0.00',canRecord:false,refundDueAmount:'19.00',refunds:{originalAmount:'19.00',refundedAmount:'19.00',outstandingAmount:'0.00',enabled:true,canRecord:false,entries:[{...fixture().entries[0],id:'ref1',kind:'REFUND' as const}]}};
  get.mockResolvedValue(refund);(reverseInvoiceRefund as jest.Mock).mockResolvedValue(refund);render(view());await screen.findByText(/Rückzahlung vollständig erfasst/);
  expect(screen.queryByLabelText('Betrag in Euro')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Rückzahlungserfassung korrigieren'}));
  fireEvent.change(screen.getByLabelText('Korrekturgrund der Rückzahlung'),{target:{value:'Falscher Belegbezug'}});fireEvent.click(screen.getByRole('button',{name:'Rückzahlungserfassung begründet aufheben'}));
  await waitFor(()=>expect(reverseInvoiceRefund).toHaveBeenCalledWith('org-a','r1','ref1','Falscher Belegbezug','payment-test-uuid','0.00'));expect(reverse).not.toHaveBeenCalled();
});

it('opens the exact corrected allocation and reloads credit while preserving an unfinished refund draft', async () => {
  const bank = bankRefundAllocationResultFixture().data;
  const group = bank.allocations![0];
  const allocation = { id: group.id, entryId: bank.entry.id, bookingId: bank.entry.bookingId };
  const source: InvoicePayments = {
    ...fixture(), status: 'CANCELLED', cancellationBooked: true, balanceAmount: '0.00', canRecord: false, refundDueAmount: '19.00',
    refunds: { originalAmount: '19.00', refundedAmount: '0.00', outstandingAmount: '19.00', enabled: true, canRecord: true, entries: [
      { ...fixture().entries[0], id: 'batch-refund-0', kind: 'REFUND', reversed: true, allocation },
      { ...fixture().entries[0], id: 'undo', kind: 'REVERSAL', reversalOfId: 'batch-refund-0', note: 'Gemeinsam korrigiert', allocation },
    ] },
  };
  const correctedGroup = { ...group, reversed: true, reversal: { id: 'undo-1', reason: 'Verteilung gemeinsam korrigiert', recordedBy: 'manager', createdAt: group.createdAt } };
  correctedGroup.rows = group.rows.map(row => row.refundId === 'batch-refund-0' ? { ...row, invoiceId: 'r1' } : row);
  const matches = getBankRefundMatches as jest.Mock;
  matches.mockResolvedValueOnce({ ...bank, allocations: [] }).mockResolvedValueOnce({ ...bank, allocations: [correctedGroup], activeAllocationId: null });
  const other = correctedGroup.rows[1];
  const otherRefund = {
    ...source.refunds!.entries[0], id: other.refundId, amount: '25.00',
  };
  const otherInvoice: InvoicePayments = {
    ...source, invoiceId: other.invoiceId, number: other.invoiceNumber, receivedAmount: '119.00', refundDueAmount: '119.00',
    entries: [{ ...source.entries[0], amount: '119.00' }],
    refunds: { ...source.refunds!, originalAmount: '119.00', outstandingAmount: '119.00', entries: [
      otherRefund,
      { ...otherRefund, id: 'undo-2', kind: 'REVERSAL', reversalOfId: other.refundId, reversed: false, note: 'Gemeinsam korrigiert' },
    ] },
  };
  get.mockImplementation(async (_organizationId, invoiceId) => invoiceId === other.invoiceId ? otherInvoice : source);
  render(view());
  await screen.findByRole('heading', { name: 'Korrektur innerhalb der Sammelrückzahlung' });
  expect(screen.queryByRole('button', { name: 'Rückzahlungserfassung korrigieren' })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Betrag in Euro'), { target: { value: '5,00' } });
  fireEvent.change(screen.getByLabelText('Belegbezug / Referenz'), { target: { value: 'Entwurf für weiteren Ausgang' } });
  fireEvent.click(screen.getAllByRole('button', { name: 'Sammelrückzahlung ansehen' })[0]);
  expect(await screen.findByRole('alert')).toHaveTextContent('zugehörige Sammelrückzahlung konnte nicht bestätigt werden');
  expect(screen.queryByRole('region', { name: 'Gebuchte Sammelrückzahlung' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Stand neu laden' }));
  expect(await screen.findByText('Korrekturgrund: Verteilung gemeinsam korrigiert')).toBeVisible();
  expect(matches).toHaveBeenLastCalledWith('org-a', bank.entry.id, undefined);
  fireEvent.click(screen.getByRole('button', { name: 'Rückzahlungen zu Rechnung RE-2 ansehen' }));
  expect(await screen.findByText('Ausgewählter Teilbetrag')).toBeVisible();
  expect(screen.getByRole('dialog', { name: 'Rückzahlungen · RE-2' })).toBeVisible();
  expect(screen.queryByRole('region', { name: 'Rückzahlung erfassen' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Sammelrückzahlung ansehen' })).not.toBeInTheDocument();
  expect(get).toHaveBeenLastCalledWith('org-a', other.invoiceId, expect.any(Object));
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Bankabgleich' }));
  expect(await screen.findByText('Korrekturgrund: Verteilung gemeinsam korrigiert')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zu den Rückzahlungen' }));
  await screen.findByRole('heading', { name: 'Korrektur innerhalb der Sammelrückzahlung' });
  expect(get.mock.calls.filter(call => call[1] === 'r1')).toHaveLength(2);
  expect(screen.getByLabelText('Betrag in Euro')).toHaveValue('5,00');
  expect(screen.getByLabelText('Belegbezug / Referenz')).toHaveValue('Entwurf für weiteren Ausgang');
  expect(close).not.toHaveBeenCalled();
  expect(recordInvoiceRefund).not.toHaveBeenCalled();
});
