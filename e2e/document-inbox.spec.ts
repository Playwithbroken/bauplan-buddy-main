import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Browser/UI contract only. Real XML validation and persistence have separate API tests.
async function setup(page: Page, accepted: boolean) {
  const bytes = await readFile('backend/quality/einvoice-corpus/adjusted-api-fixture.xml');
  let uploaded = false;
  let converted = false;
  const conversions: unknown[] = [];
  const unexpected: string[] = [];
  const item = { id: 'doc-1', source: 'UPLOAD', status: 'REVIEW_REQUIRED', fileName: 'rechnung.xml',
    mimeType: 'application/xml', byteSize: bytes.length, sha256: 'a'.repeat(64), senderEmail: null,
    emailSubject: null, documentType: 'SUPPLIER_INVOICE', extractionScore: 1, linkedEntityType: null,
    linkedEntityId: null, createdBy: 'test', receivedAt: '2026-09-24T10:00:00Z', updatedAt: '2026-09-24T10:00:00Z' };
  await page.route(url => url.pathname.startsWith('/api/'), async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api', '');
    const reply = (data: unknown, status = 200) => route.fulfill({ status, json: { data } });
    if (path === '/procurement/migration-rollout/status') return reply({ active: true, revision: 1,
      counts: { purchaseOrders: 0, goodsReceipts: 0, supplierInvoices: 0 }, writeAccess: { active: true } });
    if (path === '/procurement/overview') return reply({ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] });
    if (path === '/procurement/document-inbox/emails') return reply([]);
    if (path === '/delivery' || path === '/procurement/business-partners/options') return reply([]);
    if (path === '/delivery/projects/PRJ-001/options') return reply({ items: [] });
    if (path === '/procurement/document-inbox' && request.method() === 'GET') {
      return reply(uploaded ? [{ ...item, status: converted ? 'LINKED' : item.status, linkedEntityId: converted ? 'invoice-1' : null }] : []);
    }
    if (path === '/procurement/document-inbox' && request.method() === 'POST') {
      expect(request.headers()['content-type']).toBe('application/xml');
      expect(request.headers()['x-file-name']).toBe('rechnung.xml');
      expect(request.postDataBuffer()).toEqual(bytes);
      if (uploaded) return route.fulfill({ status: 409, json: { error: 'document_inbox_duplicate' } });
      uploaded = true; return reply(item, 201);
    }
    if (path === '/procurement/document-inbox/doc-1/extraction') return reply({ ...item,
      eInvoiceValidation: { id: 'validation-1', accepted, standard: 'XRechnung', validatedAt: item.receivedAt, policy: {} },
      extraction: { format: 'UBL', invoiceNumber: 'RE-TEST', invoiceDate: '2026-09-24', dueDate: '2026-10-24',
        supplierName: 'Synthetic Supplier', currency: 'EUR', netAmount: 99, taxAmount: 18.81, taxRate: 19,
        grossAmount: 117.81, confidence: 1, missingFields: [], orderReferences: ['BE-TEST'],
        positions: [{ lineNumber: 1, description: 'Testmaterial', quantity: 2, unit: 'C62', unitPrice: 50, netAmount: 99,
          priceBasis: { amount: 5000, quantity: 100, unit: 'C62', reviewRequired: false } }] } });
    if (path === '/procurement/document-inbox/doc-1/match-proposal') return reply({ decision: 'LIKELY_MATCH',
      recommendedOrderId: 'order-1', recommendedOrderNumber: 'BE-TEST', score: 100, documentChecks: [],
      orderAllocations: [], ancillaryCostSuggestions: [], candidates: [{ orderId: 'order-1', orderNumber: 'BE-TEST',
        orderVersion: 7, supplierName: 'Synthetic Supplier', score: 100, reasons: [], deliveryNoteNumbers: ['LS-TEST'] }],
      lineComparisons: [{ invoiceLineNumber: 1, description: 'Testmaterial', status: 'MATCHED', orderId: 'order-1', reason: 'Passt' }] });
    if (path === '/procurement/document-inbox/doc-1/convert-to-supplier-invoice') {
      expect(request.method()).toBe('POST'); conversions.push(request.postDataJSON()); converted = true;
      return reply({ id: 'invoice-1' }, 201);
    }
    unexpected.push(`${request.method()} ${path}`);
    return route.fulfill({ status: 501, json: { error: 'Unexpected test request' } });
  });
  await page.goto('/#/login');
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page).toHaveURL(/#\/dashboard/);
  const onboarding = page.getByRole('dialog', { name: 'Willkommen – wir richten Ihre Firma sauber ein' });
  if (await onboarding.isVisible()) await onboarding.getByRole('button', { name: 'Dialog schliessen' }).click();
  await page.evaluate(() => localStorage.setItem('bauplan-procurement-runtime-mode-v1', 'server-write'));
  await page.goto('/#/operations');
  const upload = page.getByLabel('Datei in den zentralen Dokumenteneingang hochladen');
  await expect(upload).toBeVisible();
  const send = () => upload.setInputFiles({ name: 'rechnung.xml', mimeType: 'application/xml', buffer: bytes });
  await send();
  await expect(page.getByText('rechnung.xml', { exact: true })).toBeVisible();
  return { conversions, unexpected, send };
}

test('uploads XML, shows normalized price and submits the reviewed revision once', async ({ page }) => {
  const state = await setup(page, true);
  await page.getByRole('button', { name: 'Erkannte Daten prüfen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Erkannte Rechnungsdaten · rechnung.xml' });
  await expect(dialog.getByText('Normprüfung XRechnung: bestanden')).toBeVisible();
  await expect(dialog.getByText(/Originalpreis:.*5.000,00.*je 100 C62/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Als Eingangsrechnung übernehmen' }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText('LINKED', { exact: true })).toBeVisible();
  expect(state.conversions).toEqual([{ expectedOrderVersions: [{ orderId: 'order-1', version: 7 }],
    ancillaryCostSelections: [], taxTreatment: 'STANDARD', confirmation: 'CREATE_SUPPLIER_INVOICE_FROM_INBOX' }]);
  expect(state.unexpected).toEqual([]);
});

test('does not offer conversion after failed validation despite a plausible match', async ({ page }) => {
  const state = await setup(page, false);
  await page.getByRole('button', { name: 'Erkannte Daten prüfen' }).click();
  await expect(page.getByText('Normprüfung XRechnung: nicht bestanden')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Als Eingangsrechnung übernehmen' })).toHaveCount(0);
  expect(state.conversions).toEqual([]); expect(state.unexpected).toEqual([]);
});

test('reports duplicate upload without adding a second entry', async ({ page }) => {
  const state = await setup(page, true); await state.send();
  await expect(page.getByText(/Diese Datei befindet sich bereits im Dokumenteneingang/)).toBeVisible();
  await expect(page.getByText('rechnung.xml', { exact: true })).toHaveCount(1);
  expect(state.conversions).toEqual([]); expect(state.unexpected).toEqual([]);
});
