import type { BillingProfile, PrintSettings } from "@/components/settings/printSettingsTypes";
import type { LocalPdfDocument } from "@/domain/localPdfExport";
import { documentCommercialTotals, documentAdjustmentLabel, type DocumentAdjustment } from '@/domain/documentAdjustment';
import { quoteRevisionPdfNotes, type QuoteRevisionPdfReference } from '../../backend/common/src/quoteRevisionPresentation';

export type QuotePdfLine = {
  title?: string;
  description: string;
  quantity: number;
  unit?: string;
  unitPrice: number;
};

export type QuotePdfRecord = {
  previousRevision?: QuoteRevisionPdfReference | null;
  nextRevision?: { targetNumber: string } | null;
  documentAdjustment?: DocumentAdjustment | null;
  documentTemplate?: import('@/domain/documentTemplates').DocumentTemplate;
  number: string;
  customerNumber?: string;
  customerName: string;
  customerAddress?: string;
  customerContact?: string;
  projectName?: string;
  issueDate: string;
  validUntil?: string;
  status?: string;
  lines: QuotePdfLine[];
  baseAmount: number;
  discountPercent?: number;
  discountAmount?: number;
  totalAmount: number;
  paymentTermsDays?: number | null;
  taxTreatment?: "standard" | "reverse_charge_13b";
  taxRate?: number;
  notes?: string;
};

function formatDate(value: string | undefined) {
  if (!value) return "–";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("de-DE");
}

function formatMoney(value: number) {
  return value.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
}
const statusLabel = (status: string) => ({ draft: 'Entwurf', sent: 'Versendet', accepted: 'Angenommen', rejected: 'Abgelehnt', expired: 'Abgelaufen', pending: 'Wartend' }[status] ?? status);

function formatAddress(value: string | undefined, entityName?: string) {
  const lines = (value ?? "").split(/\r?\n|[,;]/).map((line) => line.trim()).filter(Boolean);
  if (entityName && lines[0]?.localeCompare(entityName, "de", { sensitivity: "base" }) === 0) lines.shift();
  return lines.join("\n");
}

