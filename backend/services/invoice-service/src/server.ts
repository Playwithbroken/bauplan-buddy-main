import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { getPrismaClient, Prisma } from '@bauplan/database';
import invoicesRouter from './routes/invoices';
import invoiceEInvoiceDetailsRouter from './routes/invoiceEInvoiceDetails';
import invoiceXmlPreviewRouter from './routes/invoiceXmlPreview';
import invoicePresenceRouter from './routes/invoicePresence';
import fieldServiceRouter from './routes/fieldService';
import customerOrderConfirmationsRouter from './routes/customerOrderConfirmations';
import documentTemplatesRouter from './routes/documentTemplates';
import managementReportsRouter from './routes/managementReports';
import invoicePaymentsRouter from './routes/invoicePayments';
import bankStatementsRouter from './routes/bankStatements';
import bankPaymentMatchesRouter from './routes/bankPaymentMatches';
import bankCamtDetailLinksRouter from './routes/bankCamtDetailLinks';
import { createInvoiceEmailWorker, probeInvoiceSmtp } from './messaging/invoiceEmailWorker';

const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });

const app = express();
const db = getPrismaClient();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(pinoHttp({ logger }));

// Organization context middleware
import { organizationContext } from './middleware/organization';
app.use('/invoices', organizationContext);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'invoice-service' });
});

app.get('/ready', async (_req, res) => {
  const smtpRequired = process.env.NODE_ENV === 'production' || process.env.INVOICE_EMAIL_REQUIRED === 'true';
  const [databaseReady, smtp] = await Promise.all([db.$queryRaw(Prisma.sql`SELECT 1`).then(() => true).catch(() => false), probeInvoiceSmtp()]);
  const ready = databaseReady && (!smtpRequired || smtp.ready);
  return res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready', service: 'invoice-service', database: { ready: databaseReady }, smtp: { required: smtpRequired, ...smtp } });
});

app.use('/invoices', fieldServiceRouter);
app.use('/invoices', managementReportsRouter);
app.use('/invoices', invoicePaymentsRouter);
app.use('/invoices', bankStatementsRouter);
app.use('/invoices', bankPaymentMatchesRouter);
app.use('/invoices', bankCamtDetailLinksRouter);
app.use('/invoices', documentTemplatesRouter);
app.use('/invoices', customerOrderConfirmationsRouter);
app.use('/invoices', invoiceEInvoiceDetailsRouter);
app.use('/invoices', invoiceXmlPreviewRouter);
app.use('/invoices', invoicePresenceRouter);
app.use('/invoices', invoicesRouter);

const port = Number(process.env.PORT ?? 4005);
const emailWorker = createInvoiceEmailWorker(logger);
const server = app.listen(port, () => {
  logger.info({ port }, 'invoice-service listening');
  emailWorker.start();
});
const shutdown = () => { emailWorker.stop(); server.close(); };
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
