import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BankAllocationAction,BankAllocationPanel,BankReceiptCreatePanel } from './BankReceiptCreatePanel';
import { ApiError } from '@/services/apiClient';
import { writeBankRefundAllocation,checkBankRefundAllocation,getBankRefundTarget,recordBankRefund,getBankReceiptTarget, recordBankReceipt, type BankReceiptResult } from '@/services/api/bankPaymentMatchApi';
import { bankRefundAllocationFixture,bankRefundCreationResultFixture,bankRefundTargetFixture,bankMatchFixture, bankReceiptResultFixture, bankReceiptTargetFixture } from '@/services/api/bankPaymentMatchApi.fixture';
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
jest.mock('@/services/api/bankPaymentMatchApi', () => ({ getBankReceiptTarget: jest.fn(), recordBankReceipt: jest.fn(),getBankRefundTarget:jest.fn(),recordBankRefund:jest.fn(),checkBankRefundAllocation:jest.fn(),writeBankRefundAllocation:jest.fn() }));
const get = getBankReceiptTarget as jest.Mock; const write = recordBankReceipt as jest.Mock; const created = jest.fn(); const cancel = jest.fn(); const busy = jest.fn();
const view = () => <BankReceiptCreatePanel organizationId="org-a" entry={bankMatchFixture().entry} onCreated={created} onCancel={cancel} onBusyChange={busy} />;
beforeEach(() => { jest.resetAllMocks(); get.mockResolvedValue(bankReceiptTargetFixture()); write.mockResolvedValue(bankReceiptResultFixture()); Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: jest.fn(() => 'new-bank-receipt-key') }); });
async function check() { fireEvent.change(screen.getByLabelText('Genaue Rechnungsnummer für neuen Eingang'), { target: { value: ' RE-1 ' } }); fireEvent.click(screen.getByRole('button', { name: 'Rechnung und Restbetrag prüfen' })); await screen.findByLabelText('Geprüfte Zielrechnung'); }
async function confirm() { await check(); fireEvent.change(screen.getByLabelText('Prüfvermerk zum neuen Eingang'), { target: { value: 'Original und Kundenrechnung geprüft' } }); fireEvent.click(screen.getByRole('checkbox')); }
it('requires reviewed invoice, reason and explicit new-entry confirmation; amount and date cannot be edited', async () => {
  render(view()); expect(screen.queryByRole('checkbox')).not.toBeInTheDocument(); await check();
  expect(screen.getByText('89,00 €')).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Neuen Eingang erfassen und verknüpfen' })).toBeDisabled(); expect(screen.queryByLabelText('Betrag in Euro')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Prüfvermerk zum neuen Eingang'), { target: { value: 'Original und Kundenrechnung geprüft' } }); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Neuen Eingang erfassen und verknüpfen' })); await screen.findByRole('button', { name: 'Zur Auswahl vorhandener Zahlungen' });
  await act(async () => undefined); expect(write).toHaveBeenCalledWith('org-a', bankMatchFixture().entry, { invoiceId: 'invoice-1', reason: 'Original und Kundenrechnung geprüft', idempotencyKey: 'new-bank-receipt-key', expectedBalanceAmount: '119.00', expectedSourceSha256: 'a'.repeat(64) }); expect(created).toHaveBeenCalledWith(bankReceiptResultFixture());
});
it('blocks an existing matching receipt and invalidates confirmation when the invoice number is edited', async () => {
  get.mockResolvedValueOnce({ ...bankReceiptTargetFixture(), canRecord: false, blockedReason: 'existing_receipt', existingReceiptCount: 1, balanceAfterAmount: null }); render(view()); await check();
  expect(screen.getByText(/keine zweite Erfassung/)).toBeInTheDocument(); expect(screen.queryByRole('checkbox')).not.toBeInTheDocument(); expect(write).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Genaue Rechnungsnummer für neuen Eingang'), { target: { value: 'RE-2' } }); expect(screen.queryByLabelText('Geprüfte Zielrechnung')).not.toBeInTheDocument();
});
it('labels blocked foreign invoices in their actual currency, without permitting a new EUR receipt', async () => {
  get.mockResolvedValueOnce({ ...bankReceiptTargetFixture(), currency: 'USD', canRecord: false, blockedReason: 'invoice_not_recordable', balanceAfterAmount: null }); render(view()); await check();
  expect(screen.getAllByText('119,00 USD')).toHaveLength(2); expect(screen.queryByText('119,00 €')).not.toBeInTheDocument(); expect(screen.queryByRole('checkbox')).not.toBeInTheDocument(); expect(write).not.toHaveBeenCalled();
});
it('keeps identical operation/source/balance/key after an uncertain outcome; no manual duplicate suggested', async () => {
  write.mockRejectedValueOnce(new Error('Lost response')).mockResolvedValueOnce({ ...bankReceiptResultFixture(), replayed: true }); render(view()); await confirm(); fireEvent.click(screen.getByRole('button', { name: 'Neuen Eingang erfassen und verknüpfen' }));
  await screen.findByRole('button', { name: 'Diesen Zahlungsvorgang sicher erneut prüfen' }); expect(screen.getByLabelText('Genaue Rechnungsnummer für neuen Eingang')).toBeDisabled(); expect(screen.getByRole('button', { name: 'Zur Auswahl vorhandener Zahlungen' })).toBeDisabled(); expect(created).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Diesen Zahlungsvorgang sicher erneut prüfen' })); await act(async () => undefined); expect(write.mock.calls[1]).toEqual(write.mock.calls[0]); expect(created).toHaveBeenCalledTimes(1);
});
it('known stale-balance rejection removes the target and demands a new review instead of claiming success', async () => {
  write.mockRejectedValueOnce(new ApiError('Conflict', 409, '409', { error: 'bank_receipt_balance_changed' })); render(view()); await confirm(); fireEvent.click(screen.getByRole('button', { name: 'Neuen Eingang erfassen und verknüpfen' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Restbetrag hat sich geändert'); expect(screen.queryByLabelText('Geprüfte Zielrechnung')).not.toBeInTheDocument(); expect(created).not.toHaveBeenCalled(); expect(screen.queryByRole('button', { name: 'Diesen Zahlungsvorgang sicher erneut prüfen' })).not.toBeInTheDocument();
});
it('does not apply late responses after the workspace closes', async () => {
  let resolve: (result: BankReceiptResult) => void = () => undefined; write.mockImplementationOnce(() => new Promise<BankReceiptResult>(complete => { resolve = complete; })); const ui = render(view()); await confirm(); fireEvent.click(screen.getByRole('button', { name: 'Neuen Eingang erfassen und verknüpfen' })); ui.unmount(); await act(async () => resolve(bankReceiptResultFixture())); expect(created).not.toHaveBeenCalled();
});

it('checks the canceled invoice and exact customer credit before recording a bank refund, and safely repeats a lost response',async()=>{
  const result=bankRefundCreationResultFixture();(getBankRefundTarget as jest.Mock).mockResolvedValue(bankRefundTargetFixture());const post=recordBankRefund as jest.Mock;
  post.mockRejectedValueOnce(new Error('Lost response')).mockResolvedValueOnce({...result,replayed:true});const dirty=jest.fn();
  render(<BankReceiptCreatePanel refundMode organizationId="org-a" entry={result.data.entry} onCreated={created} onCancel={cancel} onBusyChange={busy} onDirtyChange={dirty}/>);
  fireEvent.change(screen.getByLabelText('Genaue Rechnungsnummer für Rückzahlung'),{target:{value:'RE-1'}});fireEvent.click(screen.getByRole('button',{name:'Stornobeleg und Guthaben prüfen'}));
  await screen.findByLabelText('Geprüfter Stornobeleg');expect(screen.getByText('89,00 €')).toBeInTheDocument();expect(screen.queryByLabelText('Betrag in Euro')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Prüfvermerk zur neuen Rückzahlung'),{target:{value:'Ausgang und Stornobeleg geprüft'}});fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(screen.getByRole('button',{name:'Neue Rückzahlung erfassen und verknüpfen'}));
  await screen.findByRole('alert');const retry=screen.getByRole('button',{name:'Diesen Rückzahlungsvorgang sicher erneut prüfen'});await waitFor(()=>expect(retry).toBeEnabled());
  expect(screen.getByLabelText('Genaue Rechnungsnummer für Rückzahlung')).toBeDisabled();fireEvent.click(retry);await waitFor(()=>expect(created).toHaveBeenCalledTimes(1));
  expect(post.mock.calls[0]).toEqual(post.mock.calls[1]);expect(post.mock.calls[0][2]).toMatchObject({expectedOutstandingAmount:'119.00',expectedSourceSha256:'a'.repeat(64)});expect(write).not.toHaveBeenCalled();expect(dirty).toHaveBeenCalledWith(true);
});
it('requires a new review after the refund credit changes',async()=>{
  const result=bankRefundCreationResultFixture();(getBankRefundTarget as jest.Mock).mockResolvedValue(bankRefundTargetFixture());(recordBankRefund as jest.Mock).mockRejectedValue(new ApiError('Conflict',409,'409',{error:'bank_refund_credit_changed'}));
  render(<BankReceiptCreatePanel refundMode organizationId="org-a" entry={result.data.entry} onCreated={created} onCancel={cancel} onBusyChange={busy}/>);
  fireEvent.change(screen.getByLabelText('Genaue Rechnungsnummer für Rückzahlung'),{target:{value:'RE-1'}});fireEvent.click(screen.getByRole('button',{name:'Stornobeleg und Guthaben prüfen'}));await screen.findByLabelText('Geprüfter Stornobeleg');
  fireEvent.change(screen.getByLabelText('Prüfvermerk zur neuen Rückzahlung'),{target:{value:'Bankoriginal geprüft'}});fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(screen.getByRole('button',{name:'Neue Rückzahlung erfassen und verknüpfen'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Kundenguthaben hat sich geändert');expect(screen.queryByLabelText('Geprüfter Stornobeleg')).not.toBeInTheDocument();expect(created).not.toHaveBeenCalled();
});

it('checks a multi-invoice allocation without booking, clears stale results after edits and keeps entered values on a failed check',async()=>{
  const result=bankRefundAllocationFixture();const checkAllocation=checkBankRefundAllocation as jest.Mock;checkAllocation.mockResolvedValueOnce(result).mockRejectedValueOnce(new Error('Offline'));const dirty=jest.fn();
  render(<BankAllocationPanel organizationId="org-a" entry={{...bankMatchFixture().entry,amount:'-75.00'}} onCancel={cancel} onBusyChange={busy} onDirtyChange={dirty}/>);
  for(const [index,number,amount]of [[1,'RE-1','50,00'],[2,'RE-2','25,00']]){fireEvent.change(screen.getByLabelText(`Rechnungsnummer ${index}`),{target:{value:number}});fireEvent.change(screen.getByLabelText(`Teilbetrag in Euro ${index}`),{target:{value:amount}});}
  fireEvent.click(screen.getByRole('button',{name:'Verteilung und Guthaben prüfen'}));await screen.findByRole('heading',{name:'Summe und Guthaben passen – noch nicht gebucht'});
  expect(checkAllocation).toHaveBeenCalledWith('org-a',expect.objectContaining({amount:'-75.00'}),[{invoiceNumber:'RE-1',amount:'50.00'},{invoiceNumber:'RE-2',amount:'25.00'}]);expect(recordBankRefund).not.toHaveBeenCalled();expect(screen.queryByRole('button',{name:/erfassen und verknüpfen/i})).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Teilbetrag in Euro 2'),{target:{value:'24,00'}});expect(screen.queryByRole('region',{name:'Geprüfte Verteilung'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Verteilung und Guthaben prüfen'}));await screen.findByRole('alert');expect(screen.getByLabelText('Teilbetrag in Euro 2')).toHaveValue('24,00');expect(dirty).toHaveBeenCalledWith(true);
});
it('requires collective confirmation, locks uncertain writes and reuses the exact same request after a lost answer',async()=>{
  const preview={...bankRefundAllocationFixture(),bookAvailable:true},post=writeBankRefundAllocation as jest.Mock,dirty=jest.fn();post.mockRejectedValueOnce(new Error('Lost response')).mockResolvedValueOnce({data:{},allocationId:'batch',replayed:true});
  render(<BankAllocationAction organizationId="org-a" entry={{...bankMatchFixture().entry,amount:'-75.00'}} preview={preview} onSaved={created} onBusyChange={busy} onDirtyChange={dirty}/>);
  expect(screen.getByRole('button',{name:'Sammelrückzahlung gemeinsam erfassen'})).toBeDisabled();fireEvent.change(screen.getByLabelText('Prüfvermerk zur Sammelrückzahlung'),{target:{value:'Alle Stornobelege und Bankoriginal geprüft'}});fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(screen.getByRole('button',{name:'Sammelrückzahlung gemeinsam erfassen'}));
  await screen.findByRole('alert');expect(screen.getByLabelText('Prüfvermerk zur Sammelrückzahlung')).toBeDisabled();const retry=screen.getByRole('button',{name:'Diesen Sammelvorgang sicher erneut prüfen'});await waitFor(()=>expect(retry).toBeEnabled());fireEvent.click(retry);await waitFor(()=>expect(created).toHaveBeenCalledTimes(1));expect(post.mock.calls[0]).toEqual(post.mock.calls[1]);expect(dirty).toHaveBeenCalledWith(true);
});
it('discards an outdated collective preview and preserves the entered rows and actionable rejection message',async()=>{
  (checkBankRefundAllocation as jest.Mock).mockResolvedValue({...bankRefundAllocationFixture(),bookAvailable:true});(writeBankRefundAllocation as jest.Mock).mockRejectedValue(new ApiError('Conflict',409,'409',{error:'bank_refund_allocation_stale'}));
  render(<BankAllocationPanel organizationId="org-a" entry={{...bankMatchFixture().entry,amount:'-75.00'}} onCancel={cancel} onBusyChange={busy} onDirtyChange={jest.fn()} onSaved={created}/>);
  for(const [index,number,amount]of [[1,'RE-1','50,00'],[2,'RE-2','25,00']]){fireEvent.change(screen.getByLabelText(`Rechnungsnummer ${index}`),{target:{value:number}});fireEvent.change(screen.getByLabelText(`Teilbetrag in Euro ${index}`),{target:{value:amount}});}
  fireEvent.click(screen.getByRole('button',{name:'Verteilung und Guthaben prüfen'}));await screen.findByRole('region',{name:'Gemeinsame Erfassung bestätigen'});fireEvent.change(screen.getByLabelText('Prüfvermerk zur Sammelrückzahlung'),{target:{value:'Prüfvermerk vor gleichzeitiger Änderung'}});fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(screen.getByRole('button',{name:'Sammelrückzahlung gemeinsam erfassen'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('seit der Prüfung geändert');expect(screen.queryByRole('region',{name:'Geprüfte Verteilung'})).not.toBeInTheDocument();expect(screen.getByLabelText('Rechnungsnummer 1')).toHaveValue('RE-1');expect(created).not.toHaveBeenCalled();
});
it('checks current credit afresh for copied rows and starts every new booking with an empty reason and unchecked consent',async()=>{
  const initial=[{invoiceNumber:'RE-1',amount:'50.00'},{invoiceNumber:'RE-2',amount:'25.00'}],original=JSON.stringify(initial),dirty=jest.fn();
  const current=bankRefundAllocationFixture();current.bookAvailable=true;current.rows[0]={...current.rows[0],outstandingAmount:'80.00',outstandingAfterAmount:'30.00'};(checkBankRefundAllocation as jest.Mock).mockResolvedValue(current);
  render(<BankAllocationPanel organizationId="org-a" entry={{...bankMatchFixture().entry,amount:'-75.00'}} initialAllocations={initial} onSaved={created} onCancel={cancel} onBusyChange={busy} onDirtyChange={dirty}/>);
  expect(dirty).toHaveBeenCalledWith(true);expect(checkBankRefundAllocation).not.toHaveBeenCalled();expect(screen.queryByRole('button',{name:'Sammelrückzahlung gemeinsam erfassen'})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Verteilung und Guthaben prüfen'}));await screen.findByRole('region',{name:'Gemeinsame Erfassung bestätigen'});expect(checkBankRefundAllocation).toHaveBeenCalledWith('org-a',expect.anything(),initial);expect(screen.getByText('80,00 €')).toBeInTheDocument();expect(screen.getByText('30,00 €')).toBeInTheDocument();
  expect(screen.getByLabelText('Prüfvermerk zur Sammelrückzahlung')).toHaveValue('');expect(screen.getByRole('checkbox')).not.toBeChecked();expect(screen.getByRole('button',{name:'Sammelrückzahlung gemeinsam erfassen'})).toBeDisabled();expect(writeBankRefundAllocation).not.toHaveBeenCalled();expect(JSON.stringify(initial)).toBe(original);
});

it('offers the exact cent remainder only for the last empty amount on a distinct invoice', async () => {
  const entry = { ...bankMatchFixture().entry, amount: '-0.30' };
  render(<BankAllocationPanel organizationId="org-a" entry={entry} onCancel={cancel} onBusyChange={busy} onDirtyChange={jest.fn()}/>);
  const number1 = screen.getByLabelText('Rechnungsnummer 1');
  const number2 = screen.getByLabelText('Rechnungsnummer 2');
  const amount1 = screen.getByLabelText('Teilbetrag in Euro 1');
  const amount2 = screen.getByLabelText('Teilbetrag in Euro 2');
  const summary = screen.getByRole('region', { name: 'Betragskontrolle' });
  const remainder = () => screen.queryByRole('button', { name: /Restbetrag übernehmen/ });
  fireEvent.change(number1, { target: { value: 'RE-1' } });
  fireEvent.change(number2, { target: { value: ' re-1 ' } });
  fireEvent.change(amount1, { target: { value: '0,10' } });
  expect(summary).toHaveTextContent(/Noch zu verteilen\s*0,20 €/);
  expect(remainder()).not.toBeInTheDocument();
  fireEvent.change(number2, { target: { value: 'RE-2' } });
  expect(remainder()).toHaveAccessibleName(/0,20\s*€/);
  fireEvent.click(remainder()!);
  expect(amount1).toHaveValue('0,10');
  expect(amount2).toHaveValue('0,20');
  expect(amount2).toHaveFocus();
  expect(summary).toHaveTextContent(/Noch zu verteilen\s*0,00 €/);
  expect(remainder()).not.toBeInTheDocument();
  expect(checkBankRefundAllocation).not.toHaveBeenCalled();
  expect(writeBankRefundAllocation).not.toHaveBeenCalled();
  (checkBankRefundAllocation as jest.Mock).mockRejectedValue(new Error('Offline'));
  fireEvent.click(screen.getByRole('button', { name: 'Verteilung und Guthaben prüfen' }));
  await screen.findByRole('alert');
  expect(checkBankRefundAllocation).toHaveBeenCalledWith('org-a', entry, [
    { invoiceNumber: 'RE-1', amount: '0.10' }, { invoiceNumber: 'RE-2', amount: '0.20' },
  ]);
});

it('distinguishes an over-allocation from an invalid decimal and keeps both entered amounts', () => {
  render(<BankAllocationPanel organizationId="org-a" entry={{ ...bankMatchFixture().entry, amount: '-75.00' }} onCancel={cancel} onBusyChange={busy} onDirtyChange={jest.fn()}
    initialAllocations={[{ invoiceNumber: 'RE-1', amount: '50.00' }, { invoiceNumber: 'RE-2', amount: '25.00' }]}/>);
  const amount2 = screen.getByLabelText('Teilbetrag in Euro 2');
  const summary = screen.getByRole('region', { name: 'Betragskontrolle' });
  fireEvent.change(amount2, { target: { value: '25,01' } });
  expect(summary).toHaveTextContent(/Zu viel verteilt\s*0,01 €/);
  fireEvent.change(amount2, { target: { value: '25,001' } });
  expect(amount2).toHaveAttribute('aria-invalid', 'true');
  expect(amount2).toHaveAccessibleDescription(/bis zu zwei Nachkommastellen/);
  expect(summary).toHaveTextContent('Teilbeträge prüfen');
  expect(summary).not.toHaveTextContent('Zu viel verteilt');
  expect(screen.queryByRole('button', { name: /Restbetrag übernehmen/ })).not.toBeInTheDocument();
  expect(screen.getByLabelText('Teilbetrag in Euro 1')).toHaveValue('50,00');
  expect(amount2).toHaveValue('25,001');
});