export function buildQuotePdfDocument(
  quote: QuotePdfRecord,
  layout: PrintSettings,
  billingProfile: BillingProfile,
): LocalPdfDocument {
  const referenceNotes = quoteRevisionPdfNotes(quote.number, quote.previousRevision, quote.nextRevision);
  if (!quote.nextRevision && (quote.status === 'draft' || quote.status === 'Entwurf')) referenceNotes.forEach(note => { note.title = `ENTWURF - ${note.title}`; });
  const companyName = billingProfile.supplierName.trim() || layout.letterhead.split(/\r?\n/)[0]?.trim() || "Firma";
  const companyAddress = formatAddress(billingProfile.supplierAddress || layout.letterhead.split(/\r?\n/).slice(1).join("\n"));
  const reverseCharge = quote.taxTreatment === "reverse_charge_13b";
  const taxRate = quote.taxRate ?? billingProfile.defaultTaxRate;
  const adjusted = quote.documentAdjustment ? documentCommercialTotals(quote.lines, reverseCharge ? 0 : taxRate, quote.documentAdjustment) : null;
  if (adjusted && Number(adjusted.subtotalAmount) !== quote.totalAmount) throw new Error('quote_totals_require_review');
  const taxAmount = adjusted ? Number(adjusted.taxAmount) : reverseCharge ? 0 : Math.round(quote.totalAmount * taxRate) / 100;
  const grossAmount = Math.round((quote.totalAmount + taxAmount) * 100) / 100;
  return {
    type: "Angebot",
    ...(referenceNotes.length ? { continuationLabel: quote.nextRevision ? 'ERSETZTES ANGEBOT' : quote.status === 'draft' || quote.status === 'Entwurf' ? 'ENTWURF - Angebotsrevision' : 'Angebotsrevision' } : {}),
    documentTemplate: quote.documentTemplate,
    id: quote.number,
    title: quote.projectName || quote.number,
    subtitle: quote.customerName,
    layout,
    businessHeader: {
      companyName,
      companyAddress,
      companyContactLines: [
        billingProfile.supplierPhone ? `Tel.: ${billingProfile.supplierPhone}` : "",
        billingProfile.supplierElectronicAddress ? `E-Mail: ${billingProfile.supplierElectronicAddress}` : "",
      ].filter(Boolean),
      senderLine: [companyName, companyAddress.replace(/\r?\n/g, " - ")].filter(Boolean).join(" - "),
      recipientName: quote.customerName,
      recipientAddress: formatAddress(quote.customerAddress, quote.customerName),
      recipientContact: quote.customerContact,
      metadata: [
        { label: "Angebots-Nr.", value: quote.number },
        { label: "Kunden-Nr.", value: quote.customerNumber || "–" },
        { label: "Angebotsdatum", value: formatDate(quote.issueDate) },
        { label: "Gültig bis", value: formatDate(quote.validUntil) },
      ],
      projectLine: [quote.projectName ? `Projekt: ${quote.projectName}` : "", quote.nextRevision ? 'Status: Ersetzt' : quote.status ? `Status: ${statusLabel(quote.status)}` : ""].filter(Boolean).join(" · "),
      ...(referenceNotes.length ? { referenceNotes } : {}),
      intro: "Vielen Dank für Ihre Anfrage. Gern bieten wir Ihnen folgende Lieferungen und Leistungen an:",
      footerColumns: [
        [companyName, ...companyAddress.split(/\r?\n/), billingProfile.supplierPhone].filter((value): value is string => Boolean(value?.trim())),
        [billingProfile.bankName, billingProfile.iban ? `IBAN: ${billingProfile.iban}` : "", billingProfile.bic ? `BIC: ${billingProfile.bic}` : ""].filter((value): value is string => Boolean(value?.trim())),
        [billingProfile.supplierTaxId ? `Steuer-Nr. / USt-IdNr.: ${billingProfile.supplierTaxId}` : "", billingProfile.supplierElectronicAddress].filter((value): value is string => Boolean(value?.trim())),
      ],
    },
    sections: [],
    tables: [{
      title: "Angebotspositionen",
      columns: [
        { key: "position", label: "Pos.", width: 0.06 },
        { key: "description", headingKey: "positionTitle", label: "Bezeichnung", width: 0.43 },
        { key: "quantity", label: "Menge", width: 0.15, align: "right" },
        { key: "unitPrice", label: "E-Preis", width: 0.17, align: "right" },
        { key: "total", label: "Gesamt", width: 0.19, align: "right" },
      ],
      rows: quote.lines.map((line, index) => ({
        position: String(index + 1),
        description: line.description,
        ...(line.title ? { positionTitle: line.title } : {}),
        quantity: `${line.quantity.toLocaleString("de-DE", { maximumFractionDigits: 3 })} ${line.unit ?? ""}`.trim(),
        unitPrice: formatMoney(line.unitPrice),
        total: formatMoney(adjusted ? Number(adjusted.netAmounts[index]) : line.quantity * line.unitPrice),
      })),
    }],
    trailingSections: [
      {
        title: "Angebotssumme und Konditionen",
        rows: [
          { label: "Zwischensumme", value: formatMoney(adjusted ? Number(adjusted.positionSubtotalAmount) : quote.baseAmount) },
          adjusted?.documentAdjustment
            ? { label: documentAdjustmentLabel(adjusted.documentAdjustment), value: `${adjusted.documentAdjustment.type === 'discount' ? '-' : '+'}${formatMoney(Number(adjusted.documentAdjustment.amount))}` }
            : quote.discountPercent && quote.discountAmount
            ? { label: `Rabatt ${quote.discountPercent.toLocaleString("de-DE")} %`, value: `-${formatMoney(quote.discountAmount)}` }
            : { label: "", value: undefined },
          { label: "Angebotssumme netto", value: formatMoney(quote.totalAmount) },
          { label: reverseCharge ? "Umsatzsteuer" : `Umsatzsteuer ${taxRate.toLocaleString("de-DE")} %`, value: reverseCharge ? "nicht ausgewiesen" : formatMoney(taxAmount) },
          { label: "Angebotssumme brutto", value: formatMoney(grossAmount) },
          { label: "Zahlungsziel", value: typeof quote.paymentTermsDays === "number" ? `${quote.paymentTermsDays} Tage nach Rechnungsdatum` : billingProfile.paymentNote },
          { label: quote.nextRevision ? 'Ursprüngliche Bindefrist' : 'Bindefrist', value: quote.validUntil ? quote.nextRevision ? `Im Original: bis ${formatDate(quote.validUntil)}.` : `Dieses Angebot ist gültig bis ${formatDate(quote.validUntil)}.` : undefined },
          { label: "Steuerhinweis", value: reverseCharge ? "Steuerschuldnerschaft des Leistungsempfängers" : undefined },
          { label: "Hinweise", value: quote.notes },
        ],
      },
    ],
    notice: quote.nextRevision
      ? referenceNotes[0].text
      : quote.status === "draft" || quote.status === "Entwurf"
      ? "ENTWURF - Dieses Angebot ist noch nicht freigegeben und darf nicht versendet werden."
      : quote.status === "rejected" || quote.status === "expired"
        ? `NICHT GÜLTIG - Status: ${quote.status}.`
        : undefined,
  };
}
