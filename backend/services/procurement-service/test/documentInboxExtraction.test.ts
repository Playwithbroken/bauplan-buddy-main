import assert from 'node:assert/strict';
import test from 'node:test';
import { extractStructuredInvoice, invoiceProjectReferenceLookup } from '../src/domain/documentInboxExtraction';

test('reads structured project references separately from buyer references', () => {
  const ubl = '<Invoice><BuyerReference>Leitweg</BuyerReference><ProjectReference><ID>BV-101</ID></ProjectReference></Invoice>';
  assert.deepEqual(extractStructuredInvoice(Buffer.from(ubl)).projectReferences, ['BV-101']);
  const cii = '<CrossIndustryInvoice><ApplicableHeaderTradeAgreement><SpecifiedProcuringProject><ID>BV-101</ID><Name>Sporthalle &amp; Werkstatt</Name></SpecifiedProcuringProject></ApplicableHeaderTradeAgreement></CrossIndustryInvoice>';
  assert.deepEqual(extractStructuredInvoice(Buffer.from(cii)).projectReferences, ['BV-101', 'Sporthalle & Werkstatt']);
});

test('prepares exact project number matches without discarding conflicting names', () => {
  assert.deepEqual(invoiceProjectReferenceLookup('BV–2026–010 · Werkhalle'), {
    numbers: ['bv–2026–010 · werkhalle', 'bv-2026-010 · werkhalle', 'bv–2026–010', 'bv-2026-010'],
    description: 'Werkhalle',
  });
  assert.deepEqual(invoiceProjectReferenceLookup('4711 – Sporthalle'), {
    numbers: ['4711 – sporthalle', '4711 - sporthalle', '4711'], description: 'Sporthalle',
  });
  assert.deepEqual(invoiceProjectReferenceLookup('Werkhalle 10 Nord'), { numbers: ['werkhalle 10 nord'], description: null });
});

test('extracts invoice header, order reference and positions from UBL', () => {
  const result = extractStructuredInvoice(Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
    <Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
      xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"
      xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2">
      <cbc:ID>RE-2026-17</cbc:ID>
      <cbc:IssueDate>2026-09-10</cbc:IssueDate>
      <cbc:DueDate>2026-10-10</cbc:DueDate>
      <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
      <cbc:BuyerReference>PR-4711</cbc:BuyerReference>
      <cac:OrderReference><cbc:ID>BE-2026-1</cbc:ID></cac:OrderReference>
      <cac:AccountingSupplierParty><cac:Party><cac:PartyLegalEntity><cbc:RegistrationName>Stahlbau Muster GmbH</cbc:RegistrationName></cac:PartyLegalEntity></cac:Party></cac:AccountingSupplierParty>
      <cac:TaxTotal><cbc:TaxAmount currencyID="EUR">19.00</cbc:TaxAmount><cac:TaxSubtotal><cac:TaxCategory><cbc:Percent>19</cbc:Percent></cac:TaxCategory></cac:TaxSubtotal></cac:TaxTotal>
      <cac:LegalMonetaryTotal><cbc:TaxExclusiveAmount currencyID="EUR">100.00</cbc:TaxExclusiveAmount><cbc:TaxInclusiveAmount currencyID="EUR">119.00</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="EUR">119.00</cbc:PayableAmount></cac:LegalMonetaryTotal>
      <cac:InvoiceLine><cbc:ID>1</cbc:ID><cbc:InvoicedQuantity unitCode="C62">2</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="EUR">100.00</cbc:LineExtensionAmount><cac:Item><cbc:Name>Stahlteil S235</cbc:Name></cac:Item><cac:Price><cbc:PriceAmount currencyID="EUR">50.00</cbc:PriceAmount></cac:Price></cac:InvoiceLine>
    </Invoice>`));

  assert.deepEqual(result, {
    format: 'UBL', invoiceNumber: 'RE-2026-17', invoiceDate: '2026-09-10', dueDate: '2026-10-10',
    supplierName: 'Stahlbau Muster GmbH', currency: 'EUR', netAmount: 100, taxAmount: 19,
    grossAmount: 119, taxRate: 19, buyerReference: 'PR-4711', orderReferences: ['BE-2026-1'],
    positions: [{ lineNumber: 1, description: 'Stahlteil S235', quantity: 2, unit: 'C62', unitPrice: 50, netAmount: 100 }],
    missingFields: [], confidence: 1,
  });
});

test('extracts invoice header, order reference and positions from CII', () => {
  const result = extractStructuredInvoice(Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
    <rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
      <rsm:ExchangedDocument><ram:ID>RE-CII-42</ram:ID><ram:IssueDateTime><udt:DateTimeString format="102">20260910</udt:DateTimeString></ram:IssueDateTime></rsm:ExchangedDocument>
      <rsm:SupplyChainTradeTransaction>
        <ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>7</ram:LineID></ram:AssociatedDocumentLineDocument><ram:SpecifiedTradeProduct><ram:Name>Pulverbeschichtung</ram:Name></ram:SpecifiedTradeProduct><ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>80.00</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement><ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="H87">3</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery><ram:SpecifiedLineTradeSettlement><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>240.00</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>
        <ram:ApplicableHeaderTradeAgreement><ram:BuyerReference>PROJEKT-9</ram:BuyerReference><ram:SellerTradeParty><ram:Name>Lackiererei Nord GmbH</ram:Name></ram:SellerTradeParty><ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>BE-88</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument></ram:ApplicableHeaderTradeAgreement>
        <ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode><ram:ApplicableTradeTax><ram:CalculatedAmount>0.00</ram:CalculatedAmount><ram:RateApplicablePercent>0</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradePaymentTerms><ram:DueDateDateTime><udt:DateTimeString format="102">20261010</udt:DateTimeString></ram:DueDateDateTime></ram:SpecifiedTradePaymentTerms><ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>240.00</ram:LineTotalAmount><ram:TaxBasisTotalAmount>240.00</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">0.00</ram:TaxTotalAmount><ram:GrandTotalAmount>240.00</ram:GrandTotalAmount><ram:DuePayableAmount>240.00</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation></ram:ApplicableHeaderTradeSettlement>
      </rsm:SupplyChainTradeTransaction>
    </rsm:CrossIndustryInvoice>`));

  assert.equal(result.format, 'CII');
  assert.equal(result.invoiceNumber, 'RE-CII-42');
  assert.equal(result.invoiceDate, '2026-09-10');
  assert.equal(result.dueDate, '2026-10-10');
  assert.equal(result.supplierName, 'Lackiererei Nord GmbH');
  assert.equal(result.taxRate, 0);
  assert.deepEqual(result.orderReferences, ['BE-88']);
  assert.deepEqual(result.positions[0], { lineNumber: 7, description: 'Pulverbeschichtung', quantity: 3, unit: 'H87', unitPrice: 80, netAmount: 240 });
  assert.equal(result.confidence, 1);
});

test('reports missing fields and refuses XML entities', () => {
  const incomplete = extractStructuredInvoice(Buffer.from('<Invoice><ID>1</ID></Invoice>'));
  assert.ok(incomplete.confidence < 1);
  assert.ok(incomplete.missingFields.includes('supplierName'));

  assert.throws(
    () => extractStructuredInvoice(Buffer.from('<!DOCTYPE Invoice [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><Invoice><ID>&xxe;</ID></Invoice>')),
    /document_inbox_xml_declaration_forbidden/,
  );
});
