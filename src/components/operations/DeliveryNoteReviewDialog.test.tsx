import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { procurementApi, type DeliveryNoteReview } from '@/services/api/procurement.api';
import DeliveryNoteReviewDialog from './DeliveryNoteReviewDialog';
jest.mock('@/services/api/procurement.api', () => ({ procurementApi: { getDeliveryNoteReview: jest.fn(), bookDeliveryNoteReceipt: jest.fn(), reviewDeliveryNoteAllocation: jest.fn(), bookDeliveryNoteBatch: jest.fn() } }));
const api = jest.mocked(procurementApi);
const data = (): DeliveryNoteReview => ({ itemId: 'd1', sha256: 'original', extractionHash: 'extraction', bookingEnabled: true,
  extraction: { deliveryNoteNumber: 'LS-1', orderReferences: ['BE-1'], positions: [{ lineNumber: 1, description: 'Profil lang', deliveredQuantity: 1.5, unit: 'Stk.' }] },
  proposal: { decision: 'READY_FOR_CONFIRMATION', orderId: 'o1', expectedOrderVersion: 3, reasons: [], lines: [{ deliveryLineNumber: 1, orderLineId: 'l1', deliveredQuantity: 1.5, remainingQuantity: 2.5, issues: [] }] } });
const booked = jest.fn();
const closed = jest.fn();
const view = (id = 'd1', canWrite = true) => <DialogManagerProvider><DeliveryNoteReviewDialog itemId={id} label={id} canWrite={canWrite} onClose={closed} onBooked={booked} /></DialogManagerProvider>;
const button = () => screen.queryByRole('button', { name: 'Wareneingang verbindlich buchen' });
beforeEach(() => {
  jest.resetAllMocks(); window.sessionStorage.clear(); api.getDeliveryNoteReview.mockResolvedValue(data());
  api.bookDeliveryNoteReceipt.mockResolvedValue({} as never); booked.mockResolvedValue(undefined);
  jest.spyOn(window, 'confirm').mockReturnValue(false);
});
afterEach(() => jest.restoreAllMocks());
it('uses a compact receipt header without losing the full accessible booking instructions', async () => {
  render(view()); await screen.findByText('LS-1'); const dialog = screen.getByRole('dialog');
  const instructions = 'Erkannte Daten mit dem tatsächlichen Warenempfang vergleichen. Erst die ausdrückliche Bestätigung bucht einen Wareneingang.';
  expect(dialog.querySelector('[data-dialog-body]')).toContainElement(screen.getByText(instructions)); expect(dialog).toHaveAccessibleDescription(instructions);
  expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByText('Warenempfang prüfen.')); expect(screen.getAllByText(instructions)).toHaveLength(1); expect(api.bookDeliveryNoteReceipt).not.toHaveBeenCalled();
});
it('requires explicit receipt confirmation and sends reviewed hashes and version', async () => {
  render(view()); await screen.findByText('LS-1'); expect(button()).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!);
  await screen.findByText(/Wareneingang erfolgreich gebucht/);
  expect(api.bookDeliveryNoteReceipt).toHaveBeenCalledTimes(1);
  expect(api.bookDeliveryNoteReceipt).toHaveBeenCalledWith('d1', { orderId: 'o1', expectedOrderVersion: 3,
    expectedSha256: 'original', expectedExtractionHash: 'extraction', confirmation: 'CONFIRM_DELIVERY_NOTE_GOODS_RECEIPT' });
  expect(button()).not.toBeInTheDocument();
});
it.each(['readonly', 'permission', 'unsafe'])('does not offer booking for %s', async mode => {
  const result = data(); if (mode === 'permission') result.bookingEnabled = false;
  if (mode === 'unsafe') result.proposal.decision = 'REVIEW_REQUIRED';
  api.getDeliveryNoteReview.mockResolvedValue(result); render(view('d1', mode !== 'readonly'));
  await screen.findByText('LS-1'); expect(button()).not.toBeInTheDocument();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
});
it('blocks retries after an uncertain booking failure', async () => {
  api.bookDeliveryNoteReceipt.mockRejectedValue(new Error('connection_lost')); render(view());
  await screen.findByText('LS-1'); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!);
  await screen.findByRole('alert'); expect(button()).not.toBeInTheDocument(); expect(booked).not.toHaveBeenCalled();
});
it('does not carry receipt confirmation to a different document', async () => {
  const rendered = render(view()); await screen.findByText('LS-1'); fireEvent.click(screen.getByRole('checkbox'));
  api.getDeliveryNoteReview.mockResolvedValue({ ...data(), itemId: 'd2' });
  rendered.rerender(view('d2')); await waitFor(() => expect(api.getDeliveryNoteReview).toHaveBeenCalledWith('d2'));
  await screen.findByText('LS-1'); expect(screen.getByRole('checkbox')).not.toBeChecked(); expect(button()).toBeDisabled();
});
it('uses conventional shared window controls, a scrollable body, fixed footer and a named local table scroll region', async () => {
  render(view()); await screen.findByText('LS-1'); const dialog = screen.getByRole('dialog');
  expect(dialog.querySelector('[data-dialog-frame]') ?? dialog).toHaveAttribute('data-dialog-frame');
  expect(within(dialog).getByRole('group', { name: 'Fenstersteuerung' })).toContainElement(within(dialog).getByRole('button', { name: 'Dialog schließen' }));
  expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Schließen', exact: true }));
  expect(screen.getByRole('region', { name: 'Lieferpositionen, bei Bedarf seitlich scrollen' })).toHaveAttribute('tabindex', '0');
  expect(screen.getByText('1,5 Stk.')).toBeInTheDocument(); expect(screen.getByText('2,5 Stk.')).toBeInTheDocument(); expect(screen.queryByText('Preis')).not.toBeInTheDocument();
});
it('matches re-ordered proposal lines by delivery line number instead of array position', async () => {
  const result = data(); result.extraction.positions.push({ lineNumber: 2, description: 'Winkel kurz', deliveredQuantity: 3, unit: 'm' });
  result.proposal.lines.unshift({ deliveryLineNumber: 2, orderLineId: 'l2', deliveredQuantity: 3, remainingQuantity: 7, issues: [] });
  api.getDeliveryNoteReview.mockResolvedValue(result); render(view()); await screen.findByText('LS-1');
  const first = screen.getByRole('rowheader', { name: 'Profil lang' }).closest('tr')!; const second = screen.getByRole('rowheader', { name: 'Winkel kurz' }).closest('tr')!;
  expect(within(first).getByText('2,5 Stk.')).toBeInTheDocument(); expect(within(first).queryByText('7 m')).not.toBeInTheDocument(); expect(within(second).getByText('7 m')).toBeInTheDocument();
});
it.each(['missing', 'duplicate', 'unassigned', 'quantity changed', 'line issues', 'negative remainder', 'non-finite remainder', 'review required', 'duplicate original'])('does not present an unverified remainder as fact: %s', corruption => {
  const result = data();
  if (corruption === 'missing') result.proposal.lines = [];
  if (corruption === 'duplicate') result.proposal.lines.push(result.proposal.lines[0]);
  if (corruption === 'unassigned') result.proposal.lines[0].orderLineId = null;
  if (corruption === 'quantity changed') result.proposal.lines[0].deliveredQuantity = 9;
  if (corruption === 'line issues') result.proposal.lines[0].issues = ['UNIT_MISMATCH'];
  if (corruption === 'negative remainder') result.proposal.lines[0].remainingQuantity = -1;
  if (corruption === 'non-finite remainder') result.proposal.lines[0].remainingQuantity = Infinity;
  if (corruption === 'review required') result.proposal.decision = 'REVIEW_REQUIRED';
  if (corruption === 'duplicate original') result.extraction.positions.push(result.extraction.positions[0]);
  api.getDeliveryNoteReview.mockResolvedValue(result); const rendered = render(view());
  return screen.findByText('LS-1').then(() => {
    expect(screen.getAllByText('Ungeklärt')).toHaveLength(result.extraction.positions.length); expect(screen.queryByText('2,5 Stk.')).not.toBeInTheDocument();
    expect(button()).not.toBeInTheDocument(); expect(screen.queryByRole('checkbox')).not.toBeInTheDocument(); expect(screen.getByText('Klärung erforderlich – keine Buchung.')).toBeInTheDocument(); rendered.unmount();
  });
});
it('uses one single-order path for repeated identical references and never offers an empty receipt', async () => {
  const result = data(); result.extraction.orderReferences = ['BE-1', 'BE-1']; api.getDeliveryNoteReview.mockResolvedValue(result);
  const rendered = render(view()); await screen.findByText('LS-1'); expect(button()).toBeInTheDocument(); expect(screen.queryByRole('region', { name: 'Mehrere Bestellungen zuordnen' })).not.toBeInTheDocument();
  rendered.unmount(); result.extraction.positions = []; api.getDeliveryNoteReview.mockResolvedValue(result); render(view()); await screen.findByText('LS-1');
  expect(button()).not.toBeInTheDocument(); expect(screen.getByText(/Keine Lieferpositionen erkannt/)).toBeInTheDocument();
});
it('does not show single-order remainder claims or buttons for distinct multiple references', async () => {
  const result = data(); result.extraction.orderReferences = ['BE-1', 'BE-2']; api.getDeliveryNoteReview.mockResolvedValue(result); render(view()); await screen.findByText('LS-1');
  expect(screen.queryByRole('columnheader', { name: 'Rest laut Abgleich' })).not.toBeInTheDocument(); expect(button()).not.toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Mehrere Bestellungen zuordnen' })).toBeInTheDocument();
});
it('guards footer, X and Escape after receipt confirmation without persisting that authorization', async () => {
  render(view()); await screen.findByText('LS-1'); fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); fireEvent.click(screen.getByRole('button', { name: 'Dialog schließen' })); fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(window.confirm).toHaveBeenCalledTimes(3); expect(closed).not.toHaveBeenCalled(); expect(screen.getByRole('checkbox')).toBeChecked();
  jest.mocked(window.confirm).mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(closed).toHaveBeenCalledTimes(1);
  expect(window.sessionStorage.length).toBe(0);
});
it('blocks every close path during a pending booking, sends once and does not require discard after success', async () => {
  let finish!: () => void; api.bookDeliveryNoteReceipt.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({} as never); }));
  render(view()); await screen.findByText('LS-1'); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!);
  expect(screen.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Dialog schließen' })).toBeDisabled();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(closed).not.toHaveBeenCalled(); expect(window.confirm).not.toHaveBeenCalled();
  await act(async () => finish()); await screen.findByText(/Wareneingang erfolgreich gebucht/); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
  expect(closed).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled(); expect(api.bookDeliveryNoteReceipt).toHaveBeenCalledTimes(1);
});
it('retries failed reads explicitly, rejects a different document and ignores an unmounted read', async () => {
  api.getDeliveryNoteReview.mockRejectedValueOnce(new Error('offline')); const rendered = render(view()); await screen.findByRole('alert'); expect(api.getDeliveryNoteReview).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Erneut prüfen' })); await screen.findByText('LS-1'); expect(api.getDeliveryNoteReview).toHaveBeenCalledTimes(2); rendered.unmount();
  api.getDeliveryNoteReview.mockResolvedValueOnce({ ...data(), itemId: 'different' }); const wrong = render(view()); await screen.findByRole('alert'); expect(button()).not.toBeInTheDocument(); wrong.unmount();
  let finish!: (value: DeliveryNoteReview) => void; api.getDeliveryNoteReview.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); const pending = render(view()); pending.unmount();
  await act(async () => finish(data())); expect(booked).not.toHaveBeenCalled(); expect(api.bookDeliveryNoteReceipt).not.toHaveBeenCalled();
});
it('does not refresh a new workspace after an old dialog unmounts during booking', async () => {
  let finish!: () => void; api.bookDeliveryNoteReceipt.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({} as never); }));
  const rendered = render(view()); await screen.findByText('LS-1'); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!); rendered.unmount();
  await act(async () => finish()); expect(booked).not.toHaveBeenCalled(); expect(api.bookDeliveryNoteReceipt).toHaveBeenCalledTimes(1);
});
it('protects unsaved multi-order choices through the same close guard', async () => {
  const result = data(); result.extraction.orderReferences = ['BE-1', 'BE-2']; result.allocationCandidates = [{ orderId: 'o1', number: 'BE-1', version: 3, supplierName: 'Lieferant', lines: [{ orderLineId: 'l1', description: 'Profil', unit: 'Stk.', openQuantity: 4 }] }];
  api.getDeliveryNoteReview.mockResolvedValue(result); render(view()); await screen.findByText('LS-1'); fireEvent.change(screen.getByRole('combobox'), { target: { value: '0' } });
  fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(window.confirm).toHaveBeenCalledTimes(1); expect(closed).not.toHaveBeenCalled(); expect(screen.getByRole('combobox')).toHaveValue('0'); expect(api.bookDeliveryNoteBatch).not.toHaveBeenCalled();
});
it('retains successful booking when overview refresh fails', async () => {
  booked.mockRejectedValue(new Error('refresh_failed')); render(view()); await screen.findByText('LS-1');
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!);
  await screen.findByText(/Wareneingang erfolgreich gebucht/); await waitFor(() => expect(booked).toHaveBeenCalled());
  expect(screen.queryByRole('alert')).not.toBeInTheDocument(); expect(button()).not.toBeInTheDocument();
});

