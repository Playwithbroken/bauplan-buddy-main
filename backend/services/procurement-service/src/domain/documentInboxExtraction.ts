export type InvoiceExtraction = {
  format: 'UBL' | 'CII' | 'ZUGFERD' | 'PDF_TEXT' | 'OCR';
  invoiceNumber?: string;
  invoiceDate?: string;
  dueDate?: string;
  supplierName?: string;
  currency?: string;
  netAmount?: number;
  taxAmount?: number;
  grossAmount?: number;
  taxRate?: number;
  buyerReference?: string;
  projectReferences?: string[];
  orderReferences: string[];
  positions: Array<{ lineNumber: number; description: string; quantity?: number; unit?: string; unitPrice?: number; netAmount?: number;
    priceBasis?: { amount?: number; quantity?: number; unit?: string; reviewRequired: boolean };
    adjustments?: Array<{ kind: 'ALLOWANCE' | 'CHARGE' | 'UNKNOWN'; amount?: number; reason?: string }> }>;
  missingFields: string[];
  confidence: number;
  embeddedDocumentSha256?: string;
  standardValidation?: {
    id?: string;
    sequence?: number;
    accepted: boolean;
    standard: string;
    documentSha256: string;
    reportXmlSha256: string;
    reportHtmlSha256: string;
    validatedAt: string;
    validatedBy?: string;
    exitCode?: number | null;
    policy: Record<string, string>;
  };
};

const decodeXml = (value: string) => value
  .replace(/<[^>]*>/g, ' ')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/\s+/g, ' ').trim();

const tagPattern = (name: string, global = false) => new RegExp(
  `<(?:[\\w.-]+:)?${name}\\b([^>]*)>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${name}\\s*>`,
  global ? 'gi' : 'i',
);
const tag = (xml: string, name: string) => {
  const match = tagPattern(name).exec(xml);
  return match ? decodeXml(match[2]) || undefined : undefined;
};
const section = (xml: string, name: string) => tagPattern(name).exec(xml)?.[2];
const sections = (xml: string, name: string) => Array.from(xml.matchAll(tagPattern(name, true)), (match) => ({ attributes: match[1], xml: match[2] }));
export function invoiceProjectReferences(values: (string | undefined)[]) {
  const references = values.map(value => value?.normalize('NFC').trim() ?? '')
    .filter(value => value.length > 0 && value.length <= 160 && !/[\u0000-\u001f\u007f]/.test(value));
  return [...new Set(references)].slice(0, 8);
}

