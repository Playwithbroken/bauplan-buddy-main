import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerOrderConfirmationDialog from "@/components/operations/ServerOrderConfirmationDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import type { ProcurementOrderRecord } from "@/services/api/procurement.api";

const order = { id: "o1", number: "BE-1", supplierId: "s1", projectId: null, status: "ORDERED", expectedDate: "2026-09-15T00:00:00Z", totalAmount: "100", currency: "EUR", version: 4, updatedAt: "2026-09-07", lines: [], dispatches: [{ id: "d1", orderVersion: 4, channel: "EMAIL", recipient: "order@example.test", note: null, snapshotHash: "abc", sentAt: "2026-09-07T10:00:00Z", sentBy: "m1", confirmations: [] }] } satisfies ProcurementOrderRecord;
const setup = (onSave = jest.fn().mockResolvedValue(undefined)) => { render(<DialogManagerProvider><ServerOrderConfirmationDialog order={order} onClose={jest.fn()} onSave={onSave} /></DialogManagerProvider>); return onSave; };
const mount = (save = jest.fn().mockResolvedValue(undefined), close = jest.fn(), record: ProcurementOrderRecord = order) => {
  const view = render(<DialogManagerProvider><ServerOrderConfirmationDialog order={record} onClose={close} onSave={save} /></DialogManagerProvider>);
  return { ...view, save, close };
};
const fill = () => {
  fireEvent.change(screen.getByLabelText('Lieferanten-Bestätigungsnummer'), { target: { value: 'AB-77' } });
  fireEvent.change(screen.getByLabelText('Hinweis zur Lieferantenbestätigung'), { target: { value: 'Erste Zeile\nZweite Zeile' } });
  fireEvent.click(screen.getByLabelText('Lieferantenbestätigung bestätigen'));
};
const confirmationForm = () => screen.getByLabelText('Lieferanten-Bestätigungsnummer').closest('form')!;
const closeThrough = (mode: string) => mode === 'Escape'
  ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' })
  : fireEvent.click(screen.getByRole('button', { name: mode === 'X' ? 'Dialog schließen' : 'Schließen', exact: true }));

