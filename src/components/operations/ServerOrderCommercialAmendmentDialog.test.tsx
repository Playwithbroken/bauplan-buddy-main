import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerOrderCommercialAmendmentDialog from "@/components/operations/ServerOrderCommercialAmendmentDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import type { ProcurementOrderRecord } from "@/services/api/procurement.api";

const order: ProcurementOrderRecord = { id: "o1", number: "BE-1", supplierId: "s1", projectId: null, status: "ORDERED", expectedDate: null, totalAmount: "100", currency: "EUR", version: 5, updatedAt: "2026-09-05T10:00:00Z", lines: [
  { id: "l1", inventoryItemId: "i1", quantity: "2", receivedQuantity: "0", unitPrice: "25", totalPrice: "50", inventoryItem: { id: "i1", name: "Träger", unit: "m" } },
  { id: "l2", inventoryItemId: "i2", quantity: "5", receivedQuantity: "0", unitPrice: "10", totalPrice: "50", inventoryItem: { id: "i2", name: "Platte", unit: "St" } },
] };
const setup = (onSave = jest.fn().mockResolvedValue(undefined)) => { render(<DialogManagerProvider><ServerOrderCommercialAmendmentDialog order={order} onClose={jest.fn()} onSave={onSave} /></DialogManagerProvider>); return onSave; };
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Bestellnachtrag verbindlich speichern" }));
const form = () => screen.getByLabelText('Grund des Bestellnachtrags').closest('form')!;
const mount = (save = jest.fn().mockResolvedValue(undefined), close = jest.fn(), record = order) => { render(<DialogManagerProvider><ServerOrderCommercialAmendmentDialog order={record} onClose={close} onSave={save} /></DialogManagerProvider>); return { save, close }; };
const fill = () => { fireEvent.change(screen.getByLabelText('Neue Bestellmenge Träger'), { target: { value: '2,5' } }); fireEvent.change(screen.getByLabelText('Grund des Bestellnachtrags'), { target: { value: 'Aufmaß korrigiert\nBeschichtung ergänzt' } }); fireEvent.click(screen.getByLabelText('Bestellnachtrag bestätigen')); };
const closeThrough = (mode: string) => mode === 'Escape' ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' }) : fireEvent.click(screen.getByRole('button', { name: mode === 'X' ? 'Dialog schließen' : 'Schließen', exact: true }));

