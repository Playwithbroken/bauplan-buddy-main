import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ServerOrderExpectedDateDialog from "@/components/operations/ServerOrderExpectedDateDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";

const setup = (onSave = jest.fn().mockResolvedValue(undefined), expectedDate: string | null = "2026-09-20T00:00:00.000Z") => {
  render(<DialogManagerProvider><ServerOrderExpectedDateDialog order={{ id: "o1", number: "BE-1", version: 4, expectedDate }} onClose={jest.fn()} onSave={onSave} /></DialogManagerProvider>);
  return onSave;
};

const submit = () => fireEvent.click(screen.getByRole("button", { name: "Liefertermin verbindlich ändern" }));
const form = () => screen.getByLabelText('Neuer erwarteter Liefertermin').closest('form')!;
const mount = (save = jest.fn().mockResolvedValue(undefined), close = jest.fn(), expectedDate: string | null = '2026-09-20T00:00:00.000Z') => {
  render(<DialogManagerProvider><ServerOrderExpectedDateDialog order={{ id: 'o1', number: 'BE-1', version: 4, expectedDate }} onClose={close} onSave={save} /></DialogManagerProvider>);
  return { save, close };
};
const fill = () => {
  fireEvent.change(screen.getByLabelText('Neuer erwarteter Liefertermin'), { target: { value: '2026-09-28' } });
  fireEvent.change(screen.getByLabelText('Grund der Lieferterminänderung'), { target: { value: 'Lieferverzug\nBeschichtung noch offen' } });
  fireEvent.click(screen.getByLabelText('Lieferterminänderung bestätigen'));
};
const closeThrough = (mode: string) => mode === 'Escape' ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' })
  : fireEvent.click(screen.getByRole('button', { name: mode === 'X' ? 'Dialog schließen' : 'Schließen', exact: true }));

