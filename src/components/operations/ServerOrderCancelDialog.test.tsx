import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ServerOrderCancelDialog from "@/components/operations/ServerOrderCancelDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
const order = { id: "o1", number: "BE-1", version: 3 };
const setup = (onSave = jest.fn().mockResolvedValue(undefined)) => { render(<DialogManagerProvider><ServerOrderCancelDialog order={order} onClose={jest.fn()} onSave={onSave} /></DialogManagerProvider>); return onSave; };
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Bestellung verbindlich stornieren" }));
describe("ServerOrderCancelDialog", () => {
  it("requires a reason and confirmation", () => { const save = setup(); submit(); expect(screen.getByRole("alert")).toHaveTextContent("Begründung"); expect(save).not.toHaveBeenCalled(); });
  it("submits the trimmed reason and captured version", async () => { const save = setup(); fireEvent.change(screen.getByLabelText("Stornogrund"), { target: { value: "  Projekt entfällt  " } }); fireEvent.click(screen.getByLabelText("Bestellstorno bestätigen")); submit(); await waitFor(() => expect(save).toHaveBeenCalledWith({ expectedVersion: 3, reason: "Projekt entfällt", confirmation: "CANCEL_PURCHASE_ORDER" })); });
  it("resets confirmation after editing the reason", () => { const save = setup(); fireEvent.change(screen.getByLabelText("Stornogrund"), { target: { value: "A" } }); fireEvent.click(screen.getByLabelText("Bestellstorno bestätigen")); fireEvent.change(screen.getByLabelText("Stornogrund"), { target: { value: "B" } }); submit(); expect(save).not.toHaveBeenCalled(); expect(screen.getByRole("alert")).toHaveTextContent("ausdrücklich bestätigen"); });
  it("locks retry after an unconfirmed result", async () => { const save = jest.fn().mockRejectedValue(new Error("offline")); setup(save); fireEvent.change(screen.getByLabelText("Stornogrund"), { target: { value: "Doppelt" } }); fireEvent.click(screen.getByLabelText("Bestellstorno bestätigen")); submit(); await screen.findByRole("alert"); submit(); expect(save).toHaveBeenCalledTimes(1); });
});

const form = () => screen.getByLabelText('Stornogrund').closest('form')!;
const mount = (save = jest.fn().mockResolvedValue(undefined), close = jest.fn()) => { render(<DialogManagerProvider><ServerOrderCancelDialog order={order} onClose={close} onSave={save} /></DialogManagerProvider>); return { save, close }; };
const fill = () => { fireEvent.change(screen.getByLabelText('Stornogrund'), { target: { value: 'Bedarf entfallen\nBaustelle Nord geprüft' } }); fireEvent.click(screen.getByLabelText('Bestellstorno bestätigen')); };
const closeThrough = (mode: string) => mode === 'Escape' ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' }) : fireEvent.click(screen.getByRole('button', { name: mode === 'X' ? 'Dialog schließen' : 'Schließen', exact: true }));