export function invoiceProjectReferenceLookup(reference: string) {
  const normalizeDashes = (value: string) => value.replace(/[‐‑‒–—−]/g, '-');
  // A number followed by a heading separator, or a full BV code followed by a name.
  const separated = /^([\p{L}\p{N}][\p{L}\p{N}._/‐‑‒–—−-]{0,59})\s+(?:[·|–—]|-)\s+(\S.*)$/u.exec(reference);
  const bvCode = /^(BV[-‐‑‒–—−/][A-Z0-9._/‐‑‒–—−-]{1,56}) +(\S.*)$/i.exec(reference);
  const compound = [separated, bvCode].find(match => match && /\d/.test(match[1]));
  const number = compound?.[1];
  return {
    numbers: [...new Set([reference, normalizeDashes(reference), ...(number ? [number, normalizeDashes(number)] : [])]
      .map(value => value.toLocaleLowerCase('de-DE')))],
    description: compound?.[2] ?? null,
  };
}
const decimal = (value?: string) => value && /^-?\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value)) ? Number(value) : undefined;
const extractAdjustments = (xml: string, group: string, amountTag: string, reasonTag: string) => {
  const entries = sections(xml, group).map(({ xml: adjustment }): NonNullable<InvoiceExtraction['positions'][number]['adjustments']>[number] => {
    const indicator = tag(adjustment, 'ChargeIndicator');
    return { kind: indicator === 'true' || indicator === '1' ? 'CHARGE' : indicator === 'false' || indicator === '0' ? 'ALLOWANCE' : 'UNKNOWN',
      amount: decimal(tag(adjustment, amountTag)), reason: tag(adjustment, reasonTag) };
  });
  const occurrences = xml.match(new RegExp(`<(?:[\\w.-]+:)?${group}\\b`, 'g'))?.length ?? 0;
  if (occurrences !== entries.length) entries.push({ kind: 'UNKNOWN' });
  return entries.length ? { adjustments: entries } : {};
};
const extractPrice = (priceXml: string, amountTag: string, basisTag: string, invoiceUnit?: string) => {
  const amount = decimal(tag(priceXml, amountTag));
  const basis = tagPattern(basisTag).exec(priceXml);
  if (!basis) return new RegExp(`<(?:[\\w.-]+:)?${basisTag}\\b`).test(priceXml)
    ? { unitPrice: undefined, priceBasis: { amount, reviewRequired: true } }
    : { unitPrice: amount };
  const quantity = decimal(decodeXml(basis[2]));
  const unit = unitCode(basis[1]);
  const perUnit = amount !== undefined && quantity !== undefined && quantity > 0 ? amount / quantity : Number.NaN;
  // Persistence stores four decimal places. Do not silently round a finer price.
  const reviewRequired = !Number.isFinite(perUnit) || perUnit < 0
    || Boolean(unit && unit !== invoiceUnit)
    || !Number.isSafeInteger(Math.round(perUnit * 10000))
    || Math.abs(perUnit * 10000 - Math.round(perUnit * 10000)) > 0.000001;
  return { unitPrice: reviewRequired ? undefined : perUnit,
    priceBasis: { amount, quantity, unit, reviewRequired } };
};
const compactDate = (value?: string) => value && /^\d{8}$/.test(value) ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}` : value;
const unitCode = (attributes: string) => /\bunitCode\s*=\s*["']([^"']+)["']/i.exec(attributes)?.[1];

const finalize = ({ projectReferences, ...data }: Omit<InvoiceExtraction, 'missingFields' | 'confidence'>): InvoiceExtraction => {
  const required = [['invoiceNumber', data.invoiceNumber], ['invoiceDate', data.invoiceDate], ['supplierName', data.supplierName], ['currency', data.currency], ['netAmount', data.netAmount], ['grossAmount', data.grossAmount]] as const;
  const missingFields = required.filter(([, value]) => value === undefined || value === '').map(([name]) => name);
  const confidence = Math.round(((required.length - missingFields.length) / required.length) * 10000) / 10000;
  return { ...data, ...(projectReferences?.length ? { projectReferences } : {}), missingFields, confidence };
};

export const extractStructuredInvoice = (content: Buffer): InvoiceExtraction => {
  const xml = content.toString('utf8').replace(/^\uFEFF/, '').trim();
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error('document_inbox_xml_declaration_forbidden');
  if (/<(?:[\w.-]+:)?Invoice\b/i.test(xml)) {
    const supplier = section(xml, 'AccountingSupplierParty') ?? '';
    const totals = section(xml, 'LegalMonetaryTotal') ?? '';
    const tax = section(xml, 'TaxTotal') ?? '';
    const orderReferences = sections(xml, 'OrderReference').map((item) => tag(item.xml, 'ID')).filter((value): value is string => Boolean(value));
    const positions = sections(xml, 'InvoiceLine').map((item, index) => {
      const quantityMatch = tagPattern('InvoicedQuantity').exec(item.xml);
      const itemSection = section(item.xml, 'Item') ?? '';
      return {
        lineNumber: Number(tag(item.xml, 'ID')) || index + 1,
        description: tag(itemSection, 'Name') || tag(itemSection, 'Description') || `Position ${index + 1}`,
        quantity: decimal(quantityMatch ? decodeXml(quantityMatch[2]) : undefined),
        unit: quantityMatch ? unitCode(quantityMatch[1]) : undefined,
        ...extractPrice(section(item.xml, 'Price') ?? '', 'PriceAmount', 'BaseQuantity', quantityMatch ? unitCode(quantityMatch[1]) : undefined),
        // Price-level discounts are already reflected in PriceAmount, not a second line deduction.
        ...extractAdjustments(item.xml.replace(tagPattern('Price', true), ''), 'AllowanceCharge', 'Amount', 'AllowanceChargeReason'),
        netAmount: decimal(tag(item.xml, 'LineExtensionAmount')),
      };
    });
    return finalize({
      format: 'UBL', invoiceNumber: tag(xml, 'ID'), invoiceDate: tag(xml, 'IssueDate'), dueDate: tag(xml, 'DueDate'),
      supplierName: tag(section(supplier, 'PartyLegalEntity') ?? '', 'RegistrationName') || tag(section(supplier, 'PartyName') ?? '', 'Name'),
      currency: tag(xml, 'DocumentCurrencyCode'), netAmount: decimal(tag(totals, 'TaxExclusiveAmount') || tag(totals, 'LineExtensionAmount')),
      taxAmount: decimal(tag(tax, 'TaxAmount')), grossAmount: decimal(tag(totals, 'PayableAmount') || tag(totals, 'TaxInclusiveAmount')),
      taxRate: decimal(tag(section(tax, 'TaxCategory') ?? '', 'Percent')), buyerReference: tag(xml, 'BuyerReference'), orderReferences, positions,
      projectReferences: invoiceProjectReferences(sections(xml, 'ProjectReference').map(({ xml }) => tag(xml, 'ID'))),
    });
  }
  if (/<(?:[\w.-]+:)?CrossIndustryInvoice\b/i.test(xml)) {
    const exchanged = section(xml, 'ExchangedDocument') ?? '';
    const settlement = section(xml, 'ApplicableHeaderTradeSettlement') ?? '';
    const totals = section(settlement, 'SpecifiedTradeSettlementHeaderMonetarySummation') ?? '';
    const tax = section(settlement, 'ApplicableTradeTax') ?? '';
    const agreement = section(xml, 'ApplicableHeaderTradeAgreement') ?? '';
    const orderReferences = sections(agreement, 'BuyerOrderReferencedDocument').map((item) => tag(item.xml, 'IssuerAssignedID')).filter((value): value is string => Boolean(value));
    const positions = sections(xml, 'IncludedSupplyChainTradeLineItem').map((item, index) => {
      const quantityMatch = tagPattern('BilledQuantity').exec(item.xml);
      return {
        lineNumber: Number(tag(section(item.xml, 'AssociatedDocumentLineDocument') ?? '', 'LineID')) || index + 1,
        description: tag(section(item.xml, 'SpecifiedTradeProduct') ?? '', 'Name') || `Position ${index + 1}`,
        quantity: decimal(quantityMatch ? decodeXml(quantityMatch[2]) : undefined), unit: quantityMatch ? unitCode(quantityMatch[1]) : undefined,
        ...extractPrice(section(item.xml, 'NetPriceProductTradePrice') ?? '', 'ChargeAmount', 'BasisQuantity', quantityMatch ? unitCode(quantityMatch[1]) : undefined),
        ...extractAdjustments(section(item.xml, 'SpecifiedLineTradeSettlement') ?? '', 'SpecifiedTradeAllowanceCharge', 'ActualAmount', 'Reason'),
        netAmount: decimal(tag(section(item.xml, 'SpecifiedTradeSettlementLineMonetarySummation') ?? '', 'LineTotalAmount')),
      };
    });
    return finalize({
      format: 'CII', invoiceNumber: tag(exchanged, 'ID'), invoiceDate: compactDate(tag(section(exchanged, 'IssueDateTime') ?? '', 'DateTimeString')),
      dueDate: compactDate(tag(section(section(settlement, 'SpecifiedTradePaymentTerms') ?? '', 'DueDateDateTime') ?? '', 'DateTimeString')),
      supplierName: tag(section(agreement, 'SellerTradeParty') ?? '', 'Name'), currency: tag(settlement, 'InvoiceCurrencyCode'),
      netAmount: decimal(tag(totals, 'TaxBasisTotalAmount') || tag(totals, 'LineTotalAmount')), taxAmount: decimal(tag(totals, 'TaxTotalAmount') || tag(tax, 'CalculatedAmount')),
      grossAmount: decimal(tag(totals, 'DuePayableAmount') || tag(totals, 'GrandTotalAmount')), taxRate: decimal(tag(tax, 'RateApplicablePercent')),
      buyerReference: tag(agreement, 'BuyerReference'), orderReferences, positions,
      projectReferences: invoiceProjectReferences(sections(agreement, 'SpecifiedProcuringProject').flatMap(({ xml }) => [tag(xml, 'ID'), tag(xml, 'Name')])),
    });
  }
  throw new Error('document_inbox_xml_invoice_unsupported');
};
