import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildInvoicePdfDocument } from "../src/domain/invoicePdf";
import { generateLocalPdfBlob } from "../src/domain/localPdfExport";
import type { BillingProfile, PrintSettings } from "../src/components/settings/printSettingsTypes";

const layout: PrintSettings = {
  logoDataUrl: "", logoName: "", logoSize: "medium", logoPlacement: "beside",
  letterhead: "Muster Metallbau GmbH\nWerkstraße 7\n34117 Kassel",
  footer: "", paperSize: "A4", orientation: "portrait", marginPreset: "normal",
};

const billingProfile: BillingProfile = {
  supplierName: "Muster Metallbau GmbH",
  supplierAddress: "Werkstraße 7\n34117 Kassel",
  supplierPostalAddress: { street: "Werkstraße 7", postalCode: "34117", city: "Kassel", countryCode: "DE" },
  supplierTaxId: "DE123456789", supplierPhone: "+49 561 123456", supplierElectronicAddress: "rechnung@muster-metallbau.de",
  supplierElectronicAddressScheme: "EM", bankName: "Musterbank Kassel", iban: "DE12 3456 7890 1234 5678 90", bic: "MUSTDEFFXXX",
  paymentMeansCode: "58", paymentNote: "Zahlbar innerhalb von 14 Tagen ohne Abzug.", defaultTaxRate: 19, defaultPaymentTermsDays: 14,
};

const document = buildInvoicePdfDocument({
  id: "invoice-qa", invoiceNumber: "RE-2026-0042", title: "Montage und Anpassung Stahlgeländer", subtitle: "",
  status: "Finalisiert", date: "2026-09-13", dueDate: "2026-09-27", serviceDate: "2026-09-12",
  customerId: "K-1008", projectId: "P-2026-018", recipientName: "Habermann & Söhne GmbH",
  recipientPostalAddress: { street: "Schnurlos Straße 81", postalCode: "34131", city: "Kassel", countryCode: "DE" },
  supplierName: billingProfile.supplierName, supplierAddress: billingProfile.supplierAddress,
  supplierPostalAddress: billingProfile.supplierPostalAddress, supplierTaxId: billingProfile.supplierTaxId,
  supplierPhone: billingProfile.supplierPhone, supplierElectronicAddress: billingProfile.supplierElectronicAddress,
  serviceDescription: "Montagearbeiten gemäß Auftrag AB-2026-031 und Abnahme vom 12.09.2026.",
  reverseChargeNote: "Steuerschuldnerschaft des Leistungsempfängers",
  lineItems: [
    { id: "1", description: "Werkstattfertigung Stahlgeländer, verzinkt", quantity: 12.5, unit: "m", unitPrice: 185 },
    { id: "2", description: "Montage Stahlgeländer auf der Baustelle", quantity: 16, unit: "Std.", unitPrice: 72.5 },
    { id: "3", description: "Anfahrt und Baustelleneinrichtung", quantity: 1, unit: "Psch.", unitPrice: 245 },
  ],
}, { customerTitle: "Habermann & Söhne GmbH", projectTitle: "Umbau Werkhalle Nord" }, {
  netAmount: 3717.5, taxRate: 0, taxAmount: 0, grossAmount: 3717.5,
}, layout, billingProfile);

const blob = await generateLocalPdfBlob(document);
const outputDir = resolve("output/pdf");
await mkdir(outputDir, { recursive: true });
await writeFile(resolve(outputDir, "Rechnung-Muster-13b-Professionell.pdf"), Buffer.from(await blob.arrayBuffer()));
