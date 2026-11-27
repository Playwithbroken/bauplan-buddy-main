import { REVERSE_CHARGE_INVOICE_NOTE } from '../../backend/common/src/invoiceTaxNotice';
import validatorManifest from "../../electron/resources/einvoice-validator/manifest.json";

export type EInvoiceProfile = "EN16931_CORE" | "XRECHNUNG";
export const reverseChargeNotice = REVERSE_CHARGE_INVOICE_NOTE;
export type ReverseChargeConfirmation = { evidence: string; confirmedAt: string };

export const E_INVOICE_VALIDATION_POLICY = Object.freeze({
  ...validatorManifest.policy,
});

export type EInvoiceValidatorState = {
  available: boolean;
  documentValidated?: boolean;
  javaRuntimeVersion?: string;
  engineVersion?: string;
  configurationRelease?: string;
  xrechnungVersion?: string;
  cenRulesVersion?: string;
};

export type EInvoicePostalAddress = {
  street?: string;
  postalCode?: string;
  city?: string;
  countryCode?: string;
};

export type EInvoiceParty = {
  name?: string;
  taxIdentifier?: string;
  electronicAddress?: string;
  electronicAddressScheme?: string;
  contactTelephone?: string;
  postalAddress?: EInvoicePostalAddress;
};

export type EInvoiceLine = {
  id?: string;
  description?: string;
  quantity?: number;
  unitCode?: string;
  unitPrice?: number;
  netAmount?: number;
  vatCategoryCode?: string;
  vatRate?: number;
};

export type EInvoiceReadinessInput = {
  profile?: EInvoiceProfile;
  validator: EInvoiceValidatorState;
  finalized: boolean;
  invoiceNumber?: string;
  issueDate?: string;
  serviceDate?: string;
  dueDate?: string;
  currencyCode?: string;
  buyerReference?: string;
  reverseCharge?: boolean;
  reverseChargeConfirmation?: ReverseChargeConfirmation;
  seller: EInvoiceParty;
  buyer: EInvoiceParty;
  lines: EInvoiceLine[];
  paymentMeansCode?: string;
  paymentAccountIdentifier?: string;
  netAmount?: number;
  taxAmount?: number;
  grossAmount?: number;
};

export type EInvoiceReadinessIssue = {
  code:
    | "profile_not_selected"
    | "validator_not_configured"
    | "validator_version_mismatch"
    | "document_not_validated"
    | "invoice_not_finalized"
    | "invoice_number_missing"
    | "issue_date_missing"
    | "service_date_missing"
    | "due_date_missing"
    | "currency_invalid"
    | "seller_name_missing"
    | "seller_tax_identifier_missing"
    | "seller_address_incomplete"
    | "buyer_name_missing"
    | "buyer_address_incomplete"
    | "buyer_reference_missing"
    | "seller_electronic_address_missing"
    | "seller_contact_telephone_missing"
    | "buyer_electronic_address_missing"
    | "reverse_charge_confirmation_missing"
    | "reverse_charge_identifiers_missing"
    | "reverse_charge_amounts_invalid"
    | "line_missing"
    | "line_invalid"
    | "line_unit_code_missing"
    | "line_vat_category_missing"
    | "payment_means_missing"
    | "payment_account_missing"
    | "payment_account_invalid"
    | "totals_invalid"
    | "totals_mismatch";
  area: "invoice" | "party" | "line" | "payment" | "implementation";
  message: string;
};

export type EInvoiceReadinessResult = {
  ready: boolean;
  standard: "EN16931";
  revision: string;
  validationPolicy: typeof E_INVOICE_VALIDATION_POLICY;
  profile?: EInvoiceProfile;
  issues: EInvoiceReadinessIssue[];
  invoiceIssueCount: number;
  implementationIssueCount: number;
};

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ISO_CURRENCY_PATTERN = /^[A-Z]{3}$/;
const ISO_COUNTRY_PATTERN = /^[A-Z]{2}$/;
const UNECE_UNIT_PATTERN = /^[A-Z0-9]{2,3}$/;

