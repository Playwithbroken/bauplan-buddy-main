import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerOrderDispatchDialog from "@/components/operations/ServerOrderDispatchDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import type { ProcurementOrderRecord } from "@/services/api/procurement.api";
import * as documentOrientation from '@/domain/documentOrientation';

const order = { id: "o1", number: "BE-1", supplierId: "s1", projectId: null, status: "ORDERED", expectedDate: null, totalAmount: "100", currency: "EUR", version: 4, updatedAt: "2026-09-07", lines: [], supplier: { id: "s1", code: "L-1", name: "Lieferant", email: "order@example.test" } } satisfies ProcurementOrderRecord;
const setup = (onSave = jest.fn().mockResolvedValue(undefined)) => { render(<DialogManagerProvider><ServerOrderDispatchDialog order={order} onClose={jest.fn()} onSave={onSave} /></DialogManagerProvider>); return onSave; };
const mount = (save = jest.fn().mockResolvedValue(undefined), close = jest.fn()) => {
  render(<DialogManagerProvider><ServerOrderDispatchDialog order={order} onClose={close} onSave={save} /></DialogManagerProvider>); return { save, close };
};
const form = () => screen.getByLabelText('Empfänger des Bestellversands').closest('form')!;
const fill = () => { fireEvent.change(screen.getByLabelText('Notiz zum Bestellversand'), { target: { value: 'Versand erfolgt\nUpload geprüft' } }); fireEvent.click(screen.getByLabelText('Bestellversand bestätigen')); };
const closeThrough = (mode: string) => mode === 'Escape' ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' })
  : fireEvent.click(screen.getByRole('button', { name: mode === 'X' ? 'Dialog schließen' : 'Schließen', exact: true }));