describe("ServerOrderCommercialAmendmentDialog", () => {
  afterEach(() => jest.restoreAllMocks());
  it("requires at least one actual change", () => { const save = setup(); submit(); expect(screen.getByRole("alert")).toHaveTextContent("Mindestens eine"); expect(save).not.toHaveBeenCalled(); });
  it("submits every line with the captured revision and normalized decimals", async () => { const save = setup(); fireEvent.change(screen.getByLabelText("Neue Bestellmenge Träger"), { target: { value: "2,5" } }); fireEvent.change(screen.getByLabelText("Neuer Bestellpreis Platte"), { target: { value: "10,1256" } }); fireEvent.change(screen.getByLabelText("Grund des Bestellnachtrags"), { target: { value: " Aufmaß korrigiert " } }); fireEvent.click(screen.getByLabelText("Bestellnachtrag bestätigen")); submit(); await waitFor(() => expect(save).toHaveBeenCalledWith({ expectedVersion: 5, reason: "Aufmaß korrigiert", confirmation: "AMEND_PURCHASE_ORDER", lines: [{ purchaseOrderLineId: "l1", quantity: 2.5, unitPrice: 25 }, { purchaseOrderLineId: "l2", quantity: 5, unitPrice: 10.1256 }] })); });
  it("rejects invalid quantities and resets confirmation after edits", () => { const save = setup(); fireEvent.change(screen.getByLabelText("Neue Bestellmenge Träger"), { target: { value: "3" } }); fireEvent.change(screen.getByLabelText("Grund des Bestellnachtrags"), { target: { value: "Korrektur" } }); fireEvent.click(screen.getByLabelText("Bestellnachtrag bestätigen")); fireEvent.change(screen.getByLabelText("Neue Bestellmenge Träger"), { target: { value: "0" } }); expect(screen.getByLabelText("Bestellnachtrag bestätigen")).not.toBeChecked(); submit(); expect(screen.getByRole("alert")).toHaveTextContent("größer als null"); expect(save).not.toHaveBeenCalled(); });
  it("prevents repeat writes while pending and after an uncertain result", async () => { let reject!: (error: Error) => void; const save = setup(jest.fn(() => new Promise<void>((_, rejectPromise) => { reject = rejectPromise; }))); fireEvent.change(screen.getByLabelText("Neue Bestellmenge Träger"), { target: { value: "3" } }); fireEvent.change(screen.getByLabelText("Grund des Bestellnachtrags"), { target: { value: "Korrektur" } }); fireEvent.click(screen.getByLabelText("Bestellnachtrag bestätigen")); submit(); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1); await act(async () => { reject(new Error("offline")); }); expect(screen.getByRole("alert")).toHaveTextContent("nicht bestätigt"); expect(screen.getByRole("button", { name: "Bestellnachtrag verbindlich speichern" })).toBeDisabled(); });

  it('keeps fixed form actions and readable original positions in the shared window', () => {
    mount(); const dialog = screen.getByRole('dialog'), action = screen.getByRole('button', { name: 'Bestellnachtrag verbindlich speichern' }); expect(dialog).toHaveAttribute('data-dialog-frame'); expect(within(dialog).getByRole('group', { name: 'Fenstersteuerung' })).toContainElement(screen.getByRole('button', { name: 'Dialog schließen' }));
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(action); expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(action).toHaveAttribute('form', form().id);
    expect(screen.getByRole('region', { name: 'Bestellposition 1: Träger' })).toHaveTextContent('2 m'); expect(screen.getByRole('region', { name: 'Bestellposition 1: Träger' })).toHaveTextContent('25 EUR'); expect(screen.getByRole('region', { name: 'Bestellwert-Vorschau' })).toHaveTextContent('100,00');
    expect(screen.getByLabelText('Grund des Bestellnachtrags').tagName).toBe('TEXTAREA'); expect(screen.getByLabelText('Grund des Bestellnachtrags')).toHaveAttribute('aria-required', 'true'); expect(screen.getByLabelText('Grund des Bestellnachtrags')).not.toBeInvalid();
  });

  it('focuses repeated validation failures and keeps the reason and unrounded working values', () => {
    const { save } = mount(); fill(); fireEvent.change(screen.getByLabelText('Neuer Bestellpreis Platte'), { target: { value: '10,1256' } }); fireEvent.change(screen.getByLabelText('Neue Bestellmenge Träger'), { target: { value: '0' } }); submit(); expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByRole('region', { name: 'Bestellwert-Vorschau' })).toHaveTextContent('Eingaben prüfen');
    screen.getByLabelText('Grund des Bestellnachtrags').focus(); fireEvent.submit(form()); expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('Neuer Bestellpreis Platte')).toHaveValue('10,1256'); expect(screen.getByLabelText('Grund des Bestellnachtrags')).toHaveValue('Aufmaß korrigiert\nBeschichtung ergänzt'); expect(save).not.toHaveBeenCalled();
  });

  it.each(['footer', 'X', 'Escape'])('keeps reviewed quantity price and reason when closure through %s is rejected', mode => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { save, close } = mount(); fill(); fireEvent.change(screen.getByLabelText('Neuer Bestellpreis Platte'), { target: { value: '10,1256' } }); closeThrough(mode); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled(); expect(screen.getByLabelText('Neue Bestellmenge Träger')).toHaveValue('2,5'); expect(screen.getByLabelText('Neuer Bestellpreis Platte')).toHaveValue('10,1256'); expect(screen.getByLabelText('Grund des Bestellnachtrags')).toHaveValue('Aufmaß korrigiert\nBeschichtung ergänzt');
  });

  it('closes a pristine amendment without a discard warning', () => { const confirm = jest.spyOn(window, 'confirm'); const { close } = mount(); closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); });

  it('requires acknowledgement again after quantity price and reason edits', () => {
    mount(); for (const [label, value] of [['Neue Bestellmenge Träger', '2,5'], ['Neuer Bestellpreis Platte', '10,1256'], ['Grund des Bestellnachtrags', 'Aufmaß\nGeprüft']]) { fireEvent.click(screen.getByLabelText('Bestellnachtrag bestätigen')); expect(screen.getByLabelText('Bestellnachtrag bestätigen')).toBeChecked(); fireEvent.change(screen.getByLabelText(label), { target: { value } }); expect(screen.getByLabelText('Bestellnachtrag bestätigen')).not.toBeChecked(); }
  });

  it('locks every position and close path while only one amendment write is pending', async () => {
    let finish!: () => void; const { save, close } = mount(jest.fn(() => new Promise<void>(resolve => { finish = resolve; }))); fill(); fireEvent.submit(form()); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1);
    for (const label of ['Neue Bestellmenge Träger', 'Neuer Bestellpreis Träger', 'Neue Bestellmenge Platte', 'Neuer Bestellpreis Platte', 'Grund des Bestellnachtrags', 'Bestellnachtrag bestätigen']) expect(screen.getByLabelText(label)).toBeDisabled(); for (const mode of ['footer', 'X', 'Escape']) closeThrough(mode); expect(close).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Neue Bestellmenge Träger'), { target: { value: '99' } }); fireEvent.change(screen.getByLabelText('Neuer Bestellpreis Platte'), { target: { value: '999' } }); expect(screen.getByLabelText('Neue Bestellmenge Träger')).toHaveValue('2,5'); expect(screen.getByLabelText('Neuer Bestellpreis Platte')).toHaveValue('10'); await act(async () => finish()); expect(await screen.findByRole('status')).toHaveTextContent('Bestellnachtrag gespeichert');
  });

  it('preserves an uncertain amendment with focused feedback and prevents a second write', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { save, close } = mount(jest.fn().mockRejectedValue(new Error('private_provider_details'))); fill(); fireEvent.submit(form()); expect(await screen.findByRole('alert')).toHaveFocus(); expect(screen.getByRole('alert')).toHaveTextContent('Bestellnachtrag nicht bestätigt'); expect(screen.queryByText(/private_provider_details/)).not.toBeInTheDocument(); fireEvent.change(screen.getByLabelText('Grund des Bestellnachtrags'), { target: { value: 'Verloren' } }); expect(screen.getByLabelText('Grund des Bestellnachtrags')).toHaveValue('Aufmaß korrigiert\nBeschichtung ergänzt'); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1); closeThrough('footer'); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled();
  });

  it('marks acknowledged amendment saved and closes without a false discard warning', async () => {
    const confirm = jest.spyOn(window, 'confirm'); const { save, close } = mount(); fill(); submit(); expect(await screen.findByRole('status')).toHaveTextContent('Bestellnachtrag gespeichert'); expect(screen.getByRole('button', { name: 'Bestellnachtrag verbindlich speichern' })).toBeDisabled(); closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); expect(save).toHaveBeenCalledTimes(1);
  });

  it.each(['', 'invalid-currency'])('keeps preview usable without inventing euros for currency %s', currency => {
    expect(() => mount(undefined, undefined, { ...order, currency })).not.toThrow(); const preview = screen.getByRole('region', { name: 'Bestellwert-Vorschau' }); expect(preview).toHaveTextContent('100,00'); expect(preview).toHaveTextContent(currency ? 'Währung prüfen' : 'Währung fehlt'); expect(preview).not.toHaveTextContent('€'); expect(preview).not.toHaveTextContent('EUR');
  });

  it('does not display an unsafe preview as a valid monetary amount or write it', () => {
    const { save } = mount(); fill(); fireEvent.change(screen.getByLabelText('Neue Bestellmenge Träger'), { target: { value: '1000000000000' } }); fireEvent.change(screen.getByLabelText('Neuer Bestellpreis Träger'), { target: { value: '100000000000' } }); const preview = screen.getByRole('region', { name: 'Bestellwert-Vorschau' }); expect(preview).toHaveTextContent('Eingaben prüfen'); expect(preview).not.toHaveTextContent('€'); submit(); expect(screen.getByRole('alert')).toHaveFocus(); expect(save).not.toHaveBeenCalled();
  });

  it('explains an empty position source and prevents submitting an empty amendment', () => {
    const { save } = mount(undefined, undefined, { ...order, lines: [] }); expect(screen.getByText('Keine Bestellpositionen vorhanden.')).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Bestellnachtrag verbindlich speichern' })).toBeDisabled(); expect(screen.getByLabelText('Grund des Bestellnachtrags')).toBeDisabled(); expect(screen.getByLabelText('Bestellnachtrag bestätigen')).toBeDisabled(); fireEvent.submit(form()); expect(save).not.toHaveBeenCalled();
  });
});
