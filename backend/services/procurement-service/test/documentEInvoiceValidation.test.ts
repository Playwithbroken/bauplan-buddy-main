import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertAcceptedEInvoiceValidation,
  buildEInvoiceValidationRecord,
  expectedStructuredDocumentSha256,
  isStructuredInvoiceExtraction,
} from '../src/domain/documentEInvoiceValidation';

const base = {
  format: 'CII' as const, orderReferences: [], positions: [], missingFields: [], confidence: 1,
};

test('requires accepted hash-bound evidence for structured invoices', () => {
  assert.equal(isStructuredInvoiceExtraction(base), true);
  assert.throws(() => assertAcceptedEInvoiceValidation(base, 'a'.repeat(64)), /validation_missing/);
  const failed = { ...base, standardValidation: {
    accepted: false, standard: 'EN16931', documentSha256: 'a'.repeat(64),
    reportXmlSha256: 'b'.repeat(64), reportHtmlSha256: 'c'.repeat(64), validatedAt: new Date().toISOString(), policy: {},
  } };
  assert.throws(() => assertAcceptedEInvoiceValidation(failed, 'a'.repeat(64)), /validation_failed/);
  assert.throws(() => assertAcceptedEInvoiceValidation({ ...failed, standardValidation: { ...failed.standardValidation, accepted: true } }, 'd'.repeat(64)), /validation_mismatch/);
  assert.doesNotThrow(() => assertAcceptedEInvoiceValidation({ ...failed, standardValidation: { ...failed.standardValidation, accepted: true } }, 'a'.repeat(64)));
});

test('uses the embedded XML hash for ZUGFeRD and builds complete persistence data', () => {
  const embeddedHash = 'd'.repeat(64);
  assert.equal(expectedStructuredDocumentSha256({ ...base, format: 'ZUGFERD', embeddedDocumentSha256: embeddedHash }, 'a'.repeat(64)), embeddedHash);
  assert.equal(expectedStructuredDocumentSha256({ ...base, format: 'ZUGFERD', embeddedDocumentSha256: embeddedHash, standardValidation: {
    accepted: true, standard: 'ZUGFERD', documentSha256: 'a'.repeat(64), reportXmlSha256: 'b'.repeat(64), reportHtmlSha256: 'c'.repeat(64), validatedAt: new Date().toISOString(), policy: { validatedArtifact: 'ORIGINAL_PDF' },
  } }, 'a'.repeat(64)), 'a'.repeat(64));
  const record = buildEInvoiceValidationRecord({
    accepted: true, exitCode: 0, documentSha256: embeddedHash,
    reportXmlSha256: 'b'.repeat(64), reportHtmlSha256: 'c'.repeat(64),
    reportXml: Buffer.from('<report/>'), reportHtml: Buffer.from('<html/>'),
    policy: { standard: 'EN16931', xrechnungVersion: '3.0.2', validatorEngineVersion: '1.6.0', validatorConfigurationRelease: '2026-01-31', cenRulesVersion: '1.3.15', javaRuntimeVersion: '21' },
  }, 2, 'system:test');
  assert.equal(record.sequence, 2);
  assert.equal(record.standard, 'EN16931');
  assert.equal(record.validatedBy, 'system:test');
  assert.equal(record.reportXml.toString(), '<report/>');
});
