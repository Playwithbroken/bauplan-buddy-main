import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectPilotEnvironment } from './pilot-preflight-core';

const completeEnvironment = {
  DATABASE_URL: 'postgresql://bauplan:secret@localhost:5432/bauplan',
  RABBITMQ_URL: 'amqp://bauplan:secret@localhost:5672',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'secret',
  CORS_ORIGINS: 'http://localhost:5173,http://127.0.0.1:43877',
};

test('pilot preflight accepts a complete central configuration without exposing secrets', () => {
  const result = inspectPilotEnvironment(completeEnvironment);
  assert.equal(result.ready, true);
  assert.deepEqual(result.missing, []);
  assert.equal(JSON.stringify(result).includes('bauplan:secret'), false);
});

test('pilot preflight reports missing and malformed settings', () => {
  const result = inspectPilotEnvironment({
    DATABASE_URL: 'sqlite:local.db',
    RABBITMQ_URL: 'http://localhost:5672',
    SUPABASE_URL: 'not-a-url',
    CORS_ORIGINS: 'file://desktop',
  });
  assert.equal(result.ready, false);
  assert.deepEqual(result.missing, ['SUPABASE_SERVICE_ROLE_KEY or SUPABASE_KEY']);
  assert.deepEqual(result.invalid, ['DATABASE_URL', 'RABBITMQ_URL', 'SUPABASE_URL', 'CORS_ORIGINS']);
});

test('production preflight requires private auth, HTTPS endpoints, app URL, and trusted proxy hops', () => {
  const unsafe = inspectPilotEnvironment({
    ...completeEnvironment,
    NODE_ENV: 'production',
    SUPABASE_URL: 'http://auth.internal',
    SUPABASE_SERVICE_ROLE_KEY: '',
    SUPABASE_KEY: 'public-anon-key',
    CORS_ORIGINS: 'http://app.example.test',
    GATEWAY_URL: 'http://api.example.test',
  });
  assert.equal(unsafe.ready, false);
  assert.deepEqual(unsafe.missing, ['SUPABASE_SERVICE_ROLE_KEY', 'APP_URL', 'TRUST_PROXY_HOPS', 'PROCUREMENT_SMTP_HOST', 'PROCUREMENT_SMTP_PORT', 'PROCUREMENT_SMTP_USER', 'PROCUREMENT_SMTP_PASSWORD', 'PROCUREMENT_SMTP_FROM', 'QUOTE_SMTP_HOST', 'QUOTE_SMTP_PORT', 'QUOTE_SMTP_USER', 'QUOTE_SMTP_PASSWORD', 'QUOTE_SMTP_FROM', 'INVOICE_SMTP_HOST', 'INVOICE_SMTP_PORT', 'INVOICE_SMTP_USER', 'INVOICE_SMTP_PASSWORD', 'INVOICE_SMTP_FROM', 'DOCUMENT_SCANNER_HOST', 'DOCUMENT_SCANNER_PORT', 'PROCUREMENT_IMAP_HOST', 'PROCUREMENT_IMAP_PORT', 'PROCUREMENT_IMAP_USER', 'PROCUREMENT_IMAP_ORGANIZATION_ID', 'PROCUREMENT_IMAP_PASSWORD or PROCUREMENT_IMAP_ACCESS_TOKEN']);
  assert.deepEqual(unsafe.invalid, ['SUPABASE_URL', 'CORS_ORIGINS', 'GATEWAY_URL', 'PROCUREMENT_EMAIL_REQUIRED', 'QUOTE_EMAIL_REQUIRED', 'INVOICE_EMAIL_REQUIRED', 'DOCUMENT_SCAN_REQUIRED', 'PROCUREMENT_IMAP_REQUIRED', 'DOCUMENT_EXTRACTION_ENABLED']);

  const secure = inspectPilotEnvironment({
    ...completeEnvironment,
    NODE_ENV: 'production',
    CORS_ORIGINS: 'https://app.example.test',
    GATEWAY_URL: 'https://api.example.test',
    APP_URL: 'https://app.example.test',
    TRUST_PROXY_HOPS: '1',
    PROCUREMENT_SMTP_HOST: 'smtp.example.test', PROCUREMENT_SMTP_PORT: '587', PROCUREMENT_SMTP_USER: 'mailer',
    PROCUREMENT_SMTP_PASSWORD: 'secret', PROCUREMENT_SMTP_FROM: 'Bestellungen <orders@example.test>', PROCUREMENT_EMAIL_REQUIRED: 'true',
    QUOTE_SMTP_HOST: 'smtp.example.test', QUOTE_SMTP_PORT: '587', QUOTE_SMTP_USER: 'mailer',
    QUOTE_SMTP_PASSWORD: 'secret', QUOTE_SMTP_FROM: 'Angebote <quotes@example.test>', QUOTE_EMAIL_REQUIRED: 'true',
    INVOICE_SMTP_HOST: 'smtp.example.test', INVOICE_SMTP_PORT: '587', INVOICE_SMTP_USER: 'mailer',
    INVOICE_SMTP_PASSWORD: 'secret', INVOICE_SMTP_FROM: 'Rechnungen <invoices@example.test>', INVOICE_EMAIL_REQUIRED: 'true',
    DOCUMENT_SCANNER_HOST: 'clamav.example.test', DOCUMENT_SCANNER_PORT: '3310', DOCUMENT_SCAN_REQUIRED: 'true',
    PROCUREMENT_IMAP_HOST: 'imap.example.test', PROCUREMENT_IMAP_PORT: '993', PROCUREMENT_IMAP_USER: 'inbox@example.test',
    PROCUREMENT_IMAP_PASSWORD: 'secret', PROCUREMENT_IMAP_ORGANIZATION_ID: 'tenant-1', PROCUREMENT_IMAP_REQUIRED: 'true', DOCUMENT_EXTRACTION_ENABLED: 'true',
  });
  assert.equal(secure.ready, true);
});
