import { getPrismaClient, Prisma } from '@bauplan/database';
import { extractDocumentText, extractInvoiceFromText } from '../domain/documentTextExtraction';
import { extractZugferdInvoiceFromPdf } from '../domain/zugferdPdf';
import { extractStructuredInvoice } from '../domain/documentInboxExtraction';
import { buildEInvoiceValidationRecord } from '../domain/documentEInvoiceValidation';
import { validateEInvoiceXml } from '../security/eInvoiceStandardValidator';
import { validateZugferdPdf } from '../security/zugferdStandardValidator';
import { extractSupplierOrderDocument } from '../domain/supplierOrderDocument';

type Logger = { info(payload: unknown, message?: string): void; warn(payload: unknown, message?: string): void; error(payload: unknown, message?: string): void };
const supportedMimeTypes = ['application/pdf', 'application/xml', 'text/xml', 'image/png', 'image/jpeg', 'image/tiff'];

export const readDocumentExtractionConfiguration = (environment: NodeJS.ProcessEnv = process.env) => {
  const pollMs = Number(environment.DOCUMENT_EXTRACTION_POLL_MS ?? 5_000);
  const batchSize = Number(environment.DOCUMENT_EXTRACTION_BATCH_SIZE ?? 2);
  return {
    enabled: environment.DOCUMENT_EXTRACTION_ENABLED !== 'false',
    pollMs: Number.isInteger(pollMs) && pollMs >= 1_000 && pollMs <= 300_000 ? pollMs : 5_000,
    batchSize: Number.isInteger(batchSize) && batchSize >= 1 && batchSize <= 5 ? batchSize : 2,
  };
};