describe("ServerOrderDispatchDialog", () => {
  afterEach(() => jest.restoreAllMocks());
  it("requires explicit confirmation of an already performed dispatch", () => {
    const save = setup();
    fireEvent.click(screen.getByRole("button", { name: "Versand verbindlich protokollieren" }));
    expect(screen.getByRole("alert")).toHaveTextContent("ausdrücklich bestätigen");
    expect(save).not.toHaveBeenCalled();
  });

  it("submits channel, recipient and captured order revision", async () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("Versandweg"), { target: { value: "PORTAL" } });
    fireEvent.change(screen.getByLabelText("Empfänger des Bestellversands"), { target: { value: " Lieferantenportal 42 " } });
    fireEvent.change(screen.getByLabelText("Notiz zum Bestellversand"), { target: { value: " Upload geprüft " } });
    fireEvent.click(screen.getByLabelText("Bestellversand bestätigen"));
    fireEvent.click(screen.getByRole("button", { name: "Versand verbindlich protokollieren" }));
    await waitFor(() => expect(save).toHaveBeenCalledWith({ expectedOrderVersion: 4, channel: "PORTAL", recipient: "Lieferantenportal 42", note: "Upload geprüft", orientation: "portrait", confirmation: "RECORD_ORDER_DISPATCH" }));
  });

  it('uses the shared window with fixed form actions and clearly describes manual recording', () => {
    mount(); const dialog = screen.getByRole('dialog'), action = screen.getByRole('button', { name: 'Versand verbindlich protokollieren' });
    expect(dialog).toHaveAttribute('data-dialog-frame'); expect(within(dialog).getByRole('group', { name: 'Fenstersteuerung' })).toContainElement(screen.getByRole('button', { name: 'Dialog schließen' }));
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(action); expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(action).toHaveAttribute('form', form().id);
    expect(screen.getByLabelText('Notiz zum Bestellversand').tagName).toBe('TEXTAREA'); expect(screen.getByLabelText('Empfänger des Bestellversands')).toHaveAttribute('aria-required', 'true'); expect(screen.getByLabelText('Empfänger des Bestellversands')).not.toBeInvalid();
    expect(dialog).toHaveTextContent('Diese Aktion versendet keine E-Mail.'); expect(dialog).toHaveTextContent('Revision 4');
  });

  it('focuses repeated validation failures while keeping multiline notes and no writes', () => {
    const { save } = mount(); fireEvent.change(screen.getByLabelText('Empfänger des Bestellversands'), { target: { value: '  ' } }); fill(); fireEvent.submit(form());
    expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('Empfänger des Bestellversands')).toBeInvalid(); screen.getByLabelText('Notiz zum Bestellversand').focus(); fireEvent.submit(form()); expect(screen.getByRole('alert')).toHaveFocus();
    expect(screen.getByLabelText('Notiz zum Bestellversand')).toHaveValue('Versand erfolgt\nUpload geprüft'); expect(save).not.toHaveBeenCalled();
  });

  it.each(['footer', 'X', 'Escape'])('retains edited dispatch evidence when closure through %s is rejected', mode => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { close, save } = mount(); fill(); closeThrough(mode);
    expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled(); expect(screen.getByLabelText('Notiz zum Bestellversand')).toHaveValue('Versand erfolgt\nUpload geprüft'); expect(screen.getByLabelText('Bestellversand bestätigen')).toBeChecked();
  });

  it('closes a pristine dispatch form without a discard question', () => {
    const confirm = jest.spyOn(window, 'confirm'); const { close } = mount(); closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled();
  });

  it('requires acknowledgement again after every changed dispatch field', () => {
    mount(); for (const [label, value] of [['Versandweg', 'HANDOVER'], ['Empfänger des Bestellversands', 'Frau Muster'], ['Notiz zum Bestellversand', 'Übergeben\nEmpfang dokumentiert'], ['PDF-Seitenformat', 'landscape']]) {
      fireEvent.click(screen.getByLabelText('Bestellversand bestätigen')); expect(screen.getByLabelText('Bestellversand bestätigen')).toBeChecked(); fireEvent.change(screen.getByLabelText(label), { target: { value } }); expect(screen.getByLabelText('Bestellversand bestätigen')).not.toBeChecked();
    }
  });

  it('locks inputs and all close paths while only one dispatch write is pending', async () => {
    let finish!: () => void; const { save, close } = mount(jest.fn(() => new Promise<void>(resolve => { finish = resolve; }))); fill(); fireEvent.submit(form()); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1);
    for (const label of ['Versandweg', 'Empfänger des Bestellversands', 'Notiz zum Bestellversand', 'PDF-Seitenformat', 'Bestellversand bestätigen']) expect(screen.getByLabelText(label)).toBeDisabled(); for (const mode of ['footer', 'X', 'Escape']) closeThrough(mode); expect(close).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Empfänger des Bestellversands'), { target: { value: 'Anderer Empfänger' } }); fireEvent.change(screen.getByLabelText('Notiz zum Bestellversand'), { target: { value: 'Verloren' } }); expect(screen.getByLabelText('Empfänger des Bestellversands')).toHaveValue('order@example.test'); expect(screen.getByLabelText('Notiz zum Bestellversand')).toHaveValue('Versand erfolgt\nUpload geprüft');
    await act(async () => finish()); expect(await screen.findByRole('status')).toHaveTextContent('Versandprotokoll gespeichert');
  });

  it('preserves an uncertain recording result and does not permit another write', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { save, close } = mount(jest.fn().mockRejectedValue(new Error('private_provider_details'))); fill(); fireEvent.submit(form()); expect(await screen.findByRole('alert')).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Versandprotokoll nicht bestätigt'); expect(screen.queryByText(/private_provider_details/)).not.toBeInTheDocument(); fireEvent.change(screen.getByLabelText('Versandweg'), { target: { value: 'OTHER' } }); expect(screen.getByLabelText('Versandweg')).toHaveValue('EMAIL'); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1);
    closeThrough('footer'); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(screen.getByLabelText('Notiz zum Bestellversand')).toHaveValue('Versand erfolgt\nUpload geprüft');
  });

  it('marks confirmed recording saved without claiming email delivery or asking to discard it', async () => {
    const confirm = jest.spyOn(window, 'confirm'); const { save, close } = mount(); fill(); fireEvent.submit(form()); expect(await screen.findByRole('status')).toHaveTextContent('Versandprotokoll gespeichert'); expect(screen.getByRole('status')).toHaveTextContent('nicht erneut protokollieren'); expect(screen.getByRole('button', { name: 'Versand verbindlich protokollieren' })).toBeDisabled();
    closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); expect(save).toHaveBeenCalledTimes(1);
  });

  it('keeps a full recipient readout and records handover with landscape and multiline notes', async () => {
    const { save } = mount(); const recipient = 'Frau Muster · Werkhalle-Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    fireEvent.change(screen.getByLabelText('Versandweg'), { target: { value: 'HANDOVER' } }); fireEvent.change(screen.getByLabelText('Empfänger des Bestellversands'), { target: { value: ` ${recipient} ` } }); fireEvent.change(screen.getByLabelText('PDF-Seitenformat'), { target: { value: 'landscape' } }); fill();
    expect(screen.getByRole('group', { name: 'Erfasster Versandempfänger' })).toHaveTextContent(recipient); fireEvent.submit(form());
    await waitFor(() => expect(save).toHaveBeenCalledWith({ expectedOrderVersion: 4, channel: 'HANDOVER', recipient, note: 'Versand erfolgt\nUpload geprüft', orientation: 'landscape', confirmation: 'RECORD_ORDER_DISPATCH' }));
  });

  it('retains the existing print-setting default for document orientation', () => {
    jest.spyOn(documentOrientation, 'readDefaultDocumentOrientation').mockReturnValue('landscape'); mount(); expect(screen.getByLabelText('PDF-Seitenformat')).toHaveValue('landscape');
  });
});
