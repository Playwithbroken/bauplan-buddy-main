import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import DocumentInboxReprocessDialog from "@/components/operations/DocumentInboxReprocessDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";

const item = { fileName: "rechnung-scan.pdf", updatedAt: "2026-09-21T10:00:00.000Z" };
const setup = (onSave = jest.fn().mockResolvedValue(undefined)) => {
  render(<DialogManagerProvider><DocumentInboxReprocessDialog item={item} onClose={jest.fn()} onSave={onSave} /></DialogManagerProvider>);
  return onSave;
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Erneut sicher auslesen" }));

describe("DocumentInboxReprocessDialog", () => {
  it("requires a reason and explicit confirmation", () => {
    const save = setup(); submit();
    expect(screen.getByRole("alert")).toHaveTextContent("Begründung");
    expect(save).not.toHaveBeenCalled();
  });

  it("submits the captured revision and trimmed audit reason", async () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("Begründung für erneutes Auslesen"), { target: { value: "  Positionen fehlen  " } });
    fireEvent.click(screen.getByLabelText("Erneutes Auslesen bestätigen")); submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith({
      expectedUpdatedAt: item.updatedAt,
      reason: "Positionen fehlen",
      confirmation: "REPROCESS_DOCUMENT_INBOX_ITEM",
    }));
  });

  it("locks blind retry after an uncertain server response", async () => {
    const save = jest.fn().mockRejectedValue(new Error("offline")); setup(save);
    fireEvent.change(screen.getByLabelText("Begründung für erneutes Auslesen"), { target: { value: "OCR unvollständig" } });
    fireEvent.click(screen.getByLabelText("Erneutes Auslesen bestätigen")); submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("nicht bestätigt"); submit();
    expect(save).toHaveBeenCalledTimes(1);
  });
});
