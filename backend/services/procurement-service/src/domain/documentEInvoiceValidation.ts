import type { EInvoiceValidationEvidence } from '../security/eInvoiceStandardValidator';
import type { InvoiceExtraction } from './documentInboxExtraction';

export const isStructuredInvoiceExtraction = (extraction: InvoiceExtraction) =>
  extraction.format === 'UBL' || extraction.format === 'CII' || extraction.format === 'ZUGFERD';

export const buildEInvoiceValidationRecord = (
  evidence: EInvoiceValidationEvidence,
  sequence: number,
  validatedBy: string,
) => ({
  sequence,
  standard: evidence.policy.standard,
  accepted: evidence.accepted,
  exitCode: evidence.exitCode,
  documentSha256: evidence.documentSha256,
  reportXmlSha256: evidence.reportXmlSha256,
  reportHtmlSha256: evidence.reportHtmlSha256,
  reportXml: evidence.reportXml,
  reportHtml: evidence.reportHtml,
  policy: evidence.policy,
  validatedBy,
});

export const toEInvoiceValidationSummary = (validation: {
  id: string;
  sequence: number;
  accepted: boolean;
  standard: string;
  documentSha256: string;
  reportXmlSha256: string;
  reportHtmlSha256: string;
  policy: unknown;
  validatedAt: Date;
  validatedBy: string;
  exitCode: number | null;
}) => ({
  id: validation.id,
  sequence: validation.sequence,
  accepted: validation.accepted,
  standard: validation.standard,
  documentSha256: validation.documentSha256,
  reportXmlSha256: validation.reportXmlSha256,
  reportHtmlSha256: validation.reportHtmlSha256,
  validatedAt: validation.validatedAt.toISOString(),
  validatedBy: validation.validatedBy,
  exitCode: validation.exitCode,
  policy: validation.policy as Record<string, string>,
});

export const expectedStructuredDocumentSha256 = (
  extraction: InvoiceExtraction,
  originalDocumentSha256: string,
) => extraction.format === 'ZUGFERD' && extraction.standardValidation?.policy.validatedArtifact !== 'ORIGINAL_PDF'
  ? extraction.embeddedDocumentSha256
  : originalDocumentSha256;

export const assertAcceptedEInvoiceValidation = (
  extraction: InvoiceExtraction,
  originalDocumentSha256: string,
) => {
  if (!isStructuredInvoiceExtraction(extraction)) return;
  const expectedHash = expectedStructuredDocumentSha256(extraction, originalDocumentSha256);
  if (!expectedHash || !extraction.standardValidation) throw new Error('document_inbox_einvoice_validation_missing');
  if (extraction.standardValidation.documentSha256 !== expectedHash) throw new Error('document_inbox_einvoice_validation_mismatch');
  if (!extraction.standardValidation.accepted) throw new Error('document_inbox_einvoice_validation_failed');
};
