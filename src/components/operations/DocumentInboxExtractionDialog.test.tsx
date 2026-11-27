import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import DocumentInboxExtractionDialog from "./DocumentInboxExtractionDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import { procurementApi } from "@/services/api/procurement.api";
import type { DocumentInboxInvoiceExtraction, DocumentInboxMatchProposal } from "@/services/api/procurement.api";

jest.mock("@/services/api/procurement.api", () => ({ procurementApi: {
  getDocumentInboxExtraction: jest.fn(), getDocumentInboxMatchProposal: jest.fn(),
  convertDocumentInboxToSupplierInvoice: jest.fn(),
  getDirectInvoiceOptions: jest.fn(), createDirectInvoice: jest.fn(),
  downloadEInvoiceValidationReport: jest.fn(),
} }));
const api = jest.mocked(procurementApi);
const button = () => screen.queryByRole("button", { name: "Als Eingangsrechnung übernehmen" });
const extraction = (): DocumentInboxInvoiceExtraction => ({
  id: "doc-1", fileName: "rechnung.xml", status: "REVIEW_REQUIRED", extractionScore: 1,
  eInvoiceValidation: { id: "validation-1", sequence: 1, accepted: true, standard: "XRechnung",
    documentSha256: "hash", reportXmlSha256: "xml", reportHtmlSha256: "html", validatedAt: "2026-09-24T10:00:00Z",
    validatedBy: "validator", exitCode: 0, policy: {} },
  extraction: { format: "UBL", invoiceNumber: "RE-1", invoiceDate: "2026-09-24", dueDate: "2026-10-24",
    supplierName: "Testlieferant", currency: "EUR", netAmount: 100, taxRate: 19, taxAmount: 19, grossAmount: 119,
    orderReferences: ["BE-1"], missingFields: [], confidence: 1,
    positions: [{ lineNumber: 1, description: "Material", quantity: 2, unit: "Stk", unitPrice: 50, netAmount: 100 }] },
});
const proposal = (): DocumentInboxMatchProposal => ({
  decision: "LIKELY_MATCH", recommendedOrderId: "order-1", recommendedOrderNumber: "BE-1", score: 100,
  documentChecks: [], orderAllocations: [], ancillaryCostSuggestions: [],
  candidates: [{ orderId: "order-1", orderNumber: "BE-1", orderVersion: 7, supplierName: "Testlieferant", projectId: null,
    score: 100, reasons: [], deliveryNoteNumbers: ["LS-1"] }],
  lineComparisons: [{ invoiceLineNumber: 1, description: "Material", status: "MATCHED", reason: "Passt", orderId: "order-1", orderLineId: "line-1" }],
});
const created = jest.fn();
const close = jest.fn();
const view = (id = "doc-1", canWrite = true) => <DialogManagerProvider><DocumentInboxExtractionDialog
  itemId={id} label={id} canWrite={canWrite} onCreated={created} onClose={close} /></DialogManagerProvider>;
beforeEach(() => {
  jest.clearAllMocks();
  window.sessionStorage.clear();
  jest.spyOn(window, "confirm").mockReturnValue(false);
  created.mockReset(); close.mockReset();
  api.getDocumentInboxExtraction.mockResolvedValue(extraction());
  api.getDocumentInboxMatchProposal.mockResolvedValue(proposal());
  api.convertDocumentInboxToSupplierInvoice.mockResolvedValue({} as never);
});
afterEach(() => jest.restoreAllMocks());

