import { randomUUID } from 'node:crypto';
import nodemailer, { type Transporter } from 'nodemailer';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { buildPurchaseOrderEmailText, purchaseOrderPdfFilename, renderPurchaseOrderPdf } from '../domain/purchaseOrderEmail';
import type { PurchaseOrderDispatchSnapshot } from '../domain/purchaseOrderDispatch';

type Logger = { info(payload: unknown, message?: string): void; warn(payload: unknown, message?: string): void; error(payload: unknown, message?: string): void };
type SmtpConfiguration = { host: string; port: number; secure: boolean; user: string; password: string; from: string };
type SmtpProbeTransport = { verify(): Promise<unknown>; close(): void };

export const readProcurementSmtpConfiguration = (environment = process.env): SmtpConfiguration | null => {
  const host = environment.PROCUREMENT_SMTP_HOST?.trim();
  const user = environment.PROCUREMENT_SMTP_USER?.trim();
  const password = environment.PROCUREMENT_SMTP_PASSWORD;
  const from = environment.PROCUREMENT_SMTP_FROM?.trim();
  const port = Number(environment.PROCUREMENT_SMTP_PORT ?? 587);
  if (!host || !user || !password || !from || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host, user, password, from, port, secure: environment.PROCUREMENT_SMTP_SECURE === 'true' };
};

export const getEmailRetryDelayMs = (attempt: number) => [60_000, 300_000, 900_000, 3_600_000][Math.min(Math.max(attempt - 1, 0), 3)];
export const sanitizeEmailDeliveryError = (error: unknown) => (error instanceof Error ? error.message : 'email_delivery_failed').replace(/[\r\n]+/g, ' ').slice(0, 500);
export const isEmailRecipientAccepted = (result: { accepted?: unknown }, recipient: string) => Array.isArray(result.accepted)
  && result.accepted.some((value) => String(value).trim().toLowerCase() === recipient.trim().toLowerCase());

const smtpTransportOptions = (configuration: SmtpConfiguration) => ({
  host: configuration.host,
  port: configuration.port,
  secure: configuration.secure,
  requireTLS: !configuration.secure,
  auth: { user: configuration.user, pass: configuration.password },
  connectionTimeout: 3_000,
  greetingTimeout: 3_000,
  socketTimeout: 3_000,
});

export const probeProcurementSmtp = async (
  environment: NodeJS.ProcessEnv = process.env,
  createTransport: (options: ReturnType<typeof smtpTransportOptions>) => SmtpProbeTransport = (options) => nodemailer.createTransport(options),
) => {
  const configuration = readProcurementSmtpConfiguration(environment);
  if (!configuration) return { configured: false, ready: false };
  const transport = createTransport(smtpTransportOptions(configuration));
  try {
    await transport.verify();
    return { configured: true, ready: true };
  } catch {
    return { configured: true, ready: false };
  } finally {
    transport.close();
  }
};

export const createOrderEmailWorker = (logger: Logger) => {
  const configuration = readProcurementSmtpConfiguration();
  if (!configuration) {
    logger.warn({}, 'purchase-order email delivery disabled: SMTP configuration incomplete');
    return { enabled: false, start: () => undefined, stop: () => undefined, runOnce: async () => 0 };
  }
  const db = getPrismaClient();
  const transport: Transporter = nodemailer.createTransport(smtpTransportOptions(configuration));
  let timer: NodeJS.Timeout | undefined;
  let running = false;

  const runOnce = async () => {
    if (running) return 0;
    running = true;
    let processed = 0;
    try {
      await db.purchaseOrderDispatch.updateMany({
        where: { status: 'SENDING', updatedAt: { lt: new Date(Date.now() - 10 * 60_000) } },
        data: { status: 'FAILED', nextAttemptAt: new Date(), lastError: 'Versand nach Zeitüberschreitung erneut eingeplant' },
      });
      const candidates = await db.purchaseOrderDispatch.findMany({
        where: { status: { in: ['QUEUED', 'FAILED'] }, attempts: { lt: 5 }, OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }] },
        orderBy: { createdAt: 'asc' }, take: 10,
      });
      for (const candidate of candidates) {
        if (candidate.attempts >= candidate.maxAttempts) continue;
        const claimed = await db.purchaseOrderDispatch.updateMany({
          where: { id: candidate.id, organizationId: candidate.organizationId, status: candidate.status, attempts: candidate.attempts },
          data: { status: 'SENDING', attempts: { increment: 1 }, lastError: null },
        });
        if (claimed.count !== 1) continue;
        processed += 1;
        const attempt = candidate.attempts + 1;
        try {
          const snapshot = candidate.snapshot as unknown as PurchaseOrderDispatchSnapshot;
          if (snapshot.schemaVersion !== 1 || snapshot.order.id !== candidate.purchaseOrderId || snapshot.order.version !== candidate.orderVersion) throw new Error('purchase_order_dispatch_snapshot_invalid');
          const attachment = await renderPurchaseOrderPdf(snapshot);
          const result = await transport.sendMail({
            from: configuration.from, to: candidate.recipient,
            subject: candidate.subject ?? `Bestellung ${snapshot.order.number}`,
            text: buildPurchaseOrderEmailText(snapshot, candidate.note ?? undefined),
            attachments: [{ filename: purchaseOrderPdfFilename(snapshot), content: attachment, contentType: 'application/pdf' }],
          });
          if (!isEmailRecipientAccepted(result, candidate.recipient)) throw new Error('smtp_recipient_not_accepted');
          const sentAt = new Date();
          await db.$transaction([
            db.purchaseOrderDispatch.update({ where: { id: candidate.id }, data: { status: 'SENT', sentAt, nextAttemptAt: null, providerMessageId: result.messageId || null, lastError: null } }),
            db.procurementAuditEvent.create({ data: { id: randomUUID(), organizationId: candidate.organizationId, actorId: 'system:email-worker', actorRole: 'SYSTEM', action: 'ORDER_EMAIL_SENT', entityType: 'PurchaseOrder', entityId: candidate.purchaseOrderId, payload: { dispatchId: candidate.id, orderVersion: candidate.orderVersion, recipient: candidate.recipient, providerMessageId: result.messageId || null, attempt } } }),
          ]);
        } catch (error) {
          const lastError = sanitizeEmailDeliveryError(error);
          const terminal = attempt >= candidate.maxAttempts;
          await db.$transaction([
            db.purchaseOrderDispatch.update({ where: { id: candidate.id }, data: { status: 'FAILED', lastError, nextAttemptAt: terminal ? null : new Date(Date.now() + getEmailRetryDelayMs(attempt)) } }),
            db.procurementAuditEvent.create({ data: { id: randomUUID(), organizationId: candidate.organizationId, actorId: 'system:email-worker', actorRole: 'SYSTEM', action: 'ORDER_EMAIL_FAILED', entityType: 'PurchaseOrder', entityId: candidate.purchaseOrderId, payload: { dispatchId: candidate.id, orderVersion: candidate.orderVersion, recipient: candidate.recipient, attempt, terminal, error: lastError } as Prisma.InputJsonValue } }),
          ]);
          logger.error({ dispatchId: candidate.id, attempt, error: lastError }, 'purchase-order email delivery failed');
        }
      }
      return processed;
    } finally { running = false; }
  };
  return {
    enabled: true,
    runOnce,
    start: () => { void runOnce(); timer = setInterval(() => void runOnce(), Number(process.env.PROCUREMENT_EMAIL_POLL_MS ?? 5_000)); timer.unref(); logger.info({}, 'purchase-order email worker started'); },
    stop: () => { if (timer) clearInterval(timer); transport.close(); },
  };
};
