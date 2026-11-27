import assert from 'node:assert/strict';
import test from 'node:test';
import { validateDocumentInboxOriginal, validateSupplierInvoiceOriginal } from '../src/domain/supplierInvoiceOriginal';

test('accepts a real PDF signature and calculates a stable server hash', () => {
  const content = Buffer.from('%PDF-1.7\nunchanged invoice');
  const result = validateSupplierInvoiceOriginal({ content, mimeType: 'application/pdf', encodedFileName: 'Rechnung%202026.pdf' });
  assert.equal(result.fileName, 'Rechnung 2026.pdf');
  assert.equal(result.byteSize, content.length);
  assert.equal(result.sha256, '00e10d8fffa31cd3905d0eb2cc9d154d7bff2a82d4f5289990861703e244ee6f');
});

test('rejects spoofed content, unsafe names and empty files', () => {
  assert.throws(() => validateSupplierInvoiceOriginal({ content: Buffer.from('not a PDF'), mimeType: 'application/pdf', encodedFileName: 'invoice.pdf' }), /type_invalid/);
  assert.throws(() => validateSupplierInvoiceOriginal({ content: Buffer.from('%PDF-x'), mimeType: 'application/pdf', encodedFileName: '..%2Finvoice.pdf' }), /filename_invalid/);
  assert.throws(() => validateSupplierInvoiceOriginal({ content: Buffer.alloc(0), mimeType: 'application/pdf', encodedFileName: 'invoice.pdf' }), /size_invalid/);
});

test('accepts UBL and CII XML without trusting the filename extension', () => {
  const ubl = Buffer.from('<?xml version="1.0"?><Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"/>');
  const cii = Buffer.from('<?xml version="1.0"?><rsm:CrossIndustryInvoice xmlns:rsm="urn:test"/>');
  assert.equal(validateSupplierInvoiceOriginal({ content: ubl, mimeType: 'application/xml', encodedFileName: 'ubl.xml' }).mimeType, 'application/xml');
  assert.equal(validateSupplierInvoiceOriginal({ content: cii, mimeType: 'text/xml', encodedFileName: 'cii.xml' }).mimeType, 'text/xml');
});

test('accepts ISO 10303-21 STEP only in the general document inbox', () => {
  const step = Buffer.from('ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;');
  const result = validateDocumentInboxOriginal({ content: step, mimeType: 'model/step', encodedFileName: 'Treppenwange.step' });
  assert.equal(result.mimeType, 'model/step');
  assert.equal(result.fileName, 'Treppenwange.step');
  assert.throws(
    () => validateSupplierInvoiceOriginal({ content: step, mimeType: 'model/step', encodedFileName: 'Treppenwange.step' }),
    /type_invalid/,
  );
});

test('rejects a renamed text file pretending to be STEP', () => {
  assert.throws(
    () => validateDocumentInboxOriginal({ content: Buffer.from('ordinary text'), mimeType: 'model/step', encodedFileName: 'fake.stp' }),
    /type_invalid/,
  );
});
