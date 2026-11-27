import { FormEvent, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Database,
  Download,
  Eye,
  FileSearch,
  History,
  PackageCheck,
  Plus,
  RefreshCw,
  ShoppingCart,
  Truck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  buildPurchasePriceBenchmarks,
  buildSupplierInvoiceMatch,
  getOpenPurchaseCommitment,
  getPurchaseOrderNet,
  getSupplierInvoiceNet,
  hasOperationsPermission,
  type CostCenter,
  type CreateDeliveryNoteInput,
  type CreateGoodsReceiptInput,
  type CreatePurchaseOrderInput,
  type CreateSupplierInvoiceInput,
  type DeliveryNoteStatus,
  type OutgoingDeliveryNote,
  type PurchaseOrder,
  type PurchaseOrderStatus,
  type GoodsReceipt,
  type SupplierInvoice,
  type SupplierInvoiceStatus,
  type WorkspaceRoleProfile,
} from "@/domain/operations";
import type { WorkspaceItem } from "@/domain/workspace";
import ProcurementMigrationPilot from "@/components/operations/ProcurementMigrationPilot";
import ServerGoodsReceiptDialog from "@/components/operations/ServerGoodsReceiptDialog";
import ServerSupplierInvoiceDialog from "@/components/operations/ServerSupplierInvoiceDialog";
import ServerPurchaseOrderDialog from "@/components/operations/ServerPurchaseOrderDialog";
import ServerMasterDataDialog from "@/components/operations/ServerMasterDataDialog";
import ServerInvoiceReviewDialog from "@/components/operations/ServerInvoiceReviewDialog";
import ServerInvoiceRejectDialog from "@/components/operations/ServerInvoiceRejectDialog";
import ServerInvoiceHistoryDialog from "@/components/operations/ServerInvoiceHistoryDialog";
import ServerOrderRejectDialog from "@/components/operations/ServerOrderRejectDialog";
import ServerOrderCancelDialog from "@/components/operations/ServerOrderCancelDialog";
import ServerOrderHistoryDialog from "@/components/operations/ServerOrderHistoryDialog";
import ServerOrderExpectedDateDialog from "@/components/operations/ServerOrderExpectedDateDialog";
import ServerOrderCommercialAmendmentDialog from "@/components/operations/ServerOrderCommercialAmendmentDialog";
import ServerFollowUpOrderDialog from "@/components/operations/ServerFollowUpOrderDialog";
import ServerOrderDispatchDialog from "@/components/operations/ServerOrderDispatchDialog";
import ServerOrderEmailDialog from "@/components/operations/ServerOrderEmailDialog";
import ServerOrderConfirmationDialog from "@/components/operations/ServerOrderConfirmationDialog";
import ServerDeliveryNotesPanel from "@/components/operations/ServerDeliveryNotesPanel";
import { SignaturePad } from "@/components/ui/signature-pad";
import DocumentInboxExtractionDialog from "@/components/operations/DocumentInboxExtractionDialog";
import DeliveryNoteReviewDialog from "@/components/operations/DeliveryNoteReviewDialog";
import OrderDocumentReviewDialog from "@/components/operations/OrderDocumentReviewDialog";
import SupplierDeliveryOverview from "@/components/operations/SupplierDeliveryOverview";
import DocumentInboxReprocessDialog from "@/components/operations/DocumentInboxReprocessDialog";
import DocumentInboxPanel, { type DocumentInboxFilters } from "@/components/operations/DocumentInboxPanel";
import { useDocumentInboxSearch } from "@/components/operations/useDocumentInboxSearch";
import OriginalDocumentPreviewDialog from "@/components/invoice/OriginalDocumentPreviewDialog";
import type { PrintSettings } from "@/components/settings/printSettingsTypes";
import type { ProcurementRuntimeMode } from "@/domain/procurementRuntime";
import type { DocumentInboxEmailRecord, DocumentInboxRecord, ProcurementOverviewRecord, ProcurementOrderRecord, ProcurementOrderOptions, ProcurementMasterData, SupplierInvoiceRecord } from "@/services/api/procurement.api";

type BetaRole = "Admin" | "Projektleitung" | "Team";
const DocumentInboxLinksDialog = lazy(() => import("@/components/operations/DocumentInboxLinksDialog"));

type Props = {
  projects: WorkspaceItem[];
  customers: WorkspaceItem[];
  costCenters: CostCenter[];
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceipt[];
  supplierInvoices: SupplierInvoice[];
  deliveryNotes: OutgoingDeliveryNote[];
  roleProfiles: WorkspaceRoleProfile[];
  currentUserName: string;
  currentUserRole: BetaRole;
  printSettings: PrintSettings;
  onCreatePurchaseOrder: (input: CreatePurchaseOrderInput) => boolean;
  onTransitionPurchaseOrder: (
    id: string,
    status: PurchaseOrderStatus,
  ) => boolean;
  onRecordGoodsReceipt: (input: CreateGoodsReceiptInput) => boolean;
  onCreateSupplierInvoice: (input: CreateSupplierInvoiceInput) => boolean;
  onTransitionSupplierInvoice: (
    id: string,
    status: SupplierInvoiceStatus,
  ) => boolean;
  onCreateDeliveryNote: (input: CreateDeliveryNoteInput) => boolean;
  onTransitionDeliveryNote: (
    id: string,
    status: DeliveryNoteStatus,
    acceptance?: { recipientName: string; signatureDataUrl: string },
  ) => boolean;
  onDownloadDeliveryNote: (id: string, includePrices?: boolean) => Promise<void>;
};

const purchaseStatusLabels: Record<PurchaseOrderStatus, string> = {
  draft: "Entwurf",
  pending_approval: "Zur Freigabe",
  approved: "Freigegeben",
  ordered: "Bestellt",
  partially_received: "Teilweise geliefert",
  received: "Vollständig geliefert",
  cancelled: "Storniert",
};

const deliveryStatusLabels: Record<DeliveryNoteStatus, string> = {
  draft: "Entwurf",
  released: "Freigegeben",
  delivered: "Geliefert",
  accepted: "Angenommen",
  cancelled: "Storniert",
};

const supplierInvoiceStatusLabels: Record<SupplierInvoiceStatus, string> = {
  pending_review: "Zur Prüfung",
  approved: "Freigegeben",
  rejected: "Abgelehnt",
  paid: "Bezahlt",
};
const supplierConfirmationStatusLabels = { CONFIRMED: "Bestätigt", DEVIATION: "Abweichung", REJECTED: "Abgelehnt" } as const;
const orderDispatchStatusLabels = { RECORDED: "Manuell protokolliert", QUEUED: "E-Mail wartet", SENDING: "E-Mail wird gesendet", SENT: "E-Mail gesendet", FAILED: "E-Mail-Versand fehlgeschlagen" } as const;
const serverOrderStatusLabels: Record<ProcurementOrderRecord['status'], string> = {
  DRAFT: 'Entwurf', PENDING_APPROVAL: 'Zur Freigabe', APPROVED: 'Freigegeben', REJECTED: 'Abgelehnt', ORDERED: 'Bestellt', PARTIALLY_RECEIVED: 'Teilweise geliefert', RECEIVED: 'Vollständig geliefert', CANCELLED: 'Storniert',
};
const serverInvoiceStatusLabels: Record<SupplierInvoiceRecord['status'], string> = { PENDING_REVIEW: 'In Prüfung', APPROVED: 'Freigegeben', REJECTED: 'Abgelehnt', PAID: 'Als bezahlt markiert' };
const serverMatchStatusLabels: Record<SupplierInvoiceRecord['matchStatus'], string> = { MATCHED: 'Passend', REVIEW_REQUIRED: 'Preisprüfung erforderlich', BLOCKED: 'Gesperrt' };
const serverLabel = (labels: Record<string, string>, value: string, fallback: string) => Object.prototype.hasOwnProperty.call(labels, value) ? labels[value] : fallback;

// Readout only: never replace API values or infer a missing document currency.
function serverAmountValue(value: string | number | null | undefined) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^-?\d+(?:\.\d+)?$/.test(value))) return null;
  const amount = Number(value);
  return Number.isFinite(amount) && Math.abs(amount * 100) <= Number.MAX_SAFE_INTEGER ? amount : null;
}
const serverCurrency = (currency: string | null | undefined) => typeof currency === 'string' && /^[A-Z]{3}$/.test(currency);
function serverAmount(value: string | number | null | undefined, currency: string | null | undefined) {
  const amount = serverAmountValue(value);
  if (amount === null) return 'Betrag nicht verfügbar';
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  if (serverCurrency(currency)) return new Intl.NumberFormat('de-DE', { ...digits, style: 'currency', currency: currency!, currencyDisplay: 'code' }).format(amount);
  return `${new Intl.NumberFormat('de-DE', digits).format(amount)} · ${currency ? `Währung prüfen (${currency})` : 'Währung fehlt'}`;
}
function openCommitmentReadout(orders: ProcurementOrderRecord[]) {
  if (!orders.length) return { label: 'Keine offenen Bestellungen', note: null };
  const values = orders.map(order => serverAmountValue(order.totalAmount));
  const unavailable = { label: 'Nicht vollständig verfügbar', note: 'Beträge und Währungen der offenen Bestellungen prüfen.' };
  if (values.some(value => value === null) || orders.some(order => !serverCurrency(order.currency))) return unavailable;
  if (new Set(orders.map(order => order.currency)).size > 1) return { label: 'Mehrere Währungen', note: 'Kein gemeinsamer Betrag ohne Umrechnung. Einzelbelege prüfen.' };
  const total = values.reduce<number>((sum, value) => sum + value!, 0);
  if (serverAmountValue(total) === null) return unavailable;
  return { label: serverAmount(total, orders[0].currency), note: null };
}