const COMMERCIAL_UNIT_TO_UNECE: Record<string, string> = {
  stk: "C62",
  stuck: "C62",
  st: "C62",
  m: "MTR",
  meter: "MTR",
  m2: "MTK",
  qm: "MTK",
  m3: "MTQ",
  kg: "KGM",
  t: "TNE",
  std: "HUR",
  h: "HUR",
  pauschal: "LS",
  psch: "LS",
};

function hasText(value: string | undefined) {
  return typeof value === "string" && value.trim().length > 0;
}

function isFiniteNonNegative(value: number | undefined) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isCompleteAddress(address: EInvoicePostalAddress | undefined) {
  return Boolean(
    address &&
    hasText(address.street) &&
    hasText(address.postalCode) &&
    hasText(address.city) &&
    ISO_COUNTRY_PATTERN.test(address.countryCode ?? ""),
  );
}

export function satisfiesEInvoiceValidationPolicy(
  validator: EInvoiceValidatorState,
) {
  return Boolean(
    validator.available &&
    validator.javaRuntimeVersion ===
      E_INVOICE_VALIDATION_POLICY.javaRuntimeVersion &&
    validator.engineVersion ===
      E_INVOICE_VALIDATION_POLICY.validatorEngineVersion &&
    validator.configurationRelease ===
      E_INVOICE_VALIDATION_POLICY.validatorConfigurationRelease &&
    validator.xrechnungVersion ===
      E_INVOICE_VALIDATION_POLICY.xrechnungVersion &&
    validator.cenRulesVersion === E_INVOICE_VALIDATION_POLICY.cenRulesVersion,
  );
}

export function mapCommercialUnitToUneceCode(value: string | undefined) {
  const normalized = value
    ?.trim()
    .toLocaleLowerCase("de-DE")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[²]/g, "2")
    .replace(/[³]/g, "3")
    .replace(/[.\s]/g, "");

  return normalized ? COMMERCIAL_UNIT_TO_UNECE[normalized] : undefined;
}

export function germanVatIdentifier(value: string | undefined) {
  const normalized = value?.replace(/\s+/g, "").toUpperCase();
  return /^DE\d{9}$/.test(normalized ?? "") ? normalized : undefined;
}

export function normalizeReverseChargeConfirmation(value: unknown): ReverseChargeConfirmation | undefined {
  if (!value || typeof value !== "object" || !("evidence" in value) || !("confirmedAt" in value)
    || typeof value.evidence !== "string" || typeof value.confirmedAt !== "string") return undefined;
  const evidence = value.evidence.trim();
  const time = Date.parse(value.confirmedAt);
  if (evidence.length < 3 || evidence.length > 500 || !Number.isFinite(time)
    || new Date(time).toISOString() !== value.confirmedAt) return undefined;
  return { evidence, confirmedAt: value.confirmedAt };
}

export function resolveVatCategoryCode(vatRate: number | undefined, reverseCharge = false) {
  if (reverseCharge) return vatRate === 0 ? "AE" : undefined;
  return typeof vatRate === "number" && Number.isFinite(vatRate) && vatRate > 0
    ? "S"
    : undefined;
}

export function isValidIban(value: string | undefined) {
  const compact = value?.replace(/\s+/g, "").toUpperCase() ?? "";
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact)) return false;

  const rearranged = `${compact.slice(4)}${compact.slice(0, 4)}`;
  let remainder = 0;
  for (const character of rearranged) {
    const numeric =
      character >= "A" ? String(character.charCodeAt(0) - 55) : character;
    for (const digit of numeric) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1;
}

