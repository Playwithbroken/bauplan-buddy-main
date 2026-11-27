import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ServerOrderRejectDialog from "@/components/operations/ServerOrderRejectDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";

const order = { id: "order-1", number: "BE-1", version: 7, supplier: { id: "s1", code: "L-1", name: "Lieferant", status: "ACTIVE" as const } };
const setup = (onSave = jest.fn().mockResolvedValue(undefined)) => {
  render(<DialogManagerProvider><ServerOrderRejectDialog order={order} onClose={jest.fn()} onSave={onSave} /></DialogManagerProvider>);
  return onSave;
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Bestellanforderung verbindlich ablehnen" }));

describe("ServerOrderRejectDialog", () => {
  it("requires reason and explicit confirmation", () => {
    const save = setup(); submit();
    expect(screen.getByRole("alert")).toHaveTextContent("Begründung");
    expect(save).not.toHaveBeenCalled();
  });
  it("submits the trimmed reason, confirmation and captured revision", async () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("Bestellablehnungsgrund"), { target: { value: "  Bedarf entfallen  " } });
    fireEvent.click(screen.getByLabelText("Bestellablehnung bestätigen")); submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith({ expectedVersion: 7, reason: "Bedarf entfallen", confirmation: "REJECT_PURCHASE_ORDER" }));
    expect(save).toHaveBeenCalledTimes(1);
  });
  it("resets confirmation when the reason changes", () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("Bestellablehnungsgrund"), { target: { value: "Falsche Menge" } });
    fireEvent.click(screen.getByLabelText("Bestellablehnung bestätigen"));
    fireEvent.change(screen.getByLabelText("Bestellablehnungsgrund"), { target: { value: "Falsches Projekt" } }); submit();
    expect(screen.getByRole("alert")).toHaveTextContent("ausdrücklich bestätigen"); expect(save).not.toHaveBeenCalled();
  });
  it("locks retry after an unconfirmed response", async () => {
    const save = jest.fn().mockRejectedValue(new Error("offline")); setup(save);
    fireEvent.change(screen.getByLabelText("Bestellablehnungsgrund"), { target: { value: "Doppelter Bedarf" } });
    fireEvent.click(screen.getByLabelText("Bestellablehnung bestätigen")); submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("nicht bestätigt"); submit();
    expect(save).toHaveBeenCalledTimes(1);
  });
});

const form = () => screen.getByLabelText('Bestellablehnungsgrund').closest('form')!;
const mount = (save = jest.fn().mockResolvedValue(undefined), close = jest.fn()) => { render(<DialogManagerProvider><ServerOrderRejectDialog order={order} onClose={close} onSave={save} /></DialogManagerProvider>); return { save, close }; };
const fill = () => { fireEvent.change(screen.getByLabelText('Bestellablehnungsgrund'), { target: { value: 'Bedarf entfallen\nBaustelle Nord geprüft' } }); fireEvent.click(screen.getByLabelText('Bestellablehnung bestätigen')); };
const closeThrough = (mode: string) => mode === 'Escape' ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' }) : fireEvent.click(screen.getByRole('button', { name: mode === 'X' ? 'Dialog schließen' : 'Schließen', exact: true }));

