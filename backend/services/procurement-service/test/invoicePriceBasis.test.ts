import assert from 'node:assert/strict';
import test from 'node:test';
import { extractStructuredInvoice } from '../src/domain/documentInboxExtraction';
import { buildDocumentInboxMatchProposal } from '../src/domain/documentInboxMatch';

const extract = (format: 'UBL' | 'CII', basis: string, amount = '25') => extractStructuredInvoice(Buffer.from(format === 'UBL'
  ? `<Invoice><InvoiceLine><ID>1</ID><InvoicedQuantity unitCode="C62">200</InvoicedQuantity><Item><Name>Schrauben</Name></Item><Price><PriceAmount>${amount}</PriceAmount>${basis}</Price><LineExtensionAmount>50</LineExtensionAmount></InvoiceLine></Invoice>`
  : `<CrossIndustryInvoice><IncludedSupplyChainTradeLineItem><SpecifiedTradeProduct><Name>Schrauben</Name></SpecifiedTradeProduct><BilledQuantity unitCode="C62">200</BilledQuantity><NetPriceProductTradePrice><ChargeAmount>${amount}</ChargeAmount>${basis}</NetPriceProductTradePrice><SpecifiedTradeSettlementLineMonetarySummation><LineTotalAmount>50</LineTotalAmount></SpecifiedTradeSettlementLineMonetarySummation></IncludedSupplyChainTradeLineItem></CrossIndustryInvoice>`));

for (const format of ['UBL', 'CII'] as const) {
  const tag = format === 'UBL' ? 'BaseQuantity' : 'BasisQuantity';
  test(`${format}: price per 100 retains original basis and matches the price per piece`, () => {
    const invoice = extract(format, `<${tag} unitCode="C62">100</${tag}>`);
    assert.equal(invoice.positions[0].unitPrice, 0.25);
    assert.deepEqual(invoice.positions[0].priceBasis, { amount: 25, quantity: 100, unit: 'C62', reviewRequired: false });
    const proposal = buildDocumentInboxMatchProposal({ ...invoice, supplierName: 'Lieferant', currency: 'EUR', orderReferences: ['BE-1'] }, [{
      id: 'o', number: 'BE-1', version: 1, supplierName: 'Lieferant', currency: 'EUR', totalAmount: 50, deliveryNoteNumbers: [],
      lines: [{ id: 'l', description: 'Schrauben', unit: 'C62', quantity: 200, receivedQuantity: 200, alreadyInvoicedQuantity: 0, unitPrice: 0.25 }],
    }]);
    assert.equal(proposal.lineComparisons[0].status, 'MATCHED');
    assert.equal(proposal.documentChecks.some((check) => check.code.startsWith('POSITION_')), false);
  });
  test(`${format}: invalid bases, differing units and excessive precision cannot be silently booked`, () => {
    for (const basis of [`<${tag}>0</${tag}>`, `<${tag}>-1</${tag}>`, `<${tag}>abc</${tag}>`, `<${tag}/>`, `<${tag} unitCode="KGM">100</${tag}>`, `<${tag}>3</${tag}>`]) {
      const position = extract(format, basis).positions[0];
      assert.equal(position.unitPrice, undefined, basis);
      assert.equal(position.priceBasis?.reviewRequired, true, basis);
    }
  });
}