it('offers a clear project match that can be replaced before assigning the invoice', async () => {
  const data = extraction();
  data.extraction.projectReferences = ['BV–1 · Werkhalle'];
  api.getDocumentInboxExtraction.mockResolvedValue(data);
  api.getDocumentInboxMatchProposal.mockResolvedValue({ ...proposal(), projectMatches: [
    { reference: 'BV–1 · Werkhalle', project: { id: 'p1', number: 'BV-1', name: 'Werkhalle' }, ambiguous: false },
  ] });
  api.getDirectInvoiceOptions.mockResolvedValue({
    suppliers: [{ id: 's1', code: 'LI-1', name: 'Testlieferant' }],
    projects: [{ id: 'p1', number: 'BV-1', name: 'Werkhalle' }, { id: 'p2', number: 'BV-2', name: 'Baustelle Süd' }],
  });
  api.createDirectInvoice.mockResolvedValue({} as never);
  render(<DialogManagerProvider><DocumentInboxExtractionDialog itemId="doc-1" label="rechnung.xml" canWrite
    directInvoiceSha256={'a'.repeat(64)} onCreated={created} onClose={close} /></DialogManagerProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Ohne Bestellung zuordnen' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Rechnung ohne Bestellung' }));
  const project = await dialog.findByRole('combobox', { name: 'Bauvorhaben' });
  expect(project).toHaveValue('');
  fireEvent.click(dialog.getByRole('button', { name: 'Vorschlag übernehmen' }));
  expect(project).toHaveValue('p1');
  fireEvent.change(project, { target: { value: 'p2' } });
  fireEvent.change(dialog.getByRole('combobox', { name: 'Lieferant' }), { target: { value: 's1' } });
  fireEvent.change(dialog.getByLabelText('Grund für die direkte Zuordnung'), { target: { value: 'Reparatur vor Ort' } });
  expect(dialog.getByRole('button', { name: 'Zur Prüfung übernehmen' })).toBeDisabled();
  fireEvent.click(dialog.getByRole('checkbox', { name: /Angaben am Original geprüft/ }));
  fireEvent.click(dialog.getByRole('button', { name: 'Zur Prüfung übernehmen' }));
  await waitFor(() => expect(created).toHaveBeenCalledTimes(1));
  expect(api.createDirectInvoice).toHaveBeenCalledWith('doc-1', expect.objectContaining({ projectId: 'p2', supplierId: 's1', netAmount: '100.00', expectedSha256: 'a'.repeat(64) }));
  expect(api.convertDocumentInboxToSupplierInvoice).not.toHaveBeenCalled();
});

