import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ServerDeliveryNotesPanel from "@/components/operations/ServerDeliveryNotesPanel";
import { createDeliveryNote, getDeliveryNoteHistory, getDeliveryNoteOptions, getDeliveryNotes, resolveDeliveryNoteReservation, updateDeliveryNoteDraft, updateDeliveryNoteStatus } from "@/services/api/deliveryWorkflowApi";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import { procurementApi } from "@/services/api/procurement.api";
import { projectsApi } from '@/services/api/projects.api';
jest.mock('@/services/api/projects.api', () => ({ projectsApi: { getAll: jest.fn() } }));

jest.mock("@/services/api/deliveryWorkflowApi", () => ({
  getDeliveryNotes: jest.fn(),
  getDeliveryNoteOptions: jest.fn(),
  getDeliveryNoteHistory: jest.fn(),
  createDeliveryNote: jest.fn(),
  updateDeliveryNoteDraft: jest.fn(),
  updateDeliveryNoteStatus: jest.fn(),
  resolveDeliveryNoteReservation: jest.fn(),
  downloadDeliveryNotePdf: jest.fn(),
}));
jest.mock("@/services/api/procurement.api", () => ({
  procurementApi: { getBusinessPartnerOptions: jest.fn() },
}));
jest.mock("@/components/ui/signature-pad", () => ({
  SignaturePad: ({ onSave }: { onSave: (value: string) => void }) => <button type="button" onClick={() => onSave("data:image/png;base64,c2lnbmF0dXJl")}>Unterschrift erfassen</button>,
}));

const note = {
  id: "delivery-1", number: "LS-2026-00001", projectId: "project-1", customerId: "customer-1",
  status: "sent", issuedAt: "2026-09-08T00:00:00.000Z", createdAt: "2026-09-08T00:00:00.000Z",
  updatedAt: "2026-09-08T00:00:00.000Z", version: 2, issuedBy: "manager-1",
  items: [{ id: "item-1", description: "Fenster", quantity: "3", deliveredQuantity: "2", unit: "St" }],
} as const;

const renderPanel = (role: "Team" | "Projektleitung") => render(
  <DialogManagerProvider><ServerDeliveryNotesPanel runtimeMode="server-write" currentUserRole={role} /></DialogManagerProvider>,
);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(projectsApi.getAll).mockResolvedValue([{ id: 'project-1', name: 'Projekt 1', customerId: 'customer-1', status: 'active' } as never]);
  jest.mocked(getDeliveryNotes).mockResolvedValue([note]);
  jest.mocked(createDeliveryNote).mockResolvedValue(note);
  jest.mocked(updateDeliveryNoteDraft).mockResolvedValue(note);
  jest.mocked(getDeliveryNoteOptions).mockResolvedValue({ project: { id: "project-1", number: "P-1", name: "Projekt 1", customerId: "customer-1" }, items: [] });
  jest.mocked(getDeliveryNoteHistory).mockResolvedValue({ entries: [{ id: "event-1", action: "DELIVERY_NOTE_STATUS_CHANGED", actorId: "manager-1", actorRole: "MANAGER", occurredAt: "2026-09-08T10:00:00.000Z", previousStatus: "draft", status: "sent", previousVersion: 1, version: 2, deliveryDate: null, itemCount: null, reason: null, acceptanceRecipient: null, acceptanceOutcome: null, acceptanceNote: null, disputedItemCount: null, resolutionNote: null }], nextCursor: null });
  jest.mocked(updateDeliveryNoteStatus).mockResolvedValue({ ...note, status: "delivered", version: 3 });
  jest.mocked(resolveDeliveryNoteReservation).mockResolvedValue({ ...note, status: "accepted", version: 5, reservationResolvedAt: "2026-09-08T12:00:00.000Z" });
  jest.mocked(procurementApi.getBusinessPartnerOptions).mockResolvedValue([{ id: 'customer-1', legalName: 'Kunde 1', addresses: [] } as never]);
});

const openCreation = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Lieferschein anlegen' }));
  await screen.findByRole('option', { name: 'Projekt 1' });
  fireEvent.change(screen.getByLabelText('Projekt', { exact: true }), { target: { value: 'project-1' } });
  await waitFor(() => expect(screen.getByRole('button', { name: '1 Position verbindlich erstellen' })).toBeEnabled());
};

