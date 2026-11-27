import { ImapFlow } from 'imapflow';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { extractStructuredInvoice, type InvoiceExtraction } from '../domain/documentInboxExtraction';
import { MAX_INBOUND_EMAIL_BYTES, parseInboundEmail, type ParsedInboundEmail } from '../domain/inboundEmail';
import { validateDocumentInboxOriginal } from '../domain/supplierInvoiceOriginal';
import { enforceDocumentMalwareScan } from '../security/documentMalwareScanner';
import { validateEInvoiceXml, type EInvoiceValidationEvidence } from '../security/eInvoiceStandardValidator';
import { buildEInvoiceValidationRecord } from '../domain/documentEInvoiceValidation';

type Logger = { info(payload: unknown, message?: string): void; warn(payload: unknown, message?: string): void; error(payload: unknown, message?: string): void };
type ImapConfiguration = { host: string; port: number; secure: boolean; user: string; password?: string; accessToken?: string; mailbox: string; organizationId: string; pollMs: number };
const supportedMimeTypes = new Set(['application/pdf', 'application/xml', 'text/xml', 'image/png', 'image/jpeg', 'image/tiff', 'model/step']);

export const shouldImportInboundAttachment = (
  attachment: Pick<ParsedInboundEmail['attachments'][number], 'mimeType' | 'contentDisposition'>,
) => supportedMimeTypes.has(attachment.mimeType)
  && !(attachment.contentDisposition === 'inline' && attachment.mimeType.startsWith('image/'));

export const readProcurementImapConfiguration = (environment: NodeJS.ProcessEnv = process.env): ImapConfiguration | null => {
  const host = environment.PROCUREMENT_IMAP_HOST?.trim();
  const user = environment.PROCUREMENT_IMAP_USER?.trim();
  const password = environment.PROCUREMENT_IMAP_PASSWORD;
  const accessToken = environment.PROCUREMENT_IMAP_ACCESS_TOKEN;
  const organizationId = environment.PROCUREMENT_IMAP_ORGANIZATION_ID?.trim();
  const mailbox = environment.PROCUREMENT_IMAP_MAILBOX?.trim() || 'INBOX';
  const port = Number(environment.PROCUREMENT_IMAP_PORT ?? 993);
  const pollMs = Number(environment.PROCUREMENT_IMAP_POLL_MS ?? 60_000);
  if (!host || !user || (!password && !accessToken) || !organizationId || !mailbox || !Number.isInteger(port) || port < 1 || port > 65535 || !Number.isInteger(pollMs) || pollMs < 10_000) return null;
  return { host, user, password, accessToken, organizationId, mailbox, port, pollMs, secure: environment.PROCUREMENT_IMAP_SECURE !== 'false' };
};

const optionsFor = (configuration: ImapConfiguration) => ({
  host: configuration.host, port: configuration.port, secure: configuration.secure, logger: false as const,
  auth: { user: configuration.user, ...(configuration.accessToken ? { accessToken: configuration.accessToken } : { pass: configuration.password! }) },
  socketTimeout: 20_000,
});

export const probeProcurementImap = async (environment: NodeJS.ProcessEnv = process.env) => {
  const configuration = readProcurementImapConfiguration(environment);
  if (!configuration) return { configured: false, ready: false };
  const client = new ImapFlow(optionsFor(configuration));
  try { await client.connect(); await client.logout(); return { configured: true, ready: true }; }
  catch { client.close(); return { configured: true, ready: false }; }
};

