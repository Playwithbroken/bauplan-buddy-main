import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ServerInvoiceRejectDialog from "@/components/operations/ServerInvoiceRejectDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";

const invoice = { id: "invoice-1", number: "ER-1", invoiceNumber: "RE-77", version: 4 };

const setup = (onSave = jest.fn().mockResolvedValue(undefined)) => {
  render(<DialogManagerProvider><ServerInvoiceRejectDialog invoice={invoice} onClose={jest.fn()} onSave={onSave} /></DialogManagerProvider>);
  return onSave;
};

const submit = () => fireEvent.click(screen.getByRole("button", { name: "Rechnung verbindlich ablehnen" }));

describe("ServerInvoiceRejectDialog", () => {
  it("requires a reason and explicit confirmation", () => {
    const save = setup();
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("Begründung");
    expect(save).not.toHaveBeenCalled();
  });

  it("submits the trimmed reason, exact confirmation and captured revision", async () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("Ablehnungsgrund"), { target: { value: "  Menge stimmt nicht  " } });
    fireEvent.click(screen.getByLabelText("Ablehnung bestätigen"));
    submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith({ expectedVersion: 4, reason: "Menge stimmt nicht", confirmation: "REJECT_SUPPLIER_INVOICE" }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("button", { name: "Rechnung verbindlich ablehnen" })).toBeDisabled();
  });

  it("requires confirmation again after the reason changes", () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("Ablehnungsgrund"), { target: { value: "Falscher Preis" } });
    fireEvent.click(screen.getByLabelText("Ablehnung bestätigen"));
    fireEvent.change(screen.getByLabelText("Ablehnungsgrund"), { target: { value: "Falsche Menge" } });
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("ausdrücklich bestätigen");
    expect(save).not.toHaveBeenCalled();
  });

  it("locks retry after an unconfirmed server result", async () => {
    const save = jest.fn().mockRejectedValue(new Error("offline"));
    setup(save);
    fireEvent.change(screen.getByLabelText("Ablehnungsgrund"), { target: { value: "Doppelter Beleg" } });
    fireEvent.click(screen.getByLabelText("Ablehnung bestätigen"));
    submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("nicht bestätigt");
    submit();
    expect(save).toHaveBeenCalledTimes(1);
  });
});
