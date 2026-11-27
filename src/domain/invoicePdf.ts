import { REVERSE_CHARGE_INVOICE_NOTE } from '../../backend/common/src/invoiceTaxNotice';
import type { BillingProfile, PrintSettings } from "@/components/settings/printSettingsTypes";
import type { LocalPdfDocument } from "@/domain/localPdfExport";
import type { CommercialLineItem, PostalAddress, WorkspaceItem } from "@/domain/workspace";

export type InvoicePdfAmounts = {
  netAmount: number;
  taxRate: number;
  taxAmount: number;
  grossAmount: number;
  discountPercent?: number;
  payableWithDiscount?: number;
  lineTaxRates?: number[];
  taxBreakdown?: Array<{ rate: number; amount: number }>;
};

export type InvoicePdfContext = {
  customerTitle?: string;
  projectTitle?: string;
};

function formatDate(value: string | undefined) {
  if (!value) return "–";
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("de-DE");
}

function formatMoney(value: number) {
  return value.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
}

function formatPostalAddress(address: PostalAddress | undefined, fallback?: string) {
  if (address) {
    const lines = [
      address.street,
      [address.postalCode, address.city].filter(Boolean).join(" "),
      address.countryCode && address.countryCode !== "DE" ? address.countryCode : "",
    ].map((line) => line?.trim()).filter(Boolean);
    if (lines.length) return lines.join("\n");
  }
  return (fallback ?? "").split(/\r?\n|[,;]/).map((line) => line.trim()).filter(Boolean).join("\n");
}

function formatQuantity(line: CommercialLineItem) {
  return `${line.quantity.toLocaleString("de-DE", { maximumFractionDigits: 3 })} ${line.unit ?? ""}`.trim();
}

