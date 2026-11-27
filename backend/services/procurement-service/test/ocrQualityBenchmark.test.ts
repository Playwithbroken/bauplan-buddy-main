import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateOcrBenchmark, renderOcrBenchmarkMarkdown, type OcrBenchmarkCaseResult } from '../src/domain/ocrQualityBenchmark';

const invoice = (overrides: Record<string, unknown> = {}) => ({
  format: 'OCR' as const, invoiceNumber: 'RE-17', invoiceDate: '2026-09-21', dueDate: '2026-10-05', supplierName: 'Muster GmbH', currency: 'EUR',
  netAmount: 100, taxAmount: 19, grossAmount: 119, taxRate: 19, orderReferences: ['BE-42'],
  positions: [{ lineNumber: 1, description: 'Stahlblech', quantity: 2, unit: 'Stk.', unitPrice: 50, netAmount: 100 }],
  missingFields: [], confidence: 0.95, ...overrides,
});
const expected = { isInvoice: true, invoiceNumber: 'RE-17', invoiceDate: '2026-09-21', dueDate: '2026-10-05', supplierName: 'Muster GmbH', currency: 'EUR', netAmount: 100, taxAmount: 19, grossAmount: 119, taxRate: 19, orderReferences: ['BE-42'], positions: [{ description: 'Stahlblech', quantity: 2, unit: 'Stk.', unitPrice: 50, netAmount: 100 }] };

test('calculates field, position, classification and runtime gates without exposing business values', () => {
  const cases: OcrBenchmarkCaseResult[] = [
    { id: 'case-001', expected, extraction: invoice(), source: 'OCR', pageCount: 1, durationMs: 1000, errorCode: null },
    { id: 'case-002', expected: { isInvoice: false }, extraction: null, source: 'PDF_TEXT', pageCount: 1, durationMs: 100, errorCode: null },
  ];
  const report = evaluateOcrBenchmark(cases, { minimumCases: 2, minimumInvoiceCases: 1, minimumNonInvoiceCases: 1, minimumOcrCases: 1, minimumMultiPageCases: 0, classificationAccuracy: 1, invoiceRecall: 1, maximumFalsePositiveRate: 0, headerFieldAccuracy: 1, amountFieldAccuracy: 1, positionRecall: 1, positionPrecision: 1, maximumFailureRate: 0, maximumP95DurationMs: 2000 });
  assert.equal(report.passed, true);
  assert.equal(report.metrics.positionRecall, 1);
  const serialized = JSON.stringify(report);
  assert.doesNotMatch(serialized, /RE-17|Muster GmbH|Stahlblech|BE-42/);
  assert.match(renderOcrBenchmarkMarkdown(report), /BESTANDEN/);
});

test('fails independently for missed invoices, wrong amounts, extra positions and extraction errors', () => {
  const report = evaluateOcrBenchmark([
    { id: 'missed', expected, extraction: null, source: 'OCR', pageCount: 1, durationMs: 35_000, errorCode: 'document_text_empty' },
    { id: 'wrong', expected, extraction: invoice({ grossAmount: 120, positions: [...invoice().positions, { lineNumber: 2, description: 'Extra', quantity: 1, unit: 'Stk.', unitPrice: 1, netAmount: 1 }] }), source: 'OCR', pageCount: 1, durationMs: 500, errorCode: null },
  ], { minimumCases: 2, minimumInvoiceCases: 2, minimumNonInvoiceCases: 0, minimumOcrCases: 2, minimumMultiPageCases: 0, classificationAccuracy: 1, invoiceRecall: 1, maximumFalsePositiveRate: 0, headerFieldAccuracy: 1, amountFieldAccuracy: 1, positionRecall: 1, positionPrecision: 1, maximumFailureRate: 0, maximumP95DurationMs: 30_000 });
  assert.equal(report.passed, false);
  assert.equal(report.gates.invoiceRecall, false);
  assert.equal(report.gates.amountFieldAccuracy, false);
  assert.equal(report.gates.positionPrecision, false);
  assert.equal(report.gates.failureRate, false);
  assert.equal(report.gates.p95DurationMs, false);
});
