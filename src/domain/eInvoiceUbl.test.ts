import {
  EInvoiceGenerationError,
  generateUblInvoiceXml,
} from "@/domain/eInvoiceUbl";
import type { EInvoiceReadinessInput } from "@/domain/eInvoiceReadiness";
import { parseStructuredInvoice } from "@/services/invoiceStructuredXml";

function invoiceInput(): EInvoiceReadinessInput {
  return {
    profile: "XRECHNUNG",
    validator: { available: false },
    finalized: true,
    invoiceNumber: "RE-2026-001",
    issueDate: "2026-08-19",
    serviceDate: "2026-08-18",
    dueDate: "2026-09-02",
    currencyCode: "EUR",
    buyerReference: "04011000-12345-03",
    seller: {
      name: "Müller & Söhne <GmbH>",
      taxIdentifier: "DE123456789",
      contactTelephone: "+49 5472 123456",
      electronicAddress: "rechnung@mueller.example",
      electronicAddressScheme: "EM",
      postalAddress: {
        street: "Werkstraße 1",
        postalCode: "49152",
        city: "Bad Essen",
        countryCode: "DE",
      },
    },
    buyer: {
      name: "Auftraggeber GmbH",
      electronicAddress: "rechnung@auftraggeber.example",
      electronicAddressScheme: "EM",
      postalAddress: {
        street: "Baustraße 2",
        postalCode: "10117",
        city: "Berlin",
        countryCode: "DE",
      },
    },
    lines: [
      {
        id: "1",
        description: "Stahlgeländer liefern & montieren",
        quantity: 10,
        unitCode: "MTR",
        unitPrice: 100,
        netAmount: 1000,
        vatCategoryCode: "S",
        vatRate: 19,
      },
    ],
    paymentMeansCode: "58",
    paymentAccountIdentifier: "DE02120300000000202051",
    netAmount: 1000,
    taxAmount: 190,
    grossAmount: 1190,
  };
}

