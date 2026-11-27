export const DOCUMENT_REPROCESS_CONFIRMATION = 'REPROCESS_DOCUMENT_INBOX_ITEM' as const;

const reprocessableMimeTypes = new Set(['application/pdf', 'application/xml', 'text/xml', 'image/png', 'image/jpeg', 'image/tiff']);
const reprocessableDocumentTypes = new Set(['EXTRACTION_FAILED', 'OTHER_BUSINESS_DOCUMENT', 'SUPPLIER_INVOICE', 'SUPPLIER_ORDER_CONFIRMATION', 'PURCHASE_ORDER']);

export type DocumentReprocessInput = {
  expectedUpdatedAt: Date;
  reason: string;
  confirmation: typeof DOCUMENT_REPROCESS_CONFIRMATION;
};

export const parseDocumentReprocessInput = (input: Record<string, unknown>): DocumentReprocessInput => {
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  const expectedUpdatedAt = new Date(String(input.expectedUpdatedAt ?? ''));
  if (input.confirmation !== DOCUMENT_REPROCESS_CONFIRMATION
    || reason.length < 3 || reason.length > 500
    || Number.isNaN(expectedUpdatedAt.getTime())) {
    throw new Error('document_reprocess_input_invalid');
  }
  return { expectedUpdatedAt, reason, confirmation: DOCUMENT_REPROCESS_CONFIRMATION };
};

export const canReprocessDocument = (item: {
  status: string;
  mimeType: string;
  documentType: string | null;
  linkedEntityId: string | null;
}) => item.status === 'REVIEW_REQUIRED'
  && item.linkedEntityId === null
  && reprocessableMimeTypes.has(item.mimeType)
  && item.documentType !== null
  && reprocessableDocumentTypes.has(item.documentType);
