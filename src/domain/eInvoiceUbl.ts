import {
  E_INVOICE_VALIDATION_POLICY,
  assessEInvoiceReadiness,
  germanVatIdentifier,
  reverseChargeNotice,
} from "@/domain/eInvoiceReadiness";
import type {
  EInvoiceReadinessInput,
  EInvoiceReadinessIssue,
} from "@/domain/eInvoiceReadiness";

const UBL_INVOICE_NAMESPACE =
  "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2";
const UBL_CAC_NAMESPACE =
  "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2";
const UBL_CBC_NAMESPACE =
  "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2";
const EN16931_CUSTOMIZATION_ID = "urn:cen.eu:en16931:2017";
const XRECHNUNG_CUSTOMIZATION_ID =
  "urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0";
const PEPPOL_BILLING_PROFILE_ID =
  "urn:fdc:peppol.eu:2017:poacc:billing:01:1.0";

export class EInvoiceGenerationError extends Error {
  readonly issues: EInvoiceReadinessIssue[];

  constructor(issues: EInvoiceReadinessIssue[]) {
    super(issues.map((issue) => issue.message).join(" "));
    this.name = "EInvoiceGenerationError";
    this.issues = issues;
  }
}

function xml(value: string | number | undefined) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function money(value: number | undefined) {
  return Number(value).toFixed(2);
}

function quantity(value: number | undefined) {
  return Number(value).toFixed(4).replace(/\.?(?:0+)$/, "");
}

function partyXml(
  elementName: "AccountingSupplierParty" | "AccountingCustomerParty",
  party: EInvoiceReadinessInput["seller"],
  includeTaxIdentifier: boolean,
) {
  const endpoint =
    party.electronicAddress && party.electronicAddressScheme
      ? `<cbc:EndpointID schemeID="${xml(party.electronicAddressScheme)}">${xml(party.electronicAddress)}</cbc:EndpointID>`
      : "";
  const tax = includeTaxIdentifier
    ? `<cac:PartyTaxScheme><cbc:CompanyID>${xml(party.taxIdentifier)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>`
    : "";
  const contact = elementName === "AccountingSupplierParty"
    ? `<cac:Contact><cbc:Name>${xml(party.name)}</cbc:Name>${party.contactTelephone ? `<cbc:Telephone>${xml(party.contactTelephone)}</cbc:Telephone>` : ""}${party.electronicAddress ? `<cbc:ElectronicMail>${xml(party.electronicAddress)}</cbc:ElectronicMail>` : ""}</cac:Contact>`
    : "";

  return `<cac:${elementName}><cac:Party>${endpoint}<cac:PartyName><cbc:Name>${xml(party.name)}</cbc:Name></cac:PartyName><cac:PostalAddress><cbc:StreetName>${xml(party.postalAddress?.street)}</cbc:StreetName><cbc:CityName>${xml(party.postalAddress?.city)}</cbc:CityName><cbc:PostalZone>${xml(party.postalAddress?.postalCode)}</cbc:PostalZone><cac:Country><cbc:IdentificationCode>${xml(party.postalAddress?.countryCode)}</cbc:IdentificationCode></cac:Country></cac:PostalAddress>${tax}<cac:PartyLegalEntity><cbc:RegistrationName>${xml(party.name)}</cbc:RegistrationName></cac:PartyLegalEntity>${contact}</cac:Party></cac:${elementName}>`;
}

function getGenerationIssues(input: EInvoiceReadinessInput) {
  const result = assessEInvoiceReadiness({
    ...input,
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
  });
  return result.issues.filter(
    (issue) =>
      issue.code !== "validator_not_configured" &&
      issue.code !== "validator_version_mismatch" &&
      issue.code !== "document_not_validated",
  );
}

