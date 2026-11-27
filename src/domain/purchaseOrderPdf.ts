import type { LocalPdfDocument, LocalPdfLayout } from "@/domain/localPdfExport";
import type {
  ProcurementOrderRecord,
  ProcurementOrderStatus,
} from "@/services/api/procurement.api";

const statusLabels: Record<ProcurementOrderStatus, string> = {
  DRAFT: "Entwurf",
  PENDING_APPROVAL: "Zur Freigabe",
  APPROVED: "Freigegeben",
  REJECTED: "Abgelehnt",
  ORDERED: "Bestellt",
  PARTIALLY_RECEIVED: "Teilweise geliefert",
  RECEIVED: "Vollständig geliefert",
  CANCELLED: "Storniert",
};

function formatDate(value: string | null | undefined) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("de-DE");
}

function formatNumber(value: string | number) {
  const number = Number(value);
  return Number.isFinite(number)
    ? number.toLocaleString("de-DE", { maximumFractionDigits: 3 })
    : String(value);
}

function formatMoney(value: string | number, currency: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return `${value} ${currency}`;
  try {
    return new Intl.NumberFormat("de-DE", {
      style: "currency",
      currency,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString("de-DE", { minimumFractionDigits: 2 })} ${currency}`;
  }
}

function formatPostalAddress(value: string | null | undefined, entityName?: string) {
  const lines = (value ?? "").split(/\r?\n|[,;]/).map((line) => line.trim()).filter(Boolean);
  if (entityName && lines[0]?.localeCompare(entityName.trim(), "de", { sensitivity: "base" }) === 0) lines.shift();
  return lines.join("\n");
}

function getNotice(order: ProcurementOrderRecord) {
  if (order.status === "DRAFT" || order.status === "PENDING_APPROVAL") {
    return `NICHT FREIGEGEBEN – Dieser Entwurf ist kein Versandbeleg. Stand: Serverrevision ${order.version}.`;
  }
  if (order.status === "REJECTED") {
    return `ABGELEHNT – Diese Bestellung darf nicht an den Lieferanten versendet oder ausgeführt werden. Stand: Serverrevision ${order.version}.`;
  }
  if (order.status === "CANCELLED") {
    return `STORNIERT – Diese Bestellung ist nicht mehr auszuführen. Stand: Serverrevision ${order.version}.`;
  }
  if (order.status === "APPROVED") {
    return `FREIGEGEBEN – Die Bestellung ist intern freigegeben, aber noch nicht als bestellt markiert. Stand: Serverrevision ${order.version}.`;
  }
  return `Dieses Dokument wurde aus dem aktuellen zentralen Serverbestand der Bestellung erzeugt. Stand: Serverrevision ${order.version}.`;
}

export function buildPurchaseOrderPdfDocument(
  order: ProcurementOrderRecord,
  relatedOrders: ProcurementOrderRecord[],
  layout: LocalPdfLayout,
): LocalPdfDocument {
  const parent = order.parentOrderId
    ? relatedOrders.find((candidate) => candidate.id === order.parentOrderId)
    : undefined;
  const followUps = relatedOrders.filter((candidate) => candidate.parentOrderId === order.id);
  const supplier = order.supplier;
  const statusPrefix = order.status === "CANCELLED"
    ? "STORNIERT · "
    : order.status === "REJECTED"
      ? "ABGELEHNT · "
      : order.status === "DRAFT" || order.status === "PENDING_APPROVAL"
        ? "ENTWURF · "
        : "";
  const letterheadLines = layout.letterhead.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const companyName = letterheadLines[0] || "Firma";
  const companyAddress = formatPostalAddress(letterheadLines.slice(1).join("\n"));

  return {
    type: "Bestellung",
    id: order.number,
    title: `${statusPrefix}${supplier?.name ?? "Lieferant"}`,
    subtitle: order.projectId ? `Projektbestellung · ${order.projectId}` : "Firmenbestellung",
    layout,
    businessHeader: {
      companyName,
      companyAddress,
      senderLine: [companyName, companyAddress.replace(/\r?\n/g, " - ")].filter(Boolean).join(" - "),
      recipientName: supplier?.name ?? "Lieferant",
      recipientAddress: formatPostalAddress(supplier?.address, supplier?.name),
      recipientContact: supplier?.contactPerson ? `z. Hd. ${supplier.contactPerson}` : undefined,
      metadata: [
        { label: "Bestell-Nr.", value: order.number },
        { label: "Lieferanten-Nr.", value: supplier?.code ?? "-" },
        { label: "Datum", value: formatDate(order.orderDate) ?? "-" },
        { label: "Liefertermin", value: formatDate(order.expectedDate) ?? "-" },
      ],
      projectLine: [order.projectId ? `Projekt: ${order.projectId}` : "Allgemeine Firmenbestellung", `Status: ${statusLabels[order.status]}`, order.costCenter ? `Kostenstelle: ${order.costCenter}` : undefined].filter(Boolean).join(" · "),
      intro: "Hiermit bestellen wir zu den vereinbarten Bedingungen folgende Waren und Leistungen:",
      footerColumns: [
        [companyName, ...companyAddress.split(/\r?\n/)].filter(Boolean),
        layout.footer.split(/\r?\n|\|/).map((line) => line.trim()).filter(Boolean),
      ],
    },
    sections: [
      {
        title: "Bestelldaten",
        rows: [
          { label: "Bestellnummer", value: order.number },
          { label: "Revision", value: String(order.version) },
          { label: "Status", value: statusLabels[order.status] },
          { label: "Bestelldatum", value: formatDate(order.orderDate) },
          { label: "Liefertermin", value: formatDate(order.expectedDate) },
          { label: "Priorität", value: order.priority },
          { label: "Kostenstelle", value: order.costCenter },
          { label: "Angefordert von", value: order.requestedBy },
          { label: "Freigegeben von", value: order.approvedBy },
          { label: "Freigegeben am", value: formatDate(order.approvedAt) },
        ],
      },
      {
        title: "Lieferant und Lieferung",
        rows: [
          { label: "Lieferant", value: supplier?.name },
          { label: "Lieferantennummer", value: supplier?.code },
          { label: "Ansprechpartner", value: supplier?.contactPerson },
          { label: "E-Mail", value: supplier?.email },
          { label: "Telefon", value: supplier?.phone },
          { label: "Lieferantenadresse", value: supplier?.address },
          { label: "Zahlungsbedingungen", value: supplier?.paymentTerms },
          { label: "Lieferadresse", value: order.deliveryAddress },
        ],
      },
      {
        title: "Bestellbezug",
        rows: [
          { label: "Zuordnung", value: order.projectId ? `Projekt ${order.projectId}` : "Allgemein / Firma" },
          { label: "Ausgangsbestellung", value: parent?.number ?? (order.parentOrderId || undefined) },
          { label: "Nachbestellungen", value: followUps.length ? followUps.map((item) => item.number).join(", ") : undefined },
        ],
      },
      {
        title: "Positionen",
        rows: order.lines.map((line, index) => {
          const quantity = formatNumber(line.quantity);
          const unit = line.inventoryItem?.unit ?? "";
          const unitPrice = formatMoney(line.unitPrice, order.currency);
          const sku = line.inventoryItem?.sku ? ` (${line.inventoryItem.sku})` : "";
          return {
            label: `${index + 1}. ${quantity} ${unit} × ${unitPrice}`.trim(),
            value: `${line.inventoryItem?.name ?? line.inventoryItemId}${sku} · ${formatMoney(line.totalPrice, order.currency)}`,
          };
        }),
      },
      {
        title: "Summe",
        rows: [{ label: "Nettogesamt", value: formatMoney(order.totalAmount, order.currency) }],
      },
      {
        title: "Hinweise",
        rows: [{ label: "Bemerkung", value: order.notes }],
      },
    ],
    tables: [{
      title: "Bestellpositionen",
      columns: [
        { key: "position", label: "Pos.", width: 0.06 },
        { key: "article", label: "Art.-Nr.", width: 0.14 },
        { key: "description", label: "Bezeichnung", width: 0.34 },
        { key: "quantity", label: "Menge", width: 0.12, align: "right" },
        { key: "unitPrice", label: "E-Preis", width: 0.16, align: "right" },
        { key: "total", label: "Gesamt", width: 0.18, align: "right" },
      ],
      rows: order.lines.map((line, index) => ({
        position: String(index + 1),
        article: line.inventoryItem?.sku ?? line.inventoryItemId,
        description: line.inventoryItem?.name ?? line.inventoryItemId,
        quantity: `${formatNumber(line.quantity)} ${line.inventoryItem?.unit ?? ""}`.trim(),
        unitPrice: formatMoney(line.unitPrice, order.currency),
        total: formatMoney(line.totalPrice, order.currency),
      })),
    }],
    trailingSections: [
      {
        title: "Bestellsumme",
        rows: [{ label: "Nettogesamt", value: formatMoney(order.totalAmount, order.currency) }],
      },
      {
        title: "Lieferung und Bedingungen",
        rows: [
          { label: "Lieferadresse", value: formatPostalAddress(order.deliveryAddress) },
          { label: "Zahlungsbedingungen", value: supplier?.paymentTerms },
          { label: "Bemerkung", value: order.notes },
        ],
      },
    ],
    notice: getNotice(order),
  };
}
