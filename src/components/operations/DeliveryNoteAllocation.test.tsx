import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { procurementApi, type DeliveryNoteReview } from '@/services/api/procurement.api';
import DeliveryNoteAllocation from './DeliveryNoteAllocation';
jest.mock('@/services/api/procurement.api', () => ({ procurementApi: { reviewDeliveryNoteAllocation: jest.fn(), bookDeliveryNoteBatch: jest.fn() } }));
const api = jest.mocked(procurementApi);
const review = (): DeliveryNoteReview => ({ itemId: 'd', sha256: 'original', extractionHash: 'extraction', bookingEnabled: true, multiOrderBookingEnabled: true,
  extraction: { orderReferences: ['BE-1', 'BE-2'], positions: [1, 2].map(id => ({ lineNumber: id, description: 'Profil', deliveredQuantity: 1, unit: 'Stk.' })) },
  proposal: { decision: 'REVIEW_REQUIRED', orderId: null, expectedOrderVersion: null, reasons: [], lines: [] },
  allocationCandidates: [1, 2].map(id => ({ orderId: `o${id}`, number: `BE-${id}`, version: id, supplierName: 'Supplier', lines: [{ orderLineId: `l${id}`, description: 'Profil', unit: 'Stk.', openQuantity: 3 }] })),
  multiOrderProposal: { decision: 'READY_FOR_CONFIRMATION', reasons: [], expectedOrderVersions: [{ orderId: 'o1', version: 1 }, { orderId: 'o2', version: 2 }], lines: [] },
});
const onBooked = jest.fn(); const onBusy = jest.fn();
const button = () => screen.queryByRole('button', { name: 'Alle Wareneingänge gemeinsam buchen' });
const view = (canWrite = true) => <DeliveryNoteAllocation review={review()} canWrite={canWrite} onBusy={onBusy} onBooked={onBooked} />;
const selectAndCheck = async () => {
  fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: '0' } });
  fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: '1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zuordnung prüfen' }));
  await screen.findByText('Mehrbestellungs-Zuordnung plausibel – nicht gebucht.');
};
beforeEach(() => { jest.resetAllMocks(); api.reviewDeliveryNoteAllocation.mockResolvedValue(review()); api.bookDeliveryNoteBatch.mockResolvedValue({} as never); onBooked.mockResolvedValue(undefined); });
it('books only after explicit confirmation and sends the checked allocation and versions', async () => {
  render(view()); await selectAndCheck(); expect(button()).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!);
  await screen.findByText(/Alle Wareneingänge wurden gemeinsam gebucht/);
  expect(api.bookDeliveryNoteBatch).toHaveBeenCalledWith('d', { confirmation: 'CONFIRM_MULTI_ORDER_GOODS_RECEIPT', expectedSha256: 'original', expectedExtractionHash: 'extraction',
    expectedOrderVersions: [{ orderId: 'o1', version: 1 }, { orderId: 'o2', version: 2 }],
    assignments: [{ deliveryLineNumber: 1, orderId: 'o1', orderLineId: 'l1' }, { deliveryLineNumber: 2, orderId: 'o2', orderLineId: 'l2' }] });
  expect(api.bookDeliveryNoteBatch).toHaveBeenCalledTimes(1); expect(button()).not.toBeInTheDocument();
});
it('clears approval and confirmation after changing allocation', async () => {
  render(view()); await selectAndCheck(); fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: '0' } });
  expect(button()).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Zuordnung prüfen' }));
  await screen.findByText('Mehrbestellungs-Zuordnung plausibel – nicht gebucht.');
  expect(screen.getByRole('checkbox')).not.toBeChecked(); expect(button()).toBeDisabled();
});
it.each(['readonly', 'permission'])('does not book with %s access', async mode => {
  if (mode === 'permission') api.reviewDeliveryNoteAllocation.mockResolvedValue({ ...review(), multiOrderBookingEnabled: false });
  render(view(mode !== 'readonly')); await selectAndCheck(); expect(button()).not.toBeInTheDocument();
});
it('locks the allocation after an uncertain booking failure', async () => {
  api.bookDeliveryNoteBatch.mockRejectedValue(new Error('lost')); render(view()); await selectAndCheck();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!);
  await screen.findByRole('alert'); expect(button()).not.toBeInTheDocument(); expect(screen.getAllByRole('combobox')[0]).toBeDisabled(); expect(onBooked).not.toHaveBeenCalled();
});
it('retains success even if the subsequent refresh fails', async () => {
  onBooked.mockRejectedValue(new Error('refresh')); render(view()); await selectAndCheck();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!);
  await screen.findByText(/Alle Wareneingänge wurden gemeinsam gebucht/); await waitFor(() => expect(onBooked).toHaveBeenCalled());
  expect(screen.queryByRole('alert')).not.toBeInTheDocument(); expect(button()).not.toBeInTheDocument();
});
it.each(['itemId', 'sha256', 'extractionHash'] as const)('refuses a checked allocation for a different %s', async key => {
  const response = review(); response[key] = 'changed'; api.reviewDeliveryNoteAllocation.mockResolvedValue(response); render(view());
  fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: '0' } }); fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: '1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zuordnung prüfen' })); await screen.findByRole('alert'); expect(button()).not.toBeInTheDocument(); expect(api.bookDeliveryNoteBatch).not.toHaveBeenCalled();
});
it('reports unsaved allocation choices, clears dirty state on success and never stores receipt confirmation', async () => {
  const dirty = jest.fn(); render(<DeliveryNoteAllocation review={review()} canWrite onBusy={onBusy} onBooked={onBooked} onDirtyChange={dirty} />);
  expect(dirty).toHaveBeenLastCalledWith(false); await selectAndCheck(); expect(dirty).toHaveBeenLastCalledWith(true);
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!); await screen.findByText(/Alle Wareneingänge wurden gemeinsam gebucht/); expect(dirty).toHaveBeenLastCalledWith(false);
});
it('drops a late check after unmount and never runs booking or workspace callbacks from it', async () => {
  let finish!: (value: DeliveryNoteReview) => void; api.reviewDeliveryNoteAllocation.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const rendered = render(view()); fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: '0' } }); fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: '1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zuordnung prüfen' })); rendered.unmount(); await act(async () => finish(review())); expect(onBooked).not.toHaveBeenCalled(); expect(api.bookDeliveryNoteBatch).not.toHaveBeenCalled();
});
it('does not reset busy state or refresh a replacement workspace after unmounting during booking', async () => {
  let finish!: () => void; api.bookDeliveryNoteBatch.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({} as never); }));
  const rendered = render(view()); await selectAndCheck(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!); expect(onBusy).toHaveBeenCalledWith(true); rendered.unmount();
  await act(async () => finish()); expect(onBusy).not.toHaveBeenCalledWith(false); expect(onBooked).not.toHaveBeenCalled(); expect(api.bookDeliveryNoteBatch).toHaveBeenCalledTimes(1);
});

