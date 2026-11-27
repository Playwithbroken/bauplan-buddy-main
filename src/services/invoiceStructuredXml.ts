export type StructuredInvoiceLine = {
  description: string;
  quantity?: number;
  unit?: string;
  unitPrice?: number;
  total: number;
  lineNumber?: number;
};

export type StructuredInvoiceFields = {
  invoiceNumber?: string;
  invoiceDate?: string;
  dueDate?: string;
  supplierName?: string;
  subtotal?: number;
  taxAmount?: number;
  taxRate?: number;
  totalAmount?: number;
  currency?: string;
  positions?: StructuredInvoiceLine[];
};

const child = (parent: Element | Document | undefined, name: string): Element | undefined =>
  parent ? Array.from(parent.children).find((element) => element.localName === name) : undefined;

const descendant = (parent: Element | Document | undefined, name: string): Element | undefined =>
  parent ? Array.from(parent.getElementsByTagNameNS("*", name))[0] : undefined;

const descendants = (parent: Element | Document | undefined, name: string): Element[] =>
  parent ? Array.from(parent.getElementsByTagNameNS("*", name)) : [];

const value = (parent: Element | Document | undefined, name: string): string | undefined =>
  parent ? descendant(parent, name)?.textContent?.trim() || undefined : undefined;

const numberValue = (raw?: string): number | undefined => {
  if (!raw || !/^-?\d+(?:\.\d+)?$/.test(raw.trim())) return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const compactDate = (raw?: string): string | undefined => raw && /^\d{8}$/.test(raw)
  ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
  : raw;

export const parseStructuredInvoice = (xmlText: string): StructuredInvoiceFields => {
  const xml = new DOMParser().parseFromString(xmlText, "application/xml");
  if (xml.querySelector("parsererror")) throw new Error("Die XML-Rechnung ist nicht wohlgeformt.");
  const root = xml.documentElement;
  if (!root || !["Invoice", "CrossIndustryInvoice"].includes(root.localName)) {
    throw new Error("Die XML-Datei ist keine unterstützte UBL- oder CII-Rechnung.");
  }

  if (root.localName === "Invoice") {
    const supplier = descendant(root, "AccountingSupplierParty");
    const totals = descendant(root, "LegalMonetaryTotal");
    const taxTotal = descendant(root, "TaxTotal");
    const positions = descendants(root, "InvoiceLine").map((line, index) => {
      const quantity = descendant(line, "InvoicedQuantity");
      return {
        description: value(descendant(line, "Item"), "Name") || value(descendant(line, "Item"), "Description") || `Position ${index + 1}`,
        quantity: numberValue(quantity?.textContent?.trim()),
        unit: quantity?.getAttribute("unitCode") || undefined,
        unitPrice: numberValue(value(descendant(line, "Price"), "PriceAmount")),
        total: numberValue(value(line, "LineExtensionAmount")) ?? 0,
        lineNumber: Number(value(line, "ID")) || index + 1,
      };
    });
    return {
      invoiceNumber: child(root, "ID")?.textContent?.trim() || undefined,
      invoiceDate: value(root, "IssueDate"),
      dueDate: value(root, "DueDate"),
      supplierName: value(descendant(supplier, "PartyLegalEntity"), "RegistrationName") || value(descendant(supplier, "PartyName"), "Name"),
      subtotal: numberValue(value(totals, "TaxExclusiveAmount")) ?? numberValue(value(totals, "LineExtensionAmount")),
      taxAmount: numberValue(value(taxTotal, "TaxAmount")),
      taxRate: numberValue(value(descendant(taxTotal, "TaxCategory"), "Percent")),
      totalAmount: numberValue(value(totals, "PayableAmount")) ?? numberValue(value(totals, "TaxInclusiveAmount")),
      currency: value(root, "DocumentCurrencyCode"),
      positions,
    };
  }

  const exchanged = descendant(root, "ExchangedDocument");
  const settlement = descendant(root, "ApplicableHeaderTradeSettlement");
  const totals = descendant(settlement, "SpecifiedTradeSettlementHeaderMonetarySummation");
  const tax = descendant(settlement, "ApplicableTradeTax");
  const positions = descendants(root, "IncludedSupplyChainTradeLineItem").map((line, index) => {
    const quantity = descendant(line, "BilledQuantity");
    return {
      description: value(descendant(line, "SpecifiedTradeProduct"), "Name") || `Position ${index + 1}`,
      quantity: numberValue(quantity?.textContent?.trim()),
      unit: quantity?.getAttribute("unitCode") || undefined,
      unitPrice: numberValue(value(descendant(line, "NetPriceProductTradePrice"), "ChargeAmount")),
      total: numberValue(value(descendant(line, "SpecifiedTradeSettlementLineMonetarySummation"), "LineTotalAmount")) ?? 0,
      lineNumber: Number(value(descendant(line, "AssociatedDocumentLineDocument"), "LineID")) || index + 1,
    };
  });
  return {
    invoiceNumber: value(exchanged, "ID"),
    invoiceDate: compactDate(value(descendant(exchanged, "IssueDateTime"), "DateTimeString")),
    dueDate: compactDate(value(descendant(descendant(settlement, "SpecifiedTradePaymentTerms"), "DueDateDateTime"), "DateTimeString")),
    supplierName: value(descendant(root, "SellerTradeParty"), "Name"),
    subtotal: numberValue(value(totals, "TaxBasisTotalAmount")) ?? numberValue(value(totals, "LineTotalAmount")),
    taxAmount: numberValue(value(totals, "TaxTotalAmount")) ?? numberValue(value(tax, "CalculatedAmount")),
    taxRate: numberValue(value(tax, "RateApplicablePercent")),
    totalAmount: numberValue(value(totals, "DuePayableAmount")) ?? numberValue(value(totals, "GrandTotalAmount")),
    currency: value(settlement, "InvoiceCurrencyCode"),
    positions,
  };
};
