import { createHash } from 'node:crypto';

export const MAX_SUPPLIER_INVOICE_ORIGINAL_BYTES = 20 * 1024 * 1024;

const allowedMimeTypes = new Set([
  'application/pdf',
  'application/xml',
  'text/xml',
  'image/png',
  'image/jpeg',
  'image/tiff',
]);
const documentInboxMimeTypes = new Set([...allowedMimeTypes, 'model/step']);

const hasPrefix = (content: Buffer, bytes: readonly number[]) =>
  bytes.every((byte, index) => content[index] === byte);

const contentMatchesMimeType = (content: Buffer, mimeType: string) => {
  if (mimeType === 'application/pdf') return content.subarray(0, 5).toString('ascii') === '%PDF-';
  if (mimeType === 'application/xml' || mimeType === 'text/xml') {
    const start = content.subarray(0, Math.min(content.length, 2048)).toString('utf8').replace(/^\uFEFF/, '').trimStart();
    return /<(?:[\w.-]+:)?(?:Invoice|CrossIndustryInvoice)(?:\s|>)/.test(start);
  }
  if (mimeType === 'image/png') return hasPrefix(content, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (mimeType === 'image/jpeg') return hasPrefix(content, [0xff, 0xd8, 0xff]);
  if (mimeType === 'image/tiff') return hasPrefix(content, [0x49, 0x49, 0x2a, 0x00]) || hasPrefix(content, [0x4d, 0x4d, 0x00, 0x2a]);
  if (mimeType === 'model/step') {
    const text = content.subarray(0, Math.min(content.length, 4096)).toString('ascii').trimStart();
    const tail = content.subarray(Math.max(0, content.length - 4096)).toString('ascii');
    return text.startsWith('ISO-10303-21;') && tail.includes('END-ISO-10303-21;');
  }
  return false;
};

export type SupplierInvoiceOriginalInput = {
  content: Buffer;
  mimeType: string;
  encodedFileName: string | undefined;
};

const validateOriginal = (input: SupplierInvoiceOriginalInput, mimeTypes: Set<string>) => {
  if (!Buffer.isBuffer(input.content) || input.content.length < 1 || input.content.length > MAX_SUPPLIER_INVOICE_ORIGINAL_BYTES) {
    throw new Error('supplier_invoice_original_size_invalid');
  }
  const mimeType = input.mimeType.split(';', 1)[0].trim().toLowerCase();
  if (!mimeTypes.has(mimeType) || !contentMatchesMimeType(input.content, mimeType)) {
    throw new Error('supplier_invoice_original_type_invalid');
  }
  let fileName = '';
  try {
    fileName = decodeURIComponent(input.encodedFileName ?? '').trim();
  } catch {
    throw new Error('supplier_invoice_original_filename_invalid');
  }
  if (!fileName || fileName.length > 255 || /[\u0000-\u001f\\/]/.test(fileName)) {
    throw new Error('supplier_invoice_original_filename_invalid');
  }
  return {
    content: input.content,
    mimeType,
    fileName,
    byteSize: input.content.length,
    sha256: createHash('sha256').update(input.content).digest('hex'),
  };
};

export const validateSupplierInvoiceOriginal = (input: SupplierInvoiceOriginalInput) =>
  validateOriginal(input, allowedMimeTypes);

export const validateDocumentInboxOriginal = (input: SupplierInvoiceOriginalInput) =>
  validateOriginal(input, documentInboxMimeTypes);