export const createDocumentInboxEmailWorker = (logger: Logger) => {
  const configuration = readProcurementImapConfiguration();
  if (!configuration) {
    logger.warn({}, 'document inbox email import disabled: IMAP configuration incomplete');
    return { enabled: false, start: () => undefined, stop: () => undefined, runOnce: async () => 0 };
  }
  const db = getPrismaClient();
  let timer: NodeJS.Timeout | undefined; let running = false;
  const runOnce = async () => {
    if (running) return 0; running = true; let processed = 0;
    const client = new ImapFlow(optionsFor(configuration));
    try {
      await client.connect();
      const lock = await client.getMailboxLock(configuration.mailbox);
      try {
        const unseen = await client.search({ seen: false }, { uid: true });
        const uids = Array.isArray(unseen) ? unseen.slice(0, 10) : [];
        if (!uids.length) return 0;
        const messages = await client.fetchAll(uids, { uid: true, envelope: true, source: true, size: true }, { uid: true });
        for (const message of messages) {
          if (!message.source || Number(message.size) > MAX_INBOUND_EMAIL_BYTES) {
            await client.messageFlagsAdd(message.uid, ['\\Seen', '\\Flagged'], { uid: true });
            logger.error({ uid: message.uid }, 'inbound email rejected: missing or oversized source'); continue;
          }
          try {
            const parsed = await parseInboundEmail(message.source);
            const duplicate = await db.documentInboxEmail.findFirst({ where: { organizationId: configuration.organizationId, OR: [{ messageId: parsed.messageId }, { rawSha256: parsed.rawSha256 }] }, select: { id: true } });
            if (duplicate) { await client.messageFlagsAdd(message.uid, ['\\Seen'], { uid: true }); continue; }
            let rejectionReason: 'malware_detected' | 'unsafe_attachment' | null = null;
            try { await enforceDocumentMalwareScan(message.source); }
            catch (error) {
              if (!(error instanceof Error) || error.message !== 'document_malware_detected') throw error;
              rejectionReason = 'malware_detected';
            }
            const documents: Array<{ attachment: ParsedInboundEmail['attachments'][number]; document: ReturnType<typeof validateDocumentInboxOriginal>; extraction: InvoiceExtraction | null; eInvoiceValidation: EInvoiceValidationEvidence | null }> = [];
            for (const attachment of parsed.attachments) {
              if (rejectionReason) break;
              if (!shouldImportInboundAttachment(attachment)) continue;
              try {
                const document = validateDocumentInboxOriginal({ content: attachment.content, mimeType: attachment.mimeType, encodedFileName: encodeURIComponent(attachment.fileName) });
                await enforceDocumentMalwareScan(document.content);
                const extraction = ['application/xml', 'text/xml'].includes(document.mimeType) ? extractStructuredInvoice(document.content) : null;
                const eInvoiceValidation = extraction ? await validateEInvoiceXml(document.content) : null;
                documents.push({ attachment, document, extraction, eInvoiceValidation });
              } catch (error) {
                if (error instanceof Error && error.message === 'document_scanner_unavailable') throw error;
                rejectionReason = error instanceof Error && error.message === 'document_malware_detected' ? 'malware_detected' : 'unsafe_attachment';
              }
            }
            if (rejectionReason) {
              await db.documentInboxEmail.create({ data: { organizationId: configuration.organizationId, messageId: parsed.messageId, senderEmail: parsed.senderEmail, subject: parsed.subject, receivedAt: parsed.receivedAt, status: 'REJECTED', rawMime: null, rawSha256: parsed.rawSha256, rawByteSize: parsed.rawByteSize, rejectionReason } });
              await client.messageFlagsAdd(message.uid, ['\\Seen', '\\Flagged'], { uid: true });
              logger.error({ messageId: parsed.messageId, reason: rejectionReason }, 'inbound email rejected'); continue;
            }
            const existing = documents.length ? await db.documentInboxItem.findMany({ where: { organizationId: configuration.organizationId, sha256: { in: documents.map(({ document }) => document.sha256) } }, select: { sha256: true } }) : [];
            const existingHashes = new Set(existing.map(({ sha256 }) => sha256));
            await db.$transaction(async (transaction) => {
              const email = await transaction.documentInboxEmail.create({ data: { organizationId: configuration.organizationId, messageId: parsed.messageId, senderEmail: parsed.senderEmail, subject: parsed.subject, receivedAt: parsed.receivedAt, status: documents.length ? 'PROCESSED' : 'IGNORED', rawMime: message.source!, rawSha256: parsed.rawSha256, rawByteSize: parsed.rawByteSize } });
              for (const { attachment, document, extraction, eInvoiceValidation } of documents) {
                if (existingHashes.has(document.sha256)) continue;
                const item = await transaction.documentInboxItem.create({ data: { organizationId: configuration.organizationId, source: 'EMAIL', status: extraction ? 'REVIEW_REQUIRED' : 'RECEIVED', fileName: document.fileName, mimeType: document.mimeType, byteSize: document.byteSize, sha256: document.sha256, content: document.content, senderEmail: parsed.senderEmail, emailSubject: parsed.subject, emailId: email.id, emailAttachmentId: attachment.attachmentId, createdBy: 'system:imap', documentType: document.mimeType === 'model/step' ? 'CAD_STEP' : extraction ? 'SUPPLIER_INVOICE' : null, ...(extraction ? { extraction: extraction as unknown as Prisma.InputJsonValue, extractionScore: new Prisma.Decimal(extraction.confidence) } : {}) } });
                if (eInvoiceValidation) await transaction.documentInboxEInvoiceValidation.create({ data: {
                  organizationId: configuration.organizationId, documentInboxItemId: item.id,
                  ...buildEInvoiceValidationRecord(eInvoiceValidation, 1, 'system:imap'),
                } });
              }
              await transaction.procurementAuditEvent.create({ data: { organizationId: configuration.organizationId, actorId: 'system:imap', actorRole: 'SYSTEM', action: 'DOCUMENT_EMAIL_RECEIVED', entityType: 'DocumentInboxEmail', entityId: email.id, payload: { messageId: parsed.messageId, senderEmail: parsed.senderEmail, attachmentCount: documents.length, rawSha256: parsed.rawSha256 } } });
            });
            await client.messageFlagsAdd(message.uid, ['\\Seen'], { uid: true }); processed += 1;
          } catch (error) { logger.error({ uid: message.uid, error: error instanceof Error ? error.message.slice(0, 300) : 'email_processing_failed' }, 'inbound email processing failed'); }
        }
      } finally { lock.release(); }
      await client.logout(); return processed;
    } catch (error) { client.close(); logger.error({ error: error instanceof Error ? error.message.slice(0, 300) : 'imap_failed' }, 'document inbox email poll failed'); return processed; }
    finally { running = false; }
  };
  return { enabled: true, runOnce, start: () => { void runOnce(); timer = setInterval(() => void runOnce(), configuration.pollMs); timer.unref(); logger.info({}, 'document inbox email worker started'); }, stop: () => { if (timer) clearInterval(timer); } };
};