export function assessEInvoiceReadiness(
  input: EInvoiceReadinessInput,
): EInvoiceReadinessResult {
  const issues: EInvoiceReadinessIssue[] = [];
  const add = (
    code: EInvoiceReadinessIssue["code"],
    area: EInvoiceReadinessIssue["area"],
    message: string,
  ) => issues.push({ code, area, message });

  if (!input.profile) {
    add(
      "profile_not_selected",
      "implementation",
      "Ausgabeprofil und dazugehörige Geschäftsregeln sind noch nicht festgelegt.",
    );
  }
  if (!input.validator.available) {
    add(
      "validator_not_configured",
      "implementation",
      "Ein offizieller EN16931-/Profil-Validator ist noch nicht angebunden.",
    );
  } else if (!satisfiesEInvoiceValidationPolicy(input.validator)) {
    add(
      "validator_version_mismatch",
      "implementation",
      "Die installierte Validator- oder Regelversion entspricht nicht der freigegebenen Prüfkonfiguration.",
    );
  } else if (!input.validator.documentValidated) {
    add(
      "document_not_validated",
      "implementation",
      "Für diese Rechnung liegt noch keine erfolgreiche Prüfung des erzeugten XML-Dokuments vor.",
    );
  }
  if (!input.finalized) {
    add(
      "invoice_not_finalized",
      "invoice",
      "Die Rechnung ist noch nicht finalisiert.",
    );
  }
  if (!hasText(input.invoiceNumber)) {
    add("invoice_number_missing", "invoice", "Rechnungsnummer fehlt.");
  }
  if (!ISO_DATE_PATTERN.test(input.issueDate ?? "")) {
    add("issue_date_missing", "invoice", "Gültiges Ausstellungsdatum fehlt.");
  }
  if (!ISO_DATE_PATTERN.test(input.serviceDate ?? "")) {
    add("service_date_missing", "invoice", "Gültiges Leistungsdatum fehlt.");
  }
  if (!ISO_DATE_PATTERN.test(input.dueDate ?? "")) {
    add("due_date_missing", "invoice", "Gültiges Fälligkeitsdatum fehlt.");
  }
  if (!ISO_CURRENCY_PATTERN.test(input.currencyCode ?? "")) {
    add(
      "currency_invalid",
      "invoice",
      "ISO-Währungscode fehlt oder ist ungültig.",
    );
  }
  if (!hasText(input.seller.name)) {
    add("seller_name_missing", "party", "Name des Verkäufers fehlt.");
  }
  if (!hasText(input.seller.taxIdentifier)) {
    add(
      "seller_tax_identifier_missing",
      "party",
      "Steuerliche Kennung des Verkäufers fehlt.",
    );
  }
  if (!isCompleteAddress(input.seller.postalAddress)) {
    add(
      "seller_address_incomplete",
      "party",
      "Verkäuferanschrift muss strukturiert mit Straße, PLZ, Ort und Land vorliegen.",
    );
  }
  if (!hasText(input.buyer.name)) {
    add("buyer_name_missing", "party", "Name des Käufers fehlt.");
  }
  if (!isCompleteAddress(input.buyer.postalAddress)) {
    add(
      "buyer_address_incomplete",
      "party",
      "Käuferanschrift muss strukturiert mit Straße, PLZ, Ort und Land vorliegen.",
    );
  }

  if (input.reverseCharge) {
    if (!normalizeReverseChargeConfirmation(input.reverseChargeConfirmation)) {
      add("reverse_charge_confirmation_missing", "invoice", "Für § 13b fehlt die gespeicherte Bestätigung mit Nachweis.");
    }
    if (!germanVatIdentifier(input.seller.taxIdentifier) || !germanVatIdentifier(input.buyer.taxIdentifier)) {
      add("reverse_charge_identifiers_missing", "party", "Für diese §-13b-Ausgabe sind die deutschen USt-IdNrn. von Aussteller und Empfänger erforderlich.");
    }
    if (input.taxAmount !== 0 || input.netAmount !== input.grossAmount
      || input.lines.some(line => line.vatRate !== 0 || line.vatCategoryCode !== "AE")) {
      add("reverse_charge_amounts_invalid", "invoice", "Bei § 13b müssen alle Positionen und die Rechnung ohne ausgewiesene Umsatzsteuer vorliegen.");
    }
  } else if (input.lines.some(line => line.vatCategoryCode === "AE")) {
    add("reverse_charge_confirmation_missing", "invoice", "Kategorie AE setzt die ausdrücklich bestätigte §-13b-Behandlung voraus.");
  }

  if (input.profile === "XRECHNUNG") {
    if (!hasText(input.buyerReference)) {
      add(
        "buyer_reference_missing",
        "invoice",
        "Käuferreferenz beziehungsweise Leitweg-ID fehlt.",
      );
    }
    if (
      !hasText(input.seller.electronicAddress) ||
      !hasText(input.seller.electronicAddressScheme)
    ) {
      add(
        "seller_electronic_address_missing",
        "party",
        "Elektronische Adresse des Verkäufers inklusive Scheme fehlt.",
      );
    }
    if (
      !hasText(input.seller.contactTelephone) ||
      (input.seller.contactTelephone?.match(/\d/g)?.length ?? 0) < 3
    ) {
      add(
        "seller_contact_telephone_missing",
        "party",
        "Für XRechnung fehlt eine Verkäufer-Telefonnummer mit mindestens drei Ziffern.",
      );
    }
    if (
      !hasText(input.buyer.electronicAddress) ||
      !hasText(input.buyer.electronicAddressScheme)
    ) {
      add(
        "buyer_electronic_address_missing",
        "party",
        "Elektronische Adresse des Käufers inklusive Scheme fehlt.",
      );
    }
  }

  if (input.lines.length === 0) {
    add("line_missing", "line", "Mindestens eine Rechnungsposition fehlt.");
  }
  input.lines.forEach((line, index) => {
    const label = `Position ${index + 1}`;
    if (
      !hasText(line.id) ||
      !hasText(line.description) ||
      typeof line.quantity !== "number" ||
      !Number.isFinite(line.quantity) ||
      line.quantity <= 0 ||
      !isFiniteNonNegative(line.unitPrice) ||
      !isFiniteNonNegative(line.netAmount)
    ) {
      add("line_invalid", "line", `${label} enthält ungültige Grunddaten.`);
    }
    if (!UNECE_UNIT_PATTERN.test(line.unitCode ?? "")) {
      add(
        "line_unit_code_missing",
        "line",
        `${label} benötigt einen gültigen UNECE-Einheitencode.`,
      );
    }
    if (!hasText(line.vatCategoryCode)) {
      add(
        "line_vat_category_missing",
        "line",
        `${label} benötigt eine Umsatzsteuerkategorie.`,
      );
    }
  });

  if (!hasText(input.paymentMeansCode)) {
    add("payment_means_missing", "payment", "Codierte Zahlungsart fehlt.");
  } else if (
    (input.paymentMeansCode === "30" || input.paymentMeansCode === "58") &&
    !hasText(input.paymentAccountIdentifier)
  ) {
    add(
      "payment_account_missing",
      "payment",
      "Für die gewählte Überweisung fehlt die Zahlungskonto-Kennung.",
    );
  } else if (
    input.paymentMeansCode === "58" &&
    !isValidIban(input.paymentAccountIdentifier)
  ) {
    add(
      "payment_account_invalid",
      "payment",
      "Für die SEPA-Überweisung ist eine gültige IBAN erforderlich.",
    );
  }

  if (
    !isFiniteNonNegative(input.netAmount) ||
    !isFiniteNonNegative(input.taxAmount) ||
    !isFiniteNonNegative(input.grossAmount)
  ) {
    add("totals_invalid", "invoice", "Rechnungssummen sind ungültig.");
  } else if (
    Math.abs(input.netAmount + input.taxAmount - input.grossAmount) > 0.01
  ) {
    add(
      "totals_mismatch",
      "invoice",
      "Netto, Steuer und Brutto stimmen rechnerisch nicht überein.",
    );
  }

  return {
    ready: issues.length === 0,
    standard: "EN16931",
    revision: E_INVOICE_VALIDATION_POLICY.xrechnungVersion,
    validationPolicy: E_INVOICE_VALIDATION_POLICY,
    profile: input.profile,
    issues,
    invoiceIssueCount: issues.filter((issue) => issue.area !== "implementation")
      .length,
    implementationIssueCount: issues.filter(
      (issue) => issue.area === "implementation",
    ).length,
  };
}
