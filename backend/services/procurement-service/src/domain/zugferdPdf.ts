import { createHash } from 'node:crypto';
import { extractStructuredInvoice, type InvoiceExtraction } from './documentInboxExtraction';

export const MAX_ZUGFERD_XML_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_ATTACHMENTS = 20;
const invoiceFileNames = new Set(['factur-x.xml', 'zugferd-invoice.xml']);

export type ZugferdExtraction = {
  extraction: InvoiceExtraction;
  fileName: string;
  byteSize: number;
  sha256: string;
  pageCount: number;
  xmlContent: Buffer;
};

const baseName = (value: string) => value.replace(/\\/g, '/').split('/').pop()?.trim().toLowerCase() ?? '';

export const extractZugferdInvoiceFromPdf = async (content: Buffer): Promise<ZugferdExtraction | null> => {
  const canvasApi = await import('@napi-rs/canvas');
  const globals = globalThis as unknown as Record<string, unknown>;
  globals.DOMMatrix ??= canvasApi.DOMMatrix;
  globals.ImageData ??= canvasApi.ImageData;
  globals.Path2D ??= canvasApi.Path2D;
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(content), useWorkerFetch: false });
  const pdf = await loadingTask.promise;
  try {
    const attachments = await pdf.getAttachments();
    if (!attachments) return null;
    if (attachments.size > MAX_PDF_ATTACHMENTS) throw new Error('document_inbox_pdf_attachment_limit');
    const candidates: Array<{ fileName: string; content: Buffer }> = [];
    for (const [id, attachment] of attachments.entries()) {
      const fileName = baseName(attachment.filename || attachment.rawFilename || id);
      if (!invoiceFileNames.has(fileName)) continue;
      const bytes = attachment.content ?? await pdf.getAttachmentContent(id);
      if (!bytes?.byteLength) throw new Error('document_inbox_embedded_invoice_empty');
      if (bytes.byteLength > MAX_ZUGFERD_XML_BYTES) throw new Error('document_inbox_embedded_invoice_size_limit');
      candidates.push({ fileName, content: Buffer.from(bytes) });
    }
    if (!candidates.length) return null;
    const distinct = candidates.filter((candidate, index) => candidates.findIndex((other) => other.content.equals(candidate.content)) === index);
    if (distinct.length !== 1) throw new Error('document_inbox_embedded_invoice_ambiguous');
    const candidate = distinct[0];
    const structured = extractStructuredInvoice(candidate.content);
    if (structured.format !== 'CII') throw new Error('document_inbox_embedded_invoice_format_invalid');
    return {
      extraction: { ...structured, format: 'ZUGFERD', embeddedDocumentSha256: createHash('sha256').update(candidate.content).digest('hex') },
      fileName: candidate.fileName,
      byteSize: candidate.content.byteLength,
      sha256: createHash('sha256').update(candidate.content).digest('hex'),
      pageCount: pdf.numPages,
      xmlContent: candidate.content,
    };
  } finally {
    await loadingTask.destroy();
  }
};