it('opens the central selection only on demand and retains entered positions while collapsed', async () => {
  renderPanel('Projektleitung');
  await screen.findByText('LS-2026-00001');
  expect(projectsApi.getAll).not.toHaveBeenCalled(); expect(getDeliveryNoteOptions).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Position 1')).not.toBeVisible();
  await openCreation();
  expect(projectsApi.getAll).toHaveBeenCalledWith({ archive: 'include' });
  expect(procurementApi.getBusinessPartnerOptions).toHaveBeenCalledWith('CUSTOMER');
  expect(screen.getByLabelText('Kunde', { exact: true })).toHaveValue('customer-1');
  expect(screen.queryByRole('option', { name: /PRJ-001|Wohnhaus Sch/ })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Position 1'), { target: { value: 'Nicht verlieren' } });
  fireEvent.click(screen.getByRole('button', { name: 'Anlage ausblenden' }));
  expect(screen.getByLabelText('Position 1')).not.toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Lieferschein anlegen' }));
  expect(screen.getByLabelText('Position 1')).toHaveValue('Nicht verlieren');
  expect(projectsApi.getAll).toHaveBeenCalledTimes(1); expect(createDeliveryNote).not.toHaveBeenCalled();
});

it('shows a central reference failure and retries without using local defaults or creating a document', async () => {
  jest.mocked(projectsApi.getAll).mockRejectedValueOnce(new Error('Unavailable'));
  renderPanel('Projektleitung');
  fireEvent.click(screen.getByRole('button', { name: 'Lieferschein anlegen' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('keine lokalen Ersatzdaten');
  expect(screen.getByRole('button', { name: '1 Position verbindlich erstellen' })).toBeDisabled();
  expect(getDeliveryNoteOptions).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Auswahl erneut laden' }));
  await screen.findByRole('option', { name: 'Projekt 1' });
  expect(projectsApi.getAll).toHaveBeenCalledTimes(2); expect(createDeliveryNote).not.toHaveBeenCalled();
});

it('discards stale linked-position responses after selecting another central project', async () => {
  jest.mocked(projectsApi.getAll).mockResolvedValue([{ id: 'project-1', name: 'Projekt 1', customerId: 'customer-1' }, { id: 'project-2', name: 'Projekt 2', customerId: 'customer-1' }] as never);
  let resolveOld!: (value: unknown) => void;
  jest.mocked(getDeliveryNoteOptions).mockImplementation(id => id === 'project-1' ? new Promise(resolve => { resolveOld = resolve; }) : Promise.resolve({ project: { id: 'project-2' }, items: [] } as never));
  renderPanel('Projektleitung');
  fireEvent.click(screen.getByRole('button', { name: 'Lieferschein anlegen' }));
  await screen.findByRole('option', { name: 'Projekt 1' });
  fireEvent.change(screen.getByLabelText('Projekt', { exact: true }), { target: { value: 'project-1' } });
  await waitFor(() => expect(getDeliveryNoteOptions).toHaveBeenCalledWith('project-1'));
  fireEvent.change(screen.getByLabelText('Projekt', { exact: true }), { target: { value: 'project-2' } });
  await waitFor(() => expect(screen.getByRole('button', { name: '1 Position verbindlich erstellen' })).toBeEnabled());
  await act(async () => { resolveOld({ project: { id: 'project-1' }, items: [{ id: 'foreign-old', position: 1, title: 'Veraltete Auswahl', quantity: '1', remainingQuantity: '1', unit: 'St' }] }); });
  expect(screen.queryByRole('option', { name: /Veraltete Auswahl/ })).not.toBeInTheDocument(); expect(createDeliveryNote).not.toHaveBeenCalled();
});

it('asks before clearing entered positions on project changes and keeps them when declined', async () => {
  jest.mocked(projectsApi.getAll).mockResolvedValue([{ id: 'project-1', name: 'Projekt 1', customerId: 'customer-1' }, { id: 'project-2', name: 'Projekt 2', customerId: 'customer-1' }] as never);
  renderPanel('Projektleitung'); await openCreation();
  fireEvent.change(screen.getByLabelText('Position 1'), { target: { value: 'Eigene Position' } });
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    fireEvent.change(screen.getByLabelText('Projekt', { exact: true }), { target: { value: 'project-2' } });
    expect(confirmation).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Projekt', { exact: true })).toHaveValue('project-1'); expect(screen.getByLabelText('Position 1')).toHaveValue('Eigene Position');
    confirmation.mockReturnValue(true);
    fireEvent.change(screen.getByLabelText('Projekt', { exact: true }), { target: { value: 'project-2' } });
    expect(screen.getByLabelText('Position 1')).toHaveValue(''); expect(screen.getByLabelText('Projekt', { exact: true })).toHaveValue('project-2');
  } finally { confirmation.mockRestore(); }
  await waitFor(() => expect(getDeliveryNoteOptions).toHaveBeenCalledWith('project-2'));
});

it('blocks creation while project positions failed and never treats that failure as an empty successful source', async () => {
  jest.mocked(getDeliveryNoteOptions).mockRejectedValueOnce(new Error('Unavailable'));
  renderPanel('Projektleitung');
  fireEvent.click(screen.getByRole('button', { name: 'Lieferschein anlegen' }));
  await screen.findByRole('option', { name: 'Projekt 1' });
  fireEvent.change(screen.getByLabelText('Projekt', { exact: true }), { target: { value: 'project-1' } });
  expect(await screen.findByRole('alert')).toHaveTextContent('Projektpositionen konnten nicht geladen');
  expect(screen.getByRole('button', { name: '1 Position verbindlich erstellen' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Auswahl erneut laden' }));
  await waitFor(() => expect(screen.getByRole('button', { name: '1 Position verbindlich erstellen' })).toBeEnabled());
  expect(createDeliveryNote).not.toHaveBeenCalled();
});

it('requires explicit confirmation to discard a new draft', async () => {
  renderPanel('Projektleitung'); await openCreation();
  fireEvent.change(screen.getByLabelText('Position 1'), { target: { value: 'Entwurf behalten' } });
  const confirmation = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    fireEvent.click(screen.getByRole('button', { name: 'Eingaben verwerfen' })); expect(screen.getByLabelText('Position 1')).toHaveValue('Entwurf behalten');
    confirmation.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Eingaben verwerfen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lieferschein anlegen' }));
    expect(screen.getByLabelText('Projekt', { exact: true })).toHaveValue(''); expect(screen.getByLabelText('Position 1')).toHaveValue('');
    expect(createDeliveryNote).not.toHaveBeenCalled();
  } finally { confirmation.mockRestore(); }
});

it("uses a saved delivery address instead of the billing address", async () => {
  jest.mocked(procurementApi.getBusinessPartnerOptions).mockResolvedValue([{
    id: "customer-1", number: "K-1", legalName: "Kunde 1", displayName: null, email: null, phone: null,
    paymentTermsDays: null, paymentTermsText: null, contacts: [],
    addresses: [
      { type: "BILLING", street: "Bürostraße 1", additionalLine: null, postalCode: "10115", city: "Berlin", region: null, countryCode: "DE", isDefault: true },
      { type: "DELIVERY", street: "Montageweg 9", additionalLine: "Tor 2", postalCode: "14467", city: "Potsdam", region: null, countryCode: "DE", isDefault: false },
    ],
  }]);
  render(<DialogManagerProvider><ServerDeliveryNotesPanel runtimeMode="server-write" currentUserRole="Projektleitung" /></DialogManagerProvider>);
  await openCreation();
  const addressInput = screen.getByLabelText("Lieferadresse auf dem Lieferschein");
  await waitFor(() => expect(addressInput).toHaveValue("Montageweg 9, Tor 2, 14467 Potsdam, DE"));
  expect((addressInput as HTMLInputElement).value).not.toContain("Bürostraße");
});

it("creates one central document with multiple delivery positions", async () => {
  render(<DialogManagerProvider><ServerDeliveryNotesPanel runtimeMode="server-write" currentUserRole="Projektleitung" /></DialogManagerProvider>);
  await openCreation();
  fireEvent.change(screen.getByLabelText("Position 1"), { target: { value: "Fenster" } });
  fireEvent.change(screen.getByLabelText("Liefermenge Position 1"), { target: { value: "0,5" } });
  fireEvent.click(screen.getByRole("button", { name: "Position hinzufügen" }));
  fireEvent.change(screen.getByLabelText("Position 2"), { target: { value: "Tür" } });
  fireEvent.click(screen.getByRole("button", { name: "2 Positionen verbindlich erstellen" }));
  await waitFor(() => expect(createDeliveryNote).toHaveBeenCalledWith("project-1", expect.objectContaining({
    customerId: "customer-1",
    confirmation: "CREATE_DELIVERY_NOTE",
    items: [
      { quoteItemId: undefined, description: "Fenster", quantity: 1, deliveredQuantity: 0.5, unit: "St" },
      { quoteItemId: undefined, description: "Tür", quantity: 1, deliveredQuantity: 1, unit: "St" },
    ],
  })));
});

it("uses the remaining quantity from a linked project position", async () => {
  jest.mocked(getDeliveryNoteOptions).mockResolvedValue({
    project: { id: "project-1", number: "P-1", name: "Projekt 1", customerId: "customer-1", quoteId: "quote-1" },
    items: [{ id: "quote-item-1", position: 10, title: "Montage", description: "Arbeiten nach Zeichnung.\nMontage bauseits.", quantity: "8", deliveredQuantity: "5", remainingQuantity: "3", unit: "Std" }],
  });
  render(<DialogManagerProvider><ServerDeliveryNotesPanel runtimeMode="server-write" currentUserRole="Projektleitung" /></DialogManagerProvider>);
  await openCreation();
  await screen.findByRole("option", { name: /Montage · offen 3 Std/ });
  fireEvent.change(screen.getByLabelText("Projektposition 1"), { target: { value: "quote-item-1" } });
  expect(screen.getByLabelText("Position 1")).toHaveValue("Arbeiten nach Zeichnung.\nMontage bauseits.");
  expect(screen.getByLabelText("Position 1")).toHaveAttribute("readonly");
  expect(screen.getByLabelText("Positionsüberschrift 1")).toHaveValue("Montage");
  expect(screen.getByLabelText("Auftragsmenge Position 1")).toHaveValue("8");
  expect(screen.getByLabelText("Liefermenge Position 1")).toHaveValue("3");
  fireEvent.click(screen.getByRole("button", { name: "1 Position verbindlich erstellen" }));
  await waitFor(() => expect(createDeliveryNote).toHaveBeenCalledWith("project-1", expect.objectContaining({ items: [{ quoteItemId: "quote-item-1", title: "Montage", description: "Arbeiten nach Zeichnung.\nMontage bauseits.", quantity: 8, deliveredQuantity: 3, unit: "Std" }] })));
});

it("updates only a draft with its current revision", async () => {
  const draft = { ...note, status: "draft" as const, version: 4, deliveryDate: "2026-09-09T00:00:00.000Z", recipientName: "Frau Bau", notes: "Tor 2" };
  jest.mocked(getDeliveryNotes).mockResolvedValue([draft]);
  render(<DialogManagerProvider><ServerDeliveryNotesPanel runtimeMode="server-write" currentUserRole="Projektleitung" /></DialogManagerProvider>);
  await screen.findByText("LS-2026-00001");
  expect(screen.getByText("Vor Freigabe ergänzen: Lieferadresse")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Freigeben" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Entwurf bearbeiten" }));
  expect(screen.getByDisplayValue("Frau Bau")).toBeInTheDocument();
  expect(screen.getByDisplayValue("Tor 2")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Liefermenge Position 1"), { target: { value: "1,5" } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Entwurf R4 aktualisieren' })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Entwurf R4 aktualisieren" }));
  await waitFor(() => expect(updateDeliveryNoteDraft).toHaveBeenCalledWith("delivery-1", expect.objectContaining({
    expectedVersion: 4,
    deliveryDate: "2026-09-09",
    recipientName: "Frau Bau",
    notes: "Tor 2",
    confirmation: "UPDATE_DELIVERY_NOTE_DRAFT",
    items: [{ quoteItemId: undefined, description: "Fenster", quantity: 3, deliveredQuantity: 1.5, unit: "St" }],
  })));
});

it("lets a team profile confirm delivery but not create or cancel documents", async () => {
  renderPanel("Team");
  expect(await screen.findByText("LS-2026-00001")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Verbindlich erstellen" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Stornieren" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Lieferung bestätigen" }));
  fireEvent.click(screen.getByRole("button", { name: "Verbindlich bestätigen" }));
  await waitFor(() => expect(updateDeliveryNoteStatus).toHaveBeenCalledWith("delivery-1", "delivered", 2, undefined, undefined, undefined, undefined, undefined, undefined));
});

it("shows the auditable delivery note history to authorized profiles", async () => {
  renderPanel("Team");
  await screen.findByText("LS-2026-00001");
  fireEvent.click(screen.getByRole("button", { name: "Verlauf" }));
  expect(await screen.findByText("Status geändert")).toBeInTheDocument();
  expect(screen.getByText("Revision: 1 → 2")).toBeInTheDocument();
  expect(getDeliveryNoteHistory).toHaveBeenCalledWith("delivery-1", undefined);
});

it("requires a cancellation reason from project leadership", async () => {
  renderPanel("Projektleitung");
  await screen.findByText("LS-2026-00001");
  fireEvent.click(screen.getByRole("button", { name: "Stornieren" }));
  const confirm = screen.getByRole("button", { name: "Verbindlich bestätigen" });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Pflichtgrund"), { target: { value: "Kunde hat storniert" } });
  fireEvent.click(confirm);
  await waitFor(() => expect(updateDeliveryNoteStatus).toHaveBeenCalledWith("delivery-1", "cancelled", 2, "Kunde hat storniert", undefined, undefined, undefined, undefined, undefined));
});

it("requires a note for acceptance with reservation", async () => {
  jest.mocked(getDeliveryNotes).mockResolvedValue([{ ...note, status: "delivered", version: 3 }]);
  renderPanel("Team");
  await screen.findByText("LS-2026-00001");
  fireEvent.click(screen.getByRole("button", { name: "Annahme bestätigen" }));
  const confirm = screen.getByRole("button", { name: "Verbindlich bestätigen" });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Tatsächlicher Empfänger"), { target: { value: "Maria Muster" } });
  fireEvent.change(screen.getByLabelText("Annahmeart"), { target: { value: "accepted_with_reservation" } });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Annahmevermerk (Pflichtfeld)"), { target: { value: "Ein Fenster beschädigt" } });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Angenommene Menge Position 1"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Abweichung Position 1"), { target: { value: "Ein Stück beschädigt" } });
  expect(confirm).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Unterschrift erfassen" }));
  fireEvent.click(confirm);
  await waitFor(() => expect(updateDeliveryNoteStatus).toHaveBeenCalledWith("delivery-1", "accepted", 3, undefined, "Maria Muster", "accepted_with_reservation", "Ein Fenster beschädigt", [{ id: "item-1", acceptedQuantity: 1, acceptanceNote: "Ein Stück beschädigt" }], "data:image/png;base64,c2lnbmF0dXJl"));
});

it("keeps reservations open until project leadership documents the resolution", async () => {
  const reserved = { ...note, status: "accepted" as const, version: 5, acceptanceRecipient: "Maria Muster", acceptanceOutcome: "accepted_with_reservation" as const, acceptanceNote: "Ein Fenster beschädigt" };
  jest.mocked(getDeliveryNotes).mockResolvedValue([reserved]);
  renderPanel("Projektleitung");
  expect(await screen.findByRole("button", { name: /Offene Vorbehalte 1/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Vorbehalt erledigen" }));
  const confirm = screen.getByRole("button", { name: "Erledigung dokumentieren" });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Erledigungsnachweis"), { target: { value: "Ersatzfenster montiert und geprüft" } });
  fireEvent.click(confirm);
  await waitFor(() => expect(resolveDeliveryNoteReservation).toHaveBeenCalledWith("delivery-1", 5, "Ersatzfenster montiert und geprüft"));
});
