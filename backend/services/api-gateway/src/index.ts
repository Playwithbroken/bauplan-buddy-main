import 'dotenv/config';
import express from 'express';
import { createServiceProxy, serviceProxyRoutes } from './serviceProxy';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { getPrismaClient } from '@bauplan/database';
import { authMiddleware } from './middleware/auth';
import stripeRoutes from './routes/stripe';
import { gatewayReadinessConfig, probeAuthentication, probeCoreServices, probeDatabaseMigration, probeMessaging } from './readiness';
import { gatewayCorsOrigin } from './cors';
import authRoutes from './routes/auth';

console.log('Starting API Gateway...');
console.log(`SUPABASE_URL: ${process.env.SUPABASE_URL ? 'PRESENT' : 'MISSING'}`);
console.log(`SUPABASE_AUTH_KEY: ${process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY ? 'PRESENT' : 'MISSING'}`);

const app = express();
const PORT = process.env.PORT || 4000;
const database = getPrismaClient();
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (Number.isInteger(trustProxyHops) && trustProxyHops > 0) app.set('trust proxy', trustProxyHops);

// Security middleware
app.use(helmet());
app.use(cors({
  origin: gatewayCorsOrigin(),
  credentials: true,
}));

// Logging
app.use(morgan('combined'));

// Health check endpoint (no auth required)
app.get('/health', (req: express.Request, res: express.Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/ready', async (_req: express.Request, res: express.Response) => {
  const config = gatewayReadinessConfig();
  const [services, migration, messaging, authenticationProvider] = await Promise.all([
    probeCoreServices(config.services),
    probeDatabaseMigration(database),
    probeMessaging(process.env.RABBITMQ_URL),
    probeAuthentication(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY),
  ]);
  const registrationReady = !config.registration.enabled || config.registration.configured;
  const ready = config.authConfigured && authenticationProvider.ready && config.deployment.configured && registrationReady && migration.ready && messaging.ready && services.every((service) => service.ready);
  return res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready', authentication: authenticationProvider, deployment: config.deployment, registration: config.registration, databaseMigration: migration, messaging, services, timestamp: new Date().toISOString() });
});

// Stripe webhook needs raw body (before JSON parsing)
app.use('/api/stripe/webhook', express.raw({ type: 'application/json' }));

// JSON parsing for other routes
app.use(express.json({ limit: '2mb' }));

// Firmenregistrierung muss öffentlich erreichbar sein. Die Route erzeugt
// vertrauenswürdige Tenant-/Admin-Claims ausschließlich serverseitig.
app.use('/api/auth', authRoutes);

// Apply authentication middleware to all API routes
app.use('/api', authMiddleware);

// Billing stays authenticated and fail-closed until the reviewed Stripe
// webhook and price catalogue are configured.
app.use('/api/stripe', stripeRoutes);

// Proxy configuration for microservices
const services = {
  quote: process.env.QUOTE_SERVICE_URL || 'http://localhost:4001',
  project: process.env.PROJECT_SERVICE_URL || 'http://localhost:4002',
  procurement: process.env.PROCUREMENT_SERVICE_URL || 'http://localhost:4003',
  delivery: process.env.DELIVERY_SERVICE_URL || 'http://localhost:4004',
  invoice: process.env.INVOICE_SERVICE_URL || 'http://localhost:4005',
  notification: process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:4006',
  pdf: process.env.PDF_SERVICE_URL || 'http://localhost:4007',
  calendar: process.env.CALENDAR_SERVICE_URL || 'http://localhost:4008',
};

// Authentication above applies to every route in this shared proxy map.
for (const route of serviceProxyRoutes) {
  app.use(route.publicPath, createServiceProxy(services[route.service], route.publicPath, route.upstreamPath));
}

// 404 handler
app.use((req: express.Request, res: express.Response) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`API Gateway listening on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log('Service routes:');
  console.log(`  /api/quotes -> ${services.quote}`);
  console.log(`  /api/projects -> ${services.project}`);
  console.log(`  /api/procurement -> ${services.procurement}`);
  console.log(`  /api/delivery -> ${services.delivery}`);
  console.log(`  /api/invoices -> ${services.invoice}`);
  console.log(`  /api/notifications -> ${services.notification}`);
  console.log(`  /api/pdf -> ${services.pdf}`);
  console.log(`  /api/calendar -> ${services.calendar}`);
  console.log(`  /api/stripe -> Stripe payment routes`);
});