describe("ServerOrderExpectedDateDialog", () => {
  afterEach(() => jest.restoreAllMocks());
  it("requires an actual date change, reason and confirmation", () => {
    const save = setup();
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("geänderten Liefertermin");
    expect(save).not.toHaveBeenCalled();
  });

  it("submits the captured revision and normalized governance fields", async () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("Neuer erwarteter Liefertermin"), { target: { value: "2026-09-27" } });
    fireEvent.change(screen.getByLabelText("Grund der Lieferterminänderung"), { target: { value: " Lieferverzug " } });
    fireEvent.click(screen.getByLabelText("Lieferterminänderung bestätigen"));
    submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith({ expectedVersion: 4, expectedDate: "2026-09-27", reason: "Lieferverzug", confirmation: "CHANGE_ORDER_EXPECTED_DATE" }));
  });

  it("supports an explicitly confirmed removal and resets confirmation after edits", async () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("Neuer erwarteter Liefertermin"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Grund der Lieferterminänderung"), { target: { value: "Noch offen" } });
    fireEvent.click(screen.getByLabelText("Lieferterminänderung bestätigen"));
    fireEvent.change(screen.getByLabelText("Grund der Lieferterminänderung"), { target: { value: "Lieferant prüft neu" } });
    expect(screen.getByLabelText("Lieferterminänderung bestätigen")).not.toBeChecked();
    fireEvent.click(screen.getByLabelText("Lieferterminänderung bestätigen"));
    submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ expectedDate: null, reason: "Lieferant prüft neu" })));
  });

  it("prevents repeat writes while pending and after an uncertain result", async () => {
    let reject!: (error: Error) => void;
    const save = setup(jest.fn(() => new Promise<void>((_, rejectPromise) => { reject = rejectPromise; })));
    fireEvent.change(screen.getByLabelText("Neuer erwarteter Liefertermin"), { target: { value: "2026-09-28" } });
    fireEvent.change(screen.getByLabelText("Grund der Lieferterminänderung"), { target: { value: "Verzug" } });
    fireEvent.click(screen.getByLabelText("Lieferterminänderung bestätigen"));
    submit();
    fireEvent.submit(form());
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => { reject(new Error("connection lost")); });
    expect(screen.getByRole("alert")).toHaveTextContent("nicht bestätigt");
    expect(screen.getByRole("button", { name: "Liefertermin verbindlich ändern" })).toBeDisabled();
  });

  it('separates fixed window actions from scrollable fields and shows the original and proposed date', () => {
    mount(); const dialog = screen.getByRole('dialog'), action = screen.getByRole('button', { name: 'Liefertermin verbindlich ändern' });
    expect(dialog).toHaveAttribute('data-dialog-frame'); expect(within(dialog).getByRole('group', { name: 'Fenstersteuerung' })).toContainElement(screen.getByRole('button', { name: 'Dialog schließen' }));
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(action); expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(action).toHaveAttribute('form', form().id);
    expect(screen.getByLabelText('Grund der Lieferterminänderung').tagName).toBe('TEXTAREA'); expect(screen.getByLabelText('Grund der Lieferterminänderung')).toHaveAttribute('aria-required', 'true'); expect(screen.getByLabelText('Grund der Lieferterminänderung')).not.toBeInvalid();
    const comparison = screen.getByRole('group', { name: 'Terminvergleich' }); expect(within(comparison).getByText('Bisheriger Termin').parentElement).toHaveTextContent('20.09.2026');
    fireEvent.change(screen.getByLabelText('Neuer erwarteter Liefertermin'), { target: { value: '2026-09-28' } }); expect(within(comparison).getByText('Geplanter Termin').parentElement).toHaveTextContent('28.09.2026');
    expect(dialog).toHaveTextContent('Es wird keine Nachricht an den Lieferanten versendet.');
  });

  it('focuses repeated validation errors while preserving multiline reasons and preventing writes', () => {
    const { save } = mount(); fireEvent.change(screen.getByLabelText('Grund der Lieferterminänderung'), { target: { value: 'Noch prüfen\nLieferant meldet sich' } }); submit(); expect(screen.getByRole('alert')).toHaveFocus();
    screen.getByLabelText('Neuer erwarteter Liefertermin').focus(); fireEvent.submit(form()); expect(screen.getByRole('alert')).toHaveFocus(); expect(screen.getByLabelText('Grund der Lieferterminänderung')).toHaveValue('Noch prüfen\nLieferant meldet sich'); expect(save).not.toHaveBeenCalled();
  });

  it.each(['footer', 'X', 'Escape'])('retains the reviewed date and reason when closure through %s is rejected', mode => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { close, save } = mount(); fill(); closeThrough(mode);
    expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled(); expect(screen.getByLabelText('Neuer erwarteter Liefertermin')).toHaveValue('2026-09-28'); expect(screen.getByLabelText('Grund der Lieferterminänderung')).toHaveValue('Lieferverzug\nBeschichtung noch offen'); expect(screen.getByLabelText('Lieferterminänderung bestätigen')).toBeChecked();
  });

  it('closes a pristine date form without a discard warning', () => {
    const confirm = jest.spyOn(window, 'confirm'); const { close } = mount(); closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled();
  });

  it('locks date reason acknowledgement and close paths during the single pending write', async () => {
    let finish!: () => void; const { save, close } = mount(jest.fn(() => new Promise<void>(resolve => { finish = resolve; }))); fill(); fireEvent.submit(form()); fireEvent.submit(form());
    expect(save).toHaveBeenCalledTimes(1); for (const label of ['Neuer erwarteter Liefertermin', 'Grund der Lieferterminänderung', 'Lieferterminänderung bestätigen']) expect(screen.getByLabelText(label)).toBeDisabled();
    for (const mode of ['footer', 'X', 'Escape']) closeThrough(mode); expect(close).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Neuer erwarteter Liefertermin'), { target: { value: '2026-10-01' } }); fireEvent.change(screen.getByLabelText('Grund der Lieferterminänderung'), { target: { value: 'Späte Änderung' } }); fireEvent.click(screen.getByLabelText('Lieferterminänderung bestätigen'));
    expect(screen.getByLabelText('Neuer erwarteter Liefertermin')).toHaveValue('2026-09-28'); expect(screen.getByLabelText('Grund der Lieferterminänderung')).toHaveValue('Lieferverzug\nBeschichtung noch offen'); expect(screen.getByLabelText('Lieferterminänderung bestätigen')).toBeChecked();
    await act(async () => finish()); expect(await screen.findByRole('status')).toHaveTextContent('Liefertermin geändert');
  });

  it('preserves an uncertain result with focused feedback and no second write', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { save, close } = mount(jest.fn().mockRejectedValue(new Error('private_provider_details'))); fill(); fireEvent.submit(form());
    expect(await screen.findByRole('alert')).toHaveFocus(); expect(screen.getByRole('alert')).toHaveTextContent('Terminänderung nicht bestätigt'); expect(screen.queryByText(/private_provider_details/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Grund der Lieferterminänderung'), { target: { value: 'Verloren' } }); expect(screen.getByLabelText('Grund der Lieferterminänderung')).toHaveValue('Lieferverzug\nBeschichtung noch offen'); fireEvent.submit(form()); expect(save).toHaveBeenCalledTimes(1);
    closeThrough('footer'); expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled();
  });

  it('marks confirmed success saved and permits closing without a false discard warning', async () => {
    const confirm = jest.spyOn(window, 'confirm'); const { save, close } = mount(); fill(); submit(); expect(await screen.findByRole('status')).toHaveTextContent('nicht erneut ändern');
    expect(screen.getByRole('button', { name: 'Liefertermin verbindlich ändern' })).toBeDisabled(); closeThrough('footer'); expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); expect(save).toHaveBeenCalledTimes(1);
  });

  it('makes removal explicit and requires acknowledgement again after changing the date', () => {
    mount(); fill(); fireEvent.change(screen.getByLabelText('Neuer erwarteter Liefertermin'), { target: { value: '' } }); expect(screen.getByLabelText('Lieferterminänderung bestätigen')).not.toBeChecked();
    const comparison = screen.getByRole('group', { name: 'Terminvergleich' }); expect(comparison).toHaveTextContent('Termin wird entfernt'); expect(within(comparison).getByText('Bisheriger Termin').parentElement).toHaveTextContent('20.09.2026');
  });

  it('distinguishes no existing date from removing one and accepts a first planned date', async () => {
    const { save } = mount(undefined, undefined, null); const comparison = screen.getByRole('group', { name: 'Terminvergleich' }); expect(comparison).toHaveTextContent('Nicht hinterlegt'); expect(comparison).toHaveTextContent('Noch kein Termin gewählt'); expect(comparison).not.toHaveTextContent('Termin wird entfernt'); fill(); submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ expectedDate: '2026-09-28', expectedVersion: 4 })));
  });

  it('labels an invalid source date for review without inventing a valid original date', () => {
    const { save } = mount(undefined, undefined, '2026-99-99'); expect(within(screen.getByRole('group', { name: 'Terminvergleich' })).getByText('Bisheriger Termin').parentElement).toHaveTextContent('Termin prüfen'); submit(); expect(screen.getByRole('alert')).toHaveFocus(); expect(save).not.toHaveBeenCalled();
  });
});