it('keeps allocation dirty and receipt confirmation visible after an uncertain booking', async () => {
  const dirty = jest.fn(); api.bookDeliveryNoteBatch.mockRejectedValueOnce(new Error('lost'));
  render(<DeliveryNoteAllocation review={review()} canWrite onBusy={onBusy} onBooked={onBooked} onDirtyChange={dirty} />);
  await selectAndCheck(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!); await screen.findByRole('alert');
  expect(dirty).toHaveBeenLastCalledWith(true); expect(screen.getByRole('checkbox')).toBeChecked(); expect(screen.getByRole('checkbox')).toBeDisabled();
  expect(screen.getByText('Buchungsstand unbestätigt – Bestand aktualisieren.')).toBeInTheDocument(); expect(screen.queryByText('Mehrbestellungs-Zuordnung plausibel – nicht gebucht.')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Zuordnung prüfen' })).not.toBeInTheDocument(); expect(button()).not.toBeInTheDocument();
  expect(api.bookDeliveryNoteBatch).toHaveBeenCalledTimes(1); expect(onBooked).not.toHaveBeenCalled();
});

it('ignores late selection events after an unconfirmed receipt instead of hiding the locked choices', async () => {
  api.bookDeliveryNoteBatch.mockRejectedValueOnce(new Error('lost')); render(view()); await selectAndCheck();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!); await screen.findByRole('alert');
  fireEvent.change(screen.getAllByRole('combobox')[1], { target: { value: '' } });
  expect(screen.getAllByRole('combobox')[1]).toHaveValue('1'); expect(screen.getByRole('checkbox')).toBeChecked();
  expect(screen.getByText('Buchungsstand unbestätigt – Bestand aktualisieren.')).toBeInTheDocument(); expect(api.reviewDeliveryNoteAllocation).toHaveBeenCalledTimes(1); expect(api.bookDeliveryNoteBatch).toHaveBeenCalledTimes(1);
});


