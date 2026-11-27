import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPurchaseOrderEmailSubject, buildPurchaseOrderEmailText, purchaseOrderPdfFilename, renderPurchaseOrderPdf } from '../src/domain/purchaseOrderEmail';
import { getEmailRetryDelayMs, isEmailRecipientAccepted, probeProcurementSmtp, readProcurementSmtpConfiguration, sanitizeEmailDeliveryError } from '../src/messaging/orderEmailWorker';
import type { PurchaseOrderDispatchSnapshot } from '../src/domain/purchaseOrderDispatch';

const snapshot: PurchaseOrderDispatchSnapshot = {
  schemaVersion: 1, issuer: { organizationId: 'tenant-1', name: 'Musterbau GmbH' },
  order: { id: 'o1', number: 'BE/2026/7', version: 2, status: 'ORDERED', projectId: null, orderDate: '2026-09-07T08:00:00.000Z', expectedDate: '2026-09-15T00:00:00.000Z', totalAmount: '100.00', currency: 'EUR', deliveryAddress: 'Baustelle 1', notes: null },
  supplier: { id: 's1', code: 'L-1', name: 'Lieferant GmbH', contactPerson: 'Frau Test', email: 'lieferant@example.com', phone: null, address: 'Werkstraße 1', paymentTerms: null },
  lines: [{ id: 'l1', inventoryItemId: 'i1', sku: 'M-1', name: 'Material', unit: 'St', quantity: '2', unitPrice: '50', totalPrice: '100' }],
};

test('builds a revision-specific supplier email and valid PDF attachment', async () => {
  assert.match(buildPurchaseOrderEmailSubject(snapshot), /Revision 2/);
  assert.match(buildPurchaseOrderEmailText(snapshot), /100,00\s€/);
  assert.equal(purchaseOrderPdfFilename(snapshot), 'Bestellung-BE-2026-7-R2.pdf');
  const pdf = await renderPurchaseOrderPdf(snapshot);
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.ok(pdf.length > 1000);
});

test('SMTP stays disabled unless every credential is configured', () => {
  assert.equal(readProcurementSmtpConfiguration({}), null);
  assert.deepEqual(readProcurementSmtpConfiguration({ PROCUREMENT_SMTP_HOST: 'smtp.example.com', PROCUREMENT_SMTP_PORT: '587', PROCUREMENT_SMTP_SECURE: 'false', PROCUREMENT_SMTP_USER: 'user', PROCUREMENT_SMTP_PASSWORD: 'secret', PROCUREMENT_SMTP_FROM: 'orders@example.com' }), {
    host: 'smtp.example.com', port: 587, secure: false, user: 'user', password: 'secret', from: 'orders@example.com',
  });
});

test('SMTP readiness authenticates without sending mail and always closes its connection', async () => {
  const environment = { PROCUREMENT_SMTP_HOST: 'smtp.example.com', PROCUREMENT_SMTP_PORT: '587', PROCUREMENT_SMTP_SECURE: 'false', PROCUREMENT_SMTP_USER: 'user', PROCUREMENT_SMTP_PASSWORD: 'secret', PROCUREMENT_SMTP_FROM: 'orders@example.com' };
  let verified = false;
  let closed = false;
  const ready = await probeProcurementSmtp(environment, () => ({
    verify: async () => { verified = true; },
    close: () => { closed = true; },
  }));
  assert.deepEqual(ready, { configured: true, ready: true });
  assert.equal(verified, true);
  assert.equal(closed, true);
  assert.deepEqual(await probeProcurementSmtp({}, () => { throw new Error('must not connect'); }), { configured: false, ready: false });
  assert.deepEqual(await probeProcurementSmtp(environment, () => ({ verify: async () => { throw new Error('bad credentials'); }, close: () => undefined })), { configured: true, ready: false });
});

test('email failures are sanitized and retried with a bounded backoff', () => {
  assert.equal(getEmailRetryDelayMs(1), 60_000);
  assert.equal(getEmailRetryDelayMs(2), 300_000);
  assert.equal(getEmailRetryDelayMs(99), 3_600_000);
  assert.equal(sanitizeEmailDeliveryError(new Error('SMTP\r\nfailed')), 'SMTP failed');
  assert.equal(isEmailRecipientAccepted({ accepted: ['SUPPLIER@example.test'] }, 'supplier@example.test'), true);
  assert.equal(isEmailRecipientAccepted({ accepted: [], rejected: ['supplier@example.test'] } as { accepted: unknown }, 'supplier@example.test'), false);
});