describe('ServerOrderCancelDialog shared window safety', () => {
  afterEach(() => jest.restoreAllMocks());
  it('keeps destructive form actions fixed and the multiline reason initially neutral', () => {
    mount(); const dialog = screen.getByRole('dialog'), action = screen.getByRole('button', { name: 'Bestellung verbindlich stornieren' }); expect(dialog).toHaveAttribute('data-dialog-frame'); expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(action); expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(action).toHaveAttribute('form', form().id); expect(action.className).toContain('bg-destructive');
    const reason = screen.getByLabelText('Stornogrund'); expect(reason.tagName).toBe('TEXTAREA'); expect(reason).toHaveAttribute('aria-required', 'true'); expect(reason).not.toBeInvalid(); expect(reason).toHaveAttribute('maxLength', '500'); expect(screen.getByRole('region', { name: 'Folgen der Aktion' })).toBeInTheDocument(); expect(dialog).toHaveTextContent('Revision 3');
  });
  it('focuses repeated validation errors and preserves a multiline reason', () => {
    const { save } = mount(); fireEvent.change(screen.getByLabelText('Stornogrund'), { target: { value: 'Bedarf entfallen\nBaustelle Nord geprüft' } }); fireEvent.submit(form()); expect(screen.getByRole('alert')).toHaveFocus(); screen.getByLabelText('Stornogrund').focus(); fireEvent.submit(form()); expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('Stornogrund')).toHaveValue('Bedarf entfallen\nBaustelle Nord geprüft'); expect(save).not.toHaveBeenCalled();
  });
  it.each(['footer', 'X', 'Escape'])('retains reviewed input when closure through %s is rejected', mode => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { save, close } = mount(); fill(); closeThrough(mode); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled(); expect(screen.getByLabelText('Stornogrund')).toHaveValue('Bedarf entfallen\nBaustelle Nord geprüft'); expect(screen.getByLabelText('Bestellstorno bestätigen')).toBeChecked();
  });
  it('closes pristine input without a discard prompt', () => { const confirm = jest.spyOn(window, 'confirm'); const { close } = mount(); closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); });
  it('locks pending input close paths and synchronous repeated submissions', async () => {
    let finish!: () => void; const { save, close } = mount(jest.fn(() => new Promise<void>(resolve => { finish = resolve; }))); fill(); fireEvent.submit(form()); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Stornogrund')).toBeDisabled(); expect(screen.getByLabelText('Bestellstorno bestätigen')).toBeDisabled(); expect(screen.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled();
    for (const mode of ['footer', 'X', 'Escape']) closeThrough(mode); expect(close).not.toHaveBeenCalled(); fireEvent.change(screen.getByLabelText('Stornogrund'), { target: { value: 'Verloren' } }); fireEvent.click(screen.getByLabelText('Bestellstorno bestätigen')); expect(screen.getByLabelText('Stornogrund')).toHaveValue('Bedarf entfallen\nBaustelle Nord geprüft'); expect(screen.getByLabelText('Bestellstorno bestätigen')).toBeChecked(); await act(async () => finish()); expect(await screen.findByRole('status')).toHaveTextContent('Bestellung storniert');
  });
  it('retains an uncertain result with focused feedback and prevents another write', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { save, close } = mount(jest.fn().mockRejectedValue(new Error('private_provider_details'))); fill(); fireEvent.submit(form()); expect(await screen.findByRole('alert')).toHaveFocus(); expect(screen.getByRole('alert')).toHaveTextContent('nicht bestätigt'); expect(screen.queryByText(/private_provider_details/)).not.toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Bestellung verbindlich stornieren' })).toBeDisabled(); fireEvent.change(screen.getByLabelText('Stornogrund'), { target: { value: 'Verloren' } }); expect(screen.getByLabelText('Stornogrund')).toHaveValue('Bedarf entfallen\nBaustelle Nord geprüft'); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1); closeThrough('footer'); expect(close).not.toHaveBeenCalled(); expect(confirm).toHaveBeenCalledTimes(1);
  });
  it('marks acknowledged success saved and closes without a false discard prompt', async () => {
    const confirm = jest.spyOn(window, 'confirm'); const { save, close } = mount(); fill(); submit(); expect(await screen.findByRole('status')).toHaveTextContent('Bestellung storniert'); expect(screen.getByRole('button', { name: 'Bestellung verbindlich stornieren' })).toBeDisabled(); closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); expect(save).toHaveBeenCalledTimes(1);
  });
  it('preserves the reason length limit after switching to a textarea', async () => {
    const { save } = mount(); fireEvent.change(screen.getByLabelText('Stornogrund'), { target: { value: 'x'.repeat(501) } }); fireEvent.click(screen.getByLabelText('Bestellstorno bestätigen')); fireEvent.submit(form()); expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('Stornogrund')).toBeInvalid(); expect(save).not.toHaveBeenCalled(); fireEvent.change(screen.getByLabelText('Stornogrund'), { target: { value: 'x'.repeat(500) } }); expect(screen.getByLabelText('Bestellstorno bestätigen')).not.toBeChecked(); fireEvent.click(screen.getByLabelText('Bestellstorno bestätigen')); fireEvent.submit(form()); await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  });
  it('protects acknowledgement-only changes from accidental dismissal', () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { close, save } = mount(); fireEvent.click(screen.getByLabelText('Bestellstorno bestätigen')); closeThrough('footer'); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled();
  });
  it('allows deliberate discard without issuing the destructive action', () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true); const { close, save } = mount(); fill(); closeThrough('footer'); expect(confirm).toHaveBeenCalledTimes(1); expect(close).toHaveBeenCalledTimes(1); expect(save).not.toHaveBeenCalled();
  });
});
