import nodemailer, { type Transporter } from 'nodemailer';
import { getPrismaClient } from '@bauplan/database';
import { buildQuoteEmailSubject, buildQuoteEmailText, quotePdfFilename, renderQuotePdf } from '../domain/quoteEmail';
import { getQuoteEmailRetryDelayMs, sanitizeQuoteEmailError, type QuoteDispatchSnapshot } from '../domain/quoteDispatch';

type Logger = { info(payload: unknown, message?: string): void; warn(payload: unknown, message?: string): void; error(payload: unknown, message?: string): void };
type QuoteSmtpConfiguration = { host: string; port: number; secure: boolean; user: string; password: string; from: string };
type SmtpProbeTransport = { verify(): Promise<unknown>; close(): void };
export const readQuoteSmtpConfiguration = (environment = process.env) => {
  const host = environment.QUOTE_SMTP_HOST?.trim(); const user = environment.QUOTE_SMTP_USER?.trim(); const password = environment.QUOTE_SMTP_PASSWORD; const from = environment.QUOTE_SMTP_FROM?.trim(); const port = Number(environment.QUOTE_SMTP_PORT ?? 587);
  if (!host || !user || !password || !from || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host, user, password, from, port, secure: environment.QUOTE_SMTP_SECURE === 'true' };
};
export const isQuoteRecipientAccepted = (result: { accepted?: unknown }, recipient: string) => Array.isArray(result.accepted) && result.accepted.some((value) => String(value).trim().toLowerCase() === recipient.toLowerCase());

const quoteSmtpTransportOptions = (configuration: QuoteSmtpConfiguration) => ({
  host: configuration.host, port: configuration.port, secure: configuration.secure,
  requireTLS: !configuration.secure, auth: { user: configuration.user, pass: configuration.password },
  connectionTimeout: 3_000, greetingTimeout: 3_000, socketTimeout: 3_000,
});

export const probeQuoteSmtp = async (
  environment: NodeJS.ProcessEnv = process.env,
  createTransport: (options: ReturnType<typeof quoteSmtpTransportOptions>) => SmtpProbeTransport = (options) => nodemailer.createTransport(options),
) => {
  const configuration = readQuoteSmtpConfiguration(environment);
  if (!configuration) return { configured: false, ready: false };
  const transport = createTransport(quoteSmtpTransportOptions(configuration));
  try {
    await transport.verify();
    return { configured: true, ready: true };
  } catch {
    return { configured: true, ready: false };
  } finally {
    transport.close();
  }
};

export const createQuoteEmailWorker = (logger: Logger) => {
  const configuration = readQuoteSmtpConfiguration();
  if (!configuration) { logger.warn({}, 'quote email delivery disabled: SMTP configuration incomplete'); return { enabled: false, start: () => undefined, stop: () => undefined, runOnce: async () => 0 }; }
  const db = getPrismaClient(); const transport: Transporter = nodemailer.createTransport(quoteSmtpTransportOptions(configuration));
  let timer: NodeJS.Timeout | undefined; let running = false;
  const runOnce = async () => {
    if (running) return 0; running = true; let processed = 0;
    try {
      await db.quoteDispatch.updateMany({ where: { status: 'SENDING', updatedAt: { lt: new Date(Date.now() - 10 * 60_000) } }, data: { status: 'FAILED', nextAttemptAt: new Date(), lastError: 'Versand nach Zeitüberschreitung erneut eingeplant' } });
      const candidates = await db.quoteDispatch.findMany({ where: { status: { in: ['QUEUED', 'FAILED'] }, attempts: { lt: 5 }, OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: new Date() } }] }, orderBy: { createdAt: 'asc' }, take: 10 });
      for (const candidate of candidates) {
        if (candidate.attempts >= candidate.maxAttempts) continue;
        const claimed = await db.quoteDispatch.updateMany({ where: { id: candidate.id, organizationId: candidate.organizationId, status: candidate.status, attempts: candidate.attempts }, data: { status: 'SENDING', attempts: { increment: 1 }, lastError: null } });
        if (claimed.count !== 1) continue; processed += 1; const attempt = candidate.attempts + 1;
        try {
          const snapshot = candidate.snapshot as unknown as QuoteDispatchSnapshot;
          if (snapshot.schemaVersion !== 1 || snapshot.quote.id !== candidate.quoteId) throw new Error('quote_dispatch_snapshot_invalid');
          const result = await transport.sendMail({ from: configuration.from, to: candidate.recipient, subject: candidate.subject || buildQuoteEmailSubject(snapshot), text: buildQuoteEmailText(snapshot, candidate.note || undefined), attachments: [{ filename: quotePdfFilename(snapshot), content: await renderQuotePdf(snapshot), contentType: 'application/pdf' }] });
          if (!isQuoteRecipientAccepted(result, candidate.recipient)) throw new Error('smtp_recipient_not_accepted');
          const sentAt = new Date();
          await db.$transaction([db.quoteDispatch.update({ where: { id: candidate.id }, data: { status: 'SENT', sentAt, providerMessageId: result.messageId || null, nextAttemptAt: null, lastError: null } }), db.quote.updateMany({ where: { id: candidate.quoteId, organizationId: candidate.organizationId, updatedAt: new Date(snapshot.quote.updatedAt) }, data: { status: 'SENT' } })]);
        } catch (error) {
          const lastError = sanitizeQuoteEmailError(error); const terminal = attempt >= candidate.maxAttempts;
          await db.quoteDispatch.update({ where: { id: candidate.id }, data: { status: 'FAILED', lastError, nextAttemptAt: terminal ? null : new Date(Date.now() + getQuoteEmailRetryDelayMs(attempt)) } });
          logger.error({ dispatchId: candidate.id, attempt, error: lastError }, 'quote email delivery failed');
        }
      }
      return processed;
    } finally { running = false; }
  };
  return { enabled: true, runOnce, start: () => { void runOnce(); timer = setInterval(() => void runOnce(), Number(process.env.QUOTE_EMAIL_POLL_MS ?? 5_000)); timer.unref(); logger.info({}, 'quote email worker started'); }, stop: () => { if (timer) clearInterval(timer); transport.close(); } };
};
