import {
  E_INVOICE_VALIDATION_POLICY,
  assessEInvoiceReadiness,
  mapCommercialUnitToUneceCode,
  resolveVatCategoryCode,
  satisfiesEInvoiceValidationPolicy,
} from "@/domain/eInvoiceReadiness";
import type { EInvoiceReadinessInput } from "@/domain/eInvoiceReadiness";

function completeInput(): EInvoiceReadinessInput {
  return {
    profile: "EN16931_CORE",
    validator: {
      available: true,
      documentValidated: true,
      javaRuntimeVersion: E_INVOICE_VALIDATION_POLICY.javaRuntimeVersion,
      engineVersion: E_INVOICE_VALIDATION_POLICY.validatorEngineVersion,
      configurationRelease:
        E_INVOICE_VALIDATION_POLICY.validatorConfigurationRelease,
      xrechnungVersion: E_INVOICE_VALIDATION_POLICY.xrechnungVersion,
      cenRulesVersion: E_INVOICE_VALIDATION_POLICY.cenRulesVersion,
    },
    finalized: true,
    invoiceNumber: "RE-2026-001",
    issueDate: "2026-07-29",
    serviceDate: "2026-07-28",
    dueDate: "2026-08-12",
    currencyCode: "EUR",
    seller: {
      name: "Metallbau Muster GmbH",
      taxIdentifier: "DE123456789",
      contactTelephone: "+49 5472 123456",
      postalAddress: {
        street: "Musterstraße 1",
        postalCode: "10115",
        city: "Berlin",
        countryCode: "DE",
      },
    },
    buyer: {
      name: "Auftraggeber GmbH",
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
        description: "Stahlgeländer liefern und montieren",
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

describe("E-invoice readiness", () => {
  it("maps only known commercial units to UNECE codes", () => {
    expect(mapCommercialUnitToUneceCode("Stück")).toBe("C62");
    expect(mapCommercialUnitToUneceCode("m²")).toBe("MTK");
    expect(mapCommercialUnitToUneceCode("kg")).toBe("KGM");
    expect(mapCommercialUnitToUneceCode("lfm")).toBeUndefined();
  });

  it("does not guess a tax category for zero or missing tax", () => {
    expect(resolveVatCategoryCode(19)).toBe("S");
    expect(resolveVatCategoryCode(0)).toBeUndefined();
    expect(resolveVatCategoryCode(undefined)).toBeUndefined();
  });

  it("accepts a complete EN16931 core preparation", () => {
    expect(assessEInvoiceReadiness(completeInput())).toMatchObject({
      ready: true,
      standard: "EN16931",
      profile: "EN16931_CORE",
      issues: [],
      invoiceIssueCount: 0,
      implementationIssueCount: 0,
    });
  });

  it("keeps implementation and invoice data gaps separate", () => {
    const result = assessEInvoiceReadiness({
      ...completeInput(),
      profile: undefined,
      validator: { available: false },
      finalized: false,
      seller: {
        name: "Metallbau Muster GmbH",
        taxIdentifier: "DE123456789",
      },
      lines: [{ ...completeInput().lines[0], unitCode: undefined }],
    });

    expect(result.ready).toBe(false);
    expect(result.implementationIssueCount).toBe(2);
    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining([
        "profile_not_selected",
        "validator_not_configured",
        "invoice_not_finalized",
        "seller_address_incomplete",
        "line_unit_code_missing",
      ]),
    );
  });

  it("fails closed when the configured validator does not match the release policy", () => {
    const result = assessEInvoiceReadiness({
      ...completeInput(),
      validator: {
        ...completeInput().validator,
        configurationRelease: "2026-07-31-SNAPSHOT",
      },
    });

    expect(result.ready).toBe(false);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ code: "validator_version_mismatch" }),
    );
    expect(result.implementationIssueCount).toBe(1);
  });

  it("does not confuse an installed validator with a validated invoice", () => {
    const result = assessEInvoiceReadiness({
      ...completeInput(),
      validator: {
        ...completeInput().validator,
        documentValidated: false,
      },
    });

    expect(result.ready).toBe(false);
    expect(result.issues).toContainEqual(
      expect.objectContaining({ code: "document_not_validated" }),
    );
  });

  it("requires every pinned validator component", () => {
    expect(satisfiesEInvoiceValidationPolicy(completeInput().validator)).toBe(
      true,
    );
    expect(
      satisfiesEInvoiceValidationPolicy({
        ...completeInput().validator,
        cenRulesVersion: undefined,
      }),
    ).toBe(false);
    expect(
      satisfiesEInvoiceValidationPolicy({
        ...completeInput().validator,
        javaRuntimeVersion: "21.0.11+9",
      }),
    ).toBe(false);
  });

  it("adds XRechnung buyer reference and electronic address requirements", () => {
    const result = assessEInvoiceReadiness({
      ...completeInput(),
      profile: "XRECHNUNG",
    });

    expect(result.ready).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining([
        "buyer_reference_missing",
        "seller_electronic_address_missing",
        "buyer_electronic_address_missing",
      ]),
    );
  });

  it("rejects inconsistent totals", () => {
    const result = assessEInvoiceReadiness({
      ...completeInput(),
      grossAmount: 1200,
    });

    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "totals_mismatch" }),
      ]),
    );
  });

  it("requires a payment account for SEPA credit transfer", () => {
    const result = assessEInvoiceReadiness({
      ...completeInput(),
      paymentAccountIdentifier: undefined,
    });

    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "payment_account_missing" }),
      ]),
    );
  });

  it("validates the IBAN checksum for SEPA credit transfer", () => {
    const result = assessEInvoiceReadiness({
      ...completeInput(),
      paymentAccountIdentifier: "DE00120300000000202051",
    });

    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "payment_account_invalid" }),
      ]),
    );
  });
});