function formatAmount(value: number) {
  return new Intl.NumberFormat("de-DE", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

function procurementMutationErrorMessage(key: string, error: unknown) {
  const details = typeof error === "object" && error && "details" in error
    ? (error as { details?: unknown }).details
    : null;
  const code = typeof details === "object" && details && "error" in details
    ? String((details as { error?: unknown }).error ?? "")
    : "";
  if (!key.startsWith("invoice-")) return null;
  if (code === "invoice_blocked") return "Freigabe abgelehnt: Die aktuelle Rechnungsmenge ist nicht vollständig durch freie Wareneingänge gedeckt. Bitte Abgleich ansehen.";
  if (code === "invoice_match_unreliable") return "Freigabe abgelehnt: Währung oder Positionszuordnung erlaubt keinen sicheren automatischen Abgleich. Bitte Abgleich ansehen.";
  if (code === "price_deviation_requires_admin") return "Freigabe abgelehnt: Die aktuelle Preisabweichung muss ein Admin entscheiden. Bitte Abgleich ansehen.";
  if (code === "version_conflict") return "Freigabe abgelehnt: Der Beleg wurde zwischenzeitlich geändert. Bitte Serverbestand neu laden.";
  return null;
}

function nextPurchaseAction(status: PurchaseOrderStatus) {
  if (status === "draft") return { status: "pending_approval" as const, label: "Freigabe anfordern" };
  if (status === "pending_approval") return { status: "approved" as const, label: "Freigeben" };
  if (status === "approved") return { status: "ordered" as const, label: "Als bestellt markieren" };
  return null;
}

function nextDeliveryAction(status: DeliveryNoteStatus) {
  if (status === "draft") return { status: "released" as const, label: "Freigeben" };
  if (status === "released") return { status: "delivered" as const, label: "Als geliefert markieren" };
  if (status === "delivered") return { status: "accepted" as const, label: "Annahme bestätigen" };
  return null;
}

export function ServerProcurementView({
  overview,
  runtimeMode,
  currentUserRole,
  printSettings,
  onOverviewChange,
  view = "operations",
  onInteractionChange,
  documentFilters,
  onDocumentFiltersChange,
}: {
  overview: ProcurementOverviewRecord;
  runtimeMode: ProcurementRuntimeMode;
  currentUserRole: BetaRole;
  printSettings: PrintSettings;
  onOverviewChange: (overview: ProcurementOverviewRecord) => void;
  view?: "operations" | "documents";
  onInteractionChange?: (busy: boolean) => void;
  documentFilters?: DocumentInboxFilters;
  onDocumentFiltersChange?: (filters: DocumentInboxFilters) => void;
}) {
  const [mutation, setMutation] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<ProcurementOrderRecord | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<ProcurementOrderRecord | null>(null);
  const [orderOptions, setOrderOptions] = useState<ProcurementOrderOptions | null>(null);
  const [masterData, setMasterData] = useState<ProcurementMasterData | null>(null);
  const [reviewInvoiceId, setReviewInvoiceId] = useState<string | null>(null);
  const [onlyOpenPriceClarifications, setOnlyOpenPriceClarifications] = useState(false);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [rejectInvoice, setRejectInvoice] = useState<SupplierInvoiceRecord | null>(null);
  const [historyInvoice, setHistoryInvoice] = useState<SupplierInvoiceRecord | null>(null);
  const [rejectOrder, setRejectOrder] = useState<ProcurementOrderRecord | null>(null);
  const [cancelOrder, setCancelOrder] = useState<ProcurementOrderRecord | null>(null);
  const [historyOrder, setHistoryOrder] = useState<ProcurementOrderRecord | null>(null);
  const [rescheduleOrder, setRescheduleOrder] = useState<ProcurementOrderRecord | null>(null);
  const [amendOrder, setAmendOrder] = useState<ProcurementOrderRecord | null>(null);
  const [followUpOrder, setFollowUpOrder] = useState<{ order: ProcurementOrderRecord; inventoryItems: ProcurementOrderOptions["inventoryItems"] } | null>(null);
  const [dispatchOrder, setDispatchOrder] = useState<ProcurementOrderRecord | null>(null);
  const [emailOrder, setEmailOrder] = useState<ProcurementOrderRecord | null>(null);
  const [confirmationOrder, setConfirmationOrder] = useState<ProcurementOrderRecord | null>(null);
  const [localDocumentFilters, setLocalDocumentFilters] = useState<DocumentInboxFilters>({ query: '', status: 'all', kind: 'all' });
  const effectiveDocumentFilters = documentFilters ?? localDocumentFilters;
  const changeDocumentFilters = (filters: DocumentInboxFilters) => { setLocalDocumentFilters(filters); onDocumentFiltersChange?.(filters); };
  const { documents: documentInbox, emails: documentInboxEmails, loading: documentInboxLoading, failed: documentInboxError, total: documentInboxTotal,
    nextCursor: documentInboxNextCursor, loadingMore: documentInboxLoadingMore, moreFailed: documentInboxMoreFailed, reload: reloadInbox, loadMore: loadMoreInbox } = useDocumentInboxSearch(effectiveDocumentFilters);
  const mounted = useRef(true);
  const [documentInboxReview, setDocumentInboxReview] = useState<DocumentInboxRecord | null>(null);
  const [deliveryInboxReview, setDeliveryInboxReview] = useState<DocumentInboxRecord | null>(null);
  const [orderDocumentReview, setOrderDocumentReview] = useState<DocumentInboxRecord | null>(null);
  const [documentInboxReprocess, setDocumentInboxReprocess] = useState<DocumentInboxRecord | null>(null);
  const [documentInboxLinks, setDocumentInboxLinks] = useState<DocumentInboxRecord | null>(null);
  const [previewOriginal, setPreviewOriginal] = useState<{ title: string; fileName: string; mimeType?: string | null; sha256?: string | null; loadBlob: () => Promise<Blob> } | null>(null);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const busy = Boolean(mutation) || needsRefresh;
  const canWrite = runtimeMode === "server-write";
  const reviewedInvoice = overview.supplierInvoices.find(invoice => invoice.id === reviewInvoiceId);
  const canApproveReviewedInvoice = canWrite && currentUserRole !== "Team" && reviewedInvoice?.status === "PENDING_REVIEW" && Boolean(reviewedInvoice.originalDocument);
  useEffect(() => {
    onInteractionChange?.(Boolean(mutation || reviewInvoiceId || documentInboxLoading || documentInboxLoadingMore || documentInboxReview || deliveryInboxReview || orderDocumentReview || documentInboxReprocess || documentInboxLinks));
  }, [onInteractionChange, mutation, reviewInvoiceId, documentInboxLoading, documentInboxLoadingMore, documentInboxReview, deliveryInboxReview, orderDocumentReview, documentInboxReprocess, documentInboxLinks]);
  const openOrderStatuses = new Set(["DRAFT", "PENDING_APPROVAL", "APPROVED", "ORDERED", "PARTIALLY_RECEIVED"]);
  const openOrders = overview.purchaseOrders.filter((order) => openOrderStatuses.has(order.status));
  const commitment = openCommitmentReadout(openOrders);
  const blockedInvoices = overview.supplierInvoices.filter((invoice) => invoice.matchStatus === "BLOCKED");
  const canFilterPriceClarifications = overview.supplierInvoices.length > 0 && overview.supplierInvoices.every(invoice =>
    typeof invoice.openPriceClarifications === 'number' && Number.isSafeInteger(invoice.openPriceClarifications) && invoice.openPriceClarifications >= 0);
  const filterOpenPrices = canFilterPriceClarifications && onlyOpenPriceClarifications;
  const invoiceSearchTerm = invoiceSearch.trim().toLocaleLowerCase('de-DE');
  const visibleInvoices = overview.supplierInvoices.filter(invoice => {
    if (filterOpenPrices && !(invoice.openPriceClarifications && invoice.openPriceClarifications > 0)) return false;
    if (!invoiceSearchTerm) return true;
    const orderIds = new Set([invoice.purchaseOrderId, ...(invoice.orderAllocations ?? []).map(allocation => allocation.purchaseOrderId)]);
    const orders = overview.purchaseOrders.filter(order => orderIds.has(order.id));
    return [invoice.invoiceNumber, invoice.number, invoice.supplier?.name, invoice.supplier?.code,
      invoice.directProject?.number, invoice.directProject?.name,
      ...orders.flatMap(order => [order.number, order.projectName, order.projectNumber])]
      .some(value => value?.toLocaleLowerCase('de-DE').includes(invoiceSearchTerm));
  });
  const hasOrderDownstreamDocuments = (order: ProcurementOrderRecord) => order.lines.some((line) => Number(line.receivedQuantity) > 0)
    || overview.goodsReceipts.some((receipt) => receipt.purchaseOrderId === order.id)
    || overview.supplierInvoices.some((invoice) => invoice.purchaseOrderId === order.id || invoice.orderAllocations?.some((allocation) => allocation.purchaseOrderId === order.id));

  const loadDocumentInbox = useCallback(async () => {
    if (!await reloadInbox()) throw new Error('document_inbox_refresh_failed');
  }, [reloadInbox]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const uploadInboxDocument = async (file: File) => {
    if (!canWrite || busy) return;
    setMutation("document-inbox-upload"); setServerError(null);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      if (!mounted.current) return;
      await procurementApi.uploadDocumentInbox(file);
      if (mounted.current) {
        try { await loadDocumentInbox(); }
        catch { setServerError('Dokument gespeichert, Eingang nicht aktualisiert. Nicht erneut hochladen; bitte aktualisieren.'); }
      }
    } catch (error) {
      if (!mounted.current) return;
      const details = typeof error === "object" && error && "details" in error ? (error as { details?: { error?: string } }).details : undefined;
      setServerError(details?.error === "document_inbox_duplicate"
        ? "Diese Datei befindet sich bereits im Dokumenteneingang. Es wurde keine Dublette angelegt."
        : "Dokument wurde nicht angenommen. Dateityp, Inhalt und Größe prüfen.");
    } finally { if (mounted.current) setMutation(null); }
  };

  const downloadInboxEmail = async (email: DocumentInboxEmailRecord) => {
    setMutation(`document-email-${email.id}`);
    setServerError(null);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      const blob = await procurementApi.downloadDocumentInboxEmailOriginal(email.id);
      if (!mounted.current) return;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `Eingangs-E-Mail-${email.id}.eml`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.warn("Document inbox email download failed", error);
      setServerError("Die Original-E-Mail konnte nicht sicher heruntergeladen werden.");
    } finally {
      setMutation(null);
    }
  };

  const executeDownloadOriginal = async (item: DocumentInboxRecord) => {
    setMutation(`original-${item.id}`); setServerError(null);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      const blob = await procurementApi.downloadDocumentInboxOriginal(item.id);
      if (!mounted.current) return;
      const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
      anchor.href = url; anchor.download = item.fileName; document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
    } catch { setServerError("Der Originalbeleg konnte nicht heruntergeladen werden."); }
    finally { setMutation(null); }
  };

  const executeDownloadSupplierInvoiceOriginal = async (invoice: SupplierInvoiceRecord) => {
    if (!invoice.originalDocument) return;
    setMutation(`invoice-orig-dl-${invoice.id}`); setServerError(null);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      const blob = await procurementApi.downloadSupplierInvoiceOriginal(invoice.id);
      if (!mounted.current) return;
      const url = URL.createObjectURL(blob); const anchor = document.createElement("a");
      anchor.href = url; anchor.download = invoice.originalDocument.fileName; document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
    } catch { setServerError("Der Originalbeleg der Eingangsrechnung konnte nicht heruntergeladen werden."); }
    finally { setMutation(null); }
  };

  const execute = async (key: string, action: (api: typeof import("@/services/api/procurement.api")["procurementApi"]) => Promise<unknown>) => {
    setMutation(key);
    setServerError(null);
    let saved = false;
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      await action(procurementApi);
      saved = true;
      onOverviewChange(await procurementApi.getOverview({ retries: 0 }));
    } catch (error) {
      console.warn("Procurement server mutation failed", error);
      setNeedsRefresh(true);
      setServerError(saved
        ? "Änderung gespeichert, aber die neue Übersicht konnte nicht geladen werden. Nicht erneut buchen."
        : procurementMutationErrorMessage(key, error) ?? "Buchung nicht bestätigt. Vor einer erneuten Aktion den Serverbestand und die Belege prüfen.");
    } finally {
      setMutation(null);
    }
  };

  const downloadPurchaseOrder = async (order: ProcurementOrderRecord) => {
    setMutation(`pdf-${order.id}`);
    setServerError(null);
    try {
      const [{ downloadLocalPdf }, { buildPurchaseOrderPdfDocument }] = await Promise.all([
        import("@/domain/localPdfExport"),
        import("@/domain/purchaseOrderPdf"),
      ]);
      await downloadLocalPdf(
        buildPurchaseOrderPdfDocument(order, overview.purchaseOrders, printSettings),
      );
    } catch (error) {
      console.warn("Purchase order PDF export failed", error);
      setServerError(`Bestellung ${order.number} konnte nicht als PDF erstellt werden.`);
    } finally {
      setMutation(null);
    }
  };

  return (
    <div className="space-y-5">
      {view === "documents" ? <p className="flex items-start gap-2 text-sm text-muted-foreground"><Database className="mt-0.5 h-4 w-4 shrink-0" />Zentrale Firmendaten · {canWrite ? "kontrollierter Schreibbetrieb" : "schreibgeschützt"}. Jede Übernahme wird serverseitig geprüft.</p> : <div className="rounded-md border border-blue-300 bg-blue-50 p-4 text-sm text-blue-950">
        <div className="flex items-start gap-2">
          <Database className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">
              Zentraler Serverbestand · {canWrite ? "kontrollierter Schreibbetrieb" : "schreibgeschützter Pilot"}
            </p>
            <p>
              {canWrite
                ? "Jede Änderung wird serverseitig erneut auf Rolle, Mandant, Revision und aktive Schreibfreigabe geprüft."
                : "Alle Erstell-, Freigabe- und Zahlungsaktionen sind in dieser Ansicht gesperrt."}
            </p>
          </div>
        </div>
      </div>}

      {serverError ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {serverError}
        </div>
      ) : null}
      {view === "operations" && <div role="group" aria-label="Aktionen im Einkauf" className="page-header-actions flex flex-wrap items-center gap-2">
      <Button variant="outline" disabled={Boolean(mutation)} onClick={async () => {
        setMutation("refresh");
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          onOverviewChange(await procurementApi.getOverview({ retries: 0 }));
          setNeedsRefresh(false);
          setServerError(null);
        } catch {
          setNeedsRefresh(true);
          setServerError("Serverbestand konnte nicht geladen werden. Bearbeitung bleibt gesperrt.");
        } finally {
          setMutation(null);
        }
      }}><RefreshCw className="mr-2 h-4 w-4" />Serverbestand neu laden</Button>
      {canWrite && currentUserRole !== "Team" ? <Button disabled={busy} onClick={async () => {
        setMutation("order-options");
        setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          setOrderOptions(await procurementApi.getOrderOptions({ retries: 0 }));
        } catch {
          setServerError("Zentrale Bestellstammdaten konnten nicht geladen werden. Es wurde keine Bestellung angelegt.");
        } finally {
          setMutation(null);
        }
      }}><Plus className="mr-2 h-4 w-4" />{mutation === "order-options" ? "Stammdaten werden geladen…" : "Zentrale Bestellung anlegen"}</Button> : null}
      {(canWrite || runtimeMode === "server-readonly") && currentUserRole === "Admin" ? <Button variant="outline" disabled={busy} onClick={async () => {
        setMutation("master-data"); setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          setMasterData(await procurementApi.getMasterData({ retries: 0 }));
        } catch {
          setServerError("Einkaufsstammdaten konnten nicht geladen werden. Es wurde nichts angelegt.");
        } finally { setMutation(null); }
      }}>{canWrite ? "Firmen, Lieferanten und Artikel verwalten" : "Firmen, Lieferanten und Artikel ansehen"}</Button> : null}
      </div>}

      <DocumentInboxPanel
        onLinks={setDocumentInboxLinks}
        filters={effectiveDocumentFilters} onFiltersChange={changeDocumentFilters}
        remote={{ total: documentInboxTotal, hasMore: Boolean(documentInboxNextCursor), loadingMore: documentInboxLoadingMore, moreFailed: documentInboxMoreFailed, onLoadMore: () => void loadMoreInbox() }}
        documents={documentInbox} emails={documentInboxEmails}
        loading={documentInboxLoading} failed={documentInboxError} busy={busy}
        canWrite={canWrite} canReprocess={currentUserRole !== "Team"}
        showRefresh={view === "operations"} onRefresh={() => { void loadDocumentInbox().catch(() => undefined); }}
        onUpload={(file) => void uploadInboxDocument(file)}
        onInvoiceReview={setDocumentInboxReview} onDeliveryReview={setDeliveryInboxReview}
        onOrderReview={setOrderDocumentReview} onReprocess={setDocumentInboxReprocess}
        onDownload={(item) => void executeDownloadOriginal(item)}
        onPreview={(item) => setPreviewOriginal({
          title: `Original-Vorschau · ${item.fileName}`,
          fileName: item.fileName,
          mimeType: item.mimeType,
          sha256: item.sha256,
          loadBlob: async () => {
            const { procurementApi } = await import("@/services/api/procurement.api");
            return procurementApi.downloadDocumentInboxOriginal(item.id);
          },
        })}
        onEmailDownload={(email) => void downloadInboxEmail(email)}
      />

      {view === "operations" && <>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Bestellungen gesamt</p><p className="mt-1 text-2xl font-semibold">{overview.purchaseOrders.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Offene Bestellungen</p><p className="mt-1 text-2xl font-semibold">{openOrders.length}</p></CardContent></Card>
        <Card role="region" aria-label="Offenes Bestellvolumen" className="min-w-0"><CardContent className="p-4 [overflow-wrap:anywhere]"><p className="text-sm text-muted-foreground">Offenes Bestellvolumen</p><p className="mt-1 text-2xl font-semibold tabular-nums">{commitment.label}</p>{commitment.note ? <p className="mt-2 text-xs text-muted-foreground">{commitment.note}</p> : null}</CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Gesperrte Rechnungen</p><p className="mt-1 text-2xl font-semibold text-rose-700 dark:text-rose-400">{blockedInvoices.length}</p></CardContent></Card>
      </section>

      <SupplierDeliveryOverview orders={overview.purchaseOrders} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Bestellungen auf dem Server</CardTitle></CardHeader>
          <CardContent className="min-w-0 space-y-3">
            {overview.purchaseOrders.length === 0 ? <p className="text-sm text-muted-foreground">Keine Bestellungen vorhanden.</p> : overview.purchaseOrders.map((order) => (
              <article key={order.id} aria-label={`Bestellung ${order.number}`} className="grid min-w-0 gap-3 rounded-lg border p-4 text-sm [overflow-wrap:anywhere]">
                <div><p className="font-medium">{order.number} · {order.supplier?.name ?? "Lieferant"}</p><p className="text-muted-foreground">{order.lines.length} Position(en) · {order.projectId ?? "Unternehmen"}</p><p className="text-muted-foreground">Erwarteter Liefertermin: {order.expectedDate?.slice(0, 10) ?? "nicht gesetzt"}</p><p className="max-w-xl text-muted-foreground">Lieferadresse: {order.deliveryAddress || "nicht gesetzt"}</p>{order.dispatches?.length ? <><p className="text-muted-foreground">Versandprotokolle: {order.dispatches.length} · Letzte Revision {order.dispatches[0].orderVersion}</p><p className={order.dispatches[0].status === "FAILED" ? "text-destructive" : order.dispatches[0].status === "SENT" ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700"}>Letzter Versand: {orderDispatchStatusLabels[order.dispatches[0].status]}{order.dispatches[0].attempts ? ` · Versuch ${order.dispatches[0].attempts}/${order.dispatches[0].maxAttempts}` : ""}</p>{order.dispatches[0].lastError ? <p className="max-w-md text-xs text-destructive">{order.dispatches[0].lastError}</p> : null}</> : <p className="text-muted-foreground">Noch kein Versand protokolliert</p>}{order.dispatches?.flatMap((dispatch) => dispatch.confirmations)[0] ? <p className={order.dispatches.flatMap((dispatch) => dispatch.confirmations)[0].status === "DEVIATION" ? "text-amber-700" : order.dispatches.flatMap((dispatch) => dispatch.confirmations)[0].status === "REJECTED" ? "text-destructive" : "text-emerald-700 dark:text-emerald-400"}>Letzte Lieferantenbestätigung: {supplierConfirmationStatusLabels[order.dispatches.flatMap((dispatch) => dispatch.confirmations)[0].status]}</p> : null}{order.parentOrderId ? <p className="text-muted-foreground">Nachbestellung zu {overview.purchaseOrders.find((candidate) => candidate.id === order.parentOrderId)?.number ?? order.parentOrderId}</p> : null}{overview.purchaseOrders.some((candidate) => candidate.parentOrderId === order.id) ? <p className="text-muted-foreground">Nachbestellungen: {overview.purchaseOrders.filter((candidate) => candidate.parentOrderId === order.id).map((candidate) => candidate.number).join(", ")}</p> : null}</div>
                <div className="min-w-0 space-y-3 [&_button]:h-auto [&_button]:min-h-11 [&_button]:whitespace-normal">
                  <div><Badge className="max-w-full whitespace-normal" variant="outline">{serverLabel(serverOrderStatusLabels, order.status, 'Status unbekannt')}</Badge><p className="mt-2 font-medium tabular-nums">Netto: {serverAmount(order.totalAmount, order.currency)}</p></div>
                  <div className="flex min-w-0 flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void downloadPurchaseOrder(order)}>
                    {mutation === `pdf-${order.id}` ? <RefreshCw className="mr-1 h-3 w-3 animate-spin" /> : <Download className="mr-1 h-3 w-3" />}
                    Bestellung als PDF
                  </Button>
                  {canWrite && order.status === "PENDING_APPROVAL" && currentUserRole !== "Team" ? (
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button size="sm" disabled={busy || Boolean(order.supplier?.status && order.supplier.status !== "ACTIVE")} onClick={() => void execute(`approve-${order.id}`, (api) => api.approveOrder(order.id, order.version))}>
                        {mutation === `approve-${order.id}` ? <RefreshCw className="mr-1 h-3 w-3 animate-spin" /> : null}Bestellung freigeben
                      </Button>
                      <Button size="sm" variant="destructive" disabled={busy} onClick={() => setRejectOrder(order)}>Anforderung ablehnen</Button>
                    </div>
                  ) : null}
                  {order.status === "PENDING_APPROVAL" && order.supplier?.status && order.supplier.status !== "ACTIVE" ? <p className="text-xs text-destructive">Freigabe gesperrt: Lieferant {order.supplier.status}.</p> : null}
                  {canWrite && ["ORDERED", "PARTIALLY_RECEIVED"].includes(order.status) ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy || !order.lines.some((line) => Number(line.quantity) > Number(line.receivedQuantity))}
                      onClick={() => setReceiptOrder(order)}
                    >Wareneingang erfassen</Button>
                  ) : null}
                  {canWrite && ["ORDERED", "PARTIALLY_RECEIVED", "RECEIVED"].includes(order.status) ? (
                    <Button size="sm" variant="outline" disabled={busy || !order.lines.length} onClick={() => setInvoiceOrder(order)}>Lieferantenrechnung erfassen</Button>
                  ) : null}
                  </div>
                  {currentUserRole !== 'Team' && <details className="rounded-md border p-3"><summary className="cursor-pointer text-sm font-medium">Bestellung verwalten · {order.number}</summary><div className="mt-3 flex max-w-sm flex-wrap justify-end gap-2 [&>p]:w-full">
                  {canWrite && ["ORDERED", "PARTIALLY_RECEIVED"].includes(order.status) ? <Button size="sm" variant="outline" disabled={busy} onClick={() => setDispatchOrder(order)}>Versand protokollieren</Button> : null}
                  {canWrite && ["ORDERED", "PARTIALLY_RECEIVED"].includes(order.status) ? <Button size="sm" disabled={busy} onClick={() => setEmailOrder(order)}>Per E-Mail senden</Button> : null}
                  {canWrite && Boolean(order.dispatches?.some((dispatch) => !dispatch.status || dispatch.status === "RECORDED" || dispatch.status === "SENT")) ? <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirmationOrder(order)}>Lieferantenbestätigung erfassen</Button> : null}
                  <Button size="sm" variant="ghost" onClick={() => setHistoryOrder(order)}>Historie ansehen</Button>
                  {canWrite && ["APPROVED", "ORDERED", "PARTIALLY_RECEIVED"].includes(order.status) ? (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => setRescheduleOrder(order)}>Liefertermin ändern</Button>
                  ) : null}
                  {canWrite && ["APPROVED", "ORDERED"].includes(order.status) ? <>
                    <Button size="sm" variant="outline" disabled={busy || hasOrderDownstreamDocuments(order)} onClick={() => setAmendOrder(order)}>Mengen und Preise ändern</Button>
                    {hasOrderDownstreamDocuments(order) ? <p className="text-xs text-destructive">Bestellnachtrag gesperrt: Wareneingang oder Rechnung vorhanden.</p> : null}
                  </> : null}
                  {canWrite && ["ORDERED", "PARTIALLY_RECEIVED", "RECEIVED"].includes(order.status) ? (
                    <Button size="sm" variant="outline" disabled={busy || Boolean(order.supplier?.status && order.supplier.status !== "ACTIVE")} onClick={async () => {
                      setMutation(`follow-up-options-${order.id}`); setServerError(null);
                      try { const { procurementApi } = await import("@/services/api/procurement.api"); const options = await procurementApi.getOrderOptions({ retries: 0 }); setFollowUpOrder({ order, inventoryItems: options.inventoryItems }); }
                      catch { setServerError("Artikel für die Nachbestellung konnten nicht geladen werden. Es wurde kein Beleg angelegt."); }
                      finally { setMutation(null); }
                    }}>Verknüpfte Nachbestellung</Button>
                  ) : null}
                  {canWrite && ["APPROVED", "ORDERED"].includes(order.status) ? <>
                    <Button size="sm" variant="destructive" disabled={busy || hasOrderDownstreamDocuments(order)} onClick={() => setCancelOrder(order)}>Bestellung stornieren</Button>
                    {hasOrderDownstreamDocuments(order) ? <p className="text-xs text-destructive">Storno gesperrt: Wareneingang oder Rechnung vorhanden.</p> : null}
                  </> : null}
                  </div></details>}
                </div>
              </article>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">Eingangsrechnungen auf dem Server</CardTitle></CardHeader>
          <CardContent className="min-w-0 space-y-3">
            {overview.supplierInvoices.length > 0 && <label className="block max-w-md space-y-1 text-sm font-medium">Rechnungen suchen
              <Input type="search" value={invoiceSearch} onChange={event => setInvoiceSearch(event.target.value)}
                placeholder="Rechnung, Lieferant, Bestellung oder Bauvorhaben" />
            </label>}
            {canFilterPriceClarifications && <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant={filterOpenPrices ? 'secondary' : 'outline'} size="sm" aria-pressed={filterOpenPrices}
                onClick={() => setOnlyOpenPriceClarifications(value => !value)}>Offene Preisklärungen</Button>
              {(filterOpenPrices || invoiceSearchTerm) && <p role="status" className="text-sm text-muted-foreground">{visibleInvoices.length} von {overview.supplierInvoices.length} Rechnungen</p>}
            </div>}
            {!canFilterPriceClarifications && invoiceSearchTerm && <p role="status" className="text-sm text-muted-foreground">{visibleInvoices.length} von {overview.supplierInvoices.length} Rechnungen</p>}
            {overview.supplierInvoices.length === 0 ? <p className="text-sm text-muted-foreground">Keine Eingangsrechnungen vorhanden.</p>
              : visibleInvoices.length === 0 ? <p className="text-sm text-muted-foreground">Keine passenden Rechnungen gefunden.</p> : visibleInvoices.map((invoice) => (
              <article key={invoice.id} aria-label={`Eingangsrechnung ${invoice.invoiceNumber}`} className="grid min-w-0 gap-3 rounded-lg border p-4 text-sm [overflow-wrap:anywhere]">
                <div><p className="font-medium">{invoice.invoiceNumber}</p><p className="text-muted-foreground">Fällig {invoice.dueDate.slice(0, 10)} · {serverLabel(serverInvoiceStatusLabels, invoice.status, 'Status unbekannt')}</p>
                  {invoice.supplier?.name && <p className="text-xs text-muted-foreground">{invoice.supplier.name}</p>}
                  {typeof invoice.openPriceClarifications === 'number' && invoice.openPriceClarifications > 0 && <p className="mt-1 font-medium text-amber-800 dark:text-amber-300">{invoice.openPriceClarifications} {invoice.openPriceClarifications === 1 ? 'offene Preisklärung' : 'offene Preisklärungen'}</p>}
                  {invoice.directProject ? <p className="text-xs text-muted-foreground">{invoice.directProject.number} · {invoice.directProject.name} · Ohne Bestellung</p>
                    : <p className="text-xs text-muted-foreground">Bestellung(en): {(invoice.orderAllocations?.length ? invoice.orderAllocations : [{ purchaseOrderId: invoice.purchaseOrderId }]).map((allocation) => overview.purchaseOrders.find((order) => order.id === allocation.purchaseOrderId)?.number ?? allocation.purchaseOrderId).join(", ")}</p>}
                  {invoice.originalDocument ? <p className="text-xs text-emerald-700 dark:text-emerald-400">Original gesichert: {invoice.originalDocument.fileName} · SHA-256 {invoice.originalDocument.sha256.slice(0, 12)}…</p> : <p className="text-xs text-destructive">Originalbeleg fehlt – Freigabe gesperrt</p>}</div>
                <div className="min-w-0 space-y-3 [&_button]:h-auto [&_button]:min-h-11 [&_button]:whitespace-normal">
                  <div><Badge className="max-w-full whitespace-normal" variant={invoice.matchStatus === "BLOCKED" ? "destructive" : "outline"}>Gespeicherter Abgleich: {serverLabel(serverMatchStatusLabels, invoice.matchStatus, 'Nicht verfügbar')}</Badge><p className="mt-2 font-medium tabular-nums">Netto: {serverAmount(invoice.netAmount, invoice.currency)}</p></div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant={canWrite && currentUserRole !== "Team" && invoice.status === "PENDING_REVIEW" ? "default" : "outline"} onClick={() => setReviewInvoiceId(invoice.id)}>
                      {invoice.directProjectId || (canWrite && currentUserRole !== "Team" && invoice.status === "PENDING_REVIEW") ? "Rechnung prüfen" : "Abgleich ansehen"}
                    </Button>
                    {invoice.originalDocument ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => setPreviewOriginal({
                            title: `Lieferanten-Original · ${invoice.invoiceNumber}`,
                            fileName: invoice.originalDocument!.fileName,
                            mimeType: invoice.originalDocument!.mimeType,
                            sha256: invoice.originalDocument!.sha256,
                            loadBlob: async () => {
                              const { procurementApi } = await import("@/services/api/procurement.api");
                              return procurementApi.downloadSupplierInvoiceOriginal(invoice.id);
                            },
                          })}
                        >
                          <Eye className="mr-1 h-3.5 w-3.5" />Original-Vorschau
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void executeDownloadSupplierInvoiceOriginal(invoice)}
                        >
                          <Download className="mr-1 h-3.5 w-3.5" />Original speichern
                        </Button>
                      </>
                    ) : null}
                  </div>
                  {canWrite && invoice.status === "PENDING_REVIEW" && !invoice.originalDocument ? <label className="block text-xs font-medium">Originalbeleg nachreichen
                    <Input aria-label={`Originalbeleg ${invoice.invoiceNumber} nachreichen`} className="mt-1 max-w-64" type="file" accept="application/xml,text/xml,application/pdf,image/png,image/jpeg,image/tiff,.xml,.pdf,.png,.jpg,.jpeg,.tif,.tiff" disabled={busy} onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.currentTarget.value = "";
                      if (file) void execute(`invoice-original-${invoice.id}`, (api) => api.uploadSupplierInvoiceOriginal(invoice.id, file));
                    }} />
                  </label> : null}
                  {currentUserRole !== "Team" ? <Button size="sm" variant="ghost" onClick={() => setHistoryInvoice(invoice)}>Historie ansehen</Button> : null}
                  {canWrite &&
                  currentUserRole !== "Team" &&
                  invoice.status === "PENDING_REVIEW" ? (
                    <Button size="sm" variant="destructive" disabled={busy} onClick={() => setRejectInvoice(invoice)}>Rechnung ablehnen</Button>
                  ) : null}
                  {invoice.status === "APPROVED" && invoice.hasBankAllocation ? <p className="text-xs text-muted-foreground">Teilzahlung erfasst. Den Rest im Bankabgleich prüfen.</p> : null}
                  {canWrite && invoice.status === "APPROVED" && currentUserRole === "Admin" && !invoice.hasBankAllocation ? (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void execute(`pay-${invoice.id}`, (api) => api.markSupplierInvoicePaid(invoice.id, invoice.version))}>Als bezahlt markieren</Button>
                  ) : null}
                </div>
              </article>
            ))}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">Gebuchte Wareneingänge</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {overview.goodsReceipts.length === 0 ? <p className="text-sm text-muted-foreground">Noch kein Wareneingang gebucht.</p> : overview.goodsReceipts.map((receipt) => (
            <div key={receipt.id} className="rounded-md border p-3 text-sm">
              <p className="font-medium">{receipt.number} · {overview.purchaseOrders.find((order) => order.id === receipt.purchaseOrderId)?.number ?? receipt.purchaseOrderId}</p>
              <p>{receipt.receiptDate.slice(0, 10)} · Lieferschein {receipt.supplierDeliveryNoteNumber || "ohne Nummer"} · {receipt.lines.length} Position(en)</p>
              <ul className="mt-1 text-muted-foreground">{receipt.lines.map((line) => {
                const orderLine = overview.purchaseOrders.find((order) => order.id === receipt.purchaseOrderId)?.lines.find((item) => item.id === line.purchaseOrderLineId);
                return <li key={line.id}>{orderLine?.inventoryItem?.name ?? line.purchaseOrderLineId}: {line.receivedQuantity} {orderLine?.inventoryItem?.unit ?? ""}</li>;
              })}</ul>
            </div>
          ))}
        </CardContent>
      </Card>
      </>}
      {documentInboxLinks && <Suspense fallback={<p role="status">Belegansicht wird geöffnet…</p>}><DocumentInboxLinksDialog documentId={documentInboxLinks.id} fileName={documentInboxLinks.fileName} onClose={() => setDocumentInboxLinks(null)} /></Suspense>}
      {previewOriginal ? <OriginalDocumentPreviewDialog open title={previewOriginal.title} fileName={previewOriginal.fileName} mimeType={previewOriginal.mimeType} sha256={previewOriginal.sha256} loadBlob={previewOriginal.loadBlob} onClose={() => setPreviewOriginal(null)} /> : null}
      {reviewInvoiceId ? <ServerInvoiceReviewDialog key={reviewInvoiceId} invoiceId={reviewInvoiceId} onClose={() => setReviewInvoiceId(null)}
        onApproveOrdered={canApproveReviewedInvoice && !reviewedInvoice?.directProjectId ? async version => {
          if (busy) return;
          await execute(`invoice-${reviewInvoiceId}`, api => api.approveSupplierInvoice(reviewInvoiceId, version));
          setReviewInvoiceId(null);
        } : undefined}
        allowOrderPriceOverride={currentUserRole === "Admin"}
        allowPriceClarification={canWrite && currentUserRole !== "Team"}
        onPriceClarificationSaved={async () => {
          try {
            const { procurementApi } = await import('@/services/api/procurement.api');
            onOverviewChange(await procurementApi.getOverview({ retries: 0 }));
          } catch {
            setNeedsRefresh(true);
            setServerError('Der Vermerk wurde gespeichert. Bitte den Serverbestand neu laden, um die Übersicht zu aktualisieren.');
          }
        }}
        approvalBusy={busy}
        onDirectProjectChanged={canWrite && !busy && currentUserRole !== "Team" ? async () => {
          try {
            const { procurementApi } = await import("@/services/api/procurement.api");
            onOverviewChange(await procurementApi.getOverview({ retries: 0 }));
          } catch {
            setNeedsRefresh(true);
            setServerError("Bauvorhaben geändert. Bitte den Serverbestand neu laden, um die Übersicht zu aktualisieren.");
          }
        } : undefined}
        onApproveDirect={canWrite && !busy && currentUserRole !== "Team" ? async (version, confirmation) => {
          await execute(`invoice-${reviewInvoiceId}`, api => api.approveSupplierInvoice(reviewInvoiceId, version, confirmation));
          setReviewInvoiceId(null);
        } : undefined} /> : null}
      {orderDocumentReview ? <OrderDocumentReviewDialog itemId={orderDocumentReview.id} fileName={orderDocumentReview.fileName} canWrite={canWrite && !busy && currentUserRole !== "Team"} onClose={() => setOrderDocumentReview(null)} onBooked={async () => {
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          onOverviewChange(await procurementApi.getOverview({ retries: 0 })); await loadDocumentInbox();
        } catch (error) { setNeedsRefresh(true); setServerError("Beleg übernommen, Übersicht nicht aktualisiert. Nicht erneut übernehmen; Serverbestand neu laden."); throw error; }
      }} /> : null}
      {deliveryInboxReview ? <DeliveryNoteReviewDialog key={deliveryInboxReview.id} itemId={deliveryInboxReview.id} label={deliveryInboxReview.fileName} canWrite={canWrite && !busy} onClose={() => setDeliveryInboxReview(null)} onBooked={async () => {
        const { procurementApi } = await import("@/services/api/procurement.api");
        const [nextOverview] = await Promise.all([procurementApi.getOverview({ retries: 0 }), loadDocumentInbox()]);
        onOverviewChange(nextOverview);
      }} /> : null}
      {documentInboxReview ? <DocumentInboxExtractionDialog key={documentInboxReview.id} itemId={documentInboxReview.id} label={documentInboxReview.fileName} canWrite={canWrite}
        directInvoiceSha256={currentUserRole !== "Team" && !busy ? documentInboxReview.sha256 : undefined} onClose={() => setDocumentInboxReview(null)} onCreated={async () => {
        const { procurementApi } = await import("@/services/api/procurement.api");
        const [nextOverview] = await Promise.all([procurementApi.getOverview({ retries: 0 }), loadDocumentInbox()]);
        onOverviewChange(nextOverview);
      }} /> : null}
      {documentInboxReprocess && canWrite && currentUserRole !== "Team" ? <DocumentInboxReprocessDialog key={`${documentInboxReprocess.id}-${documentInboxReprocess.updatedAt}`} item={documentInboxReprocess} onClose={() => setDocumentInboxReprocess(null)} onSave={async (input) => {
        if (busy) throw new Error("procurement_refresh_required");
        setMutation(`reprocess-document-${documentInboxReprocess.id}`); setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          await procurementApi.reprocessDocumentInbox(documentInboxReprocess.id, input);
          setDocumentInboxReprocess(null);
          try { await loadDocumentInbox(); }
          catch { setNeedsRefresh(true); setServerError("Dokument wurde eingereiht, aber der Eingang konnte nicht aktualisiert werden. Nicht erneut starten; zuerst neu laden."); }
        } catch (error) {
          setNeedsRefresh(true); setServerError("Neustart nicht bestätigt. Dokumenteneingang neu laden und den aktuellen Status prüfen."); throw error;
        } finally { setMutation(null); }
      }} /> : null}
      {historyInvoice && currentUserRole !== "Team" ? <ServerInvoiceHistoryDialog key={historyInvoice.id} invoiceId={historyInvoice.id} label={historyInvoice.invoiceNumber} onClose={() => setHistoryInvoice(null)} /> : null}
      {historyOrder && currentUserRole !== "Team" ? <ServerOrderHistoryDialog key={historyOrder.id} orderId={historyOrder.id} label={historyOrder.number} onClose={() => setHistoryOrder(null)} /> : null}
      {rescheduleOrder && canWrite && currentUserRole !== "Team" ? <ServerOrderExpectedDateDialog key={`${rescheduleOrder.id}-${rescheduleOrder.version}`} order={rescheduleOrder} onClose={() => setRescheduleOrder(null)} onSave={async (input) => {
        if (busy) throw new Error("procurement_refresh_required");
        setMutation(`reschedule-order-${rescheduleOrder.id}`); setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          await procurementApi.rescheduleOrder(rescheduleOrder.id, input); setRescheduleOrder(null);
          try { onOverviewChange(await procurementApi.getOverview({ retries: 0 })); }
          catch { setNeedsRefresh(true); setServerError("Liefertermin geändert, Übersicht nicht aktualisiert. Nicht erneut ändern; Serverbestand neu laden."); }
        } catch (error) {
          setNeedsRefresh(true); setServerError("Terminänderung nicht bestätigt. Serverbestand neu laden und Bestellrevision prüfen."); throw error;
        } finally { setMutation(null); }
      }} /> : null}
      {amendOrder && canWrite && currentUserRole !== "Team" ? <ServerOrderCommercialAmendmentDialog key={`${amendOrder.id}-${amendOrder.version}`} order={amendOrder} onClose={() => setAmendOrder(null)} onSave={async (input) => {
        if (busy) throw new Error("procurement_refresh_required");
        setMutation(`amend-order-${amendOrder.id}`); setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          await procurementApi.amendOrder(amendOrder.id, input); setAmendOrder(null);
          try { onOverviewChange(await procurementApi.getOverview({ retries: 0 })); }
          catch { setNeedsRefresh(true); setServerError("Bestellnachtrag gespeichert, Übersicht nicht aktualisiert. Nicht erneut ändern; Serverbestand neu laden."); }
        } catch (error) {
          setNeedsRefresh(true); setServerError("Bestellnachtrag nicht bestätigt. Serverbestand neu laden und Folgebelege sowie Revision prüfen."); throw error;
        } finally { setMutation(null); }
      }} /> : null}
      {followUpOrder && canWrite && currentUserRole !== "Team" ? <ServerFollowUpOrderDialog key={`${followUpOrder.order.id}-${followUpOrder.order.version}`} sourceOrder={followUpOrder.order} inventoryItems={followUpOrder.inventoryItems} onClose={() => setFollowUpOrder(null)} onSave={async (input) => {
        if (busy) throw new Error("procurement_refresh_required");
        setMutation(`follow-up-order-${followUpOrder.order.id}`); setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          await procurementApi.createFollowUpOrder(followUpOrder.order.id, input); setFollowUpOrder(null);
          try { onOverviewChange(await procurementApi.getOverview({ retries: 0 })); }
          catch { setNeedsRefresh(true); setServerError("Nachbestellung angelegt, Übersicht nicht aktualisiert. Nicht erneut anlegen; Serverbestand neu laden."); }
        } catch (error) {
          setNeedsRefresh(true); setServerError("Nachbestellung nicht bestätigt. Serverbestand neu laden und Ausgangsrevision prüfen."); throw error;
        } finally { setMutation(null); }
      }} /> : null}
      {dispatchOrder && canWrite && currentUserRole !== "Team" ? <ServerOrderDispatchDialog key={`${dispatchOrder.id}-${dispatchOrder.version}`} order={dispatchOrder} onClose={() => setDispatchOrder(null)} onSave={async (input) => {
        if (busy) throw new Error("procurement_refresh_required");
        setMutation(`dispatch-order-${dispatchOrder.id}`); setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          await procurementApi.recordOrderDispatch(dispatchOrder.id, input); setDispatchOrder(null);
          try { onOverviewChange(await procurementApi.getOverview({ retries: 0 })); }
          catch { setNeedsRefresh(true); setServerError("Versand protokolliert, Übersicht nicht aktualisiert. Nicht erneut protokollieren; Serverbestand neu laden."); }
        } catch (error) {
          setNeedsRefresh(true); setServerError("Versandprotokoll nicht bestätigt. Serverbestand neu laden und Bestellrevision prüfen."); throw error;
        } finally { setMutation(null); }
      }} /> : null}
      {emailOrder && canWrite && currentUserRole !== "Team" ? <ServerOrderEmailDialog key={`${emailOrder.id}-${emailOrder.version}`} order={emailOrder} onClose={() => setEmailOrder(null)} onSave={async (input) => {
        if (busy) throw new Error("procurement_refresh_required");
        setMutation(`email-order-${emailOrder.id}`); setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          await procurementApi.queueOrderEmail(emailOrder.id, input); setEmailOrder(null);
          try { onOverviewChange(await procurementApi.getOverview({ retries: 0 })); }
          catch { setNeedsRefresh(true); setServerError("E-Mail-Versand beauftragt, Übersicht nicht aktualisiert. Nicht erneut senden; Serverbestand neu laden."); }
        } catch (error) {
          setNeedsRefresh(true); setServerError("E-Mail-Versandauftrag nicht bestätigt. Serverbestand und Bestellrevision prüfen."); throw error;
        } finally { setMutation(null); }
      }} /> : null}
      {confirmationOrder && canWrite && currentUserRole !== "Team" ? <ServerOrderConfirmationDialog key={`${confirmationOrder.id}-${confirmationOrder.version}`} order={confirmationOrder} onClose={() => setConfirmationOrder(null)} onSave={async (dispatchId, input) => {
        if (busy) throw new Error("procurement_refresh_required");
        setMutation(`confirm-order-${confirmationOrder.id}`); setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          await procurementApi.recordSupplierOrderConfirmation(confirmationOrder.id, dispatchId, input); setConfirmationOrder(null);
          try { onOverviewChange(await procurementApi.getOverview({ retries: 0 })); }
          catch { setNeedsRefresh(true); setServerError("Lieferantenbestätigung erfasst, Übersicht nicht aktualisiert. Nicht erneut erfassen; Serverbestand neu laden."); }
        } catch (error) {
          setNeedsRefresh(true); setServerError("Lieferantenbestätigung nicht bestätigt. Serverbestand neu laden und Bestellrevision prüfen."); throw error;
        } finally { setMutation(null); }
      }} /> : null}
      {cancelOrder && canWrite && currentUserRole !== "Team" ? <ServerOrderCancelDialog key={`${cancelOrder.id}-${cancelOrder.version}`} order={cancelOrder} onClose={() => setCancelOrder(null)} onSave={async (input) => {
        if (busy) throw new Error("procurement_refresh_required");
        setMutation(`cancel-order-${cancelOrder.id}`); setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          await procurementApi.cancelOrder(cancelOrder.id, input); setCancelOrder(null);
          try { onOverviewChange(await procurementApi.getOverview({ retries: 0 })); }
          catch { setNeedsRefresh(true); setServerError("Bestellung storniert, Übersicht nicht aktualisiert. Nicht erneut stornieren; Serverbestand neu laden."); }
        } catch (error) {
          setNeedsRefresh(true); setServerError("Storno nicht bestätigt. Serverbestand neu laden und Bestellung sowie Folgebelege prüfen."); throw error;
        } finally { setMutation(null); }
      }} /> : null}
      {rejectOrder && canWrite && currentUserRole !== "Team" ? <ServerOrderRejectDialog key={`${rejectOrder.id}-${rejectOrder.version}`} order={rejectOrder} onClose={() => setRejectOrder(null)} onSave={async (input) => {
        if (busy) throw new Error("procurement_refresh_required");
        setMutation(`reject-order-${rejectOrder.id}`); setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          await procurementApi.rejectOrder(rejectOrder.id, input);
          setRejectOrder(null);
          try { onOverviewChange(await procurementApi.getOverview({ retries: 0 })); }
          catch { setNeedsRefresh(true); setServerError("Bestellanforderung abgelehnt, Übersicht nicht aktualisiert. Nicht erneut ablehnen; Serverbestand neu laden."); }
        } catch (error) {
          setNeedsRefresh(true); setServerError("Ablehnung nicht bestätigt. Serverbestand neu laden und Bestellstatus prüfen."); throw error;
        } finally { setMutation(null); }
      }} /> : null}
      {rejectInvoice && canWrite && currentUserRole !== "Team" ? <ServerInvoiceRejectDialog key={`${rejectInvoice.id}-${rejectInvoice.version}`} invoice={rejectInvoice} onClose={() => setRejectInvoice(null)} onSave={async (input) => {
        if (busy) throw new Error("procurement_refresh_required");
        setMutation(`reject-invoice-${rejectInvoice.id}`);
        setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          await procurementApi.rejectSupplierInvoice(rejectInvoice.id, input);
          setRejectInvoice(null);
          try {
            onOverviewChange(await procurementApi.getOverview({ retries: 0 }));
          } catch {
            setNeedsRefresh(true);
            setServerError("Rechnung abgelehnt, Übersicht nicht aktualisiert. Nicht erneut ablehnen; Serverbestand neu laden.");
          }
        } catch (error) {
          setNeedsRefresh(true);
          setServerError("Ablehnung nicht bestätigt. Serverbestand neu laden und Rechnungsstatus prüfen.");
          throw error;
        } finally { setMutation(null); }
      }} /> : null}
      {receiptOrder && canWrite ? (
        <ServerGoodsReceiptDialog
          key={`${receiptOrder.id}-${receiptOrder.version}`}
          order={receiptOrder}
          onClose={() => setReceiptOrder(null)}
          onSave={async (input) => {
            setMutation(`receipt-${receiptOrder.id}`);
            setServerError(null);
            try {
              const { procurementApi } = await import("@/services/api/procurement.api");
              await procurementApi.recordGoodsReceipt(receiptOrder.id, input);
              setReceiptOrder(null);
              try {
                onOverviewChange(await procurementApi.getOverview({ retries: 0 }));
              } catch {
                setNeedsRefresh(true);
                setServerError("Wareneingang gespeichert, Übersicht nicht aktualisiert. Nicht erneut buchen; Serverbestand neu laden.");
              }
            } catch (error) {
              setNeedsRefresh(true);
              setServerError("Wareneingang nicht bestätigt. Vor einer erneuten Buchung Serverbestand und Wareneingänge prüfen.");
              throw error;
            } finally {
              setMutation(null);
            }
          }}
        />
      ) : null}
      {masterData && (canWrite || runtimeMode === "server-readonly") && currentUserRole === "Admin" ? <ServerMasterDataDialog data={masterData} readOnly={!canWrite} onClose={() => setMasterData(null)} onSave={async (creation) => {
        if (!canWrite || busy) throw new Error("procurement_refresh_required");
        setMutation("create-master-data"); setServerError(null);
        try {
          const { procurementApi } = await import("@/services/api/procurement.api");
          if (creation.kind === "partner") await procurementApi.createBusinessPartner(creation.input);
          else if (creation.kind === "partner-update") await procurementApi.updateBusinessPartner(creation.id, creation.input);
          else if (creation.kind === "supplier") await procurementApi.createSupplier(creation.input);
          else if (creation.kind === "item") await procurementApi.createInventoryItem(creation.input);
          else if (creation.kind === "supplier-status") await procurementApi.changeSupplierStatus(creation.id, creation.input);
          else await procurementApi.changeInventoryPrice(creation.id, creation.input);
          setMasterData(null);
          try {
            onOverviewChange(await procurementApi.getOverview({ retries: 0 }));
          } catch {
            setNeedsRefresh(true);
            setServerError("Stammdatensatz gespeichert, Übersicht nicht aktualisiert. Nicht erneut speichern; Serverbestand neu laden.");
          }
        } catch (error) {
          setNeedsRefresh(true);
          setServerError("Stammdatenänderung nicht bestätigt. Serverbestand neu laden und Nummer/Status in der Stammdatenverwaltung prüfen.");
          throw error;
        } finally { setMutation(null); }
      }} /> : null}
      {orderOptions && canWrite && currentUserRole !== "Team" ? (
        <ServerPurchaseOrderDialog options={orderOptions} onClose={() => setOrderOptions(null)} onSave={async (input) => {
          if (busy) throw new Error("procurement_refresh_required");
          setMutation("create-order");
          setServerError(null);
          try {
            const { procurementApi } = await import("@/services/api/procurement.api");
            await procurementApi.createOrder(input);
            setOrderOptions(null);
            try {
              onOverviewChange(await procurementApi.getOverview({ retries: 0 }));
            } catch {
              setNeedsRefresh(true);
              setServerError("Bestellung gespeichert, Übersicht nicht aktualisiert. Nicht erneut anlegen; Serverbestand neu laden.");
            }
          } catch (error) {
            setNeedsRefresh(true);
            setServerError("Bestellanlage nicht bestätigt. Vor einer erneuten Anlage Serverbestand prüfen.");
            throw error;
          } finally {
            setMutation(null);
          }
        }} />
      ) : null}
      {invoiceOrder && canWrite ? (
        <ServerSupplierInvoiceDialog
          key={`${invoiceOrder.id}-${invoiceOrder.version}`}
          order={invoiceOrder}
          invoices={overview.supplierInvoices}
          onClose={() => setInvoiceOrder(null)}
          onSave={async (input, original) => {
            if (busy) throw new Error("procurement_refresh_required");
            setMutation(`create-invoice-${invoiceOrder.id}`);
            setServerError(null);
            try {
              const { procurementApi } = await import("@/services/api/procurement.api");
              const created = await procurementApi.createSupplierInvoice(input);
              await procurementApi.uploadSupplierInvoiceOriginal(created.id, original);
              setInvoiceOrder(null);
              try {
                onOverviewChange(await procurementApi.getOverview({ retries: 0 }));
              } catch {
                setNeedsRefresh(true);
                setServerError("Rechnung gespeichert, Übersicht nicht aktualisiert. Nicht erneut erfassen; Serverbestand neu laden.");
              }
            } catch (error) {
              setNeedsRefresh(true);
              setServerError("Rechnungserfassung nicht bestätigt. Vor einer erneuten Erfassung Serverbestand und Rechnungsnummer prüfen.");
              throw error;
            } finally {
              setMutation(null);
            }
          }}
        />
      ) : null}
      {view === "operations" && <ServerDeliveryNotesPanel runtimeMode={runtimeMode} currentUserRole={currentUserRole} />}
    </div>
  );
}

