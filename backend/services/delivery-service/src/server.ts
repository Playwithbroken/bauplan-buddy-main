﻿import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { getPrismaClient, Prisma } from '@bauplan/database';
import deliveryRouter from './routes/deliveryNotes';

const logger = pino({ level: process.env.LOG_LEVEL ?? 'info' });

const app = express();
const db = getPrismaClient();
app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(pinoHttp({ logger }));

// Organization context middleware
import { organizationContext } from './middleware/organization';
app.use('/delivery-notes', organizationContext);
app.use('/delivery', organizationContext);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'delivery-service' });
});

app.get('/ready', async (_req, res) => {
  try {
    await db.$queryRaw(Prisma.sql`SELECT 1`);
    return res.json({ status: 'ready', service: 'delivery-service' });
  } catch {
    return res.status(503).json({ status: 'not_ready', service: 'delivery-service' });
  }
});

app.use('/delivery-notes', deliveryRouter);
app.use('/delivery', deliveryRouter);

const port = Number(process.env.PORT ?? 4004);
app.listen(port, () => {
  logger.info({ port }, 'delivery-service listening');
});
