import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerOrderEmailDialog from "@/components/operations/ServerOrderEmailDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import type { ProcurementOrderRecord } from "@/services/api/procurement.api";
import * as documentOrientation from '@/domain/documentOrientation';

const order = { id: "o1", number: "BE-1", supplierId: "s1", projectId: null, status: "ORDERED", expectedDate: null, totalAmount: "100", currency: "EUR", version: 4, updatedAt: "2026-09-07", lines: [], supplier: { id: "s1", code: "L-1", name: "Lieferant", email: "order@example.test" } } satisfies ProcurementOrderRecord;
const setup = (onSave = jest.fn().mockResolvedValue(undefined)) => { render(<DialogManagerProvider><ServerOrderEmailDialog order={order} onClose={jest.fn()} onSave={onSave} /></DialogManagerProvider>); return onSave; };
const mount = (save = jest.fn().mockResolvedValue(undefined), close = jest.fn()) => {
  render(<DialogManagerProvider><ServerOrderEmailDialog order={order} onClose={close} onSave={save} /></DialogManagerProvider>); return { save, close };
};
const form = () => screen.getByLabelText('E-Mail-Empfänger').closest('form')!;
const fill = () => { fireEvent.change(screen.getByLabelText('E-Mail-Begleitnotiz'), { target: { value: 'Bitte bestätigen\nZeichnung gemeinsam prüfen' } }); fireEvent.click(screen.getByLabelText('E-Mail-Versand bestätigen')); };
const closeThrough = (mode: string) => mode === 'Escape' ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' })
  : fireEvent.click(screen.getByRole('button', { name: mode === 'X' ? 'Dialog schließen' : 'Schließen', exact: true }));

