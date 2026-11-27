import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildQuotePdfDocument } from "../src/domain/quotePdf";
import { generateLocalPdfBlob } from "../src/domain/localPdfExport";
import type { BillingProfile, PrintSettings } from "../src/components/settings/printSettingsTypes";

const layout: PrintSettings = { logoDataUrl: "", logoName: "", logoSize: "medium", logoPlacement: "beside", letterhead: "Muster Metallbau GmbH\nWerkstraße 7\n34117 Kassel", footer: "", paperSize: "A4", orientation: "portrait", marginPreset: "normal" };
const billing: BillingProfile = { supplierName: "Muster Metallbau GmbH", supplierAddress: "Werkstraße 7\n34117 Kassel", supplierPostalAddress: { street: "Werkstraße 7", postalCode: "34117", city: "Kassel", countryCode: "DE" }, supplierTaxId: "DE123456789", supplierPhone: "+49 561 123456", supplierElectronicAddress: "angebote@muster-metallbau.de", supplierElectronicAddressScheme: "EM", bankName: "Musterbank Kassel", iban: "DE12 3456 7890 1234 5678 90", bic: "MUSTDEFFXXX", paymentMeansCode: "58", paymentNote: "Zahlbar innerhalb von 14 Tagen ohne Abzug.", defaultTaxRate: 19, defaultPaymentTermsDays: 14 };

const document = buildQuotePdfDocument({
  number: "ANG-2026-0048", customerNumber: "K-1008", customerName: "Habermann & Söhne GmbH",
  customerAddress: "Schnurlos Straße 81\n34131 Kassel", customerContact: "z. Hd. Herrn Max Habermann",
  projectName: "Umbau Werkhalle Nord", issueDate: "2026-09-13", validUntil: "2026-10-13", status: "Freigegeben",
  lines: [
    { description: "Werkstattfertigung Stahlgeländer, feuerverzinkt", quantity: 12.5, unit: "m", unitPrice: 185 },
    { description: "Montage Stahlgeländer auf der Baustelle", quantity: 16, unit: "Std.", unitPrice: 72.5 },
    { description: "Anfahrt und Baustelleneinrichtung", quantity: 1, unit: "Psch.", unitPrice: 245 },
  ],
  baseAmount: 3717.5, discountPercent: 2, discountAmount: 74.35, totalAmount: 3643.15,
  paymentTermsDays: 14, notes: "Ausführung nach gemeinsam abgestimmtem Terminplan. Bauseitige Vorleistungen müssen abgeschlossen sein.",
}, layout, billing);

const blob = await generateLocalPdfBlob(document);
const outputDir = resolve("output/pdf");
await mkdir(outputDir, { recursive: true });
await writeFile(resolve(outputDir, "Angebot-Muster-Professionell.pdf"), Buffer.from(await blob.arrayBuffer()));