describe("ServerOrderConfirmationDialog", () => {
  afterEach(() => jest.restoreAllMocks());
  it("requires a confirmation number and explicit evidence acknowledgement", () => {
    const save = setup();
    fireEvent.click(screen.getByRole("button", { name: "Bestätigung verbindlich erfassen" }));
    expect(screen.getByRole("alert")).toHaveTextContent("vollständig erfassen");
    expect(save).not.toHaveBeenCalled();
  });

  it("submits supplier values against the selected immutable dispatch", async () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("Lieferanten-Bestätigungsnummer"), { target: { value: " AB-77 " } });
    fireEvent.change(screen.getByLabelText("Bestätigter Liefertermin"), { target: { value: "2026-09-17" } });
    fireEvent.change(screen.getByLabelText("Bestätigter Nettobetrag"), { target: { value: "110,50" } });
    fireEvent.change(screen.getByLabelText("Hinweis zur Lieferantenbestätigung"), { target: { value: " Preisabweichung " } });
    fireEvent.click(screen.getByLabelText("Lieferantenbestätigung bestätigen"));
    fireEvent.click(screen.getByRole("button", { name: "Bestätigung verbindlich erfassen" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith("d1", { expectedOrderVersion: 4, confirmationNumber: "AB-77", accepted: true, confirmedExpectedDate: "2026-09-17", confirmedTotalAmount: 110.5, confirmedCurrency: "EUR", notes: "Preisabweichung", confirmation: "RECORD_SUPPLIER_CONFIRMATION" }));
  });

  it('keeps shared window controls and form actions separate from scrollable evidence', () => {
    mount(); const dialog = screen.getByRole('dialog'), submit = screen.getByRole('button', { name: 'Bestätigung verbindlich erfassen' });
    expect(dialog).toHaveAttribute('data-dialog-frame');
    expect(within(dialog).getByRole('group', { name: 'Fenstersteuerung' })).toContainElement(screen.getByRole('button', { name: 'Dialog schließen' }));
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(submit);
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(submit).toHaveAttribute('form', dialog.querySelector('form')!.id);
    expect(screen.getByLabelText('Hinweis zur Lieferantenbestätigung').tagName).toBe('TEXTAREA');
    expect(dialog).toHaveTextContent('Eine Lieferantenbestätigung ist kein Wareneingang.');
  });

  it('focuses each validation failure without writing or clearing evidence', () => {
    const { save } = mount(); expect(screen.getByLabelText('Lieferanten-Bestätigungsnummer')).toHaveAttribute('aria-required', 'true'); expect(screen.getByLabelText('Lieferanten-Bestätigungsnummer')).not.toBeInvalid();
    fireEvent.change(screen.getByLabelText('Hinweis zur Lieferantenbestätigung'), { target: { value: 'Noch prüfen\nLiefertermin fehlt' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bestätigung verbindlich erfassen' })); expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('Lieferanten-Bestätigungsnummer')).toBeInvalid();
    screen.getByLabelText('Lieferanten-Bestätigungsnummer').focus(); fireEvent.submit(confirmationForm());
    expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('Hinweis zur Lieferantenbestätigung')).toHaveValue('Noch prüfen\nLiefertermin fehlt'); expect(save).not.toHaveBeenCalled();
  });

  it.each(['footer', 'X', 'Escape'])('retains edited evidence when closure through %s is rejected', mode => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { close, save } = mount(); fill(); closeThrough(mode);
    expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Lieferanten-Bestätigungsnummer')).toHaveValue('AB-77'); expect(screen.getByLabelText('Hinweis zur Lieferantenbestätigung')).toHaveValue('Erste Zeile\nZweite Zeile'); expect(screen.getByLabelText('Lieferantenbestätigung bestätigen')).toBeChecked();
  });

  it('closes a pristine form without a discard question', () => {
    const confirm = jest.spyOn(window, 'confirm'); const { close, save } = mount(); closeThrough('footer');
    expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled();
  });

  it('requires a new acknowledgement after each changed supplier field', () => {
    mount(undefined, undefined, { ...order, dispatches: [...order.dispatches, { ...order.dispatches[0], id: 'd2', orderVersion: 3 }] });
    for (const [label, value] of [['Lieferanten-Bestätigungsnummer', 'AB-2'], ['Bestätigte Bestellrevision', 'd2'], ['Rückmeldung des Lieferanten', 'rejected'], ['Bestätigter Liefertermin', '2026-09-20'], ['Bestätigter Nettobetrag', '120,50'], ['Bestätigte Währung', 'USD'], ['Hinweis zur Lieferantenbestätigung', 'Neue Zeile\nNeuer Grund']]) {
      fireEvent.click(screen.getByLabelText('Lieferantenbestätigung bestätigen')); expect(screen.getByLabelText('Lieferantenbestätigung bestätigen')).toBeChecked();
      fireEvent.change(screen.getByLabelText(label), { target: { value } }); expect(screen.getByLabelText('Lieferantenbestätigung bestätigen')).not.toBeChecked();
    }
  });

  it('locks all fields and close paths during a single pending write', async () => {
    let finish!: () => void; const save = jest.fn().mockImplementation(() => new Promise<void>(resolve => { finish = resolve; })); const { close } = mount(save); fill();
    const form = confirmationForm(); fireEvent.submit(form); fireEvent.submit(form);
    expect(save).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Lieferanten-Bestätigungsnummer')).toBeDisabled();
    for (const mode of ['footer', 'X', 'Escape']) closeThrough(mode); expect(close).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Hinweis zur Lieferantenbestätigung'), { target: { value: 'Späte Änderung' } }); expect(screen.getByLabelText('Hinweis zur Lieferantenbestätigung')).toHaveValue('Erste Zeile\nZweite Zeile');
    await act(async () => finish()); expect(await screen.findByRole('status')).toHaveTextContent('Lieferantenbestätigung gespeichert');
  });

  it('preserves failed evidence, focuses the outcome and prevents any automatic retry', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { save, close } = mount(jest.fn().mockRejectedValue(new Error('private_provider_details'))); fill();
    const form = confirmationForm(); fireEvent.submit(form);
    expect(await screen.findByRole('alert')).toHaveFocus(); expect(screen.getByRole('alert')).toHaveTextContent('nicht bestätigt'); expect(screen.queryByText(/private_provider_details/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Bestätigter Nettobetrag'), { target: { value: '999' } }); expect(screen.getByLabelText('Bestätigter Nettobetrag')).toHaveValue('100');
    fireEvent.submit(form); expect(save).toHaveBeenCalledTimes(1); closeThrough('footer'); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled();
  });

  it('closes acknowledged success without a false discard warning or a second write', async () => {
    const confirm = jest.spyOn(window, 'confirm'); const { save, close } = mount(); fill(); fireEvent.click(screen.getByRole('button', { name: 'Bestätigung verbindlich erfassen' }));
    expect(await screen.findByRole('status')).toHaveTextContent('nicht erneut erfassen'); expect(screen.getByRole('button', { name: 'Bestätigung verbindlich erfassen' })).toBeDisabled();
    closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); expect(save).toHaveBeenCalledTimes(1);
  });

  it('retains rejection, a blank date and multiline notes in the existing write contract', async () => {
    const { save } = mount(); fill(); fireEvent.change(screen.getByLabelText('Rückmeldung des Lieferanten'), { target: { value: 'rejected' } }); fireEvent.change(screen.getByLabelText('Bestätigter Liefertermin'), { target: { value: '' } }); fireEvent.click(screen.getByLabelText('Lieferantenbestätigung bestätigen'));
    fireEvent.click(screen.getByRole('button', { name: 'Bestätigung verbindlich erfassen' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('d1', expect.objectContaining({ accepted: false, confirmedExpectedDate: null, notes: 'Erste Zeile\nZweite Zeile', expectedOrderVersion: 4, confirmation: 'RECORD_SUPPLIER_CONFIRMATION' })));
  });

  it('explains when no eligible dispatched revision is available and prevents writing', () => {
    const { save } = mount(undefined, undefined, { ...order, dispatches: [] }); fill();
    expect(screen.getByText('Keine versendete oder manuell protokollierte Bestellrevision verfügbar.')).toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Bestätigung verbindlich erfassen' })).toBeDisabled();
    fireEvent.submit(confirmationForm()); expect(save).not.toHaveBeenCalled();
  });

  it('reports an invalid source date as validation failure without throwing or writing', () => {
    const { save } = mount(undefined, undefined, { ...order, expectedDate: '2026-99-99' }); fill();
    expect(() => fireEvent.submit(confirmationForm())).not.toThrow(); expect(screen.getByRole('alert')).toHaveFocus(); expect(save).not.toHaveBeenCalled();
  });
});
