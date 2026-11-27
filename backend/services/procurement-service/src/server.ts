import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { procurementContext } from './middleware/context';
import procurementRouter from './routes/procurement';
import { createOrderEmailWorker, probeProcurementSmtp } from './messaging/orderEmailWorker';
import { probeDocumentScanner } from './security/documentMalwareScanner';
import { createDocumentInboxEmailWorker, probeProcurementImap } from './messaging/documentInboxEmailWorker';
import { createDocumentExtractionWorker, readDocumentExtractionConfiguration } from './messaging/documentExtractionWorker';
import { probeEInvoiceStandardValidator, readEInvoiceValidatorConfiguration } from './security/eInvoiceStandardValidator';
import { probeZugferdStandardValidator, readZugferdValidatorConfiguration } from './security/zugferdStandardValidator';

const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });
const app = express();
const db = getPrismaClient();

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(pinoHttp({ logger }));
app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'procurement-service' }));
app.get('/ready', async (_req, res) => {
  const smtpRequired = process.env.NODE_ENV === 'production' || process.env.PROCUREMENT_EMAIL_REQUIRED === 'true';
  const documentScannerRequired = process.env.NODE_ENV === 'production' || process.env.DOCUMENT_SCAN_REQUIRED === 'true';
  const imapRequired = process.env.NODE_ENV === 'production' || process.env.PROCUREMENT_IMAP_REQUIRED === 'true';
  const documentExtractionRequired = process.env.NODE_ENV === 'production';
  const eInvoiceValidatorConfiguration = readEInvoiceValidatorConfiguration();
  const zugferdValidatorConfiguration = readZugferdValidatorConfiguration();
  const documentExtraction = readDocumentExtractionConfiguration();
  const [databaseReady, smtp, documentScanner, imap, eInvoiceValidator, zugferdValidator] = await Promise.all([
    db.$queryRaw(Prisma.sql`SELECT 1`).then(() => true).catch(() => false),
    probeProcurementSmtp(),
    probeDocumentScanner(),
    probeProcurementImap(),
    probeEInvoiceStandardValidator(),
    probeZugferdStandardValidator(),
  ]);
  const ready = databaseReady && (!smtpRequired || smtp.ready) && (!documentScannerRequired || documentScanner.ready) && (!imapRequired || imap.ready) && (!documentExtractionRequired || documentExtraction.enabled) && (!eInvoiceValidatorConfiguration.required || eInvoiceValidator.ready) && (!zugferdValidatorConfiguration.required || zugferdValidator.ready);
  return res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready', service: 'procurement-service', database: { ready: databaseReady }, smtp: { required: smtpRequired, ...smtp }, documentScanner: { required: documentScannerRequired, ...documentScanner }, imap: { required: imapRequired, ...imap }, documentExtraction: { required: documentExtractionRequired, ready: documentExtraction.enabled, pollMs: documentExtraction.pollMs, batchSize: documentExtraction.batchSize }, eInvoiceValidator: { required: eInvoiceValidatorConfiguration.required, ...eInvoiceValidator }, zugferdValidator: { required: zugferdValidatorConfiguration.required, ...zugferdValidator } });
});
app.use('/procurement', procurementContext, procurementRouter);

const port = Number(process.env.PORT ?? 4003);
const emailWorker = createOrderEmailWorker(logger);
const documentEmailWorker = createDocumentInboxEmailWorker(logger);
const documentExtractionWorker = createDocumentExtractionWorker(logger);
const server = app.listen(port, () => {
  logger.info({ port }, 'procurement-service listening');
  emailWorker.start();
  documentEmailWorker.start();
  documentExtractionWorker.start();
});
const shutdown = () => { emailWorker.stop(); documentEmailWorker.stop(); documentExtractionWorker.stop(); server.close(); };
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