export const createDocumentExtractionWorker = (logger: Logger) => {
  const configuration = readDocumentExtractionConfiguration();
  if (!configuration.enabled) {
    logger.warn({}, 'document text extraction disabled');
    return { enabled: false, start: () => undefined, stop: () => undefined, runOnce: async () => 0 };
  }
  const db = getPrismaClient();
  let timer: NodeJS.Timeout | undefined;
  let running = false;

  const processNext = async () => {
    const candidate = await db.documentInboxItem.findFirst({
      where: { status: 'RECEIVED', documentType: null, mimeType: { in: supportedMimeTypes } },
      select: { id: true, organizationId: true, mimeType: true, content: true, fileName: true },
      orderBy: { receivedAt: 'asc' },
    });
    if (!candidate) return false;
    const claimed = await db.documentInboxItem.updateMany({
      where: { id: candidate.id, organizationId: candidate.organizationId, status: 'RECEIVED', documentType: null },
      data: { status: 'PROCESSING' },
    });
    if (claimed.count !== 1) return true;
    try {
      const original = Buffer.from(candidate.content);
      const embedded = candidate.mimeType === 'application/pdf' ? await extractZugferdInvoiceFromPdf(original) : null;
      const directXml = ['application/xml', 'text/xml'].includes(candidate.mimeType);
      const structuredContent = directXml ? original : embedded?.xmlContent;
      const text = structuredContent ? null : await extractDocumentText(original, candidate.mimeType);
      const extraction = embedded?.extraction ?? (directXml ? extractStructuredInvoice(original) : extractInvoiceFromText(text!.text, text!.source, text!.confidence));
      const orderDocument = text ? extractSupplierOrderDocument(text.text, text.source, text.confidence) : null;
      const eInvoiceValidation = embedded
        ? await validateZugferdPdf(original)
        : structuredContent ? await validateEInvoiceXml(structuredContent) : null;
      const source = embedded ? 'ZUGFERD_XML' : directXml ? 'STRUCTURED_XML' : text!.source;
      const pageCount = embedded?.pageCount ?? text?.pageCount ?? 1;
      const documentType = orderDocument?.kind ?? (extraction ? 'SUPPLIER_INVOICE' : 'OTHER_BUSINESS_DOCUMENT');
      const recognized = orderDocument ?? extraction;
      await db.$transaction(async (transaction) => {
        await transaction.documentInboxItem.updateMany({
          where: { id: candidate.id, organizationId: candidate.organizationId, status: 'PROCESSING' },
          data: {
            status: 'REVIEW_REQUIRED',
            documentType,
            ...(recognized ? {
              extraction: recognized as unknown as Prisma.InputJsonValue,
              extractionScore: new Prisma.Decimal(recognized.confidence),
            } : {}),
          },
        });
        if (eInvoiceValidation) {
          const latest = await transaction.documentInboxEInvoiceValidation.aggregate({
            where: { organizationId: candidate.organizationId, documentInboxItemId: candidate.id },
            _max: { sequence: true },
          });
          await transaction.documentInboxEInvoiceValidation.create({ data: {
            organizationId: candidate.organizationId, documentInboxItemId: candidate.id,
            ...buildEInvoiceValidationRecord(eInvoiceValidation, (latest._max.sequence ?? 0) + 1, 'system:document-extraction'),
          } });
        }
        await transaction.procurementAuditEvent.create({ data: {
          organizationId: candidate.organizationId,
          actorId: 'system:document-extraction', actorRole: 'SYSTEM', action: orderDocument ? 'DOCUMENT_ORDER_EXTRACTED' : extraction ? 'DOCUMENT_INVOICE_EXTRACTED' : 'DOCUMENT_CLASSIFICATION_REVIEW_REQUIRED',
          entityType: 'DocumentInboxItem', entityId: candidate.id,
          payload: { fileName: candidate.fileName, mimeType: candidate.mimeType, source, pageCount, confidence: extraction?.confidence ?? text?.confidence ?? 0, missingFields: extraction?.missingFields ?? [], ...(embedded ? { embeddedFileName: embedded.fileName, embeddedByteSize: embedded.byteSize, embeddedSha256: embedded.sha256 } : {}), ...(eInvoiceValidation ? { eInvoiceValidation: { accepted: eInvoiceValidation.accepted, standard: eInvoiceValidation.policy.standard, documentSha256: eInvoiceValidation.documentSha256, reportXmlSha256: eInvoiceValidation.reportXmlSha256, reportHtmlSha256: eInvoiceValidation.reportHtmlSha256 } } : {}) },
        } });
      });
      logger.info({ documentId: candidate.id, documentType, source }, 'document text extraction completed');
    } catch (error) {
      const reason = error instanceof Error ? error.message.slice(0, 100) : 'document_text_extraction_failed';
      await db.$transaction([
        db.documentInboxItem.updateMany({
          where: { id: candidate.id, organizationId: candidate.organizationId, status: 'PROCESSING' },
          data: { status: 'REVIEW_REQUIRED', documentType: 'EXTRACTION_FAILED' },
        }),
        db.procurementAuditEvent.create({ data: {
          organizationId: candidate.organizationId,
          actorId: 'system:document-extraction', actorRole: 'SYSTEM', action: 'DOCUMENT_EXTRACTION_FAILED',
          entityType: 'DocumentInboxItem', entityId: candidate.id,
          payload: { fileName: candidate.fileName, mimeType: candidate.mimeType, reason },
        } }),
      ]);
      logger.error({ documentId: candidate.id, reason }, 'document text extraction failed');
    }
    return true;
  };

  const runOnce = async () => {
    if (running) return 0;
    running = true;
    let processed = 0;
    try {
      for (let index = 0; index < configuration.batchSize; index += 1) {
        if (!(await processNext())) break;
        processed += 1;
      }
      return processed;
    } finally {
      running = false;
    }
  };

  return {
    enabled: true,
    runOnce,
    start: () => {
      void db.documentInboxItem.updateMany({
        where: { status: 'PROCESSING', documentType: null, updatedAt: { lt: new Date(Date.now() - 15 * 60_000) } },
        data: { status: 'RECEIVED' },
      }).then(({ count }) => { if (count) logger.warn({ count }, 'recovered stale document extraction claims'); })
        .then(() => runOnce()).catch((error) => logger.error({ error: error instanceof Error ? error.message.slice(0, 200) : 'startup_failed' }, 'document extraction startup failed'));
      timer = setInterval(() => void runOnce().catch((error) => logger.error({ error: error instanceof Error ? error.message.slice(0, 200) : 'poll_failed' }, 'document extraction poll failed')), configuration.pollMs);
      timer.unref();
      logger.info({ pollMs: configuration.pollMs, batchSize: configuration.batchSize }, 'document extraction worker started');
    },
    stop: () => { if (timer) clearInterval(timer); },
  };
};
