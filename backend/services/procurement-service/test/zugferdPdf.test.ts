import assert from 'node:assert/strict';
import test from 'node:test';
import PDFDocument from 'pdfkit';
import { extractZugferdInvoiceFromPdf } from '../src/domain/zugferdPdf';

const cii = Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocument><ram:ID>RE-ZF-2026-17</ram:ID><ram:IssueDateTime><udt:DateTimeString>20260921</udt:DateTimeString></ram:IssueDateTime></rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
    <ram:IncludedSupplyChainTradeLineItem><ram:AssociatedDocumentLineDocument><ram:LineID>1</ram:LineID></ram:AssociatedDocumentLineDocument><ram:SpecifiedTradeProduct><ram:Name>Stahlprofil</ram:Name></ram:SpecifiedTradeProduct><ram:SpecifiedLineTradeAgreement><ram:NetPriceProductTradePrice><ram:ChargeAmount>100.00</ram:ChargeAmount></ram:NetPriceProductTradePrice></ram:SpecifiedLineTradeAgreement><ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="C62">2</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery><ram:SpecifiedLineTradeSettlement><ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>200.00</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation></ram:SpecifiedLineTradeSettlement></ram:IncludedSupplyChainTradeLineItem>
    <ram:ApplicableHeaderTradeAgreement><ram:BuyerReference>LEIT-1</ram:BuyerReference><ram:SellerTradeParty><ram:Name>Metall Lieferant GmbH</ram:Name></ram:SellerTradeParty><ram:BuyerOrderReferencedDocument><ram:IssuerAssignedID>BE-2026-42</ram:IssuerAssignedID></ram:BuyerOrderReferencedDocument></ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode><ram:ApplicableTradeTax><ram:CalculatedAmount>38.00</ram:CalculatedAmount><ram:RateApplicablePercent>19</ram:RateApplicablePercent></ram:ApplicableTradeTax><ram:SpecifiedTradePaymentTerms><ram:DueDateDateTime><udt:DateTimeString>20261005</udt:DateTimeString></ram:DueDateDateTime></ram:SpecifiedTradePaymentTerms><ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>200.00</ram:LineTotalAmount><ram:TaxBasisTotalAmount>200.00</ram:TaxBasisTotalAmount><ram:TaxTotalAmount>38.00</ram:TaxTotalAmount><ram:GrandTotalAmount>238.00</ram:GrandTotalAmount><ram:DuePayableAmount>238.00</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation></ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>`);

const createPdf = (attachments: Array<{ name: string; content: Buffer }>) => new Promise<Buffer>((resolve) => {
  const document = new PDFDocument({ size: 'A4' });
  const chunks: Buffer[] = [];
  document.on('data', (chunk: Buffer) => chunks.push(chunk));
  document.on('end', () => resolve(Buffer.concat(chunks)));
  document.text('Rechnung mit eingebetteten strukturierten Daten');
  attachments.forEach((attachment) => document.file(attachment.content, { name: attachment.name, type: 'application/xml' }));
  document.end();
});

test('extracts the embedded Factur-X CII before visible PDF text', async () => {
  const result = await extractZugferdInvoiceFromPdf(await createPdf([{ name: 'factur-x.xml', content: cii }]));
  assert.ok(result);
  assert.equal(result.fileName, 'factur-x.xml');
  assert.match(result.sha256, /^[a-f0-9]{64}$/);
  assert.equal(result.extraction.format, 'ZUGFERD');
  assert.equal(result.extraction.invoiceNumber, 'RE-ZF-2026-17');
  assert.equal(result.extraction.supplierName, 'Metall Lieferant GmbH');
  assert.equal(result.extraction.netAmount, 200);
  assert.equal(result.extraction.grossAmount, 238);
  assert.deepEqual(result.extraction.orderReferences, ['BE-2026-42']);
  assert.equal(result.extraction.positions[0].unitPrice, 100);
});

test('returns null when a PDF has no standard ZUGFeRD attachment', async () => {
  assert.equal(await extractZugferdInvoiceFromPdf(await createPdf([])), null);
  assert.equal(await extractZugferdInvoiceFromPdf(await createPdf([{ name: 'notes.xml', content: cii }])), null);
});

test('fails closed for conflicting embedded invoices and forbidden XML declarations', async () => {
  const changed = Buffer.from(cii.toString().replace('RE-ZF-2026-17', 'RE-ZF-2026-18'));
  await assert.rejects(async () => extractZugferdInvoiceFromPdf(await createPdf([
    { name: 'factur-x.xml', content: cii }, { name: 'ZUGFeRD-invoice.xml', content: changed },
  ])), /document_inbox_embedded_invoice_ambiguous/);
  const unsafe = Buffer.from(`<!DOCTYPE x [<!ENTITY file SYSTEM "file:///etc/passwd">]>${cii.toString()}`);
  await assert.rejects(async () => extractZugferdInvoiceFromPdf(await createPdf([{ name: 'factur-x.xml', content: unsafe }])), /document_inbox_xml_declaration_forbidden/);
});
