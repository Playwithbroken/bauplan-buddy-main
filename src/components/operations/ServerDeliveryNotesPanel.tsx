import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Download, FileText, History, Loader2, Pencil, Plus, Printer, RefreshCw, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import PdfLetterheadToggle from '@/components/settings/PdfLetterheadToggle';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import type { Project } from "@/services/api/projects.api";
import type { ProcurementRuntimeMode } from "@/domain/procurementRuntime";
import type { DeliveryAcceptanceOutcome, DeliveryNoteProjectOption, DeliveryNoteRecord, DeliveryNoteStatus } from "@/services/api/deliveryWorkflowApi";
import ServerDeliveryNoteHistoryDialog from "@/components/operations/ServerDeliveryNoteHistoryDialog";
import type { BusinessPartnerOption } from "@/services/api/procurement.api";
import { SignaturePad } from "@/components/ui/signature-pad";
import { readDefaultDocumentOrientation } from "@/domain/documentOrientation";

import type { DocumentTemplate, DocumentPaper } from '@/domain/documentTemplates';
import DocumentTemplateOverrideEditor from '@/components/settings/DocumentTemplateOverrideEditor';
type Role = "Admin" | "Projektleitung" | "Team";
const labels: Record<DeliveryNoteStatus, string> = {
  draft: "Entwurf", sent: "Freigegeben", delivered: "Geliefert", accepted: "Angenommen", cancelled: "Storniert",
};
const next: Partial<Record<DeliveryNoteStatus, { status: DeliveryNoteStatus; label: string }>> = {
  draft: { status: "sent", label: "Freigeben" },
  sent: { status: "delivered", label: "Lieferung bestätigen" },
  delivered: { status: "accepted", label: "Annahme bestätigen" },
};
const releaseIssues = (note: DeliveryNoteRecord) => [
  !note.deliveryDate ? "Lieferdatum" : null,
  !note.recipientName?.trim() ? "Empfänger" : null,
  !note.deliveryAddress?.trim() ? "Lieferadresse" : null,
  note.items.length < 1 ? "Position" : null,
].filter((value): value is string => Boolean(value));
const hasOpenReservation = (note: DeliveryNoteRecord) => note.acceptanceOutcome === "accepted_with_reservation" && !note.reservationResolvedAt;
type DraftItem = { id: string; quoteItemId?: string; title: string; description: string; quantity: string; deliveredQuantity: string; unit: string };
type AcceptanceItemDraft = { id: string; description: string; deliveredQuantity: number; acceptedQuantity: string; acceptanceNote: string; unit: string };
const emptyDraftItem = (id = `line-${Date.now()}-${Math.random()}`): DraftItem => ({ id, quoteItemId: undefined, title: "", description: "", quantity: "1", deliveredQuantity: "1", unit: "St" });
const formatAddress = (address: BusinessPartnerOption["addresses"][number]) =>
  [address.street, address.additionalLine, `${address.postalCode} ${address.city}`.trim(), address.countryCode].filter(Boolean).join(", ");