export function buildInvoicePdfDocument(
  invoice: WorkspaceItem,
  context: InvoicePdfContext,
  amounts: InvoicePdfAmounts,
  layout: PrintSettings,
  billingProfile: BillingProfile,
): LocalPdfDocument {
  const companyName = invoice.supplierName?.trim() || billingProfile.supplierName.trim() || "Firma";
  const companyAddress = formatPostalAddress(
    invoice.supplierPostalAddress ?? billingProfile.supplierPostalAddress,
    invoice.supplierAddress || billingProfile.supplierAddress,
  );
  const recipientName = invoice.recipientName?.trim() || context.customerTitle?.trim() || "Rechnungsempfänger";
  const recipientAddress = formatPostalAddress(invoice.recipientPostalAddress, invoice.recipientAddress);
  const lines = invoice.lineItems ?? [];
  const reverseCharge = Boolean(invoice.reverseChargeNote?.trim());
  const taxNotice = reverseCharge
    ? REVERSE_CHARGE_INVOICE_NOTE
    : invoice.taxExemptionNote?.trim();
  const vatRows = reverseCharge
    ? [{ label: "Umsatzsteuer", value: "nicht ausgewiesen" }]
    : amounts.taxBreakdown?.length
      ? amounts.taxBreakdown.map((tax) => ({
        label: `Umsatzsteuer ${tax.rate.toLocaleString("de-DE")} %`,
        value: formatMoney(tax.amount),
      }))
      : [{ label: `Umsatzsteuer ${amounts.taxRate.toLocaleString("de-DE")} %`, value: formatMoney(amounts.taxAmount) }];

  return {
    type: "Rechnung",
    documentTemplate: invoice.documentTemplate,
    id: invoice.invoiceNumber || invoice.id,
    title: invoice.title,
    subtitle: invoice.serviceDescription || invoice.subtitle,
    layout,
    businessHeader: {
      companyName,
      companyAddress,
      companyContactLines: [
        invoice.supplierPhone || billingProfile.supplierPhone ? `Tel.: ${invoice.supplierPhone || billingProfile.supplierPhone}` : "",
        invoice.supplierElectronicAddress || billingProfile.supplierElectronicAddress
          ? `E-Mail: ${invoice.supplierElectronicAddress || billingProfile.supplierElectronicAddress}`
          : "",
      ].filter(Boolean),
      senderLine: [companyName, companyAddress.replace(/\r?\n/g, " - ")].filter(Boolean).join(" - "),
      recipientName,
      recipientAddress,
      metadata: [
        { label: "Rechnungs-Nr.", value: invoice.invoiceNumber || invoice.id },
        { label: "Kunden-Nr.", value: invoice.customerId || "–" },
        { label: "Rechnungsdatum", value: formatDate(invoice.date) },
        { label: "Fällig am", value: formatDate(invoice.dueDate) },
      ],
      projectLine: [
        context.projectTitle ? `Projekt: ${context.projectTitle}` : "",
        `Leistungsdatum: ${formatDate(invoice.serviceDate)}`,
      ].filter(Boolean).join(" · "),
      intro: invoice.serviceDescription || "Für die ausgeführten Lieferungen und Leistungen berechnen wir:",
      footerColumns: [
        [companyName, ...companyAddress.split(/\r?\n/), invoice.supplierPhone || billingProfile.supplierPhone]
          .filter((value): value is string => Boolean(value?.trim())),
        [billingProfile.bankName, billingProfile.iban ? `IBAN: ${billingProfile.iban}` : "", billingProfile.bic ? `BIC: ${billingProfile.bic}` : ""]
          .filter((value): value is string => Boolean(value?.trim())),
        [
          invoice.supplierTaxId || billingProfile.supplierTaxId ? `Steuer-Nr. / USt-IdNr.: ${invoice.supplierTaxId || billingProfile.supplierTaxId}` : "",
          invoice.supplierElectronicAddress || billingProfile.supplierElectronicAddress,
        ].filter((value): value is string => Boolean(value?.trim())),
      ],
    },
    sections: [],
    tables: [{
      title: "Rechnungspositionen",
      columns: [
        { key: "position", label: "Pos.", width: 0.06 },
        { key: "description", label: "Bezeichnung", width: 0.40 },
        { key: "quantity", label: "Menge", width: 0.13, align: "right" },
        { key: "unitPrice", label: "E-Preis", width: 0.15, align: "right" },
        { key: "tax", label: "USt.", width: 0.10, align: "right" },
        { key: "total", label: "Gesamt", width: 0.16, align: "right" },
      ],
      rows: lines.map((line, index) => ({
        position: String(index + 1),
        description: line.description,
        quantity: formatQuantity(line),
        unitPrice: formatMoney(line.unitPrice),
        tax: reverseCharge ? "RC 13b" : `${(amounts.lineTaxRates?.[index] ?? amounts.taxRate).toLocaleString("de-DE")} %`,
        total: formatMoney(line.quantity * line.unitPrice),
      })),
    }],
    trailingSections: [
      {
        title: "Rechnungsbetrag und Zahlung",
        rows: [
          { label: "Nettobetrag", value: formatMoney(amounts.netAmount) },
          ...vatRows,
          { label: "Gesamtbetrag", value: formatMoney(amounts.grossAmount) },
          amounts.discountPercent && amounts.payableWithDiscount !== undefined
            ? { label: `Zahlbetrag mit ${amounts.discountPercent.toLocaleString("de-DE")} % Skonto`, value: formatMoney(amounts.payableWithDiscount) }
            : { label: "", value: undefined },
          { label: "Zahlungsziel", value: invoice.dueDate ? `Zahlbar bis ${formatDate(invoice.dueDate)}` : undefined },
          { label: "Bank", value: billingProfile.bankName },
          { label: "IBAN", value: billingProfile.iban },
          { label: "BIC", value: billingProfile.bic },
          { label: "Verwendungszweck", value: invoice.invoiceNumber || invoice.id },
          { label: reverseCharge ? "§ 13b UStG" : "Steuerhinweis", value: taxNotice },
        ],
      },
      {
        title: "Weitere Angaben",
        rows: [
          { label: "Minderung", value: invoice.reductionNote },
          { label: "Korrektur zu", value: invoice.correctionOfInvoiceId },
        ],
      },
    ],
    notice: undefined,
  };
}