describe('retained receipt review after an unconfirmed booking', () => {
  const multiData = (): DeliveryNoteReview => ({ ...data(), multiOrderBookingEnabled: true,
    extraction: { ...data().extraction, orderReferences: ['BE-1', 'BE-2'], positions: [1, 2].map(id => ({ lineNumber: id, description: `Profil ${id}`, deliveredQuantity: 1.5, unit: 'Stk.' })) },
    proposal: { decision: 'REVIEW_REQUIRED', orderId: null, expectedOrderVersion: null, reasons: [], lines: [] },
    allocationCandidates: [1, 2].map(id => ({ orderId: `o${id}`, number: `BE-${id}`, version: id + 2, supplierName: 'Lieferant', lines: [{ orderLineId: `l${id}`, description: `Profil ${id}`, unit: 'Stk.', openQuantity: 4 }] })),
    multiOrderProposal: { decision: 'READY_FOR_CONFIRMATION', reasons: [], expectedOrderVersions: [{ orderId: 'o1', version: 3 }, { orderId: 'o2', version: 4 }], lines: [1, 2].map(id => ({ deliveryLineNumber: id, orderId: `o${id}`, orderNumber: `BE-${id}`, orderLineId: `l${id}`, deliveredQuantity: 1.5, remainingQuantity: 2.5, issues: [] })) },
  });
  const prepare = async (mode: 'single' | 'multi') => {
    if (mode === 'multi') { api.getDeliveryNoteReview.mockResolvedValue(multiData()); api.reviewDeliveryNoteAllocation.mockResolvedValue(multiData()); }
    const rendered = render(view()); await screen.findByText('LS-1');
    if (mode === 'multi') {
      screen.getAllByRole('combobox').forEach((select, index) => fireEvent.change(select, { target: { value: String(index) } }));
      fireEvent.click(screen.getByRole('button', { name: 'Zuordnung prüfen' })); await screen.findByRole('checkbox');
    }
    return rendered;
  };
  const receiptButton = (mode: 'single' | 'multi') => screen.getByRole('button', { name: mode === 'single' ? 'Wareneingang verbindlich buchen' : 'Alle Wareneingänge gemeinsam buchen' });
  for (const mode of ['single', 'multi'] as const) {
    it.each(['footer', 'header', 'escape'])(`protects failed ${mode} receipt review through %s`, async path => {
      const write = mode === 'single' ? api.bookDeliveryNoteReceipt : api.bookDeliveryNoteBatch; write.mockRejectedValueOnce(new Error('private_network_detail'));
      await prepare(mode); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(receiptButton(mode)); await screen.findByRole('alert');
      expect(screen.getByRole('checkbox')).toBeChecked(); expect(screen.getByRole('checkbox')).toBeDisabled(); expect(screen.getByRole('checkbox')).toHaveAttribute('data-autosave-ignore');
      expect(screen.getByText('Buchungsstand unbestätigt – Bestand aktualisieren.')).toBeInTheDocument(); expect(screen.getByText(/nicht automatisch zwischengespeichert/)).toBeInTheDocument();
      expect(screen.queryByText(/plausibel – (noch )?nicht gebucht/)).not.toBeInTheDocument(); expect(screen.queryByText(/private_network_detail/)).not.toBeInTheDocument();
      const requestClose = () => path === 'escape' ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }) : fireEvent.click(screen.getByRole('button', { name: path === 'header' ? 'Dialog schließen' : 'Schließen', exact: true }));
      requestClose(); expect(window.confirm).toHaveBeenCalledTimes(1); expect(closed).not.toHaveBeenCalled(); expect(screen.getByRole('checkbox')).toBeChecked();
      if (mode === 'multi') {
        screen.getAllByRole('combobox').forEach((select, index) => { expect(select).toHaveValue(String(index)); expect(select).toBeDisabled(); });
        expect(api.reviewDeliveryNoteAllocation).toHaveBeenCalledTimes(1);
      }
      expect(screen.queryByRole('button', { name: /^(Wareneingang verbindlich buchen|Alle Wareneingänge gemeinsam buchen|Zuordnung prüfen|Erneut prüfen)$/ })).not.toBeInTheDocument();
      expect(write).toHaveBeenCalledTimes(1); expect(booked).not.toHaveBeenCalled(); expect(window.sessionStorage.length).toBe(0);
      jest.mocked(window.confirm).mockReturnValue(true); requestClose(); expect(closed).toHaveBeenCalledTimes(1); expect(write).toHaveBeenCalledTimes(1);
    });

    it(`clears failed ${mode} receipt choices on document switch`, async () => {
      const write = mode === 'single' ? api.bookDeliveryNoteReceipt : api.bookDeliveryNoteBatch; write.mockRejectedValueOnce(new Error('offline'));
      const rendered = await prepare(mode); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(receiptButton(mode)); await screen.findByRole('alert');
      api.getDeliveryNoteReview.mockResolvedValue({ ...data(), itemId: 'd2' }); rendered.rerender(view('d2')); await screen.findByRole('checkbox');
      expect(screen.getByRole('checkbox')).not.toBeChecked(); expect(screen.queryByRole('alert')).not.toBeInTheDocument(); expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(closed).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled(); expect(write).toHaveBeenCalledTimes(1);
    });

    it(`closes a confirmed ${mode} receipt without discard after overview failure`, async () => {
      booked.mockRejectedValueOnce(new Error('overview_failed')); await prepare(mode); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(receiptButton(mode));
      await screen.findByText(mode === 'single' ? /Wareneingang erfolgreich gebucht/ : /Sammel-Wareneingang erfolgreich gebucht/);
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument(); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(closed).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled(); expect(booked).toHaveBeenCalledTimes(1);
      expect(mode === 'single' ? api.bookDeliveryNoteReceipt : api.bookDeliveryNoteBatch).toHaveBeenCalledTimes(1);
    });

    it(`closes an untouched ${mode} receipt review without a discard warning`, async () => {
      if (mode === 'multi') api.getDeliveryNoteReview.mockResolvedValue(multiData()); render(view()); await screen.findByText('LS-1');
      fireEvent.click(screen.getByRole('button', { name: 'Dialog schließen' })); expect(closed).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled();
      expect(api.reviewDeliveryNoteAllocation).not.toHaveBeenCalled(); expect(api.bookDeliveryNoteReceipt).not.toHaveBeenCalled(); expect(api.bookDeliveryNoteBatch).not.toHaveBeenCalled();
    });
  }
});