describe('readable selected order positions', () => {
  const longReview = (): DeliveryNoteReview => { const result = review(); result.extraction.positions[0].deliveredQuantity = 1.5; result.allocationCandidates![0].lines[0] = { ...result.allocationCandidates![0].lines[0], description: 'Stahlprofil Nord\nmit-langer-ungetrennter-Montageabschnittsbezeichnung-1234567890', openQuantity: 3.125 }; return result; };
  const renderLong = (result = longReview(), canWrite = true) => render(<DeliveryNoteAllocation review={result} canWrite={canWrite} onBusy={onBusy} onBooked={onBooked} />);
  const firstNote = () => screen.getByRole('note', { name: 'Gewählte Bestellposition für Lieferposition 1', exact: true });
  it('describes each chosen order line fully without adding the readout to the select name', () => {
    const result = longReview(); renderLong(result); const select = screen.getAllByRole('combobox')[0]; fireEvent.change(select, { target: { value: '0' } });
    const note = firstNote(); expect(note.textContent).toContain(result.allocationCandidates![0].lines[0].description); expect(note).toHaveTextContent('BE-1'); expect(note).toHaveTextContent('Offen laut Auswahlstand: 3,125 Stk.');
    expect(select).toHaveAccessibleName('Zuordnung Position 1 · Profil · 1,5 Stk.'); expect(note).toContainElement(document.getElementById(select.getAttribute('aria-describedby')!)); expect(select).toHaveAccessibleDescription(expect.stringContaining('Montageabschnittsbezeichnung')); expect(note).toHaveClass('[overflow-wrap:anywhere]');
    expect(api.reviewDeliveryNoteAllocation).not.toHaveBeenCalled(); expect(api.bookDeliveryNoteBatch).not.toHaveBeenCalled();
  });
  it('does not select the first option for an empty or cleared choice', () => {
    renderLong(); const select = screen.getAllByRole('combobox')[0]; expect(screen.queryByRole('note')).not.toBeInTheDocument(); expect(select).not.toHaveAttribute('aria-describedby');
    fireEvent.change(select, { target: { value: '0' } }); expect(firstNote()).toHaveTextContent('BE-1'); fireEvent.change(select, { target: { value: '' } }); expect(screen.queryByRole('note')).not.toBeInTheDocument(); expect(select).not.toHaveAttribute('aria-describedby');
  });
  it('updates only the changed selection and keeps the two description references distinct', () => {
    renderLong(); const selects = screen.getAllByRole('combobox'); fireEvent.change(selects[0], { target: { value: '0' } }); fireEvent.change(selects[1], { target: { value: '1' } });
    expect(selects[0].getAttribute('aria-describedby')).not.toBe(selects[1].getAttribute('aria-describedby')); fireEvent.change(selects[0], { target: { value: '1' } });
    expect(firstNote()).toHaveTextContent('BE-2'); expect(firstNote().textContent).not.toContain('Montageabschnittsbezeichnung'); expect(selects[1]).toHaveValue('1'); expect(api.bookDeliveryNoteBatch).not.toHaveBeenCalled();
  });
  it('keeps the complete selected position readable after an unconfirmed booking', async () => {
    const result = longReview(); api.reviewDeliveryNoteAllocation.mockResolvedValue(result); api.bookDeliveryNoteBatch.mockRejectedValueOnce(new Error('offline')); renderLong(result); await selectAndCheck(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!); await screen.findByRole('alert');
    const select = screen.getAllByRole('combobox')[0]; expect(select).toBeDisabled(); expect(firstNote().textContent).toContain(result.allocationCandidates![0].lines[0].description); expect(firstNote()).toHaveTextContent('Offen laut Auswahlstand: 3,125 Stk.');
    expect(firstNote()).toContainElement(document.getElementById(select.getAttribute('aria-describedby')!)); expect(select).toHaveAccessibleDescription(expect.stringContaining('Montageabschnittsbezeichnung')); expect(api.bookDeliveryNoteBatch).toHaveBeenCalledTimes(1); expect(onBooked).not.toHaveBeenCalled();
  });
  it('retains full readouts while the booking response is pending', async () => {
    let finish!: () => void; api.bookDeliveryNoteBatch.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({} as never); }));
    const result = longReview(); api.reviewDeliveryNoteAllocation.mockResolvedValue(result); renderLong(result); await selectAndCheck(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!);
    expect(firstNote().textContent).toContain(result.allocationCandidates![0].lines[0].description); expect(screen.getAllByRole('combobox')[0]).toBeDisabled(); await act(async () => finish()); expect(api.bookDeliveryNoteBatch).toHaveBeenCalledTimes(1); expect(onBooked).toHaveBeenCalledTimes(1);
  });
  it('lets read-only users inspect the full selected line without offering a booking', async () => {
    const result = longReview(); api.reviewDeliveryNoteAllocation.mockResolvedValue(result); renderLong(result, false); await selectAndCheck(); expect(firstNote().textContent).toContain(result.allocationCandidates![0].lines[0].description); expect(button()).not.toBeInTheDocument(); expect(api.bookDeliveryNoteBatch).not.toHaveBeenCalled();
  });
  it.each([[0.00001, '0,00001'], [Number.NaN, 'ungeklärt']] as const)('formats available quantity %s without rounding to a money amount or inventing zero', (value, label) => {
    const result = longReview(); result.allocationCandidates![0].lines[0].openQuantity = value; renderLong(result); fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: '0' } });
    expect(firstNote()).toHaveTextContent(`Offen laut Auswahlstand: ${label} Stk.`); expect(api.bookDeliveryNoteBatch).not.toHaveBeenCalled();
  });
});

it('ignores late selection events during the read-only allocation check', async () => {
  let finish!: (value: DeliveryNoteReview) => void; api.reviewDeliveryNoteAllocation.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  render(view()); screen.getAllByRole('combobox').forEach((select, index) => fireEvent.change(select, { target: { value: String(index) } }));
  fireEvent.click(screen.getByRole('button', { name: 'Zuordnung prüfen' })); expect(screen.getAllByRole('combobox')[0]).toBeDisabled();
  fireEvent.change(screen.getAllByRole('combobox')[0], { target: { value: '' } }); expect(screen.getAllByRole('combobox')[0]).toHaveValue('0');
  await act(async () => finish(review())); await screen.findByRole('checkbox'); expect(button()).toBeDisabled(); expect(api.reviewDeliveryNoteAllocation).toHaveBeenCalledTimes(1); expect(api.bookDeliveryNoteBatch).not.toHaveBeenCalled();
});
