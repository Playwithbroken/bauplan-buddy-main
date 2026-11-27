import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { getPrismaClient, Prisma } from '@bauplan/database';
import quotesRouter from './routes/quotes';
import quotePipelineRouter from './routes/quotePipeline';
import calculationCatalogRouter from './routes/calculationCatalog';
import { organizationContext } from './middleware/organization';
import { createQuoteEmailWorker, probeQuoteSmtp } from './messaging/quoteEmailWorker';

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info'
});

const app = express();
const db = getPrismaClient();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(pinoHttp({ logger }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'quote-service' });
});

app.get('/ready', async (_req, res) => {
  const smtpRequired = process.env.NODE_ENV === 'production' || process.env.QUOTE_EMAIL_REQUIRED === 'true';
  const [databaseReady, smtp] = await Promise.all([
    db.$queryRaw(Prisma.sql`SELECT 1`).then(() => true).catch(() => false),
    probeQuoteSmtp(),
  ]);
  const ready = databaseReady && (!smtpRequired || smtp.ready);
  return res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready', service: 'quote-service', database: { ready: databaseReady }, smtp: { required: smtpRequired, ...smtp } });
});

app.use('/quotes', organizationContext);
app.use('/quotes/calculation-catalog', calculationCatalogRouter);
app.use('/quotes', quotePipelineRouter);
app.use('/quotes', quotesRouter);

const port = Number(process.env.PORT ?? 4001);
const emailWorker = createQuoteEmailWorker(logger);
const server = app.listen(port, () => {
  logger.info({ port }, 'quote-service listening');
  emailWorker.start();
});
const shutdown = () => { emailWorker.stop(); server.close(); };
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