export default function ServerDeliveryNotesPanel({
  runtimeMode, currentUserRole,
}: {
  runtimeMode: ProcurementRuntimeMode;
  currentUserRole: Role;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [notes, setNotes] = useState<DeliveryNoteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [draftOpen, setDraftOpen] = useState(false);
  const [referencesRequested, setReferencesRequested] = useState(false);
  const [referenceRevision, setReferenceRevision] = useState(0);
  const [referencesLoading, setReferencesLoading] = useState(false);
  const [referencesError, setReferencesError] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState(false);
  const [projectId, setProjectId] = useState("");
  const selectedProject = projects.find((project) => project.id === projectId);
  const [customerId, setCustomerId] = useState("");
  const [deliveryDate, setDeliveryDate] = useState(today);
  const [recipientName, setRecipientName] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [orderReference, setOrderReference] = useState("");
  const [documentTemplate, setDocumentTemplate] = useState<DocumentTemplate>();
  const [paper, setPaper] = useState<DocumentPaper>("digital");
  const [draftNotes, setDraftNotes] = useState("");
  const [draftItems, setDraftItems] = useState<DraftItem[]>(() => [emptyDraftItem("line-1")]);
  const [editingNote, setEditingNote] = useState<DeliveryNoteRecord | null>(null);
  const [projectOptions, setProjectOptions] = useState<DeliveryNoteProjectOption[]>([]);
  const [partnerOptions, setPartnerOptions] = useState<BusinessPartnerOption[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "closed" | "issues">("all");
  const [cancellationReason, setCancellationReason] = useState("");
  const [acceptanceRecipient, setAcceptanceRecipient] = useState("");
  const [acceptanceOutcome, setAcceptanceOutcome] = useState<DeliveryAcceptanceOutcome>("accepted_without_reservation");
  const [acceptanceNote, setAcceptanceNote] = useState("");
  const [acceptanceSignature, setAcceptanceSignature] = useState<string | null>(null);
  const [acceptanceItems, setAcceptanceItems] = useState<AcceptanceItemDraft[]>([]);
  const [pendingTransition, setPendingTransition] = useState<{ note: DeliveryNoteRecord; status: DeliveryNoteStatus; label: string } | null>(null);
  const [historyNote, setHistoryNote] = useState<DeliveryNoteRecord | null>(null);
  const [reservationNote, setReservationNote] = useState<DeliveryNoteRecord | null>(null);
  const [resolutionNote, setResolutionNote] = useState("");
  const [includePrices, setIncludePrices] = useState(false);
  const [pdfOrientation, setPdfOrientation] = useState<'portrait' | 'landscape'>(readDefaultDocumentOrientation);
  const canWrite = runtimeMode === "server-write";
  const canCreate = canWrite && currentUserRole !== "Team";
  const projectNames = useMemo(() => new Map(projects.map((item) => [item.id, item.name])), [projects]);
  const customerNames = useMemo(() => new Map(partnerOptions.map((item) => [item.id, item.legalName])), [partnerOptions]);
  const draftUnavailable = referencesLoading || referencesError || optionsLoading || optionsError;
  const deliveryAddressPresets = useMemo(() => {
    const addresses = partnerOptions.find((partner) => partner.id === customerId)?.addresses ?? [];
    const delivery = addresses.filter((address) => address.type === "DELIVERY");
    const fallback = addresses.find((address) => address.type === "REGISTERED")
      ?? addresses.find((address) => address.type === "BILLING")
      ?? addresses.find((address) => address.isDefault)
      ?? addresses[0];
    return delivery.length ? delivery : fallback ? [fallback] : [];
  }, [customerId, partnerOptions]);
  useEffect(() => {
    if (!editingNote && !deliveryAddress && deliveryAddressPresets[0]) {
      setDeliveryAddress(formatAddress(deliveryAddressPresets[0]));
    }
  }, [deliveryAddress, deliveryAddressPresets, editingNote]);
  const visibleNotes = useMemo(() => notes.filter((note) => statusFilter === "all"
    || (statusFilter === "open" && (!["accepted", "cancelled"].includes(note.status) || hasOpenReservation(note)))
    || (statusFilter === "closed" && (["cancelled"].includes(note.status) || (note.status === "accepted" && !hasOpenReservation(note))))
    || (statusFilter === "issues" && hasOpenReservation(note))), [notes, statusFilter]);
  const openCount = notes.filter((note) => !["accepted", "cancelled"].includes(note.status) || hasOpenReservation(note)).length;
  const acceptedCount = notes.filter((note) => note.status === "accepted").length;
  const issueCount = notes.filter(hasOpenReservation).length;
  const acceptanceItemsValid = acceptanceOutcome !== "accepted_with_reservation" || (acceptanceItems.length > 0
    && acceptanceItems.every((item) => { const quantity = Number(item.acceptedQuantity.replace(",", ".")); return Number.isFinite(quantity) && quantity >= 0 && quantity <= item.deliveredQuantity && (quantity === item.deliveredQuantity || Boolean(item.acceptanceNote.trim())); })
    && acceptanceItems.some((item) => Number(item.acceptedQuantity.replace(",", ".")) < item.deliveredQuantity));
  const updateDraftItem = (id: string, field: keyof Omit<DraftItem, "id">, value: string) =>
    setDraftItems((current) => current.map((item) => item.id === id ? { ...item, [field]: value } : item));
  const resetDraft = () => {
    setEditingNote(null); setDocumentTemplate(undefined);
    setDeliveryDate(today);
    setRecipientName("");
    setDeliveryAddress("");
    setOrderReference("");
    setDraftNotes("");
    setDraftItems([emptyDraftItem("line-1")]);
  };
  const editDraft = (note: DeliveryNoteRecord) => {
    if (draftOpen && (recipientName.trim() || draftNotes.trim() || draftItems.some(item => item.title.trim() || item.description.trim())) && !window.confirm('Aktuelle Eingaben verwerfen und diesen gespeicherten Entwurf öffnen?')) return;
    setDraftOpen(true); setReferencesRequested(true);
    setEditingNote(note); setDocumentTemplate(note.documentTemplate);
    setProjectId(note.projectId);
    setCustomerId(note.customerId);
    setDeliveryDate(note.deliveryDate?.slice(0, 10) ?? note.issuedAt.slice(0, 10));
    setRecipientName(note.recipientName ?? "");
    setDeliveryAddress(note.deliveryAddress ?? "");
    setOrderReference(note.orderReference ?? "");
    setDraftNotes(note.notes ?? "");
    setDraftItems(note.items.map((item, index) => ({ id: `edit-${item.id}-${index}`, quoteItemId: item.quoteItemId, title: item.title ?? "", description: item.description, quantity: String(item.quantity), deliveredQuantity: String(item.deliveredQuantity), unit: item.unit })));
    setError(null);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { getDeliveryNotes } = await import("@/services/api/deliveryWorkflowApi");
      setNotes(await getDeliveryNotes());
    } catch {
      setError("Lieferscheine konnten nicht vom Server geladen werden.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!referencesRequested || !canCreate) return;
    let active = true;
    setReferencesLoading(true); setReferencesError(false); setProjects([]); setPartnerOptions([]);
    void (async () => {
      try {
        const [{ projectsApi }, { procurementApi }] = await Promise.all([import('@/services/api/projects.api'), import('@/services/api/procurement.api')]);
        const [centralProjects, centralCustomers] = await Promise.all([projectsApi.getAll({ archive: 'include' }), procurementApi.getBusinessPartnerOptions('CUSTOMER')]);
        if (active) { setProjects(centralProjects); setPartnerOptions(centralCustomers); }
      } catch { if (active) setReferencesError(true); }
      finally { if (active) setReferencesLoading(false); }
    })();
    return () => { active = false; };
  }, [referencesRequested, referenceRevision, canCreate]);

  useEffect(() => {
    setProjectOptions([]); setOptionsError(false);
    if (!referencesRequested || !canCreate || !projectId) { setOptionsLoading(false); return; }
    let active = true;
    setOptionsLoading(true);
    void import('@/services/api/deliveryWorkflowApi').then(api => api.getDeliveryNoteOptions(projectId)).then(result => {
      if (result.project.id !== projectId) throw new Error('Unpassende Projektantwort');
      if (active) setProjectOptions(result.items);
    }).catch(() => { if (active) setOptionsError(true); }).finally(() => { if (active) setOptionsLoading(false); });
    return () => { active = false; };
  }, [referencesRequested, referenceRevision, canCreate, projectId]);

  const saveDraft = async (event: FormEvent) => {
    event.preventDefault();
    const items = draftItems.map((item) => ({
      quoteItemId: item.quoteItemId,
      ...(item.title.trim() ? { title: item.title.trim() } : {}),
      description: item.description.trim(),
      quantity: Number(item.quantity.replace(",", ".")),
      deliveredQuantity: Number(item.deliveredQuantity.replace(",", ".")),
      unit: item.unit.trim() || "St",
    }));
    const invalidItem = items.find((item) => !item.description || item.description.length > 4000 || (item.title?.length ?? 0) > 150 || !Number.isFinite(item.quantity) || !Number.isFinite(item.deliveredQuantity) || item.quantity <= 0 || item.deliveredQuantity <= 0 || item.deliveredQuantity > item.quantity);
    if (!canCreate || draftUnavailable || (!editingNote && (!selectedProject || selectedProject.archivedAt || selectedProject.status === 'archived' || !partnerOptions.some(partner => partner.id === customerId))) || !projectId || !customerId || items.length === 0 || invalidItem) {
      setError("Jede Position benötigt eine Bezeichnung. Liefermengen müssen größer als 0 sein und dürfen die jeweilige Auftragsmenge nicht überschreiten.");
      return;
    }
    setBusy(editingNote ? `edit-${editingNote.id}` : "create");
    setError(null);
    try {
      const { createDeliveryNote, updateDeliveryNoteDraft } = await import("@/services/api/deliveryWorkflowApi");
      if (editingNote) {
        await updateDeliveryNoteDraft(editingNote.id, {
          expectedVersion: editingNote.version,
          deliveryDate, recipientName, deliveryAddress, orderReference, notes: draftNotes, documentTemplate,
          items,
          confirmation: "UPDATE_DELIVERY_NOTE_DRAFT",
        });
      } else {
        await createDeliveryNote(projectId, {
          customerId, deliveryDate, recipientName, deliveryAddress, orderReference, notes: draftNotes,
          items,
          confirmation: "CREATE_DELIVERY_NOTE",
        });
      }
      resetDraft();
      setDraftOpen(false);
      await load();
    } catch {
      setError(editingNote ? "Entwurf wurde nicht aktualisiert. Er wurde möglicherweise bereits geändert oder freigegeben; bitte neu laden." : "Lieferschein wurde nicht bestätigt. Bitte Serverbestand prüfen und nicht doppelt erfassen.");
    } finally {
      setBusy(null);
    }
  };

  const transition = async () => {
    if (!pendingTransition || !canWrite) return;
    const { note, status } = pendingTransition;
    if (status === "cancelled" && !cancellationReason.trim()) return;
    if (status === "accepted" && !acceptanceRecipient.trim()) return;
    setPendingTransition(null);
    setBusy(`status-${note.id}`);
    setError(null);
    try {
      const { updateDeliveryNoteStatus } = await import("@/services/api/deliveryWorkflowApi");
      await updateDeliveryNoteStatus(
        note.id,
        status,
        note.version,
        status === "cancelled" ? cancellationReason.trim() : undefined,
        status === "accepted" ? acceptanceRecipient.trim() : undefined,
        status === "accepted" ? acceptanceOutcome : undefined,
        status === "accepted" ? acceptanceNote.trim() || undefined : undefined,
        status === "accepted" && acceptanceOutcome === "accepted_with_reservation" ? acceptanceItems.map((item) => ({ id: item.id, acceptedQuantity: Number(item.acceptedQuantity.replace(",", ".")), acceptanceNote: item.acceptanceNote.trim() || undefined })) : undefined,
        status === "accepted" ? acceptanceSignature ?? undefined : undefined,
      );
      setCancellationReason("");
      setAcceptanceRecipient("");
      setAcceptanceOutcome("accepted_without_reservation");
      setAcceptanceNote("");
      setAcceptanceSignature(null);
      setAcceptanceItems([]);
      await load();
    } catch {
      setError("Status nicht bestätigt. Der Beleg wurde möglicherweise zwischenzeitlich geändert; bitte neu laden.");
    } finally {
      setBusy(null);
    }
  };

  const downloadPdf = async (note: DeliveryNoteRecord) => {
    setBusy(`pdf-${note.id}`);
    setError(null);
    try {
      const { downloadDeliveryNotePdf } = await import("@/services/api/deliveryWorkflowApi");
      const blob = await downloadDeliveryNotePdf(note.id, includePrices, pdfOrientation, paper);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Lieferschein-${note.number}-R${note.version}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("PDF konnte nicht vom Server geladen werden.");
    } finally {
      setBusy(null);
    }
  };

  const printPdf = async (note: DeliveryNoteRecord) => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) { setError("Druckfenster wurde blockiert. Bitte Pop-ups erlauben oder die PDF herunterladen."); return; }
    setBusy(`print-${note.id}`);
    setError(null);
    try {
      const { downloadDeliveryNotePdf } = await import("@/services/api/deliveryWorkflowApi");
      const url = URL.createObjectURL(await downloadDeliveryNotePdf(note.id, includePrices, pdfOrientation, paper));
      printWindow.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      printWindow.close();
      setError("Druckansicht konnte nicht geladen werden.");
    } finally {
      setBusy(null);
    }
  };

  const resolveReservation = async () => {
    if (!reservationNote || !resolutionNote.trim() || !canCreate) return;
    setBusy(`reservation-${reservationNote.id}`);
    setError(null);
    try {
      const { resolveDeliveryNoteReservation } = await import("@/services/api/deliveryWorkflowApi");
      await resolveDeliveryNoteReservation(reservationNote.id, reservationNote.version, resolutionNote);
      setReservationNote(null);
      setResolutionNote("");
      await load();
    } catch {
      setError("Vorbehalt wurde nicht erledigt. Der Beleg wurde möglicherweise zwischenzeitlich geändert; bitte neu laden.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div><CardTitle className="flex items-center gap-2"><FileText className="h-5 w-5" /> Kunden-Lieferscheine</CardTitle><p className="mt-1 text-sm text-muted-foreground">Gemeinsamer Bestand für Web und Desktop mit revisionssicheren Statusschritten.</p></div>
        <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" onClick={() => { void load(); if (referencesRequested) setReferenceRevision(value => value + 1); }} disabled={loading || Boolean(busy)}><RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />Neu laden</Button>
        {canCreate && <Button type="button" aria-expanded={draftOpen} aria-controls="central-delivery-draft" disabled={Boolean(busy)} onClick={() => { setReferencesRequested(true); setDraftOpen(value => !value); }}>{draftOpen ? 'Anlage ausblenden' : editingNote ? 'Bearbeitung fortsetzen' : 'Lieferschein anlegen'}</Button>}</div>
      </CardHeader>
      <CardContent className="space-y-5">
        {error ? <p role="alert" className="rounded-md border border-rose-300 bg-rose-50 p-3 text-sm text-rose-900">{error}</p> : null}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <button type="button" className={`rounded-lg border p-3 text-left ${statusFilter === "all" ? "border-primary bg-primary/5" : ""}`} onClick={() => setStatusFilter("all")}><span className="text-sm text-muted-foreground">Alle Belege</span><strong className="block text-2xl">{notes.length}</strong></button>
          <button type="button" className={`rounded-lg border p-3 text-left ${statusFilter === "open" ? "border-primary bg-primary/5" : ""}`} onClick={() => setStatusFilter("open")}><span className="text-sm text-muted-foreground">Offene Lieferungen</span><strong className="block text-2xl">{openCount}</strong></button>
          <button type="button" className={`rounded-lg border p-3 text-left ${statusFilter === "closed" ? "border-primary bg-primary/5" : ""}`} onClick={() => setStatusFilter("closed")}><span className="text-sm text-muted-foreground">Angenommen</span><strong className="block text-2xl">{acceptedCount}</strong></button>
          <button type="button" className={`rounded-lg border p-3 text-left ${statusFilter === "issues" ? "border-amber-500 bg-amber-50" : ""}`} onClick={() => setStatusFilter("issues")}><span className="text-sm text-muted-foreground">Offene Vorbehalte</span><strong className="block text-2xl text-amber-700">{issueCount}</strong></button>
        </div>
        <details className="rounded-md border p-3"><summary className="cursor-pointer text-sm font-medium">Druckoptionen · {pdfOrientation === 'portrait' ? 'Hochformat' : 'Querformat'} · {includePrices ? 'mit Preisen' : 'ohne Preise'}</summary><div className="mt-3 space-y-3">
        <PdfLetterheadToggle paper={paper} onChange={setPaper} label="Mit Briefpapier für Lieferschein" />
        <div className="grid gap-3 sm:grid-cols-2"><label className="rounded-md border p-3 text-sm font-medium">Seitenformat<select aria-label="Seitenformat für Lieferschein" className="mt-2 h-9 w-full rounded-md border bg-background px-3" value={pdfOrientation} onChange={(event) => setPdfOrientation(event.target.value as 'portrait' | 'landscape')}><option value="portrait">Hochformat</option><option value="landscape">Querformat</option></select></label>{currentUserRole !== "Team" ? <label className="flex items-center gap-2 rounded-md border p-3 text-sm font-medium"><input type="checkbox" checked={includePrices} onChange={(event) => setIncludePrices(event.target.checked)} /> Preise im PDF und Druck anzeigen <span className="text-xs font-normal text-muted-foreground">(Standard: ohne Preise)</span></label> : null}</div>
        </div></details>
        {canCreate ? (
          <section id="central-delivery-draft" aria-label="Lieferscheinanlage" className="dialog-container min-w-0 max-w-full [overflow-wrap:anywhere] [&_button]:h-auto [&_button]:min-h-11 [&_button]:whitespace-normal" hidden={!draftOpen}>
          <form onSubmit={saveDraft} className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border p-4 dialog-md:grid-cols-2 dialog-lg:grid-cols-4">
            <div className="flex flex-wrap items-center justify-between gap-2 dialog-md:col-span-2 dialog-lg:col-span-4"><p className="text-sm font-medium">{editingNote ? `Entwurf ${editingNote.number} · Revision ${editingNote.version} bearbeiten` : 'Neuen Lieferschein vorbereiten'}</p><Button type="button" size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => { if (!window.confirm('Diese nicht gespeicherten Eingaben wirklich verwerfen?')) return; resetDraft(); setProjectId(''); setCustomerId(''); setDraftOpen(false); }}>Eingaben verwerfen</Button></div>
            {referencesLoading && <p role="status" className="text-sm dialog-md:col-span-2 dialog-lg:col-span-4">Zentrale Projekte und Kunden werden geladen…</p>}
            {(referencesError || optionsError) && <div role="alert" className="space-y-2 text-sm dialog-md:col-span-2 dialog-lg:col-span-4"><p>{referencesError ? 'Zentrale Projekte oder Kunden konnten nicht geladen werden. Es werden keine lokalen Ersatzdaten verwendet.' : 'Projektpositionen konnten nicht geladen werden. Bitte die Auswahl erneut laden.'}</p><Button type="button" variant="outline" onClick={() => setReferenceRevision(value => value + 1)}>Auswahl erneut laden</Button></div>}
            {referencesRequested && !referencesLoading && !referencesError && !projects.length && <p className="text-sm dialog-md:col-span-2 dialog-lg:col-span-4">Noch keine zentralen Projekte vorhanden. Bitte zuerst ein Projekt im Bereich Projekte anlegen.</p>}
            <label className="text-sm">Projekt<select aria-label="Projekt" disabled={Boolean(editingNote) || referencesLoading || referencesError} className="mt-1 h-10 w-full rounded-md border bg-background px-3 disabled:opacity-60" value={projectId} onChange={(event) => {
              const id = event.target.value;
              if (id !== projectId && draftItems.some(item => item.title.trim() || item.description.trim() || item.quoteItemId) && !window.confirm('Projekt wechseln und die bisherigen Lieferpositionen verwerfen?')) { event.currentTarget.value = projectId; return; }
              const nextCustomerId = projects.find(project => project.id === id)?.customerId ?? '';
              const addresses = partnerOptions.find(partner => partner.id === nextCustomerId)?.addresses ?? [];
              const preferred = addresses.find(address => address.type === 'DELIVERY') ?? addresses.find(address => address.type === 'REGISTERED') ?? addresses.find(address => address.type === 'BILLING');
              setProjectId(id); setCustomerId(nextCustomerId); setDraftItems([emptyDraftItem('line-1')]); setDocumentTemplate(undefined); setDeliveryAddress(preferred ? formatAddress(preferred) : '');
            }}><option value="">Projekt wählen</option>{editingNote && !selectedProject && <option value={editingNote.projectId}>{editingNote.project?.name || editingNote.projectId}</option>}{projects.map(project => <option key={project.id} value={project.id} disabled={Boolean(project.archivedAt) || project.status === 'archived'}>{project.name}</option>)}</select></label>
            <label className="text-sm">Kunde<select aria-label="Kunde" disabled={Boolean(editingNote) || referencesLoading || referencesError} className="mt-1 h-10 w-full rounded-md border bg-background px-3 disabled:opacity-60" value={customerId} onChange={(event) => { const id = event.target.value; const addresses = partnerOptions.find((partner) => partner.id === id)?.addresses ?? []; const preferred = addresses.find((address) => address.type === "DELIVERY") ?? addresses.find((address) => address.type === "REGISTERED") ?? addresses.find((address) => address.type === "BILLING"); setCustomerId(id); setDocumentTemplate(undefined); setDeliveryAddress(preferred ? formatAddress(preferred) : ""); }}><option value="">Kunde wählen</option>{editingNote && !partnerOptions.some(partner => partner.id === editingNote.customerId) && <option value={editingNote.customerId}>{editingNote.customerId}</option>}{partnerOptions.map(customer => <option key={customer.id} value={customer.id}>{customer.legalName}</option>)}</select></label>
            <label className="text-sm">Lieferdatum<Input className="mt-1" type="date" value={deliveryDate} onChange={(event) => setDeliveryDate(event.target.value)} /></label>
            <label className="text-sm">Empfänger<Input className="mt-1" value={recipientName} onChange={(event) => setRecipientName(event.target.value)} /></label>
            {deliveryAddressPresets.length ? <label className="text-sm dialog-md:col-span-2">Gespeicherte Lieferadresse<select aria-label="Gespeicherte Lieferadresse" className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={deliveryAddressPresets.some((address) => formatAddress(address) === deliveryAddress) ? deliveryAddress : "custom"} onChange={(event) => { if (event.target.value !== "custom") setDeliveryAddress(event.target.value); }}><option value="custom">Abweichende Adresse manuell eingeben</option>{deliveryAddressPresets.map((address, index) => <option key={`${address.type}-${index}`} value={formatAddress(address)}>{address.type === "DELIVERY" ? "Lieferadresse" : "Firmenanschrift (Rückfall)"} · {formatAddress(address)}</option>)}</select></label> : null}
            <label className="text-sm dialog-md:col-span-2">Lieferadresse auf dem Lieferschein<Input className="mt-1" value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} placeholder="Kann von der Rechnungsadresse abweichen" /></label>
            <label className="text-sm">Auftragsbezug<Input className="mt-1" value={orderReference} onChange={(event) => setOrderReference(event.target.value)} /></label>
            <div className="dialog-md:col-span-2 dialog-lg:col-span-3"><DocumentTemplateOverrideEditor kind="deliveryNote" customerId={customerId} value={documentTemplate} onChange={setDocumentTemplate} disabled={Boolean(busy)} /></div>
            <label className="text-sm dialog-md:col-span-2 dialog-lg:col-span-3">Interne Notiz<Input className="mt-1" value={draftNotes} maxLength={1000} onChange={(event) => setDraftNotes(event.target.value)} /></label>
            <div className="space-y-3 dialog-md:col-span-2 dialog-lg:col-span-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium">Lieferpositionen</p><Button type="button" size="sm" variant="outline" onClick={() => setDraftItems((current) => current.length < 200 ? [...current, emptyDraftItem()] : current)} disabled={draftItems.length >= 200}><Plus className="mr-2 h-4 w-4" />Position hinzufügen</Button></div>
              {draftItems.map((item, index) => <div key={item.id} className="grid min-w-0 grid-cols-1 gap-2 rounded-md border bg-muted/20 p-3 dialog-md:grid-cols-[1.4fr_minmax(0,2fr)_1fr_1fr_0.7fr_auto] dialog-md:items-end">
                <label className="text-sm dialog-md:col-span-2">Projektposition<select aria-label={`Projektposition ${index + 1}`} className="mt-1 h-10 w-full rounded-md border bg-background px-2" value={item.quoteItemId ?? ""} onChange={(event) => { const source = projectOptions.find((option) => option.id === event.target.value); setDraftItems((current) => current.map((entry) => entry.id === item.id ? source ? { ...entry, quoteItemId: source.id, title: source.title ?? "", description: source.description, quantity: String(source.quantity), deliveredQuantity: String(source.remainingQuantity), unit: source.unit } : { ...entry, quoteItemId: undefined } : entry)); }}><option value="">Freie Position</option>{projectOptions.map((option) => <option key={option.id} value={option.id} disabled={Number(option.remainingQuantity) <= 0}>{option.position}. {option.title || option.description.slice(0, 100)} · offen {String(option.remainingQuantity)} {option.unit}</option>)}</select></label>
                <label className="text-sm">Auftragsmenge<Input aria-label={`Auftragsmenge Position ${index + 1}`} className="mt-1" inputMode="decimal" value={item.quantity} onChange={(event) => updateDraftItem(item.id, "quantity", event.target.value)} required /></label>
                <label className="text-sm">Liefermenge<Input aria-label={`Liefermenge Position ${index + 1}`} className="mt-1" inputMode="decimal" value={item.deliveredQuantity} onChange={(event) => updateDraftItem(item.id, "deliveredQuantity", event.target.value)} required /></label>
                <label className="text-sm">Einheit<Input aria-label={`Einheit Position ${index + 1}`} className="mt-1" value={item.unit} onChange={(event) => updateDraftItem(item.id, "unit", event.target.value)} /></label>
                <Button type="button" size="icon" variant="outline" aria-label={`Position ${index + 1} entfernen`} disabled={draftItems.length === 1} onClick={() => setDraftItems((current) => current.filter((entry) => entry.id !== item.id))}><Trash2 className="h-4 w-4" /></Button>
                <label className="text-sm dialog-md:col-span-6">Positionsüberschrift (optional)<Input aria-label={`Positionsüberschrift ${index + 1}`} className="mt-1 font-semibold" maxLength={150} value={item.title} readOnly={Boolean(item.quoteItemId)} onChange={(event) => updateDraftItem(item.id, "title", event.target.value)} placeholder="z. B. Stahlgeländer" /></label>
                <label className="text-sm dialog-md:col-span-6">Position {index + 1}<Textarea aria-label={`Position ${index + 1}`} className="mt-1" maxLength={4000} rows={3} value={item.description} readOnly={Boolean(item.quoteItemId)} onChange={(event) => updateDraftItem(item.id, "description", event.target.value)} required />{item.quoteItemId ? <span className="text-xs text-muted-foreground">Text wird verbindlich aus dem Angebot übernommen.</span> : <span className="text-xs text-muted-foreground">{item.description.length}/4.000 Zeichen</span>}</label>
              </div>)}
            </div>
            <div className="flex items-end dialog-lg:col-span-4 dialog-lg:justify-end"><Button type="submit" disabled={Boolean(busy) || draftUnavailable || !projectId || !customerId || (!editingNote && (!selectedProject || Boolean(selectedProject.archivedAt) || selectedProject.status === 'archived' || !partnerOptions.some(partner => partner.id === customerId)))}>{busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}{editingNote ? `Entwurf R${editingNote.version} aktualisieren` : `${draftItems.length} Position${draftItems.length === 1 ? "" : "en"} verbindlich erstellen`}</Button></div>
          </form>
          </section>
        ) : <p className="text-sm text-muted-foreground">{canWrite ? "Teamprofile dürfen Lieferung und Annahme bestätigen; neue Belege erstellt die Projektleitung." : "Lesebetrieb: Änderungen sind gesperrt."}</p>}

        <div className="space-y-2">
          {loading ? <p className="text-sm text-muted-foreground">Serverbestand wird geladen…</p> : null}
          {!loading && notes.length === 0 ? <p className="text-sm text-muted-foreground">Noch keine zentralen Lieferscheine vorhanden.</p> : null}
          {visibleNotes.map((note) => {
            const action = next[note.status];
            const actionAllowed = action && canWrite && !(action.status === "sent" && currentUserRole === "Team");
            const missingForRelease = note.status === "draft" ? releaseIssues(note) : [];
            return <div key={note.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <div className="flex flex-wrap items-center gap-2"><span className="font-medium">{note.number}</span><Badge variant="outline">{labels[note.status]}</Badge><span className="text-xs text-muted-foreground">R{note.version}</span></div>
                <p className="mt-1 text-sm text-muted-foreground">{projectNames.get(note.projectId) ?? note.project?.name ?? note.projectId} · {customerNames.get(note.customerId) ?? note.customerId} · {note.deliveryDate?.slice(0, 10) ?? note.issuedAt.slice(0, 10)}</p>
                <div className="space-y-2">{note.items.map((item) => { const ordered = Number(item.quantity); const delivered = Number(item.deliveredQuantity); return <div key={item.id} className="text-sm">{item.title ? <p className="font-semibold">{item.title}</p> : null}<p className="whitespace-pre-wrap break-words">{item.description}</p><p className="text-muted-foreground">{ordered} {item.unit} bestellt · {delivered} {item.unit} geliefert · {Math.max(0, ordered - delivered)} {item.unit} Rest{item.acceptedQuantity !== undefined ? ` · ${item.acceptedQuantity} ${item.unit} angekommen` : ""}</p></div>; })}</div>
                {missingForRelease.length ? <p className="text-sm text-amber-700">Vor Freigabe ergänzen: {missingForRelease.join(", ")}</p> : null}
                {note.acceptanceRecipient ? <p className={note.acceptanceOutcome === "accepted_with_reservation" ? "text-sm text-amber-700" : "text-sm text-emerald-700"}>Angenommen von {note.acceptanceRecipient} · {note.acceptanceOutcome === "accepted_with_reservation" ? "mit Vorbehalt" : "ohne Vorbehalt"}{note.hasAcceptanceSignature ? " · digital unterschrieben" : ""}{note.acceptanceNote ? ` · ${note.acceptanceNote}` : ""}</p> : null}
                {note.reservationResolvedAt ? <p className="text-sm text-emerald-700">Vorbehalt erledigt · {note.reservationResolutionNote}</p> : null}
              </div>
              <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => void downloadPdf(note)}><Download className="mr-2 h-4 w-4" />PDF</Button><Button type="button" variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => void printPdf(note)}><Printer className="mr-2 h-4 w-4" />Drucken</Button><Button type="button" variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => setHistoryNote(note)}><History className="mr-2 h-4 w-4" />Verlauf</Button>{canCreate && hasOpenReservation(note) ? <Button type="button" variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => { setResolutionNote(""); setReservationNote(note); }}>Vorbehalt erledigen</Button> : null}{canWrite && currentUserRole !== "Team" && note.status === "draft" ? <Button type="button" variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => editDraft(note)}><Pencil className="mr-2 h-4 w-4" />Entwurf bearbeiten</Button> : null}{canWrite && currentUserRole !== "Team" && ["draft", "sent"].includes(note.status) ? <Button type="button" variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => { setCancellationReason(""); setPendingTransition({ note, status: "cancelled", label: "Lieferschein stornieren" }); }}>Stornieren</Button> : null}{actionAllowed ? <Button type="button" size="sm" disabled={Boolean(busy) || (action.status === "sent" && missingForRelease.length > 0)} title={action.status === "sent" && missingForRelease.length ? "Fehlende Pflichtangaben zuerst im Entwurf ergänzen" : undefined} onClick={() => { if (action.status === "accepted") { setAcceptanceRecipient(""); setAcceptanceOutcome("accepted_without_reservation"); setAcceptanceNote(""); setAcceptanceSignature(null); setAcceptanceItems(note.items.map((item) => ({ id: item.id, description: item.description, deliveredQuantity: Number(item.deliveredQuantity), acceptedQuantity: String(item.deliveredQuantity), acceptanceNote: "", unit: item.unit }))); } setPendingTransition({ note, ...action }); }}>{action.label}</Button> : null}</div>
            </div>;
          })}
        </div>
      </CardContent>
      {historyNote ? <ServerDeliveryNoteHistoryDialog deliveryNoteId={historyNote.id} label={historyNote.number} onClose={() => setHistoryNote(null)} /> : null}
      <Dialog open={Boolean(reservationNote)} onOpenChange={(open) => { if (!open) setReservationNote(null); }}><DialogContent><DialogHeader><DialogTitle>Vorbehalt erledigen</DialogTitle><DialogDescription>Dokumentieren Sie, wie der Mangel, Schaden oder die Fehlmenge beseitigt wurde. Die Erledigung erzeugt eine neue Belegrevision.</DialogDescription></DialogHeader><label className="text-sm font-medium">Erledigungsnachweis<Input className="mt-1" value={resolutionNote} maxLength={1000} onChange={(event) => setResolutionNote(event.target.value)} placeholder="z. B. Ersatzteil am 08.09. nachgeliefert und geprüft" /></label><DialogFooter><Button type="button" variant="outline" onClick={() => setReservationNote(null)}>Abbrechen</Button><Button type="button" disabled={!resolutionNote.trim() || Boolean(busy)} onClick={() => void resolveReservation()}>Erledigung dokumentieren</Button></DialogFooter></DialogContent></Dialog>
      <Dialog open={Boolean(pendingTransition)} onOpenChange={(open) => { if (!open) { setPendingTransition(null); setAcceptanceSignature(null); } }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{pendingTransition?.label}</DialogTitle><DialogDescription>Diese Änderung wird mit Benutzer, Zeitpunkt, Unterschrift und Belegrevision protokolliert und kann nicht einfach zurückgesetzt werden.</DialogDescription></DialogHeader>{pendingTransition?.status === "cancelled" ? <label className="text-sm font-medium">Pflichtgrund<Input className="mt-1" value={cancellationReason} maxLength={500} onChange={(event) => setCancellationReason(event.target.value)} placeholder="Warum wird der Lieferschein storniert?" /></label> : null}{pendingTransition?.status === "accepted" ? <div className="space-y-3"><label className="block text-sm font-medium">Tatsächlicher Empfänger<Input className="mt-1" value={acceptanceRecipient} maxLength={200} onChange={(event) => setAcceptanceRecipient(event.target.value)} placeholder="Vor- und Nachname" /></label><label className="block text-sm font-medium">Annahmeart<select className="mt-1 h-10 w-full rounded-md border bg-background px-3" value={acceptanceOutcome} onChange={(event) => setAcceptanceOutcome(event.target.value as DeliveryAcceptanceOutcome)}><option value="accepted_without_reservation">Ohne Vorbehalt</option><option value="accepted_with_reservation">Mit Vorbehalt / Abweichung</option></select></label><label className="block text-sm font-medium">Annahmevermerk {acceptanceOutcome === "accepted_with_reservation" ? "(Pflichtfeld)" : "(optional)"}<Input className="mt-1" value={acceptanceNote} maxLength={1000} onChange={(event) => setAcceptanceNote(event.target.value)} placeholder={acceptanceOutcome === "accepted_with_reservation" ? "Mangel, Fehlmenge oder Schaden zusammenfassen" : "z. B. vollständig und ohne sichtbare Schäden"} /></label>{acceptanceOutcome === "accepted_with_reservation" ? <div className="space-y-2"><p className="text-sm font-medium">Positionsgenaue Annahme</p>{acceptanceItems.map((item, index) => <div key={item.id} className="grid gap-2 rounded-md border p-3 sm:grid-cols-2"><p className="text-sm font-medium sm:col-span-2">{index + 1}. {item.description} · geliefert {item.deliveredQuantity} {item.unit}</p><label className="text-sm">Angenommene Menge<Input aria-label={`Angenommene Menge Position ${index + 1}`} className="mt-1" inputMode="decimal" value={item.acceptedQuantity} onChange={(event) => setAcceptanceItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, acceptedQuantity: event.target.value } : entry))} /></label><label className="text-sm">Abweichung<Input aria-label={`Abweichung Position ${index + 1}`} className="mt-1" value={item.acceptanceNote} maxLength={500} onChange={(event) => setAcceptanceItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, acceptanceNote: event.target.value } : entry))} placeholder="Bei Minderannahme Pflicht" /></label></div>)}</div> : null}<div><p className="mb-1 text-sm font-medium">Unterschrift des Empfängers</p><SignaturePad onSave={setAcceptanceSignature} /><p className="text-xs text-muted-foreground">Auf Smartphone oder Tablet direkt mit Finger bzw. Stift unterschreiben.</p></div></div> : null}<DialogFooter><Button type="button" variant="outline" onClick={() => { setPendingTransition(null); setAcceptanceSignature(null); }}>Abbrechen</Button><Button type="button" disabled={(pendingTransition?.status === "cancelled" && !cancellationReason.trim()) || (pendingTransition?.status === "accepted" && (!acceptanceRecipient.trim() || !acceptanceSignature || (acceptanceOutcome === "accepted_with_reservation" && (!acceptanceNote.trim() || !acceptanceItemsValid))))} onClick={() => void transition()}>Verbindlich bestätigen</Button></DialogFooter></DialogContent></Dialog>
    </Card>
  );
}