it('requires a manual selection if the project label on the same document is ambiguous', async () => {
  const data = extraction();
  data.extraction.projectReferences = ['BV-1 · Baustelle Süd'];
  api.getDocumentInboxExtraction.mockResolvedValue(data);
  api.getDocumentInboxMatchProposal.mockResolvedValue({ ...proposal(), projectMatches: [
    { reference: 'BV-1 · Baustelle Süd', project: null, ambiguous: true },
  ] });
  api.getDirectInvoiceOptions.mockResolvedValue({ suppliers: [], projects: [{ id: 'p1', number: 'BV-1', name: 'Werkhalle' }] });
  render(<DialogManagerProvider><DocumentInboxExtractionDialog itemId="doc-1" label="rechnung.xml" canWrite
    directInvoiceSha256={'a'.repeat(64)} onCreated={created} onClose={close} /></DialogManagerProvider>);
  fireEvent.click(await screen.findByRole('button', { name: 'Ohne Bestellung zuordnen' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Rechnung ohne Bestellung' }));
  expect(await dialog.findByText(/Kein eindeutiges Bauvorhaben/)).toBeVisible();
  expect(dialog.queryByRole('button', { name: 'Vorschlag übernehmen' })).not.toBeInTheDocument();
  expect(dialog.getByRole('combobox', { name: 'Bauvorhaben' })).toHaveValue('');
});

it('keeps the full no-approval instructions accessible below a compact inbox header', async () => {
  render(view()); await screen.findByText('RE-1'); const dialog = screen.getByRole('dialog'); const instructions = 'Rechnungsdaten prüfen – keine Freigabe und keine Zahlung.';
  expect(dialog.querySelector('[data-dialog-body]')).toContainElement(screen.getByText(instructions)); expect(dialog).toHaveAccessibleDescription(instructions);
  expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByText('Keine Freigabe / Zahlung.')); expect(screen.getAllByText(instructions)).toHaveLength(1); expect(api.convertDocumentInboxToSupplierInvoice).not.toHaveBeenCalled();
});

it.each(["UBL", "CII", "ZUGFERD"] as const)("blocks %s without accepted validation even with a matching proposal", async (format) => {
  const data = extraction(); data.extraction.format = format; data.eInvoiceValidation = null;
  api.getDocumentInboxExtraction.mockResolvedValue(data);
  render(view());
  await screen.findByText(/verpflichtende Normprüfung fehlt/);
  expect(button()).not.toBeInTheDocument();
  expect(api.convertDocumentInboxToSupplierInvoice).not.toHaveBeenCalled();
});
it("blocks a rejected validation", async () => {
  const data = extraction(); data.eInvoiceValidation!.accepted = false;
  api.getDocumentInboxExtraction.mockResolvedValue(data); render(view());
  await screen.findByText(/Normprüfung XRechnung: nicht bestanden/);
  expect(button()).not.toBeInTheDocument();
});
it("converts an accepted document using the reviewed order revision", async () => {
  render(view()); fireEvent.click(await screen.findByRole("button", { name: "Als Eingangsrechnung übernehmen" }));
  await waitFor(() => expect(api.convertDocumentInboxToSupplierInvoice).toHaveBeenCalledWith("doc-1", expect.objectContaining({
    expectedOrderVersions: [{ orderId: "order-1", version: 7 }], taxTreatment: "STANDARD",
    confirmation: "CREATE_SUPPLIER_INVOICE_FROM_INBOX",
  })));
  await waitFor(() => expect(created).toHaveBeenCalledTimes(1));
  expect(close).toHaveBeenCalledTimes(1);
});
it("does not offer conversion with read-only access", async () => {
  render(view("doc-1", false)); await screen.findByText("RE-1");
  expect(button()).not.toBeInTheDocument();
});

it("requires a manual explanation to keep a confirmed order when the original specifies a different project", async () => {
  const data = extraction();
  data.extraction.projectReferences = ["BV-101"];
  api.getDocumentInboxExtraction.mockResolvedValue(data);
  api.getDocumentInboxMatchProposal.mockResolvedValue({ ...proposal(), projectMatches: [
    { reference: "BV-101", project: { id: "p1", number: "BV-101", name: "Sporthalle Nord" }, ambiguous: false },
  ] });
  render(view());
  expect(await screen.findByText("BV-101 · Sporthalle Nord", { exact: false })).toBeVisible();
  expect(button()).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox", { name: /Bauvorhaben weicht/ }), { target: { value: "Lieferant hat das vorige Bauvorhaben im Kopf stehen." } });
  fireEvent.click(button()!);
  await waitFor(() => expect(api.convertDocumentInboxToSupplierInvoice).toHaveBeenCalledWith("doc-1", expect.objectContaining({
    projectReview: { reason: "Lieferant hat das vorige Bauvorhaben im Kopf stehen.", conflictingProjectIds: ["p1"] },
  })));
});
it("removes old document data and confirmations immediately when switching documents", async () => {
  const data = extraction(); data.extraction.taxRate = 0;
  api.getDocumentInboxExtraction.mockResolvedValue(data);
  const rendered = render(view()); await screen.findByLabelText("Nachweis für § 13b");
  fireEvent.change(screen.getByLabelText("Nachweis für § 13b"), { target: { value: "Geprüfter Nachweis" } });
  fireEvent.click(screen.getByRole("checkbox")); expect(button()).toBeEnabled();
  let resolve!: (value: DocumentInboxInvoiceExtraction) => void;
  api.getDocumentInboxExtraction.mockReturnValue(new Promise((done) => { resolve = done; }));
  rendered.rerender(view("doc-2"));
  expect(screen.queryByText("RE-1")).not.toBeInTheDocument(); expect(button()).not.toBeInTheDocument();
  await waitFor(() => expect(api.getDocumentInboxExtraction).toHaveBeenCalledWith("doc-2"));
  resolve({ ...data, id: "doc-2" });
  await screen.findByLabelText("Nachweis für § 13b");
  expect(screen.getByLabelText("Nachweis für § 13b")).toHaveValue("");
  expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(button()).toBeDisabled();
});
it("shows a version conflict without reporting success", async () => {
  api.convertDocumentInboxToSupplierInvoice.mockRejectedValue({ details: { error: "version_conflict" } });
  render(view()); fireEvent.click(await screen.findByRole("button", { name: "Als Eingangsrechnung übernehmen" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Bestellung wurde inzwischen geändert");
  expect(created).not.toHaveBeenCalled(); expect(close).not.toHaveBeenCalled();
  expect(button()).not.toBeInTheDocument();
});

it("uses a shared resizable window, fixed footer, responsive sections and a clear no-approval description", async () => {
  render(view()); await screen.findByText("RE-1"); const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveAttribute("data-dialog-frame");
  expect(within(dialog).getByRole("group", { name: "Fenstersteuerung" })).toContainElement(screen.getByRole("button", { name: "Dialog schließen" }));
  expect(screen.getByRole("button", { name: "Fenster maximieren" })).toBeInTheDocument();
  expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(button());
  expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole("button", { name: "Schließen", exact: true }));
  expect(screen.getByRole("region", { name: "Prüfstand der Eingangsrechnung" })).toHaveTextContent("noch nicht übernommen");
  expect(screen.getByRole("region", { name: "Erkannte Rechnungsdaten", exact: true }).querySelector("dl")).toHaveClass("dialog-sm:grid-cols-2");
  expect(screen.getByRole("region", { name: "Erkannte Rechnungspositionen" })).toHaveTextContent("100,00 €");
  expect(screen.getByRole("heading", { name: "Positionsabgleich", level: 4 })).toHaveClass("text-sm", "leading-6");
  expect(screen.getByText(/keine Freigabe und keine Zahlung/)).toBeInTheDocument();
});

it.each(["missing comparison", "extra comparison", "wrong line number", "missing order line", "unknown order", "duplicate candidate", "invalid revision", "duplicate original", "duplicate order line", "reordered comparisons", "non-finite quantity", "negative price", "linked status"])("fails closed for an inconsistent likely proposal: %s", async corruption => {
  const data = extraction(), match = proposal();
  if (corruption === "missing comparison") match.lineComparisons = [];
  if (corruption === "extra comparison") match.lineComparisons.push(match.lineComparisons[0]);
  if (corruption === "wrong line number") match.lineComparisons[0].invoiceLineNumber = 8;
  if (corruption === "missing order line") delete match.lineComparisons[0].orderLineId;
  if (corruption === "unknown order") match.lineComparisons[0].orderId = "unknown";
  if (corruption === "duplicate candidate") match.candidates.push(match.candidates[0]);
  if (corruption === "invalid revision") match.candidates[0].orderVersion = -1;
  if (corruption === "duplicate original") data.extraction.positions.push(data.extraction.positions[0]);
  if (["duplicate order line", "reordered comparisons"].includes(corruption)) {
    data.extraction.positions.push({ ...data.extraction.positions[0], lineNumber: 2 });
    match.lineComparisons.push({ ...match.lineComparisons[0], invoiceLineNumber: 2, orderLineId: corruption === "duplicate order line" ? "line-1" : "line-2" });
    if (corruption === "reordered comparisons") match.lineComparisons.reverse();
  }
  if (corruption === "non-finite quantity") data.extraction.positions[0].quantity = Infinity;
  if (corruption === "negative price") data.extraction.positions[0].unitPrice = -5;
  if (corruption === "linked status") data.status = "LINKED";
  api.getDocumentInboxExtraction.mockResolvedValue(data); api.getDocumentInboxMatchProposal.mockResolvedValue(match);
  render(view()); await screen.findByText("RE-1");
  expect(button()).not.toBeInTheDocument(); expect(screen.getByText("Klärung erforderlich – Übernahme gesperrt")).toBeInTheDocument();
  expect(api.convertDocumentInboxToSupplierInvoice).not.toHaveBeenCalled();
});

it("does not invent euros or zeros when the extracted currency and values are missing", async () => {
  const data = extraction(); delete data.extraction.currency; delete data.extraction.grossAmount; delete data.extraction.taxAmount;
  api.getDocumentInboxExtraction.mockResolvedValue(data); render(view()); await screen.findByText("RE-1");
  const metadata = screen.getByRole("region", { name: "Erkannte Rechnungsdaten", exact: true });
  expect(within(metadata).getByText("100,00 · Währung fehlt")).toBeInTheDocument();
  expect(within(metadata).getAllByText("Nicht erkannt")).toHaveLength(3); expect(metadata).not.toHaveTextContent("€"); expect(button()).not.toBeInTheDocument();
});

it("guards footer, X and Escape for tax evidence; cancelling a close preserves it without persisting authorization", async () => {
  const data = extraction(); data.extraction.taxRate = 0; api.getDocumentInboxExtraction.mockResolvedValue(data);
  render(view()); const evidence = await screen.findByLabelText("Nachweis für § 13b"); fireEvent.change(evidence, { target: { value: "Geprüft" } });
  fireEvent.click(screen.getByRole("checkbox")); expect(button()).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Schließen", exact: true })); fireEvent.click(screen.getByRole("button", { name: "Dialog schließen" })); fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(window.confirm).toHaveBeenCalledTimes(3); expect(close).not.toHaveBeenCalled(); expect(evidence).toHaveValue("Geprüft"); expect(screen.getByRole("checkbox")).toBeChecked();
  expect(evidence).toHaveAttribute("data-autosave-ignore"); expect(screen.getByRole("checkbox")).toHaveAttribute("data-autosave-ignore"); expect(window.sessionStorage.length).toBe(0);
  jest.mocked(window.confirm).mockReturnValue(true); fireEvent.click(screen.getByRole("button", { name: "Schließen", exact: true })); expect(close).toHaveBeenCalledTimes(1);
});

it("requires a new tax confirmation after its evidence changes and sends the explicit reviewed tax input", async () => {
  const data = extraction(); data.extraction.taxRate = 0; api.getDocumentInboxExtraction.mockResolvedValue(data);
  render(view()); const evidence = await screen.findByLabelText("Nachweis für § 13b");
  fireEvent.change(evidence, { target: { value: "Erster Nachweis" } }); fireEvent.click(screen.getByRole("checkbox")); expect(button()).toBeEnabled();
  fireEvent.change(evidence, { target: { value: " Zweiter Nachweis " } }); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(button()).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(button()!);
  await waitFor(() => expect(api.convertDocumentInboxToSupplierInvoice).toHaveBeenCalledWith("doc-1", expect.objectContaining({
    taxTreatment: "REVERSE_CHARGE_13B", taxEvidence: "Zweiter Nachweis", reverseChargeConfirmation: "CONFIRM_REVERSE_CHARGE_13B",
  })));
});

const withAncillary = () => {
  const data = extraction(), match = proposal();
  data.extraction.positions.push({ lineNumber: 2, description: "Rüstkosten", quantity: 1, unitPrice: 20, netAmount: 20 });
  match.lineComparisons.push({ invoiceLineNumber: 2, description: "Rüstkosten", status: "UNASSIGNED", reason: "Verteilung erforderlich" });
  match.candidates.push({ ...match.candidates[0], orderId: "order-2", orderNumber: "BE-2", orderVersion: 9 });
  match.ancillaryCostSuggestions = [{ invoiceLineNumber: 2, description: "Rüsten", costType: "SETUP", netAmount: 20, recommendedMethod: "EQUAL_ORDERS", options: [
    { method: "EQUAL_ORDERS", allocations: ["order-1", "order-2"].map((orderId, index) => ({ orderId, orderNumber: `BE-${index + 1}`, projectId: null, baseNetAmount: 100, allocatedNetAmount: 10, sharePercent: 50 })) },
    { method: "DIRECT", allocations: [{ orderId: "order-1", orderNumber: "BE-1", projectId: null, baseNetAmount: 100, allocatedNetAmount: 20, sharePercent: 100 }] },
  ] }];
  api.getDocumentInboxExtraction.mockResolvedValue(data); api.getDocumentInboxMatchProposal.mockResolvedValue(match);
  return match;
};
it("does not preselect an ancillary key, guards choices and includes every selected order revision", async () => {
  withAncillary(); render(view()); await screen.findByText("RE-1");
  const radios = screen.getAllByRole("radio"); radios.forEach(radio => expect(radio).not.toBeChecked()); expect(button()).toBeDisabled();
  fireEvent.click(radios[0]); fireEvent.click(screen.getByRole("button", { name: "Schließen", exact: true })); expect(window.confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox")); expect(button()).toBeEnabled();
  fireEvent.click(radios[1]); expect(screen.getByRole("checkbox")).not.toBeChecked(); expect(button()).toBeDisabled();
  fireEvent.click(radios[0]); fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(button()!);
  await waitFor(() => expect(api.convertDocumentInboxToSupplierInvoice).toHaveBeenCalledWith("doc-1", expect.objectContaining({
    expectedOrderVersions: [{ orderId: "order-1", version: 7 }, { orderId: "order-2", version: 9 }],
    ancillaryCostSelections: [{ invoiceLineNumber: 2, allocationMethod: "EQUAL_ORDERS" }], ancillaryCostConfirmation: "CONFIRM_ANCILLARY_COST_ALLOCATIONS",
  })));
});
it("keeps an ancillary selection blocked when its order revision is unavailable", async () => {
  const match = withAncillary(); match.candidates.pop(); render(view()); await screen.findByText("RE-1");
  fireEvent.click(screen.getAllByRole("radio")[0]); fireEvent.click(screen.getByRole("checkbox")); expect(button()).toBeDisabled();
  expect(api.convertDocumentInboxToSupplierInvoice).not.toHaveBeenCalled();
});
it("shows ancillary allocations without editable authorizations for read-only access", async () => {
  withAncillary(); render(view("doc-1", false)); await screen.findByText("RE-1");
  screen.getAllByRole("radio").forEach(radio => expect(radio).toBeDisabled()); expect(screen.getByRole("checkbox")).toBeDisabled(); expect(button()).not.toBeInTheDocument();
});
it.each(["duplicate", "unreferenced", "blocked check"])("does not treat unsafe ancillary suggestions as a valid allocation step: %s", async corruption => {
  const match = withAncillary();
  if (corruption === "duplicate") match.ancillaryCostSuggestions.push(match.ancillaryCostSuggestions[0]);
  if (corruption === "unreferenced") match.ancillaryCostSuggestions[0].invoiceLineNumber = 99;
  if (corruption === "blocked check") match.documentChecks.push({ code: "ANCILLARY_COST_ALLOCATION_REQUIRED", severity: "BLOCKED", message: "Abgleich gesperrt" });
  render(view()); await screen.findByText("RE-1"); expect(button()).not.toBeInTheDocument(); expect(api.convertDocumentInboxToSupplierInvoice).not.toHaveBeenCalled();
});

it("blocks every close path and duplicate clicks while conversion is in flight", async () => {
  let finish!: () => void; api.convertDocumentInboxToSupplierInvoice.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({} as never); }));
  render(view()); fireEvent.click(await screen.findByRole("button", { name: "Als Eingangsrechnung übernehmen" }));
  fireEvent.click(screen.getByRole("button", { name: "Wird übernommen…" }));
  expect(screen.getByRole("button", { name: "Schließen", exact: true })).toBeDisabled(); expect(screen.getByRole("button", { name: "Dialog schließen" })).toBeDisabled();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" }); expect(close).not.toHaveBeenCalled(); expect(window.confirm).not.toHaveBeenCalled();
  await waitFor(() => expect(api.convertDocumentInboxToSupplierInvoice).toHaveBeenCalledTimes(1)); await act(async () => finish());
  expect(close).toHaveBeenCalledTimes(1); expect(created).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled();
});
it("locks uncertain conversion failures and does not falsely state that nothing was created", async () => {
  api.convertDocumentInboxToSupplierInvoice.mockRejectedValueOnce(new Error("network_lost")); render(view());
  fireEvent.click(await screen.findByRole("button", { name: "Als Eingangsrechnung übernehmen" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Übernahme nicht bestätigt"); expect(screen.getByRole("alert")).toHaveTextContent("nicht blind erneut übernehmen");
  expect(button()).not.toBeInTheDocument(); expect(api.convertDocumentInboxToSupplierInvoice).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Schließen", exact: true })); expect(close).toHaveBeenCalledTimes(1); expect(created).not.toHaveBeenCalled();
});
it("does not call old workspace callbacks after switching documents during conversion", async () => {
  let finish!: () => void; api.convertDocumentInboxToSupplierInvoice.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({} as never); }));
  const rendered = render(view()); fireEvent.click(await screen.findByRole("button", { name: "Als Eingangsrechnung übernehmen" }));
  await waitFor(() => expect(api.convertDocumentInboxToSupplierInvoice).toHaveBeenCalledTimes(1));
  api.getDocumentInboxExtraction.mockResolvedValueOnce({ ...extraction(), id: "doc-2" }); rendered.rerender(view("doc-2")); await screen.findByText("RE-1");
  await act(async () => finish()); expect(close).not.toHaveBeenCalled(); expect(created).not.toHaveBeenCalled(); expect(button()).toBeEnabled();
});
it("does not reinterpret a confirmed conversion as failed if refreshing the overview fails", async () => {
  created.mockRejectedValueOnce(new Error("refresh_failed")); render(view()); fireEvent.click(await screen.findByRole("button", { name: "Als Eingangsrechnung übernehmen" }));
  await waitFor(() => expect(created).toHaveBeenCalledTimes(1)); expect(close).toHaveBeenCalledTimes(1); expect(screen.queryByRole("alert")).not.toBeInTheDocument(); expect(button()).not.toBeInTheDocument();
});
it("retries only failed reads explicitly and rejects extraction for a different document", async () => {
  api.getDocumentInboxMatchProposal.mockRejectedValueOnce(new Error("offline")); const rendered = render(view()); await screen.findByRole("alert");
  expect(screen.queryByText("RE-1")).not.toBeInTheDocument(); expect(button()).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Erneut prüfen" })); await screen.findByText("RE-1"); expect(api.getDocumentInboxMatchProposal).toHaveBeenCalledTimes(2); rendered.unmount();
  api.getDocumentInboxExtraction.mockResolvedValueOnce({ ...extraction(), id: "different" }); render(view()); await screen.findByRole("alert"); expect(screen.queryByText("RE-1")).not.toBeInTheDocument(); expect(button()).not.toBeInTheDocument();
});
it("ignores late extracted data after a document is replaced", async () => {
  let finish!: (data: DocumentInboxInvoiceExtraction) => void; api.getDocumentInboxExtraction.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const rendered = render(view()); await waitFor(() => expect(api.getDocumentInboxExtraction).toHaveBeenCalled());
  api.getDocumentInboxExtraction.mockResolvedValueOnce({ ...extraction(), id: "doc-2", extraction: { ...extraction().extraction, invoiceNumber: "RE-2" } }); rendered.rerender(view("doc-2")); await screen.findByText("RE-2");
  await act(async () => finish(extraction())); expect(screen.queryByText("RE-1")).not.toBeInTheDocument(); expect(screen.getByText("RE-2")).toBeInTheDocument();
});
it("handles failed report downloads without changing the invoice or exposing provider errors", async () => {
  api.downloadEInvoiceValidationReport.mockRejectedValueOnce(new Error("private_provider_body")); render(view()); await screen.findByText("RE-1");
  fireEvent.click(screen.getByText("Prüfberichte und Regelstand")); fireEvent.click(screen.getByRole("button", { name: "XML-Prüfbericht" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Der Prüfbericht konnte nicht geladen werden");
  expect(screen.queryByText("private_provider_body")).not.toBeInTheDocument(); expect(api.downloadEInvoiceValidationReport).toHaveBeenCalledWith("doc-1", "validation-1", "xml"); expect(api.convertDocumentInboxToSupplierInvoice).not.toHaveBeenCalled(); expect(button()).toBeEnabled();
});

describe('retained review input after an unconfirmed conversion', () => {
  const fail = (kind: string) => api.convertDocumentInboxToSupplierInvoice.mockRejectedValueOnce(kind === 'network' ? new Error('connection_lost') : { details: { error: kind } });
  const enterEvidence = async () => {
    const data = extraction(); data.extraction.taxRate = 0; api.getDocumentInboxExtraction.mockResolvedValue(data);
    const rendered = render(view()), evidence = await screen.findByLabelText('Nachweis für § 13b');
    fireEvent.change(evidence, { target: { value: ' Geprüfter Nachweis · Baustelle Nord ' } }); fireEvent.click(screen.getByRole('checkbox'));
    return { ...rendered, evidence };
  };

  it.each(['network', 'version_conflict', 'document_inbox_already_linked'].flatMap(kind => ['footer', 'header', 'escape'].map(path => [kind, path])))('protects the original evidence after %s when closing through %s', async (kind, path) => {
    fail(kind); const { evidence } = await enterEvidence(); fireEvent.click(button()!); await screen.findByRole('alert');
    if (path === 'escape') fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    else fireEvent.click(screen.getByRole('button', { name: path === 'header' ? 'Dialog schließen' : 'Schließen', exact: true }));
    expect(window.confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(created).not.toHaveBeenCalled();
    expect(evidence).toHaveValue(' Geprüfter Nachweis · Baustelle Nord '); expect(screen.getByRole('checkbox')).toBeChecked();
    expect(button()).not.toBeInTheDocument(); expect(api.convertDocumentInboxToSupplierInvoice).toHaveBeenCalledTimes(1); expect(sessionStorage.length).toBe(0);
    jest.mocked(window.confirm).mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).toHaveBeenCalledTimes(1); expect(created).not.toHaveBeenCalled();
  });

  it('keeps failed evidence focusable and read-only without accepting late input events or a second conversion', async () => {
    fail('network'); const { evidence } = await enterEvidence(); fireEvent.click(button()!); await screen.findByRole('alert');
    expect(evidence).toHaveAttribute('readonly'); expect(evidence).not.toBeDisabled(); expect(evidence).toHaveAttribute('data-autosave-ignore');
    fireEvent.change(evidence, { target: { value: 'Nicht nachträglich ersetzen' } });
    expect(evidence).toHaveValue(' Geprüfter Nachweis · Baustelle Nord '); expect(screen.getByRole('checkbox')).toBeDisabled(); expect(screen.getByRole('checkbox')).toBeChecked();
    expect(screen.getByRole('alert')).toHaveTextContent('nicht automatisch zwischengespeichert');
    expect(api.convertDocumentInboxToSupplierInvoice).toHaveBeenCalledWith('doc-1', expect.objectContaining({ taxEvidence: 'Geprüfter Nachweis · Baustelle Nord', reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B' }));
    expect(button()).not.toBeInTheDocument(); expect(api.convertDocumentInboxToSupplierInvoice).toHaveBeenCalledTimes(1); expect(sessionStorage.length).toBe(0);
  });

  it.each(['network', 'version_conflict'])('protects the selected cost allocation and review confirmation after %s', async kind => {
    withAncillary(); fail(kind); render(view()); await screen.findByText('RE-1');
    const radios = screen.getAllByRole('radio'); fireEvent.click(radios[0]); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button()!); await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(window.confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(radios[0]).toBeChecked(); radios.forEach(radio => expect(radio).toBeDisabled());
    expect(screen.getByRole('checkbox')).toBeChecked(); expect(screen.getByRole('checkbox')).toBeDisabled(); expect(button()).not.toBeInTheDocument(); expect(sessionStorage.length).toBe(0);
    expect(api.convertDocumentInboxToSupplierInvoice).toHaveBeenCalledTimes(1); expect(created).not.toHaveBeenCalled();
  });

  it('allows clean closure after a failed conversion when no local review inputs were entered', async () => {
    fail('network'); render(view()); fireEvent.click(await screen.findByRole('button', { name: 'Als Eingangsrechnung übernehmen' })); await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(window.confirm).not.toHaveBeenCalled(); expect(close).toHaveBeenCalledTimes(1); expect(created).not.toHaveBeenCalled();
  });

  it('removes failed evidence immediately when the caller switches to another document', async () => {
    fail('network'); const { rerender } = await enterEvidence(); fireEvent.click(button()!); await screen.findByRole('alert');
    const next = extraction(); next.id = 'doc-2'; api.getDocumentInboxExtraction.mockResolvedValueOnce(next); rerender(view('doc-2'));
    await screen.findByText('RE-1'); expect(screen.queryByLabelText('Nachweis für § 13b')).not.toBeInTheDocument(); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(button()).toBeEnabled(); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(window.confirm).not.toHaveBeenCalled(); expect(close).toHaveBeenCalledTimes(1); expect(created).not.toHaveBeenCalled(); expect(sessionStorage.length).toBe(0);
  });
});