export default function OperationsBoard({
  projects,
  customers,
  costCenters,
  purchaseOrders,
  goodsReceipts,
  supplierInvoices,
  deliveryNotes,
  roleProfiles,
  currentUserName,
  currentUserRole,
  printSettings,
  onCreatePurchaseOrder,
  onTransitionPurchaseOrder,
  onRecordGoodsReceipt,
  onCreateSupplierInvoice,
  onTransitionSupplierInvoice,
  onCreateDeliveryNote,
  onTransitionDeliveryNote,
  onDownloadDeliveryNote,
}: Props) {
  const today = new Date().toISOString().slice(0, 10);
  const [purchaseScope, setPurchaseScope] = useState<"company" | "project">("project");
  const [serverOverview, setServerOverview] = useState<ProcurementOverviewRecord | null>(null);
  const [serverRuntimeMode, setServerRuntimeMode] = useState<ProcurementRuntimeMode>("local");
  const handleRuntimeChange = useCallback((
    mode: ProcurementRuntimeMode,
    overview: ProcurementOverviewRecord | null,
  ) => {
    setServerRuntimeMode(mode);
    setServerOverview(overview);
  }, []);
  const [purchaseProjectId, setPurchaseProjectId] = useState(projects[0]?.id ?? "");
  const [purchasePhaseId, setPurchasePhaseId] = useState(
    projects[0]?.projectPhases?.[0]?.id ?? "",
  );
  const [purchaseSupplier, setPurchaseSupplier] = useState("");
  const [purchaseCostCenter, setPurchaseCostCenter] = useState(
    () => costCenters.find((center) => center.active && center.scope === "project")?.id ?? "",
  );
  const [purchaseDescription, setPurchaseDescription] = useState("");
  const [purchaseQuantity, setPurchaseQuantity] = useState("1");
  const [purchaseUnit, setPurchaseUnit] = useState("St");
  const [purchaseUnitPrice, setPurchaseUnitPrice] = useState("");
  const [purchaseRequiredDate, setPurchaseRequiredDate] = useState(today);
  const [deliveryProjectId, setDeliveryProjectId] = useState(projects[0]?.id ?? "");
  const selectedDeliveryProject = projects.find((project) => project.id === deliveryProjectId);
  const [deliveryCustomerId, setDeliveryCustomerId] = useState(selectedDeliveryProject?.customerId ?? customers[0]?.id ?? "");
  const [deliveryDescription, setDeliveryDescription] = useState("");
  const [deliveryArticleNumber, setDeliveryArticleNumber] = useState("");
  const [deliveryOrderedQuantity, setDeliveryOrderedQuantity] = useState("1");
  const [deliveryQuantity, setDeliveryQuantity] = useState("1");
  const [deliveryUnit, setDeliveryUnit] = useState("St");
  const [deliveryUnitPrice, setDeliveryUnitPrice] = useState("");
  const [deliveryPrintPrices, setDeliveryPrintPrices] = useState(false);
  const [deliveryDate, setDeliveryDate] = useState(today);
  const [deliveryRecipient, setDeliveryRecipient] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [localAcceptanceNoteId, setLocalAcceptanceNoteId] = useState<string | null>(null);
  const [localAcceptanceRecipient, setLocalAcceptanceRecipient] = useState("");
  const [localAcceptanceSignature, setLocalAcceptanceSignature] = useState<string | null>(null);
  const [receiptOrderId, setReceiptOrderId] = useState<string | null>(null);
  const [receiptQuantities, setReceiptQuantities] = useState<Record<string, string>>({});
  const [supplierDeliveryNoteNumber, setSupplierDeliveryNoteNumber] = useState("");
  const eligibleInvoiceOrders = purchaseOrders.filter((order) =>
    ["ordered", "partially_received", "received"].includes(order.status),
  );
  const [invoiceOrderId, setInvoiceOrderId] = useState(eligibleInvoiceOrders[0]?.id ?? "");
  const selectedInvoiceOrder = purchaseOrders.find((order) => order.id === invoiceOrderId);
  const [invoiceLineId, setInvoiceLineId] = useState(selectedInvoiceOrder?.lines[0]?.id ?? "");
  const selectedInvoiceLine = selectedInvoiceOrder?.lines.find((line) => line.id === invoiceLineId);
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState("");
  const [supplierInvoiceQuantity, setSupplierInvoiceQuantity] = useState("");
  const [supplierInvoiceUnitPrice, setSupplierInvoiceUnitPrice] = useState("");
  const [supplierInvoiceDate, setSupplierInvoiceDate] = useState(today);
  const [supplierInvoiceDueDate, setSupplierInvoiceDueDate] = useState(today);

  const can = (permission: Parameters<typeof hasOperationsPermission>[2]) =>
    hasOperationsPermission(roleProfiles, currentUserRole, permission);
  const openOrders = purchaseOrders.filter(
    (order) => !["received", "cancelled"].includes(order.status),
  );
  const lateOrders = openOrders.filter(
    (order) => order.requiredDate < today && order.status !== "draft",
  );
  const openDeliveries = deliveryNotes.filter(
    (note) => !["accepted", "cancelled"].includes(note.status),
  );
  const projectNames = useMemo(
    () => new Map(projects.map((project) => [project.id, project.title])),
    [projects],
  );
  const customerNames = useMemo(
    () => new Map(customers.map((customer) => [customer.id, customer.title])),
    [customers],
  );
  const selectedPurchaseProject = projects.find(
    (project) => project.id === purchaseProjectId,
  );
  const priceBenchmarks = useMemo(
    () => buildPurchasePriceBenchmarks(purchaseOrders),
    [purchaseOrders],
  );
  const receiptOrder = purchaseOrders.find((order) => order.id === receiptOrderId);
  const invoiceMatches = useMemo(
    () => new Map(supplierInvoices.map((invoice) => [
      invoice.id,
      buildSupplierInvoiceMatch(
        invoice,
        purchaseOrders.find((order) => order.id === invoice.purchaseOrderId),
        supplierInvoices,
      ),
    ])),
    [purchaseOrders, supplierInvoices],
  );
  const blockedSupplierInvoiceCount = supplierInvoices.filter(
    (invoice) =>
      invoice.status !== "rejected" &&
      invoiceMatches.get(invoice.id)?.status === "blocked",
  ).length;

  const submitPurchase = (event: FormEvent) => {
    event.preventDefault();
    const quantity = Number(purchaseQuantity.replace(",", "."));
    const unitPrice = Number(purchaseUnitPrice.replace(",", "."));
    if (!purchaseSupplier.trim() || !purchaseDescription.trim() || quantity <= 0 || unitPrice < 0) return;
    const created = onCreatePurchaseOrder({
      scope: purchaseScope,
      projectId: purchaseScope === "project" ? purchaseProjectId : undefined,
      costCenterId: purchaseCostCenter,
      supplierName: purchaseSupplier.trim(),
      priority: "medium",
      requiredDate: purchaseRequiredDate,
      deliveryAddress: "",
      requestedBy: currentUserName,
      notes: "",
      line: {
        description: purchaseDescription.trim(),
        quantity,
        unit: purchaseUnit.trim() || "St",
        unitPrice: Number.isFinite(unitPrice) ? Math.max(0, unitPrice) : 0,
        projectPhaseId: purchaseScope === "project" && purchasePhaseId
          ? purchasePhaseId
          : undefined,
      },
    });
    if (created) {
      setPurchaseSupplier("");
      setPurchaseDescription("");
      setPurchaseQuantity("1");
      setPurchaseUnitPrice("");
    }
  };

  const submitDelivery = (event: FormEvent) => {
    event.preventDefault();
    const orderedQuantity = Number(deliveryOrderedQuantity.replace(",", "."));
    const quantity = Number(deliveryQuantity.replace(",", "."));
    const unitPrice = deliveryUnitPrice.trim() ? Number(deliveryUnitPrice.replace(",", ".")) : undefined;
    if (!deliveryProjectId || !deliveryCustomerId || !deliveryDescription.trim() || orderedQuantity <= 0 || quantity <= 0 || quantity > orderedQuantity || (unitPrice !== undefined && (!Number.isFinite(unitPrice) || unitPrice < 0))) return;
    const created = onCreateDeliveryNote({
      projectId: deliveryProjectId,
      customerId: deliveryCustomerId,
      deliveryDate,
      recipientName: deliveryRecipient.trim(),
      deliveryAddress: deliveryAddress.trim(),
      orderReference: "",
      notes: "",
      line: {
        articleNumber: deliveryArticleNumber.trim() || undefined,
        description: deliveryDescription.trim(),
        quantity: orderedQuantity,
        deliveredQuantity: quantity,
        unitPriceSnapshot: unitPrice,
        currencySnapshot: "EUR",
        unit: deliveryUnit.trim() || "St",
      },
    });
    if (created) {
      setDeliveryDescription("");
      setDeliveryArticleNumber("");
      setDeliveryOrderedQuantity("1");
      setDeliveryQuantity("1");
      setDeliveryUnitPrice("");
    }
  };

  const openGoodsReceipt = (order: PurchaseOrder) => {
    setReceiptOrderId(order.id);
    setSupplierDeliveryNoteNumber("");
    setReceiptQuantities(Object.fromEntries(order.lines.map((line) => [
      line.id,
      String(Math.max(0, line.quantity - line.receivedQuantity)),
    ])));
  };

  const submitGoodsReceipt = () => {
    if (!receiptOrder) return;
    const created = onRecordGoodsReceipt({
      purchaseOrderId: receiptOrder.id,
      supplierDeliveryNoteNumber,
      receivedBy: currentUserName,
      notes: "",
      lines: receiptOrder.lines.flatMap((line) => {
        const quantity = Number((receiptQuantities[line.id] ?? "").replace(",", "."));
        return Number.isFinite(quantity) && quantity > 0
          ? [{ purchaseOrderLineId: line.id, quantity }]
          : [];
      }),
    });
    if (created) setReceiptOrderId(null);
  };

  const submitSupplierInvoice = (event: FormEvent) => {
    event.preventDefault();
    if (!selectedInvoiceOrder || !selectedInvoiceLine) return;
    const quantity = Number(supplierInvoiceQuantity.replace(",", "."));
    const unitPrice = Number(supplierInvoiceUnitPrice.replace(",", "."));
    if (!supplierInvoiceNumber.trim() || quantity <= 0 || unitPrice < 0) return;
    const created = onCreateSupplierInvoice({
      number: supplierInvoiceNumber,
      purchaseOrderId: selectedInvoiceOrder.id,
      invoiceDate: supplierInvoiceDate,
      dueDate: supplierInvoiceDueDate,
      taxRate: 19,
      createdBy: currentUserName,
      line: {
        purchaseOrderLineId: selectedInvoiceLine.id,
        quantity,
        unitPrice,
      },
    });
    if (created) {
      setSupplierInvoiceNumber("");
      setSupplierInvoiceQuantity("");
      setSupplierInvoiceUnitPrice("");
    }
  };

  if (serverRuntimeMode === "server-unavailable") {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h1 className="text-2xl font-semibold">Einkauf und Lieferungen</h1><p className="text-sm text-muted-foreground">Zentraler Schreibbetrieb vorübergehend gesperrt.</p></div>
          <ProcurementMigrationPilot currentUserRole={currentUserRole} purchaseOrders={purchaseOrders} goodsReceipts={goodsReceipts} supplierInvoices={supplierInvoices} onRuntimeChange={handleRuntimeChange} />
        </div>
        <Card className="border-rose-300 bg-rose-50"><CardContent className="p-6 text-rose-950"><p className="font-medium">Server nicht erreichbar – keine lokale Ersatzbuchung</p><p className="mt-1 text-sm">Der zentrale Bestand ist führend. Damit keine Doppel- oder Fehlbuchungen entstehen, bleiben alle Einkaufsaktionen bis zur Verbindung gesperrt.</p></CardContent></Card>
      </div>
    );
  }

  if (serverOverview) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">Einkauf und Lieferungen</h1>
            <p className="text-sm text-muted-foreground">Zentraler, mandantengetrennter Einkaufsbestand.</p>
          </div>
          <ProcurementMigrationPilot
            currentUserRole={currentUserRole}
            purchaseOrders={purchaseOrders}
            goodsReceipts={goodsReceipts}
            supplierInvoices={supplierInvoices}
            onRuntimeChange={handleRuntimeChange}
          />
        </div>
        <ServerProcurementView
          overview={serverOverview}
          runtimeMode={serverRuntimeMode}
          currentUserRole={currentUserRole}
          printSettings={printSettings}
          onOverviewChange={setServerOverview}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Einkauf und Lieferungen</h1>
          <p className="text-sm text-muted-foreground">
            Firmen- und Projektbestellungen, Wareneingänge sowie eigene Lieferscheine in einem Belegfluss.
          </p>
        </div>
        <ProcurementMigrationPilot
          currentUserRole={currentUserRole}
          purchaseOrders={purchaseOrders}
          goodsReceipts={goodsReceipts}
          supplierInvoices={supplierInvoices}
          onRuntimeChange={handleRuntimeChange}
        />
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Offene Bestellungen</p><p className="mt-1 text-2xl font-semibold">{openOrders.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Bestellobligo</p><p className="mt-1 text-2xl font-semibold">{formatAmount(getOpenPurchaseCommitment(purchaseOrders))}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Überfällige Lieferungen</p><p className="mt-1 text-2xl font-semibold text-rose-700">{lateOrders.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Offene Kundenlieferungen</p><p className="mt-1 text-2xl font-semibold">{openDeliveries.length}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Gesperrte Eingangsrechnungen</p><p className="mt-1 text-2xl font-semibold text-rose-700">{blockedSupplierInvoiceCount}</p></CardContent></Card>
      </section>

      <Tabs defaultValue="purchases">
        <TabsList className="grid h-auto w-full grid-cols-3 sm:w-[660px]">
          <TabsTrigger value="purchases"><ShoppingCart className="mr-2 h-4 w-4" />Bestellungen</TabsTrigger>
          <TabsTrigger value="supplier-invoices"><FileSearch className="mr-2 h-4 w-4" />Eingangsrechnungen</TabsTrigger>
          <TabsTrigger value="deliveries"><Truck className="mr-2 h-4 w-4" />Lieferscheine</TabsTrigger>
        </TabsList>

        <TabsContent value="purchases" className="space-y-4">
          {can("purchase.create") ? (
            <Card>
              <CardHeader><CardTitle className="text-base">Neue Bestellung</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={submitPurchase} className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <label className="space-y-1 text-sm font-medium">Verwendung
                    <select className="flex h-10 w-full rounded-md border bg-background px-3" value={purchaseScope} onChange={(event) => { const scope = event.target.value as "company" | "project"; setPurchaseScope(scope); const center = costCenters.find((item) => item.scope === scope && item.active); if (center) setPurchaseCostCenter(center.id); }}>
                      <option value="project">Projekt</option><option value="company">Unternehmen</option>
                    </select>
                  </label>
                  {purchaseScope === "project" ? <label className="space-y-1 text-sm font-medium">Projekt
                    <select required className="flex h-10 w-full rounded-md border bg-background px-3" value={purchaseProjectId} onChange={(event) => { const projectId = event.target.value; setPurchaseProjectId(projectId); setPurchasePhaseId(projects.find((project) => project.id === projectId)?.projectPhases?.[0]?.id ?? ""); }}>{projects.map((project) => <option key={project.id} value={project.id}>{project.id} · {project.title}</option>)}</select>
                  </label> : null}
                  {purchaseScope === "project" && selectedPurchaseProject?.projectPhases?.length ? <label className="space-y-1 text-sm font-medium">Projektphase
                    <select className="flex h-10 w-full rounded-md border bg-background px-3" value={purchasePhaseId} onChange={(event) => setPurchasePhaseId(event.target.value)}>{selectedPurchaseProject.projectPhases.map((phase) => <option key={phase.id} value={phase.id}>{phase.name}</option>)}</select>
                  </label> : null}
                  <label className="space-y-1 text-sm font-medium">Kostenstelle
                    <select required className="flex h-10 w-full rounded-md border bg-background px-3" value={purchaseCostCenter} onChange={(event) => setPurchaseCostCenter(event.target.value)}>{costCenters.filter((center) => center.active && center.scope === purchaseScope).map((center) => <option key={center.id} value={center.id}>{center.id} · {center.name}</option>)}</select>
                  </label>
                  <label className="space-y-1 text-sm font-medium">Lieferant<Input required value={purchaseSupplier} onChange={(event) => setPurchaseSupplier(event.target.value)} /></label>
                  <label className="space-y-1 text-sm font-medium md:col-span-2">Position<Input required value={purchaseDescription} onChange={(event) => setPurchaseDescription(event.target.value)} /></label>
                  <label className="space-y-1 text-sm font-medium">Menge<Input required type="number" min="0.001" step="0.001" value={purchaseQuantity} onChange={(event) => setPurchaseQuantity(event.target.value)} /></label>
                  <label className="space-y-1 text-sm font-medium">Einheit<Input required value={purchaseUnit} onChange={(event) => setPurchaseUnit(event.target.value)} /></label>
                  <label className="space-y-1 text-sm font-medium">Einzelpreis netto<Input required type="number" min="0" step="0.01" value={purchaseUnitPrice} onChange={(event) => setPurchaseUnitPrice(event.target.value)} /></label>
                  <label className="space-y-1 text-sm font-medium">Benötigt am<Input required type="date" value={purchaseRequiredDate} onChange={(event) => setPurchaseRequiredDate(event.target.value)} /></label>
                  <div className="flex items-end"><Button type="submit"><Plus className="mr-2 h-4 w-4" />Bestellung anlegen</Button></div>
                </form>
              </CardContent>
            </Card>
          ) : null}

          <Card><CardHeader><CardTitle className="text-base">Bestellübersicht</CardTitle></CardHeader><CardContent className="space-y-3">
            {purchaseOrders.length ? purchaseOrders.map((order) => {
              const action = nextPurchaseAction(order.status);
              const actionAllowed = action && (action.status === "approved" ? can("purchase.approve") : can("purchase.create"));
              const canReceive = can("purchase.receive") && ["ordered", "partially_received"].includes(order.status);
              return <div key={order.id} className="grid gap-3 rounded-md border p-4 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-center">
                <div><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{order.number} · {order.supplierName}</p><Badge variant="outline">{purchaseStatusLabels[order.status]}</Badge></div><p className="text-sm text-muted-foreground">{order.scope === "project" ? `${order.projectId} · ${projectNames.get(order.projectId ?? "") ?? "Projekt"}` : "Unternehmensbestellung"} · benötigt {order.requiredDate}</p><p className="text-sm">{order.lines.map((line) => `${line.description}: ${line.receivedQuantity}/${line.quantity} ${line.unit} geliefert`).join(", ")}</p></div>
                <p className="font-semibold">{formatAmount(getPurchaseOrderNet(order))}</p>
                <div className="flex flex-wrap justify-end gap-2">{action && actionAllowed ? <Button size="sm" variant="outline" onClick={() => onTransitionPurchaseOrder(order.id, action.status)}><ClipboardCheck className="mr-2 h-4 w-4" />{action.label}</Button> : null}{canReceive ? <Button size="sm" variant="outline" onClick={() => openGoodsReceipt(order)}><PackageCheck className="mr-2 h-4 w-4" />Wareneingang buchen</Button> : !action || !actionAllowed ? <span className="self-center text-xs text-muted-foreground">Kein nächster Schritt verfügbar</span> : null}</div>
              </div>;
            }) : <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">Noch keine Bestellungen vorhanden.</p>}
          </CardContent></Card>
          {goodsReceipts.length ? <Card><CardHeader><CardTitle className="text-base">Letzte Wareneingänge</CardTitle></CardHeader><CardContent className="space-y-2">{goodsReceipts.slice(0, 5).map((receipt) => <div key={receipt.id} className="flex flex-wrap justify-between gap-2 rounded-md border p-3 text-sm"><span className="font-medium">{receipt.number} · {purchaseOrders.find((order) => order.id === receipt.purchaseOrderId)?.number}</span><span className="text-muted-foreground">{receipt.supplierDeliveryNoteNumber || "ohne Lieferantenschein"} · {receipt.receivedBy}</span></div>)}</CardContent></Card> : null}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base"><History className="h-4 w-4" />Reale Einkaufspreise</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-3 text-sm text-muted-foreground">
                Gewichtete Vergleichspreise entstehen ausschließlich aus tatsächlich gebuchten Wareneingängen.
              </p>
              {priceBenchmarks.length ? (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full min-w-[760px] text-sm" aria-label="Preiswissen aus Wareneingängen">
                    <thead className="bg-muted text-left"><tr><th className="p-3">Material / Leistung</th><th className="p-3">Letzter Preis</th><th className="p-3">Gewichteter Ø</th><th className="p-3">Spanne</th><th className="p-3">Datenbasis</th></tr></thead>
                    <tbody>{priceBenchmarks.map((benchmark) => <tr key={benchmark.key} className="border-t"><td className="p-3 font-medium">{benchmark.description}<span className="block text-xs font-normal text-muted-foreground">zuletzt {benchmark.latestSupplierName}</span></td><td className="p-3">{formatAmount(benchmark.latestUnitPrice)} / {benchmark.unit}</td><td className="p-3">{formatAmount(benchmark.averageUnitPrice)} / {benchmark.unit}</td><td className="p-3">{formatAmount(benchmark.minimumUnitPrice)}–{formatAmount(benchmark.maximumUnitPrice)}</td><td className="p-3">{benchmark.sampleCount} Wareneingang/-gänge · {benchmark.supplierCount} Lieferant(en)</td></tr>)}</tbody>
                  </table>
                </div>
              ) : <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">Noch keine gebuchten Wareneingänge für belastbare Vergleichspreise.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="supplier-invoices" className="space-y-4">
          {can("supplier_invoice.create") ? <Card><CardHeader><CardTitle className="text-base">Lieferantenrechnung erfassen</CardTitle></CardHeader><CardContent>
            <form onSubmit={submitSupplierInvoice} className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-1 text-sm font-medium">Bestellung<select aria-label="Bestellung für Lieferantenrechnung" required className="flex h-10 w-full rounded-md border bg-background px-3" value={invoiceOrderId} onChange={(event) => { const orderId = event.target.value; const order = purchaseOrders.find((item) => item.id === orderId); setInvoiceOrderId(orderId); setInvoiceLineId(order?.lines[0]?.id ?? ""); setSupplierInvoiceQuantity(""); setSupplierInvoiceUnitPrice(order?.lines[0] ? String(order.lines[0].unitPrice) : ""); }}><option value="">Bestellung wählen</option>{eligibleInvoiceOrders.map((order) => <option key={order.id} value={order.id}>{order.number} · {order.supplierName}</option>)}</select></label>
              <label className="space-y-1 text-sm font-medium">Bestellposition<select aria-label="Bestellposition für Lieferantenrechnung" required className="flex h-10 w-full rounded-md border bg-background px-3" value={invoiceLineId} onChange={(event) => { const lineId = event.target.value; const line = selectedInvoiceOrder?.lines.find((item) => item.id === lineId); setInvoiceLineId(lineId); setSupplierInvoiceUnitPrice(line ? String(line.unitPrice) : ""); }}>{selectedInvoiceOrder?.lines.map((line) => <option key={line.id} value={line.id}>{line.description}</option>)}</select></label>
              <label className="space-y-1 text-sm font-medium">Rechnungsnummer<Input required value={supplierInvoiceNumber} onChange={(event) => setSupplierInvoiceNumber(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium">Rechnungsdatum<Input required type="date" value={supplierInvoiceDate} onChange={(event) => setSupplierInvoiceDate(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium">Fällig am<Input required type="date" value={supplierInvoiceDueDate} onChange={(event) => setSupplierInvoiceDueDate(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium">Rechnungsmenge<Input required type="number" min="0.001" step="0.001" value={supplierInvoiceQuantity} onChange={(event) => setSupplierInvoiceQuantity(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium">Einzelpreis netto<Input required type="number" min="0" step="0.01" value={supplierInvoiceUnitPrice} onChange={(event) => setSupplierInvoiceUnitPrice(event.target.value)} /></label>
              <div className="flex items-end"><Button type="submit"><FileSearch className="mr-2 h-4 w-4" />Prüfung anlegen</Button></div>
            </form>
          </CardContent></Card> : null}
          <Card><CardHeader><CardTitle className="text-base">Drei-Wege-Prüfung</CardTitle></CardHeader><CardContent className="space-y-3">
            {supplierInvoices.length ? supplierInvoices.map((invoice) => {
              const match = invoiceMatches.get(invoice.id)!;
              const nextStatus = invoice.status === "pending_review" ? "approved" as const : invoice.status === "approved" ? "paid" as const : null;
              const permitted = nextStatus === "approved" ? can("supplier_invoice.approve") : nextStatus === "paid" ? can("supplier_invoice.pay") : false;
              return <div key={invoice.id} className="grid gap-3 rounded-md border p-4 xl:grid-cols-[minmax(0,1fr)_auto_auto] xl:items-center"><div><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{invoice.number} · {invoice.supplierName}</p><Badge variant="outline">{supplierInvoiceStatusLabels[invoice.status]}</Badge><Badge variant={match.status === "blocked" ? "destructive" : match.status === "review_required" ? "secondary" : "outline"}>{match.status === "blocked" ? "Zahlung gesperrt" : match.status === "review_required" ? "Abweichung prüfen" : "Abgleich stimmt"}</Badge></div><p className="text-sm text-muted-foreground">{purchaseOrders.find((order) => order.id === invoice.purchaseOrderId)?.number} · fällig {invoice.dueDate}</p><p className="text-sm">{match.lines.map((line) => line.reason).join(" · ")}</p></div><div className="text-right"><p className="font-semibold">{formatAmount(getSupplierInvoiceNet(invoice))}</p><p className="text-xs text-muted-foreground">Abweichung {formatAmount(match.varianceNet)}</p></div>{nextStatus && permitted ? <Button size="sm" variant="outline" disabled={nextStatus === "approved" && match.status === "blocked"} onClick={() => onTransitionSupplierInvoice(invoice.id, nextStatus)}>{nextStatus === "approved" ? "Rechnung freigeben" : "Als bezahlt markieren"}</Button> : <span className="text-xs text-muted-foreground">Keine Aktion verfügbar</span>}</div>;
            }) : <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">Noch keine Lieferantenrechnungen erfasst.</p>}
          </CardContent></Card>
        </TabsContent>

        <TabsContent value="deliveries" className="space-y-4">
          {can("delivery.create") ? <Card><CardHeader><CardTitle className="text-base">Neuer eigener Lieferschein</CardTitle></CardHeader><CardContent>
            <form onSubmit={submitDelivery} className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-1 text-sm font-medium">Projekt<select required className="flex h-10 w-full rounded-md border bg-background px-3" value={deliveryProjectId} onChange={(event) => { const projectId = event.target.value; setDeliveryProjectId(projectId); const project = projects.find((item) => item.id === projectId); if (project?.customerId) setDeliveryCustomerId(project.customerId); }}><option value="">Projekt wählen</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.id} · {project.title}</option>)}</select></label>
              <label className="space-y-1 text-sm font-medium">Kunde<select required className="flex h-10 w-full rounded-md border bg-background px-3" value={deliveryCustomerId} onChange={(event) => setDeliveryCustomerId(event.target.value)}><option value="">Kunde wählen</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.title}</option>)}</select></label>
              <label className="space-y-1 text-sm font-medium">Lieferdatum<Input required type="date" value={deliveryDate} onChange={(event) => setDeliveryDate(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium">Empfänger<Input value={deliveryRecipient} onChange={(event) => setDeliveryRecipient(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium">Artikelnummer<Input value={deliveryArticleNumber} onChange={(event) => setDeliveryArticleNumber(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium md:col-span-2">Position<Input required value={deliveryDescription} onChange={(event) => setDeliveryDescription(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium">Bestellmenge<Input required type="number" min="0.001" step="0.001" value={deliveryOrderedQuantity} onChange={(event) => setDeliveryOrderedQuantity(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium">Aktuelle Liefermenge<Input required type="number" min="0.001" max={deliveryOrderedQuantity} step="0.001" value={deliveryQuantity} onChange={(event) => setDeliveryQuantity(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium">Einheit<Input required value={deliveryUnit} onChange={(event) => setDeliveryUnit(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium">Einzelpreis netto (optional)<Input type="number" min="0" step="0.01" value={deliveryUnitPrice} onChange={(event) => setDeliveryUnitPrice(event.target.value)} /></label>
              <label className="space-y-1 text-sm font-medium md:col-span-2">Lieferadresse<Input value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} /></label>
              <div className="flex items-end"><Button type="submit"><Plus className="mr-2 h-4 w-4" />Lieferschein anlegen</Button></div>
            </form>
          </CardContent></Card> : null}

          <Card><CardHeader className="flex flex-row items-center justify-between gap-3"><CardTitle className="text-base">Lieferscheinübersicht</CardTitle>{currentUserRole !== "Team" ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={deliveryPrintPrices} onChange={(event) => setDeliveryPrintPrices(event.target.checked)} /> Preise im Ausdruck</label> : null}</CardHeader><CardContent className="space-y-3">
            {deliveryNotes.length ? deliveryNotes.map((note) => {
              const action = nextDeliveryAction(note.status);
              const actionAllowed = action && (action.status === "released" ? can("delivery.release") : action.status === "accepted" ? can("delivery.accept") : can("delivery.create"));
              const mayPrintPrices = deliveryPrintPrices && currentUserRole !== "Team";
              return <div key={note.id} className="grid gap-3 rounded-md border p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"><div><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{note.number} · {projectNames.get(note.projectId) ?? note.projectId}</p><Badge variant="outline">{deliveryStatusLabels[note.status]}</Badge></div><p className="text-sm text-muted-foreground">{customerNames.get(note.customerId) ?? note.customerId} · Lieferung {note.deliveryDate}{note.acceptanceRecipient ? ` · angenommen von ${note.acceptanceRecipient}` : ""}</p><p className="text-sm">{note.lines.map((line) => { const delivered = line.deliveredQuantity ?? line.quantity; return `${line.description}: ${line.quantity} ${line.unit} bestellt · ${delivered} ${line.unit} geliefert · ${Math.max(0, line.quantity - delivered)} ${line.unit} Rest`; }).join(" | ")}</p>{note.acceptanceSignatureSha256 ? <p className="text-xs text-emerald-700">Digital unterschrieben · Prüfsumme {note.acceptanceSignatureSha256.slice(0, 12)}…</p> : null}</div><div className="flex flex-wrap justify-end gap-2"><Button size="sm" variant="outline" onClick={() => void onDownloadDeliveryNote(note.id, mayPrintPrices)}><Download className="mr-2 h-4 w-4" />PDF {mayPrintPrices ? "mit Preisen" : "ohne Preise"}</Button>{action && actionAllowed ? <Button size="sm" variant="outline" onClick={() => { if (action.status === "accepted") { setLocalAcceptanceNoteId(note.id); setLocalAcceptanceRecipient(note.recipientName || ""); setLocalAcceptanceSignature(null); } else onTransitionDeliveryNote(note.id, action.status); }}><CheckCircle2 className="mr-2 h-4 w-4" />{action.label}</Button> : <span className="self-center text-xs text-muted-foreground">Kein nächster Schritt verfügbar</span>}</div></div>;
            }) : <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">Noch keine eigenen Lieferscheine vorhanden.</p>}
          </CardContent></Card>
        </TabsContent>
      </Tabs>
      <Dialog open={Boolean(receiptOrder)} onOpenChange={(open) => !open && setReceiptOrderId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Wareneingang buchen</DialogTitle><DialogDescription>Nur tatsächlich eingetroffene Mengen erfassen. Die Buchung aktualisiert Obligo und Projekt-Istkosten.</DialogDescription></DialogHeader>
          {receiptOrder ? <div className="space-y-3"><label className="space-y-1 text-sm font-medium">Lieferantenschein<Input value={supplierDeliveryNoteNumber} onChange={(event) => setSupplierDeliveryNoteNumber(event.target.value)} placeholder="z. B. LS-4711" /></label>{receiptOrder.lines.map((line) => <label key={line.id} className="block space-y-1 text-sm font-medium">{line.description} · offen {(line.quantity - line.receivedQuantity).toLocaleString("de-DE")} {line.unit}<Input type="number" min="0" max={line.quantity - line.receivedQuantity} step="0.001" value={receiptQuantities[line.id] ?? ""} onChange={(event) => setReceiptQuantities((current) => ({ ...current, [line.id]: event.target.value }))} /></label>)}</div> : null}
          <DialogFooter><Button variant="outline" onClick={() => setReceiptOrderId(null)}>Abbrechen</Button><Button onClick={submitGoodsReceipt}>Wareneingang buchen</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(localAcceptanceNoteId)} onOpenChange={(open) => { if (!open) { setLocalAcceptanceNoteId(null); setLocalAcceptanceSignature(null); } }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Lieferschein annehmen</DialogTitle><DialogDescription>Name und Unterschrift werden mit Zeitpunkt und Benutzer im Beleg gespeichert. Auf dem Smartphone kann direkt mit Finger oder Stift unterschrieben werden.</DialogDescription></DialogHeader>
          <label className="space-y-1 text-sm font-medium">Tatsächlicher Empfänger<Input value={localAcceptanceRecipient} onChange={(event) => setLocalAcceptanceRecipient(event.target.value)} placeholder="Vor- und Nachname" /></label>
          <div><p className="mb-1 text-sm font-medium">Unterschrift des Empfängers</p><SignaturePad onSave={setLocalAcceptanceSignature} /></div>
          <DialogFooter><Button variant="outline" onClick={() => { setLocalAcceptanceNoteId(null); setLocalAcceptanceSignature(null); }}>Abbrechen</Button><Button disabled={!localAcceptanceRecipient.trim() || !localAcceptanceSignature} onClick={() => { if (!localAcceptanceNoteId || !localAcceptanceSignature) return; if (onTransitionDeliveryNote(localAcceptanceNoteId, "accepted", { recipientName: localAcceptanceRecipient.trim(), signatureDataUrl: localAcceptanceSignature })) { setLocalAcceptanceNoteId(null); setLocalAcceptanceSignature(null); } }}>Verbindlich annehmen</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