describe('ServerOrderRejectDialog shared window safety', () => {
  afterEach(() => jest.restoreAllMocks());
  it('keeps destructive form actions fixed and the multiline reason initially neutral', () => {
    mount(); const dialog = screen.getByRole('dialog'), action = screen.getByRole('button', { name: 'Bestellanforderung verbindlich ablehnen' }); expect(dialog).toHaveAttribute('data-dialog-frame'); expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(action); expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(action).toHaveAttribute('form', form().id); expect(action.className).toContain('bg-destructive');
    const reason = screen.getByLabelText('Bestellablehnungsgrund'); expect(reason.tagName).toBe('TEXTAREA'); expect(reason).toHaveAttribute('aria-required', 'true'); expect(reason).not.toBeInvalid(); expect(reason).toHaveAttribute('maxLength', '500'); expect(screen.getByRole('region', { name: 'Folgen der Aktion' })).toBeInTheDocument(); expect(dialog).toHaveTextContent('Revision 7');
  });
  it('focuses repeated validation errors and preserves a multiline reason', () => {
    const { save } = mount(); fireEvent.change(screen.getByLabelText('Bestellablehnungsgrund'), { target: { value: 'Bedarf entfallen\nBaustelle Nord geprüft' } }); fireEvent.submit(form()); expect(screen.getByRole('alert')).toHaveFocus(); screen.getByLabelText('Bestellablehnungsgrund').focus(); fireEvent.submit(form()); expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('Bestellablehnungsgrund')).toHaveValue('Bedarf entfallen\nBaustelle Nord geprüft'); expect(save).not.toHaveBeenCalled();
  });
  it.each(['footer', 'X', 'Escape'])('retains reviewed input when closure through %s is rejected', mode => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { save, close } = mount(); fill(); closeThrough(mode); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled(); expect(screen.getByLabelText('Bestellablehnungsgrund')).toHaveValue('Bedarf entfallen\nBaustelle Nord geprüft'); expect(screen.getByLabelText('Bestellablehnung bestätigen')).toBeChecked();
  });
  it('closes pristine input without a discard prompt', () => { const confirm = jest.spyOn(window, 'confirm'); const { close } = mount(); closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); });
  it('locks pending input close paths and synchronous repeated submissions', async () => {
    let finish!: () => void; const { save, close } = mount(jest.fn(() => new Promise<void>(resolve => { finish = resolve; }))); fill(); fireEvent.submit(form()); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Bestellablehnungsgrund')).toBeDisabled(); expect(screen.getByLabelText('Bestellablehnung bestätigen')).toBeDisabled(); expect(screen.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled();
    for (const mode of ['footer', 'X', 'Escape']) closeThrough(mode); expect(close).not.toHaveBeenCalled(); fireEvent.change(screen.getByLabelText('Bestellablehnungsgrund'), { target: { value: 'Verloren' } }); fireEvent.click(screen.getByLabelText('Bestellablehnung bestätigen')); expect(screen.getByLabelText('Bestellablehnungsgrund')).toHaveValue('Bedarf entfallen\nBaustelle Nord geprüft'); expect(screen.getByLabelText('Bestellablehnung bestätigen')).toBeChecked(); await act(async () => finish()); expect(await screen.findByRole('status')).toHaveTextContent('Bestellanforderung abgelehnt');
  });
  it('retains an uncertain result with focused feedback and prevents another write', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { save, close } = mount(jest.fn().mockRejectedValue(new Error('private_provider_details'))); fill(); fireEvent.submit(form()); expect(await screen.findByRole('alert')).toHaveFocus(); expect(screen.getByRole('alert')).toHaveTextContent('nicht bestätigt'); expect(screen.queryByText(/private_provider_details/)).not.toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Bestellanforderung verbindlich ablehnen' })).toBeDisabled(); fireEvent.change(screen.getByLabelText('Bestellablehnungsgrund'), { target: { value: 'Verloren' } }); expect(screen.getByLabelText('Bestellablehnungsgrund')).toHaveValue('Bedarf entfallen\nBaustelle Nord geprüft'); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1); closeThrough('footer'); expect(close).not.toHaveBeenCalled(); expect(confirm).toHaveBeenCalledTimes(1);
  });
  it('marks acknowledged success saved and closes without a false discard prompt', async () => {
    const confirm = jest.spyOn(window, 'confirm'); const { save, close } = mount(); fill(); submit(); expect(await screen.findByRole('status')).toHaveTextContent('Bestellanforderung abgelehnt'); expect(screen.getByRole('button', { name: 'Bestellanforderung verbindlich ablehnen' })).toBeDisabled(); closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); expect(save).toHaveBeenCalledTimes(1);
  });
  it('preserves the reason length limit after switching to a textarea', async () => {
    const { save } = mount(); fireEvent.change(screen.getByLabelText('Bestellablehnungsgrund'), { target: { value: 'x'.repeat(501) } }); fireEvent.click(screen.getByLabelText('Bestellablehnung bestätigen')); fireEvent.submit(form()); expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('Bestellablehnungsgrund')).toBeInvalid(); expect(save).not.toHaveBeenCalled(); fireEvent.change(screen.getByLabelText('Bestellablehnungsgrund'), { target: { value: 'x'.repeat(500) } }); expect(screen.getByLabelText('Bestellablehnung bestätigen')).not.toBeChecked(); fireEvent.click(screen.getByLabelText('Bestellablehnung bestätigen')); fireEvent.submit(form()); await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  });
  it('protects acknowledgement-only changes from accidental dismissal', () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { close, save } = mount(); fireEvent.click(screen.getByLabelText('Bestellablehnung bestätigen')); closeThrough('footer'); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled();
  });
  it('allows deliberate discard without issuing the destructive action', () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true); const { close, save } = mount(); fill(); closeThrough('footer'); expect(confirm).toHaveBeenCalledTimes(1); expect(close).toHaveBeenCalledTimes(1); expect(save).not.toHaveBeenCalled();
  });
});
