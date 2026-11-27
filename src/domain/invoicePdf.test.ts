import { buildInvoicePdfDocument } from "@/domain/invoicePdf";
import type { BillingProfile, PrintSettings } from "@/components/settings/printSettingsTypes";

const layout: PrintSettings = {
  logoDataUrl: "", logoName: "", logoSize: "medium", logoPlacement: "beside",
  letterhead: "Muster Metallbau GmbH\nWerkstraße 7\n34117 Kassel",
  footer: "", paperSize: "A4", orientation: "landscape", marginPreset: "normal",
};

const billingProfile: BillingProfile = {
  supplierName: "Muster Metallbau GmbH", supplierAddress: "Werkstraße 7\n34117 Kassel",
  supplierPostalAddress: { street: "Werkstraße 7", postalCode: "34117", city: "Kassel", countryCode: "DE" },
  supplierTaxId: "DE123456789", supplierPhone: "+49 561 123456", supplierElectronicAddress: "rechnung@muster.de",
  supplierElectronicAddressScheme: "EM", bankName: "Musterbank", iban: "DE00123456780000000000", bic: "MUSTDEFFXXX",
  paymentMeansCode: "58", paymentNote: "Zahlbar innerhalb 14 Tagen.", defaultTaxRate: 19, defaultPaymentTermsDays: 14,
};

describe("buildInvoicePdfDocument", () => {
  it("creates a professional reverse-charge invoice in the user-selected orientation without VAT amount", () => {
    const document = buildInvoicePdfDocument({
      id: "invoice-1", invoiceNumber: "RE-2026-0042", title: "Montage Geländer", subtitle: "",
      status: "Finalisiert", date: "2026-09-13", dueDate: "2026-09-27", serviceDate: "2026-09-12",
      customerId: "K-1008", recipientName: "Habermann & Söhne GmbH",
      recipientPostalAddress: { street: "Schnurlos Straße 81", postalCode: "34131", city: "Kassel", countryCode: "DE" },
      supplierName: "Muster Metallbau GmbH", supplierTaxId: "DE123456789",
      reverseChargeNote: "Steuerschuldnerschaft des Leistungsempfängers",
      lineItems: [{ id: "1", description: "Montage Stahlgeländer", quantity: 8, unit: "Std.", unitPrice: 72.5 }],
    }, { customerTitle: "Habermann & Söhne GmbH", projectTitle: "Umbau Werkhalle" }, {
      netAmount: 580, taxRate: 0, taxAmount: 0, grossAmount: 580,
    }, layout, billingProfile);

    expect(document.layout.orientation).toBe("landscape");
    expect(document.businessHeader?.recipientAddress).toBe("Schnurlos Straße 81\n34131 Kassel");
    expect(document.tables?.[0].rows[0].tax).toBe("RC 13b");
    expect(document.trailingSections?.[0].rows[1].value).toBe("nicht ausgewiesen");
    expect(document.trailingSections?.[0].rows[9].value).toBe("Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)");
  });
});