describe("ServerOrderEmailDialog", () => {
  afterEach(() => jest.restoreAllMocks());
  it('keeps an edited email when footer cancellation is rejected and closes after explicit acceptance', () => {
    const close = jest.fn(); const save = jest.fn();
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      render(<DialogManagerProvider><ServerOrderEmailDialog order={order} onClose={close} onSave={save} /></DialogManagerProvider>);
      fireEvent.change(screen.getByLabelText('E-Mail-Begleitnotiz'), { target: { value: 'Bitte Tor 3 nutzen' } });
      fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
      expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled();
      expect(screen.getByLabelText('E-Mail-Begleitnotiz')).toHaveValue('Bitte Tor 3 nutzen');
      confirm.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
      expect(close).toHaveBeenCalledTimes(1);
    } finally { confirm.mockRestore(); }
  });
  it("requires explicit confirmation before queueing", () => {
    const save = setup();
    fireEvent.click(screen.getByRole("button", { name: "PDF erstellen und Versand beauftragen" }));
    expect(screen.getByRole("alert")).toHaveTextContent("ausdrücklich bestätigen");
    expect(save).not.toHaveBeenCalled();
  });

  it("uses a stable idempotency key and captures the current revision", async () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("E-Mail-Begleitnotiz"), { target: { value: " Bitte bestätigen " } });
    fireEvent.click(screen.getByLabelText("E-Mail-Versand bestätigen"));
    fireEvent.click(screen.getByRole("button", { name: "PDF erstellen und Versand beauftragen" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][0]).toMatchObject({ expectedOrderVersion: 4, recipient: "order@example.test", note: "Bitte bestätigen", orientation: "portrait", confirmation: "QUEUE_ORDER_EMAIL" });
    expect(save.mock.calls[0][0].idempotencyKey).toMatch(/^(?:[0-9a-f-]{36}|email-\d+-[0-9a-f]{32})$/);
  });

  it('keeps shared controls and fixed form actions separate from reviewable email content', () => {
    mount(); const dialog = screen.getByRole('dialog'), action = screen.getByRole('button', { name: 'PDF erstellen und Versand beauftragen' });
    expect(dialog).toHaveAttribute('data-dialog-frame'); expect(within(dialog).getByRole('group', { name: 'Fenstersteuerung' })).toContainElement(screen.getByRole('button', { name: 'Dialog schließen' }));
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(action); expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(action).toHaveAttribute('form', form().id);
    expect(screen.getByLabelText('E-Mail-Begleitnotiz').tagName).toBe('TEXTAREA'); expect(screen.getByLabelText('E-Mail-Empfänger')).toHaveAttribute('aria-required', 'true'); expect(screen.getByLabelText('E-Mail-Empfänger')).not.toBeInvalid();
    expect(screen.getByRole('group', { name: 'Versandangaben prüfen' })).toHaveTextContent('order@example.test'); expect(screen.getByRole('group', { name: 'Versandangaben prüfen' })).toHaveTextContent('Bestellung BE-1 – Revision 4');
    expect(dialog).toHaveTextContent('Ein gespeicherter Versandauftrag ist noch keine bestätigte Zustellung.');
  });

  it('focuses repeated validation failures while keeping the subject and multiline note', () => {
    const { save } = mount(); fireEvent.change(screen.getByLabelText('E-Mail-Empfänger'), { target: { value: '' } }); fill(); fireEvent.submit(form()); expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('E-Mail-Empfänger')).toBeInvalid();
    screen.getByLabelText('E-Mail-Betreff').focus(); fireEvent.submit(form()); expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('E-Mail-Betreff')).toHaveValue('Bestellung BE-1 – Revision 4'); expect(screen.getByLabelText('E-Mail-Begleitnotiz')).toHaveValue('Bitte bestätigen\nZeichnung gemeinsam prüfen'); expect(save).not.toHaveBeenCalled();
  });

  it.each(['X', 'Escape'])('retains edited email details when closure through %s is rejected', mode => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { save, close } = mount(); fill(); closeThrough(mode); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled(); expect(screen.getByLabelText('E-Mail-Begleitnotiz')).toHaveValue('Bitte bestätigen\nZeichnung gemeinsam prüfen'); expect(screen.getByLabelText('E-Mail-Versand bestätigen')).toBeChecked();
  });

  it('closes a pristine email without a discard question', () => {
    const confirm = jest.spyOn(window, 'confirm'); const { close } = mount(); closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled();
  });

  it('requires acknowledgement again after each changed email field', () => {
    mount(); for (const [label, value] of [['E-Mail-Empfänger', 'neu@example.test'], ['E-Mail-Betreff', 'Anderer Betreff'], ['E-Mail-Begleitnotiz', 'Neue Notiz\nBitte prüfen'], ['PDF-Seitenformat', 'landscape']]) {
      fireEvent.click(screen.getByLabelText('E-Mail-Versand bestätigen')); expect(screen.getByLabelText('E-Mail-Versand bestätigen')).toBeChecked(); fireEvent.change(screen.getByLabelText(label), { target: { value } }); expect(screen.getByLabelText('E-Mail-Versand bestätigen')).not.toBeChecked();
    }
  });

  it('locks fields and close paths while only one email request is pending', async () => {
    let finish!: () => void; const { save, close } = mount(jest.fn(() => new Promise<void>(resolve => { finish = resolve; }))); fill(); fireEvent.submit(form()); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1);
    for (const label of ['E-Mail-Empfänger', 'E-Mail-Betreff', 'E-Mail-Begleitnotiz', 'PDF-Seitenformat', 'E-Mail-Versand bestätigen']) expect(screen.getByLabelText(label)).toBeDisabled(); for (const mode of ['footer', 'X', 'Escape']) closeThrough(mode); expect(close).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('E-Mail-Empfänger'), { target: { value: 'spaet@example.test' } }); fireEvent.change(screen.getByLabelText('E-Mail-Begleitnotiz'), { target: { value: 'Verloren' } }); expect(screen.getByLabelText('E-Mail-Empfänger')).toHaveValue('order@example.test'); expect(screen.getByLabelText('E-Mail-Begleitnotiz')).toHaveValue('Bitte bestätigen\nZeichnung gemeinsam prüfen');
    await act(async () => finish()); expect(await screen.findByRole('status')).toHaveTextContent('Versandauftrag gespeichert');
  });

  it('retains an uncertain email request with focused feedback and prevents another request', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { save, close } = mount(jest.fn().mockRejectedValue(new Error('private_provider_details'))); fill(); fireEvent.submit(form()); expect(await screen.findByRole('alert')).toHaveFocus(); expect(screen.getByRole('alert')).toHaveTextContent('Versandauftrag nicht bestätigt'); expect(screen.queryByText(/private_provider_details/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('E-Mail-Betreff'), { target: { value: 'Späte Änderung' } }); expect(screen.getByLabelText('E-Mail-Betreff')).toHaveValue('Bestellung BE-1 – Revision 4'); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1); closeThrough('footer'); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled();
  });

  it('marks the acknowledged request saved without claiming email delivery', async () => {
    const confirm = jest.spyOn(window, 'confirm'); const { save, close } = mount(); fill(); fireEvent.submit(form()); const status = await screen.findByRole('status'); expect(status).toHaveTextContent('Versandauftrag gespeichert'); expect(status).toHaveTextContent('Versandstatus'); expect(status).not.toHaveTextContent('E-Mail gesendet'); expect(status).not.toHaveTextContent('zugestellt');
    expect(screen.getByRole('button', { name: 'PDF erstellen und Versand beauftragen' })).toBeDisabled(); closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); expect(save).toHaveBeenCalledTimes(1);
  });

  it('previews the full normalized recipient and automatic subject while retaining the request contract', async () => {
    const { save } = mount(); fireEvent.change(screen.getByLabelText('E-Mail-Empfänger'), { target: { value: ' BESTELLUNG-WERKHALLE-NORD-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ@Example.TEST ' } }); fireEvent.change(screen.getByLabelText('E-Mail-Betreff'), { target: { value: '   ' } }); fireEvent.change(screen.getByLabelText('PDF-Seitenformat'), { target: { value: 'landscape' } }); fill();
    expect(screen.getByRole('group', { name: 'Versandangaben prüfen' })).toHaveTextContent('bestellung-werkhalle-nord-1234567890-abcdefghijklmnopqrstuvwxyz@example.test'); expect(screen.getByRole('group', { name: 'Versandangaben prüfen' })).toHaveTextContent('Wird aus der Bestellung ergänzt'); fireEvent.submit(form());
    await waitFor(() => expect(save).toHaveBeenCalledWith({ expectedOrderVersion: 4, idempotencyKey: expect.any(String), recipient: 'bestellung-werkhalle-nord-1234567890-abcdefghijklmnopqrstuvwxyz@example.test', subject: undefined, note: 'Bitte bestätigen\nZeichnung gemeinsam prüfen', orientation: 'landscape', confirmation: 'QUEUE_ORDER_EMAIL' }));
  });

  it('retains the existing print-setting default for email attachments', () => {
    jest.spyOn(documentOrientation, 'readDefaultDocumentOrientation').mockReturnValue('landscape'); mount(); expect(screen.getByLabelText('PDF-Seitenformat')).toHaveValue('landscape');
  });

  it('does not regenerate its request key while editing and validating', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis.crypto, 'randomUUID'), key = '00000000-0000-4000-8000-000000000001', create = jest.fn(() => key);
    Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: create });
    try {
      const { save } = mount(); expect(create).toHaveBeenCalled(); const initialCalls = create.mock.calls.length; fireEvent.submit(form()); expect(save).not.toHaveBeenCalled(); fill(); fireEvent.change(screen.getByLabelText('E-Mail-Betreff'), { target: { value: 'Bitte prüfen' } }); fireEvent.click(screen.getByLabelText('E-Mail-Versand bestätigen')); expect(create).toHaveBeenCalledTimes(initialCalls); fireEvent.submit(form());
      await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ idempotencyKey: key, subject: 'Bitte prüfen' }))); expect(create).toHaveBeenCalledTimes(initialCalls);
    } finally { if (descriptor) Object.defineProperty(globalThis.crypto, 'randomUUID', descriptor); else Reflect.deleteProperty(globalThis.crypto, 'randomUUID'); }
  });
});