export function generateUblInvoiceXml(input: EInvoiceReadinessInput) {
  const issues = getGenerationIssues(input);
  if (issues.length > 0) throw new EInvoiceGenerationError(issues);

  const currency = input.currencyCode!;
  const vatRate = input.lines[0].vatRate!;
  const vatCategory = input.lines[0].vatCategoryCode!;
  const reverse = input.reverseCharge === true;
  const seller = reverse ? { ...input.seller, taxIdentifier: germanVatIdentifier(input.seller.taxIdentifier) } : input.seller;
  const buyer = reverse ? { ...input.buyer, taxIdentifier: germanVatIdentifier(input.buyer.taxIdentifier) } : input.buyer;
  const taxNotice = reverse ? `<cbc:Note>${reverseChargeNotice}</cbc:Note>` : "";
  const taxExemption = reverse
    ? `<cbc:TaxExemptionReasonCode>VATEX-EU-AE</cbc:TaxExemptionReasonCode><cbc:TaxExemptionReason>${reverseChargeNotice}</cbc:TaxExemptionReason>`
    : "";
  const customizationId =
    input.profile === "XRECHNUNG"
      ? XRECHNUNG_CUSTOMIZATION_ID
      : EN16931_CUSTOMIZATION_ID;
  const profile =
    input.profile === "XRECHNUNG"
      ? `<cbc:ProfileID>${PEPPOL_BILLING_PROFILE_ID}</cbc:ProfileID>`
      : "";
  const buyerReference = input.buyerReference
    ? `<cbc:BuyerReference>${xml(input.buyerReference)}</cbc:BuyerReference>`
    : "";

  const lines = input.lines
    .map(
      (line) =>
        `<cac:InvoiceLine><cbc:ID>${xml(line.id)}</cbc:ID><cbc:InvoicedQuantity unitCode="${xml(line.unitCode)}">${quantity(line.quantity)}</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="${currency}">${money(line.netAmount)}</cbc:LineExtensionAmount><cac:Item><cbc:Description>${xml(line.description)}</cbc:Description><cbc:Name>${xml(line.description)}</cbc:Name><cac:ClassifiedTaxCategory><cbc:ID>${xml(line.vatCategoryCode)}</cbc:ID><cbc:Percent>${quantity(line.vatRate)}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:ClassifiedTaxCategory></cac:Item><cac:Price><cbc:PriceAmount currencyID="${currency}">${money(line.unitPrice)}</cbc:PriceAmount></cac:Price></cac:InvoiceLine>`,
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?><Invoice xmlns="${UBL_INVOICE_NAMESPACE}" xmlns:cac="${UBL_CAC_NAMESPACE}" xmlns:cbc="${UBL_CBC_NAMESPACE}"><cbc:CustomizationID>${customizationId}</cbc:CustomizationID>${profile}<cbc:ID>${xml(input.invoiceNumber)}</cbc:ID><cbc:IssueDate>${xml(input.issueDate)}</cbc:IssueDate><cbc:DueDate>${xml(input.dueDate)}</cbc:DueDate><cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>${taxNotice}<cbc:DocumentCurrencyCode>${currency}</cbc:DocumentCurrencyCode>${buyerReference}${partyXml("AccountingSupplierParty", seller, true)}${partyXml("AccountingCustomerParty", buyer, reverse)}<cac:Delivery><cbc:ActualDeliveryDate>${xml(input.serviceDate)}</cbc:ActualDeliveryDate></cac:Delivery><cac:PaymentMeans><cbc:PaymentMeansCode>${xml(input.paymentMeansCode)}</cbc:PaymentMeansCode><cac:PayeeFinancialAccount><cbc:ID>${xml(input.paymentAccountIdentifier)}</cbc:ID></cac:PayeeFinancialAccount></cac:PaymentMeans><cac:TaxTotal><cbc:TaxAmount currencyID="${currency}">${money(input.taxAmount)}</cbc:TaxAmount><cac:TaxSubtotal><cbc:TaxableAmount currencyID="${currency}">${money(input.netAmount)}</cbc:TaxableAmount><cbc:TaxAmount currencyID="${currency}">${money(input.taxAmount)}</cbc:TaxAmount><cac:TaxCategory><cbc:ID>${xml(vatCategory)}</cbc:ID><cbc:Percent>${quantity(vatRate)}</cbc:Percent>${taxExemption}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal><cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="${currency}">${money(input.netAmount)}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="${currency}">${money(input.netAmount)}</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="${currency}">${money(input.grossAmount)}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="${currency}">${money(input.grossAmount)}</cbc:PayableAmount></cac:LegalMonetaryTotal>${lines}</Invoice>`;
}
