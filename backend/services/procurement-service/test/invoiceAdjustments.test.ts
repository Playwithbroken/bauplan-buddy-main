import assert from 'node:assert/strict';
import test from 'node:test';
import { extractStructuredInvoice } from '../src/domain/documentInboxExtraction';
import { buildDocumentInboxMatchProposal } from '../src/domain/documentInboxMatch';

const ubl = (adjustment: string, priceExtra = '') => extractStructuredInvoice(Buffer.from(`<Invoice><InvoiceLine><ID>1</ID><InvoicedQuantity unitCode="C62">2</InvoicedQuantity><Price><PriceAmount>50</PriceAmount>${priceExtra}</Price><LineExtensionAmount>95</LineExtensionAmount>${adjustment}</InvoiceLine></Invoice>`));
const adjustment = (indicator: string, amount: string) => `<AllowanceCharge><ChargeIndicator>${indicator}</ChargeIndicator><Amount>${amount}</Amount></AllowanceCharge>`;

test('UBL preserves line discount and charge, without deducting price discounts twice', () => {
  const invoice = ubl(adjustment('false', '10') + adjustment('true', '5'), adjustment('false', '20'));
  assert.deepEqual(invoice.positions[0].adjustments?.map(({ kind, amount }) => ({ kind, amount })),
    [{ kind: 'ALLOWANCE', amount: 10 }, { kind: 'CHARGE', amount: 5 }]);
  const checks = buildDocumentInboxMatchProposal(invoice, []).documentChecks;
  assert.equal(checks.some((check) => check.code.startsWith('POSITION_ARITHMETIC_MISMATCH')), false);
  assert.equal(checks.find((check) => check.code === 'POSITION_ADJUSTMENTS_REVIEW_1')?.severity, 'INFO');
});

test('CII reads nested charge indicator only from line settlement', () => {
  const invoice = extractStructuredInvoice(Buffer.from(`<CrossIndustryInvoice><IncludedSupplyChainTradeLineItem><BilledQuantity>2</BilledQuantity><NetPriceProductTradePrice><ChargeAmount>50</ChargeAmount></NetPriceProductTradePrice><SpecifiedLineTradeSettlement><SpecifiedTradeAllowanceCharge><ChargeIndicator><Indicator>false</Indicator></ChargeIndicator><ActualAmount>5</ActualAmount><Reason>Rabatt</Reason></SpecifiedTradeAllowanceCharge><SpecifiedTradeSettlementLineMonetarySummation><LineTotalAmount>95</LineTotalAmount></SpecifiedTradeSettlementLineMonetarySummation></SpecifiedLineTradeSettlement></IncludedSupplyChainTradeLineItem></CrossIndustryInvoice>`));
  assert.deepEqual(invoice.positions[0].adjustments, [{ kind: 'ALLOWANCE', amount: 5, reason: 'Rabatt' }]);
  assert.equal(buildDocumentInboxMatchProposal(invoice, []).documentChecks.some((check) => check.code.startsWith('POSITION_ARITHMETIC_MISMATCH')), false);
});

test('empty, malformed or negative adjustments remain reviewable and never disappear', () => {
  for (const xml of ['<AllowanceCharge/>', adjustment('unknown', '5'), adjustment('false', 'invalid'), adjustment('true', '-5')]) {
    const invoice = ubl(xml);
    const checks = buildDocumentInboxMatchProposal(invoice, []).documentChecks;
    assert.equal(checks.find((check) => check.code === 'POSITION_ADJUSTMENTS_REVIEW_1')?.severity, 'REVIEW_REQUIRED');
    assert.equal(checks.find((check) => check.code === 'POSITION_ARITHMETIC_INCOMPLETE_1')?.severity, 'REVIEW_REQUIRED');
  }
});

test('offsetting allowance and charge do not suppress an incorrect line total', () => {
  const checks = buildDocumentInboxMatchProposal(ubl(adjustment('false', '10') + adjustment('true', '10')), []).documentChecks;
  assert.ok(checks.some((check) => check.code === 'POSITION_ADJUSTMENTS_REVIEW_1'));
  assert.ok(checks.some((check) => check.code === 'POSITION_ARITHMETIC_MISMATCH_1'));
});