describe("UBL e-invoice generation", () => {
  function reverseChargeInput(): EInvoiceReadinessInput {
    const input = invoiceInput();
    return {
      ...input,
      reverseCharge: true,
      reverseChargeConfirmation: { evidence: "Interne Ablagereferenz TEST-13B", confirmedAt: "2026-11-17T10:00:00.000Z" },
      buyer: { ...input.buyer, taxIdentifier: "de 987 654 321" },
      lines: input.lines.map(line => ({ ...line, vatCategoryCode: "AE", vatRate: 0 })),
      taxAmount: 0,
      grossAmount: input.netAmount,
    };
  }

  it("outputs local XRechnung for confirmed reverse charge using the buyer ID and the prescribed notice", () => {
    const input = reverseChargeInput();
    const xml = generateUblInvoiceXml(input);
    expect(xml).toContain("<cbc:Note>Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)</cbc:Note>");
    expect(xml).toContain("<cbc:TaxExemptionReasonCode>VATEX-EU-AE</cbc:TaxExemptionReasonCode>");
    expect(xml).toMatch(/<cac:AccountingCustomerParty>[\s\S]*?<cbc:CompanyID>DE987654321<\/cbc:CompanyID>/);
    expect(xml.match(/<cbc:ID>AE<\/cbc:ID>/g)).toHaveLength(2);
    expect(xml).toContain('<cbc:TaxAmount currencyID="EUR">0.00</cbc:TaxAmount>');
    expect(xml).not.toContain(input.reverseChargeConfirmation!.evidence);
  });

  it("rejects reverse charge without confirmation, a buyer VAT identifier or consistent zero tax", () => {
    const input = reverseChargeInput();
    for (const changed of [
      { reverseCharge: false },
      { reverseChargeConfirmation: undefined },
      { reverseChargeConfirmation: { evidence: "Nachweis TEST", confirmedAt: "2026-02-30T10:00:00.000Z" } },
      { buyer: { ...input.buyer, taxIdentifier: undefined } },
      { grossAmount: 1000.01 },
      { lines: [{ ...input.lines[0], vatRate: 19 }] },
    ]) {
      expect(() => generateUblInvoiceXml({ ...input, ...changed })).toThrow(EInvoiceGenerationError);
    }
  });

  it("generates deterministic XRechnung UBL with escaped user data", () => {
    const first = generateUblInvoiceXml(invoiceInput());
    const second = generateUblInvoiceXml(invoiceInput());

    expect(first).toBe(second);
    expect(first).toContain("urn:xeinkauf.de:kosit:xrechnung_3.0");
    expect(first).toContain("<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>");
    expect(first).toContain("Müller &amp; Söhne &lt;GmbH&gt;");
    expect(first).toContain("Stahlgeländer liefern &amp; montieren");
    expect(first).toContain(
      '<cbc:LineExtensionAmount currencyID="EUR">1000.00</cbc:LineExtensionAmount>',
    );
  });

  it("reads the generated UBL invoice back into verified incoming fields", () => {
    const parsed = parseStructuredInvoice(generateUblInvoiceXml(invoiceInput()));

    expect(parsed).toMatchObject({
      invoiceNumber: "RE-2026-001",
      invoiceDate: "2026-08-19",
      dueDate: "2026-09-02",
      supplierName: "Müller & Söhne <GmbH>",
      subtotal: 1000,
      taxAmount: 190,
      taxRate: 19,
      totalAmount: 1190,
      currency: "EUR",
    });
    expect(parsed.positions).toEqual([
      expect.objectContaining({ description: "Stahlgeländer liefern & montieren", quantity: 10, unit: "MTR", unitPrice: 100, total: 1000 }),
    ]);
  });

  it("reads CII invoice master data and compact dates", () => {
    const cii = `<?xml version="1.0"?><rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100"><rsm:ExchangedDocument><ram:ID>CII-2026-7</ram:ID><ram:IssueDateTime><udt:DateTimeString format="102">20260908</udt:DateTimeString></ram:IssueDateTime></rsm:ExchangedDocument><rsm:SupplyChainTradeTransaction><ram:ApplicableHeaderTradeAgreement><ram:SellerTradeParty><ram:Name>Baustoffe Nord GmbH</ram:Name></ram:SellerTradeParty></ram:ApplicableHeaderTradeAgreement><ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode><ram:ApplicableTradeTax><ram:CalculatedAmount>19.00</ram:CalculatedAmount><ram:RateApplicablePercent>19</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradePaymentTerms><ram:DueDateDateTime><udt:DateTimeString format="102">20261008</udt:DateTimeString></ram:DueDateDateTime></ram:SpecifiedTradePaymentTerms><ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:TaxBasisTotalAmount>100.00</ram:TaxBasisTotalAmount><ram:GrandTotalAmount>119.00</ram:GrandTotalAmount><ram:DuePayableAmount>119.00</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation></ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>`;

    expect(parseStructuredInvoice(cii)).toMatchObject({
      invoiceNumber: "CII-2026-7",
      invoiceDate: "2026-09-08",
      dueDate: "2026-10-08",
      supplierName: "Baustoffe Nord GmbH",
      subtotal: 100,
      taxAmount: 19,
      taxRate: 19,
      totalAmount: 119,
      currency: "EUR",
    });
  });

  it("uses the EN16931 core customization without XRechnung profile data", () => {
    const input = invoiceInput();
    input.profile = "EN16931_CORE";
    input.buyerReference = undefined;
    input.seller.electronicAddress = undefined;
    input.seller.electronicAddressScheme = undefined;
    input.buyer.electronicAddress = undefined;
    input.buyer.electronicAddressScheme = undefined;

    const result = generateUblInvoiceXml(input);

    expect(result).toContain(
      "<cbc:CustomizationID>urn:cen.eu:en16931:2017</cbc:CustomizationID>",
    );
    expect(result).not.toContain("<cbc:ProfileID>");
  });

  it("refuses to generate XML for an incomplete invoice", () => {
    const input = invoiceInput();
    input.finalized = false;
    input.lines = [];

    expect(() => generateUblInvoiceXml(input)).toThrow(EInvoiceGenerationError);
    try {
      generateUblInvoiceXml(input);
    } catch (error) {
      expect((error as EInvoiceGenerationError).issues.map(({ code }) => code)).toEqual(
        expect.arrayContaining(["invoice_not_finalized", "line_missing"]),
      );
    }
  });

  it("requires an explicit output profile", () => {
    const input = invoiceInput();
    input.profile = undefined;

    expect(() => generateUblInvoiceXml(input)).toThrow(
      /Ausgabeprofil und dazugehörige Geschäftsregeln/,
    );
  });
});
