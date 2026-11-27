import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateEInvoiceValidationBenchmark,
  renderEInvoiceValidationBenchmarkMarkdown,
  type EInvoiceBenchmarkCaseResult,
  type EInvoiceBenchmarkThresholds,
} from '../src/domain/eInvoiceValidationBenchmark';

const thresholds: EInvoiceBenchmarkThresholds = {
  minimumCases: 3,
  minimumUblCases: 1,
  minimumCiiCases: 1,
  minimumZugferdCases: 1,
  minimumRejectedCases: 1,
  decisionAccuracy: 1,
  evidenceIntegrity: 1,
  maximumTechnicalFailureRate: 0,
  maximumP95DurationMs: 5_000,
};

const passingCases: EInvoiceBenchmarkCaseResult[] = [
  { id: 'ubl-valid-001', profileClass: 'UBL', expectedAccepted: true, actualAccepted: true, evidenceValid: true, durationMs: 500, errorCode: null, validatorKind: 'KOSIT', validatorVersion: '1.5.0' },
  { id: 'cii-invalid-001', profileClass: 'CII', expectedAccepted: false, actualAccepted: false, evidenceValid: true, durationMs: 600, errorCode: null, validatorKind: 'KOSIT', validatorVersion: '1.5.0' },
  { id: 'zugferd-valid-001', profileClass: 'ZUGFERD', expectedAccepted: true, actualAccepted: true, evidenceValid: true, durationMs: 900, errorCode: null, validatorKind: 'MUSTANG', validatorVersion: '2.26.0' },
];

test('passes only a complete, exact and hash-verified format mix', () => {
  const report = evaluateEInvoiceValidationBenchmark(passingCases, thresholds);
  assert.equal(report.passed, true);
  assert.equal(report.metrics.decisionAccuracy, 1);
  assert.equal(report.metrics.evidenceIntegrity, 1);
  assert.match(renderEInvoiceValidationBenchmarkMarkdown(report), /BESTANDEN/);
  assert.doesNotMatch(JSON.stringify(report), /invoice\.pdf|Rechnungsnummer|Lieferant/);
});

test('fails independently on wrong decisions, broken evidence, technical errors and latency', () => {
  const report = evaluateEInvoiceValidationBenchmark([
    { ...passingCases[0], actualAccepted: false },
    { ...passingCases[1], evidenceValid: false },
    { ...passingCases[2], actualAccepted: null, evidenceValid: false, durationMs: 8_000, errorCode: 'zugferd_validator_timeout' },
  ], thresholds);
  assert.equal(report.passed, false);
  assert.equal(report.gates.decisionAccuracy, false);
  assert.equal(report.gates.evidenceIntegrity, false);
  assert.equal(report.gates.technicalFailureRate, false);
  assert.equal(report.gates.p95DurationMs, false);
});
