import type { LocalPdfDocument, LocalPdfLayout } from "@/domain/localPdfExport";
import type { BillingProfile } from "@/components/settings/printSettingsTypes";
import type {
  DeliveryNoteStatus,
  OutgoingDeliveryNote,
} from "@/domain/operations";
import type { WorkspaceItem } from "@/domain/workspace";

const statusLabels: Record<DeliveryNoteStatus, string> = {
  draft: "Entwurf",
  released: "Freigegeben",
  delivered: "Geliefert",
  accepted: "Angenommen",
  cancelled: "Storniert",
};

function formatDocumentDate(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString("de-DE");
}

export function formatPostalAddressBlock(value: string | undefined, entityName?: string) {
  const lines = (value ?? "").split(/\r?\n|[,;]/).map((line) => line.trim()).filter(Boolean);
  if (entityName && lines[0]?.localeCompare(entityName.trim(), "de", { sensitivity: "base" }) === 0) lines.shift();
  return lines.join("\n");
}

export function buildDeliveryNotePdfDocument(
  note: OutgoingDeliveryNote,
  project: WorkspaceItem | undefined,
  customer: WorkspaceItem | undefined,
  layout: LocalPdfLayout,
  includePrices = false,
  billingProfile?: Pick<BillingProfile, "supplierName" | "supplierAddress" | "supplierPhone" | "supplierElectronicAddress" | "supplierTaxId" | "bankName" | "iban" | "bic">,
): LocalPdfDocument {
  const inlinePrices = includePrices && layout.orientation === "portrait";
  const columns = includePrices && !inlinePrices
    ? [
      { key: "position", label: "Pos.", width: 0.04 }, { key: "article", label: "Art.-Nr.", width: 0.1 },
      { key: "description", label: "Bezeichnung", width: 0.27 }, { key: "ordered", label: "Bestellt", width: 0.09, align: "right" as const },
      { key: "delivered", label: "Geliefert", width: 0.09, align: "right" as const }, { key: "remaining", label: "Rest", width: 0.08, align: "right" as const },
      { key: "accepted", label: "Angekommen", width: 0.1, align: "right" as const }, { key: "unitPrice", label: "E-Preis", width: 0.11, align: "right" as const },
      { key: "total", label: "Gesamt", width: 0.12, align: "right" as const },
    ]
    : [
      { key: "position", label: "Pos.", width: 0.05 }, { key: "article", label: "Art.-Nr.", width: 0.12 },
      { key: "description", label: inlinePrices ? "Bezeichnung / Preise" : "Bezeichnung", width: 0.35 }, { key: "ordered", label: "Bestellt", width: 0.12, align: "right" as const },
      { key: "delivered", label: "Geliefert", width: 0.12, align: "right" as const }, { key: "remaining", label: "Rest", width: 0.1, align: "right" as const },
      { key: "accepted", label: "Angekommen", width: 0.14, align: "right" as const },
    ];
  const companyName = billingProfile?.supplierName.trim() || layout.letterhead.split(/\r?\n/)[0]?.trim() || "Firma";
  const companyAddress = formatPostalAddressBlock(
    billingProfile?.supplierAddress.trim() || layout.letterhead.split(/\r?\n/).slice(1).join("\n").trim(),
  );
  return {
    type: "Lieferschein",
    id: note.number,
    title: project?.title ?? note.projectId,
    subtitle: customer?.title,
    layout,
    businessHeader: {
      companyName,
      companyAddress,
      companyContactLines: [
        billingProfile?.supplierPhone ? `Tel.: ${billingProfile.supplierPhone}` : "",
        billingProfile?.supplierElectronicAddress ? `E-Mail: ${billingProfile.supplierElectronicAddress}` : "",
      ].filter(Boolean),
      senderLine: [
        companyName,
        companyAddress.replace(/\r?\n/g, " - "),
      ].filter(Boolean).join(" - "),
      recipientName: customer?.title ?? note.recipientName,
      recipientAddress: formatPostalAddressBlock(note.deliveryAddress || customer?.customerAddress, customer?.title),
      recipientContact: note.recipientName && note.recipientName !== customer?.title ? `z. Hd. ${note.recipientName}` : undefined,
      metadata: [
        { label: "Lieferschein-Nr.", value: note.number },
        { label: "Bestell-Nr.", value: note.orderReference || "–" },
        { label: "Kunden-Nr.", value: customer?.id || note.customerId },
        { label: "Datum", value: formatDocumentDate(note.issueDate) },
      ],
      projectLine: `Projekt: ${project?.title ?? note.projectId} · Status: ${statusLabels[note.status]} · Lieferdatum: ${formatDocumentDate(note.deliveryDate)}`,
      intro: "Vielen Dank für Ihre Bestellung. Wir liefern Ihnen wie vereinbart folgende Waren:",
      footerColumns: [
        [companyName, ...companyAddress.split(/\r?\n/), billingProfile?.supplierPhone].filter((value): value is string => Boolean(value?.trim())),
        [billingProfile?.bankName, billingProfile?.iban ? `IBAN: ${billingProfile.iban}` : "", billingProfile?.bic ? `BIC: ${billingProfile.bic}` : ""].filter((value): value is string => Boolean(value?.trim())),
        [billingProfile?.supplierTaxId ? `Steuer-ID: ${billingProfile.supplierTaxId}` : "", billingProfile?.supplierElectronicAddress].filter((value): value is string => Boolean(value?.trim())),
      ],
    },
    sections: [
      {
        title: "Lieferdaten",
        rows: [
          { label: "Ausgestellt am", value: formatDocumentDate(note.issueDate) },
          { label: "Lieferdatum", value: formatDocumentDate(note.deliveryDate) },
          { label: "Status", value: statusLabels[note.status] },
          { label: "Auftragsbezug", value: note.orderReference },
        ],
      },
      {
        title: "Empfänger",
        rows: [
          { label: "Ansprechpartner", value: note.recipientName },
          { label: "Lieferadresse", value: note.deliveryAddress || customer?.customerAddress },
        ],
      },
    ],
    tables: [{
      title: "Gelieferte Positionen",
      columns,
      rows: note.lines.map((line, index) => {
        const delivered = line.deliveredQuantity ?? line.quantity;
        const price = line.unitPriceSnapshot;
        const currency = line.currencySnapshot ?? "EUR";
        const unitPrice = price === undefined ? "–" : price.toLocaleString("de-DE", { style: "currency", currency });
        const total = price === undefined ? "–" : (price * delivered).toLocaleString("de-DE", { style: "currency", currency });
        return {
          position: String(index + 1), article: line.articleNumber ?? "–", description: inlinePrices ? `${line.description}\nE-Preis: ${unitPrice} · Gesamt: ${total}` : line.description,
          ordered: `${line.quantity.toLocaleString("de-DE")} ${line.unit}`,
          delivered: `${delivered.toLocaleString("de-DE")} ${line.unit}`,
          remaining: `${Math.max(0, line.quantity - delivered).toLocaleString("de-DE")} ${line.unit}`,
          accepted: note.status === "accepted" ? `${delivered.toLocaleString("de-DE")} ${line.unit}` : "–",
          unitPrice,
          total,
        };
      }),
    }],
    trailingSections: [
      {
        title: "Empfangsbestätigung",
        rows: [
          { label: "Angenommen von", value: note.acceptedBy },
          { label: "Tatsächlicher Empfänger", value: note.acceptanceRecipient },
          {
            label: "Angenommen am",
            value: note.acceptedAt
              ? new Date(note.acceptedAt).toLocaleString("de-DE")
              : undefined,
          },
          ...(!note.acceptanceSignatureDataUrl ? [{ label: "Unterschrift", value: "____________________________" }] : []),
        ],
      },
      {
        title: "Hinweise",
        rows: [{ label: "Bemerkung", value: note.notes }],
      },
    ],
    images: note.acceptanceSignatureDataUrl ? [{
      label: "Unterschrift des Empfängers",
      dataUrl: note.acceptanceSignatureDataUrl,
      caption: note.acceptanceSignatureSha256 ? `SHA-256 ${note.acceptanceSignatureSha256}` : undefined,
    }] : undefined,
    notice: note.acceptedAt
      ? "Die Annahme wurde mit Zeitpunkt, Benutzer, Empfänger und digitaler Unterschrift dokumentiert."
      : "Bitte Mengen und Zustand der Lieferung prüfen und den Empfang bestätigen.",
  };
}
