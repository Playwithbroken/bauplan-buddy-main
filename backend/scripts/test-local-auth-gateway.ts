// No dotenv: neither hosted auth credentials nor the existing app database are used.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID, createHash } from 'node:crypto';
import { readFile, mkdtemp, mkdir, rm, rename, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Server } from 'node:http';
import { Client } from 'pg';
import { createLocalDesktopInstallation } from './local-desktop-installation';
if(process.argv.includes('--invoice-refund-allocation-booking-evidence')&&!process.argv.includes('--invoice-refund-allocation-review-evidence'))process.argv.push('--invoice-refund-allocation-review-evidence');
import { testInstalledMaintenance } from './test-installed-maintenance';

let stage = 'local-status';
async function inspectReceiptWindow({ page, expect, dialog, root, desktop, name }: any) {
  const directory = resolve(root, 'tmp/delivery-review', desktop ? 'desktop' : 'browser'); await mkdir(directory, { recursive: true });
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(dialog.locator('[data-window-controls]')).toBeVisible();
    for (const width of [540, 900]) {
      const box = await dialog.boundingBox(), grip = await dialog.locator('[data-resize-direction="e"]').boundingBox(); assert(box && grip);
      await page.mouse.move(grip.x + 3, grip.y + 20); await page.mouse.down(); await page.mouse.move(grip.x + 3 + width - box.width, grip.y + 20); await page.mouse.up();
      await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(width);
      const metadata = await dialog.getByRole('region', { name: 'Erkannte Belegdaten', exact: true }).locator('dl > div').evaluateAll((nodes: HTMLElement[]) => nodes.slice(0, 2).map(node => ({ x: node.getBoundingClientRect().x, y: node.getBoundingClientRect().y })));
      assert.equal(width < 640 ? Math.abs(metadata[0].x - metadata[1].x) <= 1 && metadata[1].y > metadata[0].y : metadata[1].x > metadata[0].x && Math.abs(metadata[0].y - metadata[1].y) <= 1, true, 'Receipt metadata must reflow by window width, not app width');
      assert(await dialog.locator('[data-dialog-body]').evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), 'Receipt body must not overflow its resized window');
      await page.screenshot({ path: resolve(directory, `${name}-window-${width}.png`) });
    }
    await dialog.getByRole('button', { name: 'Größe an Inhalt anpassen', exact: true }).click();
    for (const width of [390, 320, 1440]) {
      await page.setViewportSize({ width, height: width < 640 ? 844 : 1000 });
      await expect.poll(async () => dialog.evaluate((node: HTMLElement) => node.getBoundingClientRect().left >= -1 && node.getBoundingClientRect().right <= innerWidth + 1)).toBe(true);
      const bounds = await dialog.evaluate((node: HTMLElement) => ({ bodyFits: node.querySelector('[data-dialog-body]')!.scrollWidth <= node.querySelector('[data-dialog-body]')!.clientWidth + 1,
        clipped: Array.from(node.querySelectorAll('button,select,input')).filter(element => element.getClientRects().length > 0).filter(element => element.getBoundingClientRect().left < -1 || element.getBoundingClientRect().right > innerWidth + 1).map(element => element.getAttribute('aria-label') || element.textContent),
        footerVisible: Array.from(node.querySelectorAll('button')).filter(element => element.textContent === 'Schließen').every(element => element.getBoundingClientRect().bottom <= innerHeight + 1),
      }));
      assert(bounds.bodyFits && bounds.footerVisible); assert.deepEqual(bounds.clipped, []);
      await page.screenshot({ path: resolve(directory, `${name}-${width}.png`) });
    }
    console.log('PASS: receipt window independently reflows at 540/900px, fixed footer/header and local table scrolling fit 320/390/1440px, no clipped controls.');
  } catch (error) { await page.screenshot({ path: resolve(directory, `${name}-failure.png`) }); throw error; }
}
async function inspectInvoiceWindow({ page, expect, dialog, root, desktop, name }: any) {
  const directory = resolve(root, 'tmp/invoice-review', desktop ? 'desktop' : 'browser'); await mkdir(directory, { recursive: true });
  try {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(dialog.getByRole('group', { name: 'Fenstersteuerung' })).toBeVisible();
    const metadata = dialog.getByRole('region', { name: 'Erkannte Rechnungsdaten', exact: true });
    // App typography is fluid (text-sm = 14–16px). Test hierarchy, not a
    // fixed pixel size that would contradict the existing responsive font scale.
    await expect.poll(async () => dialog.getByRole('heading', { name: 'Positionsabgleich', exact: true }).evaluate((node: HTMLElement) =>
      parseFloat(getComputedStyle(node).fontSize) <= parseFloat(getComputedStyle(node.closest('section')!.querySelector('h3')!).fontSize))).toBe(true);
    for (const width of [540, 900]) {
      const box = await dialog.boundingBox(), grip = await dialog.locator('[data-resize-direction="e"]').boundingBox(); assert(box && grip);
      await page.mouse.move(grip.x + 3, grip.y + 20); await page.mouse.down(); await page.mouse.move(grip.x + 3 + width - box.width, grip.y + 20); await page.mouse.up();
      await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(width);
      const fields = await metadata.locator('dl').first().locator(':scope > div').evaluateAll((nodes: HTMLElement[]) => nodes.slice(0, 2).map(node => ({ x: node.getBoundingClientRect().x, y: node.getBoundingClientRect().y })));
      assert(width < 640 ? Math.abs(fields[0].x - fields[1].x) <= 1 && fields[1].y > fields[0].y : fields[1].x > fields[0].x && Math.abs(fields[0].y - fields[1].y) <= 1, 'Invoice fields must reflow by window width, independently of the app viewport');
      assert(await dialog.locator('[data-dialog-body]').evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), 'No horizontal overflow in resized invoice body');
      await page.screenshot({ path: resolve(directory, `${name}-window-${width}.png`) });
    }
    await dialog.getByRole('button', { name: 'Größe an Inhalt anpassen', exact: true }).click();
    for (const width of [390, 320, 1440]) {
      await page.setViewportSize({ width, height: width < 640 ? 844 : 1000 });
      await expect.poll(async () => dialog.evaluate((node: HTMLElement) => node.getBoundingClientRect().left >= -1 && node.getBoundingClientRect().right <= innerWidth + 1)).toBe(true);
      const fit = await dialog.evaluate((node: HTMLElement) => {
        const body = node.querySelector('[data-dialog-body]')!;
        const buttons = Array.from(node.querySelectorAll('button')).filter(element => element.getClientRects().length > 0);
        return { bodyFits: body.scrollWidth <= body.clientWidth + 1,
          clipped: Array.from(node.querySelectorAll('button,input,select')).filter(element => element.getClientRects().length > 0).filter(element => element.getBoundingClientRect().left < -1 || element.getBoundingClientRect().right > innerWidth + 1).map(element => element.getAttribute('aria-label') || element.textContent),
          footerVisible: buttons.filter(element => element.textContent === 'Schließen' || element.textContent === 'Als Eingangsrechnung übernehmen').every(element => element.getBoundingClientRect().bottom <= innerHeight + 1 && !body.contains(element)),
        };
      });
      assert(fit.bodyFits && fit.footerVisible); assert.deepEqual(fit.clipped, []);
      await page.screenshot({ path: resolve(directory, `${name}-${width}.png`) });
      if (width !== 320) {
        for (const [region, suffix] of [['Erkannte Rechnungspositionen', 'positionen'], ['Automatischer Belegabgleich', 'abgleich']]) {
          const section = dialog.getByRole('region', { name: region, exact: true }); await section.scrollIntoViewIfNeeded();
          await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible();
          assert(await dialog.locator('[data-dialog-body]').evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1));
          await page.screenshot({ path: resolve(directory, `${name}-${suffix}-${width}.png`) });
        }
        await dialog.locator('[data-dialog-body]').evaluate((node: HTMLElement) => { node.scrollTop = 0; });
      }
    }
    console.log('PASS: invoice review independently reflows at 540/900px; fixed footer and controls fit 320/390/1440px without clipped content.');
  } catch (error) { await page.screenshot({ path: resolve(directory, `${name}-failure.png`) }); throw error; }
}
async function inspectStoredInvoiceReview({ page, expect, db, invoiceId, root, desktop, inconsistent = false }: any) {
  const [database] = await db.$queryRawUnsafe('SELECT current_database() AS name'); assert.match(database.name, /^auth_gateway_test_[a-f0-9]{32}$/);
  const directory = resolve(root, 'tmp/stored-invoice-review', desktop ? 'desktop' : 'browser'); await mkdir(directory, { recursive: true });
  const snapshot = async () => JSON.stringify(await Promise.all([
    db.purchaseOrder.findMany({ orderBy: { id: 'asc' }, select: { id: true, status: true, version: true, updatedAt: true } }),
    db.supplierInvoice.findMany({ orderBy: { id: 'asc' }, select: { id: true, status: true, version: true, updatedAt: true, netAmount: true, matchStatus: true, approvedAt: true, paidAt: true } }),
    db.goodsReceipt.count(), db.supplierInvoiceOrderAllocation.count(), db.supplierInvoiceAncillaryCostAllocation.count(), db.procurementAuditEvent.count(),
  ]));
  const before = await snapshot(), mutations: string[] = [];
  const path = `/api/procurement/supplier-invoices/${invoiceId}/review`;
  const requestListener = (request: any) => { const url = new URL(request.url()); if (url.pathname.startsWith('/api/procurement/') && !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) mutations.push(`${request.method()} ${url.pathname}`); };
  page.on('request', requestListener);
  try {
    const loaded = page.waitForResponse((response: any) => new URL(response.url()).pathname === path && response.request().method() === 'GET');
    await page.getByRole('button', { name: 'Abgleich ansehen', exact: true }).click();
    const response = await loaded; assert.equal(response.status(), 200); const data = (await response.json()).data;
    assert.equal(data.invoiceId, invoiceId); assert.equal(data.financialConsistency.totalsMatch, !inconsistent);
    const dialog = page.getByRole('dialog'); await expect(dialog).toHaveAccessibleName(`Rechnungsabgleich · ${data.invoiceNumber}`);
    for (const name of ['Rechnung freigeben', 'Als bezahlt markieren', 'Speichern']) await expect(dialog.getByRole('button', { name, exact: true })).toHaveCount(0);
    await expect(dialog.locator('input,textarea,select')).toHaveCount(0);
    if (inconsistent) {
      await expect(dialog.getByRole('region', { name: 'Summenprüfung' }).getByRole('alert')).toContainText('Summen widersprüchlich');
      await expect(dialog.getByRole('region', { name: 'Prüfstand des Rechnungsabgleichs' })).toContainText('Prüfpunkte klären');
      await dialog.getByRole('region', { name: 'Summenprüfung' }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: resolve(directory, 'inconsistent.png') });
      await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
    } else {
      await expect(dialog.getByRole('region', { name: 'Summenprüfung' })).toContainText('rechnerisch stimmig');
      await page.setViewportSize({ width: 1440, height: 1000 });
      for (const width of [540, 900]) {
        const box = await dialog.boundingBox(), grip = await dialog.locator('[data-resize-direction="e"]').boundingBox(); assert(box && grip);
        await page.mouse.move(grip.x + 3, grip.y + 20); await page.mouse.down(); await page.mouse.move(grip.x + 3 + width - box.width, grip.y + 20); await page.mouse.up();
        await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(width);
        for (const grid of [dialog.getByRole('region', { name: 'Rechnungsbezug' }).locator('dl'), dialog.getByRole('region', { name: /^Position 1:/ }).locator('dl').first()]) {
          const fields = await grid.locator(':scope > div').evaluateAll((nodes: HTMLElement[]) => nodes.slice(0, 2).map(node => ({ x: node.getBoundingClientRect().x, y: node.getBoundingClientRect().y })));
          assert(width < 640 ? Math.abs(fields[0].x - fields[1].x) <= 1 && fields[1].y > fields[0].y : fields[1].x > fields[0].x && Math.abs(fields[0].y - fields[1].y) <= 1, 'Stored review grids must use window width, not app width');
        }
        await page.screenshot({ path: resolve(directory, `window-${width}.png`) });
      }
      await dialog.getByRole('button', { name: 'Größe an Inhalt anpassen', exact: true }).click();
      for (const width of [390, 320, 1440]) {
        await page.setViewportSize({ width, height: width < 640 ? 844 : 1000 });
        await expect.poll(async () => dialog.evaluate((node: HTMLElement) => node.getBoundingClientRect().left >= -1 && node.getBoundingClientRect().right <= innerWidth + 1)).toBe(true);
        await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible();
        const fits = await dialog.evaluate((node: HTMLElement) => {
          const body = node.querySelector('[data-dialog-body]')!;
          return body.scrollWidth <= body.clientWidth + 1 && Array.from(node.querySelectorAll('button,section,dl')).filter(element => element.getClientRects().length > 0).every(element => element.getBoundingClientRect().left >= -1 && element.getBoundingClientRect().right <= innerWidth + 1)
            && Array.from(node.querySelectorAll('button')).filter(element => element.textContent === 'Schließen' || element.textContent === 'Vergleich neu laden').every(element => !body.contains(element) && element.getBoundingClientRect().bottom <= innerHeight + 1);
        }); assert(fits, 'Stored invoice review and fixed footer must fit the viewport');
        await page.screenshot({ path: resolve(directory, `overview-${width}.png`) });
        const position = dialog.getByRole('region', { name: /^Position 1:/ }); await position.scrollIntoViewIfNeeded();
        await expect(position.getByRole('heading', { name: /^Mengenabgleich/ })).toBeVisible();
        await expect.poll(async () => position.getByRole('heading', { name: /^Preisabgleich/ }).evaluate((node: HTMLElement) => parseFloat(getComputedStyle(node).fontSize) <= parseFloat(getComputedStyle(node.closest('section')!.querySelector('h3')!).fontSize))).toBe(true);
        await page.screenshot({ path: resolve(directory, `position-${width}.png`) });
        await dialog.locator('[data-dialog-body]').evaluate((node: HTMLElement) => { node.scrollTop = 0; });
      }
      // Hold only a real loopback GET. Closing a read is allowed; a late response
      // must not reopen a window or update another invoice. No answer is mocked.
      let release!: () => void; const gate = new Promise<void>(done => { release = done; }); let prompts = 0;
      const handler = async (route: any) => { const target = new URL(route.request().url()); assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.protocol, 'http:'); assert.equal(route.request().method(), 'GET'); await gate; await route.continue(); };
      const prompt = async (event: any) => { prompts++; await event.dismiss(); };
      await page.route(`**${path}`, handler); page.on('dialog', prompt);
      try {
        const reloaded = page.waitForResponse((reply: any) => new URL(reply.url()).pathname === path && reply.request().method() === 'GET');
        await dialog.getByRole('button', { name: 'Vergleich neu laden', exact: true }).click();
        await expect(dialog.getByRole('button', { name: 'Vergleich wird geladen…', exact: true })).toBeDisabled();
        await expect(dialog.getByRole('region', { name: 'Rechnungsbezug' })).toHaveCount(0);
        await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).toHaveCount(0); assert.equal(prompts, 0);
        release(); assert.equal((await reloaded).status(), 200); await expect(page.getByRole('dialog')).toHaveCount(0);
      } finally { release(); await page.unroute(`**${path}`, handler); page.off('dialog', prompt); }
    }
    assert.equal(await snapshot(), before, 'Invoice inspection/reload must not change revisions, status, amounts, allocations, receipts or audit records'); assert.deepEqual(mutations, []);
    console.log(`PASS: stored invoice review ${inconsistent ? 'shows real inconsistent sums despite matching quantities/prices' : 'reflows at 540/900px and 320/390/1440px; read reload can close safely'}; no business mutations or database changes.`);
  } catch (error) { await page.screenshot({ path: resolve(directory, 'failure.png') }); throw error; }
  finally { page.off('request', requestListener); }
}
async function submitWithBusyGuard({ page, expect, dialog, button, path }: any) {
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; }); let hits = 0, prompts = 0;
  const handler = async (route: any) => {
    const target = new URL(route.request().url()); assert.equal(target.hostname, '127.0.0.1'); assert.equal(target.protocol, 'http:'); assert.equal(route.request().method(), 'POST');
    hits++; await gate; await route.continue();
  };
  const prompt = async (event: any) => { prompts++; await event.dismiss(); };
  // Delay only this real loopback POST. No synthetic response and no production destination.
  await page.route(`**${path}`, handler); page.on('dialog', prompt);
  try {
    const response = page.waitForResponse((value: any) => new URL(value.url()).pathname === path && value.request().method() === 'POST', { timeout: 60000 });
    await button.click(); await expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled();
    await dialog.press('Escape'); await expect(dialog).toBeVisible(); assert.equal(prompts, 0, 'Busy close must be blocked, not offered as discard');
    release(); const result = await response; assert.equal(result.status(), 201); assert.equal(hits, 1, 'One deliberate click must send exactly one mutation request');
    return result;
  } finally { release(); await page.unroute(`**${path}`, handler); page.off('dialog', prompt); }
}
async function main() {
  const originalCwd = process.cwd();
  const fieldMode = process.argv.includes('--field-documents');
  const supplierOrderMode = process.argv.includes('--supplier-orders');
  const orderDocumentUiMode = process.argv.includes('--order-document-ui');
  assert(!orderDocumentUiMode || supplierOrderMode, 'Order document UI requires the supplier-order laboratory');
  const calculationCatalogMode = process.argv.includes('--calculation-catalog');
  const onboardingContactsMode = process.argv.includes('--onboarding-contacts');
  const contactSignatureMode = process.argv.includes('--contact-signature');
  const contactDuplicatesMode = process.argv.includes('--contact-duplicates');
  const contactReviewMode = process.argv.includes('--contact-review');
  assert(!contactReviewMode || contactDuplicatesMode,'Contact review rehearsal requires the duplicate-contact laboratory');
  assert(!contactDuplicatesMode || contactSignatureMode,'Contact duplicate rehearsal requires the signature laboratory');
  assert(!contactSignatureMode || onboardingContactsMode,'Signature rehearsal requires onboarding/contact laboratory');
  const calculationMode = process.argv.includes('--calculation') || calculationCatalogMode || onboardingContactsMode;
  const webEntryIsolationMode = process.argv.includes('--web-entry-isolation');
  const navigationStartupMode = process.argv.includes('--navigation-startup');
  assert(!(navigationStartupMode && webEntryIsolationMode), 'Run navigation and archived-entry diagnostics separately');
  const webStartupMode = process.argv.includes('--web-startup') || webEntryIsolationMode || navigationStartupMode;
  const startupEvidenceRoot = navigationStartupMode ? 'tmp/navigation-acceptance-2026-11-04' : webEntryIsolationMode ? 'tmp/web-entry-isolation-2026-11-02' : 'tmp/web-startup-2026-11-01';
  const startupAuthEvidenceRoot = navigationStartupMode ? 'tmp/navigation-auth-2026-11-04' : webEntryIsolationMode ? 'tmp/web-entry-isolation-auth-2026-11-02' : 'tmp/web-startup-auth-baseline-2026-11-01';
  const authActiveRefreshMode = process.argv.includes('--auth-active-refresh');
  const authRestoreMode = process.argv.includes('--auth-restore') || authActiveRefreshMode;
  const authNetworkMode = process.argv.includes('--auth-network') || authRestoreMode;
  const authNetworkEvidenceRoot = authActiveRefreshMode ? 'tmp/auth-active-refresh-2026-11-04' : authRestoreMode ? 'tmp/auth-restore-2026-11-02' : 'tmp/auth-network-2026-11-02';
  const authSessionMode = process.argv.includes('--auth-session') || webStartupMode || authNetworkMode;
  const commercialChainMode = process.argv.includes('--commercial-chain');
  const confirmationSearchRun = process.argv.includes('--confirmation-search-evidence');
  const commercialRecoveryMode = process.argv.includes('--commercial-recovery');
  assert(!commercialRecoveryMode || commercialChainMode, 'Commercial recovery requires the commercial-chain laboratory');
  const commercialTaxMode = process.argv.includes('--commercial-tax-cases');
  const pdfDetailsMode = process.argv.includes('--invoice-details-pdf');
  const quotePresenceMode = process.argv.includes('--quote-presence');
  const quotePositionMode = process.argv.includes('--quote-position-presence');
  const fieldsMode = process.argv.includes('--invoice-presence-fields');
  const invoiceOverviewRun = process.argv.includes('--invoice-overview-presence-evidence');
  const presenceMode = process.argv.includes('--invoice-presence') || fieldsMode || invoiceOverviewRun;
  const cancellationEmailRun = process.argv.includes('--invoice-cancellation-email-evidence');
  const refundAllocationReviewRun=process.argv.includes('--invoice-refund-allocation-review-evidence');
  const bankRefundCreationRun=process.argv.includes('--invoice-bank-refund-creation-evidence')||refundAllocationReviewRun;
  const refundBankMatchRun=process.argv.includes('--invoice-refund-bank-match-evidence')||bankRefundCreationRun;
  const cancellationRefundRun=process.argv.includes('--invoice-cancellation-refund-evidence')||refundBankMatchRun;
  const cancellationPaidRun = process.argv.includes('--invoice-cancellation-paid-evidence')||cancellationRefundRun;
  const cancellationPdfRun = process.argv.includes('--invoice-cancellation-pdf-evidence') || cancellationPaidRun;
  const cancellationCorrectedPaymentsRun = process.argv.includes('--invoice-cancellation-corrected-payments-evidence');
  const cancellationExportRun = process.argv.includes('--invoice-cancellation-export-evidence') || cancellationPdfRun || cancellationEmailRun || cancellationCorrectedPaymentsRun;
  const cancellationBookingRun = process.argv.includes('--invoice-cancellation-booking-evidence') || cancellationExportRun;
  const cancellationApprovalRun = process.argv.includes('--invoice-cancellation-approval-evidence') || cancellationBookingRun;
  const cancellationRun = process.argv.includes('--invoice-cancellation-evidence') || cancellationApprovalRun;
  const releaseEmailRun = process.argv.includes('--invoice-release-email-evidence') || cancellationRun;
  const invoiceReleaseRun = process.argv.includes('--invoice-release-evidence') || releaseEmailRun;
  const xmlArtifactMode = process.argv.includes('--invoice-xml-artifact') || invoiceReleaseRun;
  const adjustmentXmlMode = process.argv.includes('--invoice-adjustment-xml') || xmlArtifactMode;
  const orderXmlMode = process.argv.includes('--invoice-order-xml') || adjustmentXmlMode;
  const xmlPreviewMode = process.argv.includes('--invoice-xml-preview') || orderXmlMode;
  const eInvoiceContactsMode = process.argv.includes('--invoice-einvoice-contacts') || pdfDetailsMode || xmlPreviewMode || presenceMode;
  const eInvoiceDetailsMode = process.argv.includes('--invoice-einvoice-details') || eInvoiceContactsMode;
  assert(!eInvoiceDetailsMode || commercialChainMode && !commercialTaxMode && !commercialRecoveryMode, 'Invoice details require the plain commercial laboratory');
  assert(!commercialTaxMode || commercialChainMode && !commercialRecoveryMode, 'Commercial tax cases require the commercial-chain laboratory without recovery mode');
  assert(!process.argv.includes('--quote-overview-ui') || calculationMode, 'Quote overview UI requires the calculation laboratory');
  const personalLaborMode = process.argv.includes('--personal-project-labor');
  const taskPresenceMode = process.argv.includes('--project-task-presence');
  const manualMode = process.argv.includes('--manual');
  assert(!manualMode || fieldMode || supplierOrderMode, 'Manual lab requires a document scenario');
  const manualPortArgument = process.argv.find(argument => argument.startsWith('--manual-port='));
  const manualPort = manualPortArgument ? Number(manualPortArgument.split('=')[1]) : 4188;
  assert(Number.isInteger(manualPort) && manualPort >= 1024 && manualPort <= 65535, 'Invalid manual loopback port');
  const installerMode = process.argv.includes('--installer');
  const maintenanceMode = process.argv.includes('--maintenance');
  assert(!maintenanceMode || installerMode, 'Maintenance verification requires the installed test app');
  const desktopMode = installerMode || process.argv.includes('--desktop');
  const isolatedDesktopMode = process.argv.includes('--isolated-desktop');
  assert(!isolatedDesktopMode || desktopMode && !installerMode, 'Isolated artifact requires --desktop without --installer');
  const invoiceMode = process.argv.includes('--invoice');
  const scanMode = process.argv.includes('--scan');
  const multiDeliveryMode = process.argv.includes('--delivery-multi');
  const deliveryMode = multiDeliveryMode || process.argv.includes('--delivery');
  const pdfMode = scanMode || process.argv.includes('--pdf');
  const browserMode = desktopMode || invoiceMode || pdfMode || deliveryMode || orderDocumentUiMode || authSessionMode || commercialChainMode || process.argv.includes('--browser');
  assert(!(invoiceMode && pdfMode), 'Use separate disposable runs for XML and PDF scenarios');
  const args = ['--yes', 'supabase@2.117.0', 'status', '--workdir', 'local-auth', '-o', 'json'];
  const output = process.platform === 'win32'
    ? execFileSync('cmd.exe', ['/d', '/s', '/c', `npx ${args.join(' ')}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    : execFileSync('npx', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  stage = 'local-status-json';
  const config = JSON.parse(output);
  stage = 'local-status-loopback-validation';
  const authUrl = new URL(config.API_URL);
  const databaseUrl = new URL(config.DB_URL);
  console.log(`Local test endpoints: auth=${authUrl.hostname}:${authUrl.port}, database=${databaseUrl.hostname}:${databaseUrl.port}; keys=${Boolean(config.SERVICE_ROLE_KEY && config.ANON_KEY)}`);
  assert.equal(authUrl.hostname, '127.0.0.1'); assert.equal(authUrl.port, '46321');
  assert.equal(databaseUrl.hostname, '127.0.0.1'); assert.equal(databaseUrl.port, '46322');
  assert(config.SERVICE_ROLE_KEY && config.ANON_KEY);
  process.env.SUPABASE_URL = authUrl.origin;
  process.env.SUPABASE_SERVICE_ROLE_KEY = config.SERVICE_ROLE_KEY;
  process.env.SUPABASE_KEY = config.ANON_KEY;
  const databaseName = `auth_gateway_test_${randomUUID().replaceAll('-', '')}`;
  const admin = new Client({ connectionString: databaseUrl.toString(), connectionTimeoutMillis: 10000 });
  const require = createRequire(resolve('package.json'));
  const gatewayRequire = createRequire(resolve('services/api-gateway/package.json'));
  const { createClient } = gatewayRequire('@supabase/supabase-js');
  const provider = createClient(authUrl.origin, config.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const publicAuth = createClient(authUrl.origin, config.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const servers: Server[] = [];
  let rendererAuthOrigin = authUrl.origin;
  let authNetworkProbe: Awaited<ReturnType<typeof import('./rehearse-auth-session')['createAuthNetworkProbe']>> | undefined;
  let browser: any;
  let vite: any;
  let entryScanProbe: any;
  let entryScanFixture: string | undefined;
  let calculationCleanup: (() => Promise<void>) | undefined;
  let personalLaborFixture: any;
  let commercialFixture: any;
  let commercialTaxFixture: any;
  let desktop: any;
  let desktopProfile: string | undefined;
  let desktopExecutable: string | undefined;
  let installation: Awaited<ReturnType<typeof createLocalDesktopInstallation>> | undefined;
  const users: string[] = [];
  let db: ReturnType<typeof import('../libs/database/src/index')['getPrismaClient']> | undefined;
  let created = false;
  const listen = (app: any) => new Promise<string>(done => {
    const server = app.listen(0, '127.0.0.1', () => {
      servers.push(server);
      const address = server.address();
      assert(address && typeof address !== 'string');
      done(`http://127.0.0.1:${address.port}`);
    });
  });
  stage = 'local-database-connect';
  await admin.connect();
  try {
    stage = 'isolated-database-migrations';
    await admin.query(`CREATE DATABASE "${databaseName}"`); created = true;
    databaseUrl.pathname = `/${databaseName}`;
    databaseUrl.searchParams.set('schema', 'public');
    process.env.DATABASE_URL = databaseUrl.toString();
    execFileSync(process.execPath, [require.resolve('tsx/cli'), 'scripts/migration-preflight.ts', 'deploy'], {
      env: { ...process.env, MIGRATION_BASELINE_MODE: 'fresh' }, stdio: 'pipe', timeout: 120000,
    });
    execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], { stdio: 'pipe', timeout: 120000 });
    db = gatewayRequire('@bauplan/database').getPrismaClient();
    stage = 'synthetic-tenant-and-user';
    for (const id of ['company-a', 'company-b']) {
      stage = 'seed-organization';
      await db.organization.create({ data: { id, name: `Synthetic ${id}`, slug: id } });
      await db.procurementImportReceipt.create({ data: { organizationId: id, schemaVersion: 1, sourceHash: 'test',
        purchaseOrderCount: 0, goodsReceiptCount: 0, supplierInvoiceCount: 0, importedBy: 'test',
        rolloutAuthorizedAt: new Date(), rolloutAuthorizedBy: 'test', rolloutRevision: 1,
        writeAuthorizedAt: new Date(), writeAuthorizedBy: 'test', writeRevision: 1 } });
      stage = 'seed-supplier';
      await db.businessPartner.create({ data: { id: `partner-${id}`, organizationId: id, number: 'S1', legalName: 'Synthetic Supplier', roles: ['SUPPLIER'], status: 'ACTIVE' } });
      await db.supplier.create({ data: { id: `supplier-${id}`, organizationId: id, businessPartnerId: `partner-${id}`, name: 'Synthetic Supplier', code: 'S1' } });
      stage = 'seed-order';
      await db.purchaseOrder.create({ data: { id: `order-${id}`, organizationId: id, supplierId: `supplier-${id}`, number: `BE-${id}`, totalAmount: 0 } });
    }
    if (authActiveRefreshMode) {
      stage = 'seed-active-refresh-dialog-material';
      await db.inventoryItem.create({ data: { id: 'auth-refresh-material', organizationId: 'company-a',
        sku: 'AUTH-REFRESH-1', name: 'Synthetic refresh test material', category: 'Test', unit: 'C62', unitPrice: 50 } });
    }
    if (invoiceMode || pdfMode || deliveryMode || maintenanceMode) {
      stage = 'seed-received-invoice-order';
      await db.inventoryItem.create({ data: { id: 'invoice-material', organizationId: 'company-a',
        sku: 'M1', name: 'Profil', category: 'Test', unit: 'C62', unitPrice: 50 } });
      await db.purchaseOrder.update({ where: { id: 'order-company-a' }, data: { status: deliveryMode ? 'ORDERED' : 'RECEIVED', totalAmount: 100,
        lines: { create: { id: 'invoice-order-line', inventoryItemId: 'invoice-material', quantity: 2,
          receivedQuantity: deliveryMode ? 0 : 2, unitPrice: 50, totalPrice: 100 } } } });
    }
    const email = `gateway-${randomUUID()}@example.test`;
    const password = `Test-${randomUUID()}!`;
    stage = 'create-local-provider-user';
    const labRole=invoiceReleaseRun?'ADMIN':'MANAGER';
    const createdUser = await provider.auth.admin.createUser({ email, password, email_confirm: true,
      app_metadata: { organization_id: 'company-a', role: labRole } });
    assert(!createdUser.error && createdUser.data.user, 'Local provider creation failed');
    const authId = createdUser.data.user.id; users.push(authId);
    const login = await publicAuth.auth.signInWithPassword({ email, password });
    assert(!login.error && login.data.session, 'Local provider login failed');
    const token = login.data.session.access_token;
    const express = gatewayRequire('express');
    const { authMiddleware } = await import('../services/api-gateway/src/middleware/auth');
    const { createProcurementProxy } = await import('../services/api-gateway/src/procurementProxy');
    const { procurementContext } = await import('../services/procurement-service/src/middleware/context');
    const { default: procurement } = await import('../services/procurement-service/src/routes/procurement');
    const service = express(); service.use(express.json()); service.use('/procurement', procurementContext, procurement);
    const serviceUrl = await listen(service);
    const gateway = express(); gateway.use(express.json());
    let authSessionBootstraps = 0;
    if (authSessionMode) gateway.use((req: any, _res: any, next: any) => {
      if (req.method === 'POST' && req.path === '/api/auth/session') authSessionBootstraps++;
      next();
    });
    const { default: authRoutes } = await import('../services/api-gateway/src/routes/auth');
    gateway.use('/api/auth', authRoutes);
    gateway.use('/api', authMiddleware);
    gateway.use('/api/procurement', createProcurementProxy(serviceUrl));
    if (commercialChainMode || fieldMode || calculationMode || personalLaborMode || taskPresenceMode || quotePositionMode || supplierOrderMode && (manualMode || process.argv.includes('--project-labor') || process.argv.includes('--agenda'))) {
      const { mountFieldDocumentServices } = await import('./rehearse-field-documents-gateway');
      await mountFieldDocumentServices(service, gateway, serviceUrl);
    }
    if (calculationMode || commercialChainMode || quotePositionMode || manualMode) {
      const { mountCalculationServices } = await import('./rehearse-calculation-assistant');
      calculationCleanup = await mountCalculationServices(service, gateway, serviceUrl);
    }
    const base = await listen(gateway);
    const call = async (bearer?: string) => {
      const response = await fetch(`${base}/api/procurement/overview`, { headers: {
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        'x-role': 'ADMIN', 'x-tenant-id': 'company-b', 'x-user-id': 'forged',
      }, signal: AbortSignal.timeout(15000) });
      return { status: response.status, data: await response.json() as any };
    };
    stage = 'reject-missing-and-invalid-token';
    assert.equal((await call()).status, 401);
    assert.equal((await call('invalid-token')).status, 401);
    stage = 'reject-unmirrored-user';
    assert.equal((await call(token)).status, 403);
    const mirror = await db.user.create({ data: { email, supabaseId: authId, organizationId: 'company-a', role: labRole, status: 'ACTIVE' } });
    stage = 'real-auth-proxy-and-tenant-isolation';
    const valid = await call(token);
    assert.equal(valid.status, 200);
    assert.deepEqual(valid.data.data.purchaseOrders.map((order: any) => order.id), ['order-company-a']);
    stage = 'reject-suspended-user';
    await db.user.update({ where: { id: mirror.id }, data: { status: 'SUSPENDED' } });
    assert.equal((await call(token)).status, 403);
    stage = 'reject-changed-role';
    await db.user.update({ where: { id: mirror.id }, data: { status: 'ACTIVE', role: 'USER' } });
    assert.equal((await call(token)).status, 403);
    stage = 'reject-wrong-company-mirror';
    await db.user.update({ where: { id: mirror.id }, data: { role: labRole, organizationId: 'company-b' } });
    assert.equal((await call(token)).status, 403);
    stage = 'restored-membership';
    await db.user.update({ where: { id: mirror.id }, data: { organizationId: 'company-a' } });
    assert.equal((await call(token)).status, 200);
    if (taskPresenceMode || quotePositionMode) {
      await db.organization.update({ where: { id: 'company-a' }, data: {
        onboardingCompletedAt: new Date(), street: 'Laborweg 1', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'LAB-ONLY',
      } });
    }
    if (personalLaborMode) {
      stage = 'personal-project-labor-fixture';
      const { preparePersonalProjectLabor } = await import('./rehearse-personal-project-labor');
      personalLaborFixture = await preparePersonalProjectLabor({ db, base, provider, publicAuth, users, managerToken: token });
    }
    if (calculationMode) {
      stage = 'authenticated-calculation-history';
      const { rehearseCalculationHistory } = await import('./rehearse-calculation-assistant');
      await rehearseCalculationHistory({ db, base, managerToken: token, provider, publicAuth, users });
    }
    if (supplierOrderMode) {
      stage = 'authenticated-supplier-order-documents';
      const { rehearseSupplierOrderDocuments } = await import('./rehearse-supplier-order-documents');
      await rehearseSupplierOrderDocuments({ db, base, managerToken: token, provider, publicAuth, users });
    }
    if (fieldMode) {
      stage = 'authenticated-field-document-chain';
      const { rehearseFieldDocuments } = await import('./rehearse-field-documents-gateway');
      await rehearseFieldDocuments({ db, base, managerToken: token, provider, publicAuth, users });
    }
    if (commercialChainMode) {
      stage = 'real-commercial-chain-api';
      const { prepareCommercialChain } = await import('./rehearse-commercial-chain');
      commercialFixture = await prepareCommercialChain({ db, base, managerToken: token, provider, publicAuth, users, root: resolve('..'), desktopMode, recoveryMode: commercialRecoveryMode, taxCasesMode: commercialTaxMode, eInvoiceDetailsMode, eInvoiceContactsMode, pdfDetailsMode, xmlPreviewMode, orderXmlMode, invoiceOverviewRun, confirmationSearchRun });
      if (commercialTaxMode) {
        stage = 'real-commercial-tax-cases-api';
        const { prepareCommercialTaxCases } = await import('./rehearse-commercial-tax-cases');
        commercialTaxFixture = await prepareCommercialTaxCases({ db, fixture: commercialFixture, root: resolve('..'), desktopMode, base, managerToken: token });
      }
    }
    if (manualMode) {
      stage = 'manual-loopback-field-lab';
      const root = resolve('..');
      const rootRequire = createRequire(resolve(root, 'package.json'));
      const manualOrigin = `http://127.0.0.1:${manualPort}`;
      Object.assign(process.env, { VITE_AUTH_MODE: 'supabase', VITE_USE_API: 'true', VITE_API_URL: '/api',
        VITE_SUPABASE_URL: manualOrigin + '/local-auth', VITE_SUPABASE_ANON_KEY: config.ANON_KEY,
        VITE_PROCUREMENT_MIGRATION_PILOT: 'true', VITE_PROCUREMENT_SERVER_REQUIRED: 'true' });
      process.chdir(root);
      const { createServer } = await import(pathToFileURL(rootRequire.resolve('vite')).href);
      vite = await createServer({ root, envFile: false, server: { host: '127.0.0.1', port: manualPort, strictPort: true,
        watch: { ignored: ['**/tmp/**', '**/release/**', '**/output/**'] },
        proxy: { '/api': { target: base, changeOrigin: true }, '/local-auth': { target: authUrl.origin,
          changeOrigin: true, rewrite: (path: string) => path.replace(/^\/local-auth/, '') } } } });
      await vite.listen();
      // Only disposable credentials; never log JWTs, local admin keys, or provider responses.
      console.log('FIELD_LAB ' + JSON.stringify({ url: manualOrigin + '/#/login', email, password }));
      await new Promise<void>(done => {
        const finish = () => {
          clearTimeout(timeout);
          process.off('SIGINT', finish); process.off('SIGTERM', finish);
          process.stdin.off('data', onInput); process.stdin.pause(); done();
        };
        const onInput = (input: Buffer | string) => { if (String(input).trim() === 'finish') finish(); };
        const timeout = setTimeout(finish, 20 * 60 * 1000);
        process.stdin.on('data', onInput); process.stdin.resume();
        process.once('SIGINT', finish); process.once('SIGTERM', finish);
      });
      return;
    }
    if (browserMode) {
      stage = 'browser-development-server';
      const root = resolve('..');
      const rootRequire = createRequire(resolve(root, 'package.json'));
      Object.assign(process.env, {
        VITE_AUTH_MODE: 'supabase', VITE_USE_API: 'true', VITE_API_URL: '/api',
        VITE_SUPABASE_URL: 'http://127.0.0.1:4188/local-auth', VITE_SUPABASE_ANON_KEY: config.ANON_KEY,
        VITE_PROCUREMENT_MIGRATION_PILOT: 'true', VITE_PROCUREMENT_SERVER_REQUIRED: 'true',
      });
      const { chromium, _electron, expect } = rootRequire('@playwright/test');
      if (authNetworkMode) {
        const { createAuthNetworkProbe } = await import('./rehearse-auth-session');
        authNetworkProbe = await createAuthNetworkProbe(authUrl.origin);
        rendererAuthOrigin = authNetworkProbe.origin; servers.push(authNetworkProbe.server);
      }
      // Tailwind/PostCSS resolve their project configuration from the process cwd.
      process.chdir(root);
      let context: any;
      let page: any;
      const rendererFailures: string[] = [];
      const watchRenderer = (targetPage: any) => {
        targetPage.on('pageerror', () => rendererFailures.push('uncaught-renderer-error'));
        targetPage.on('crash', () => rendererFailures.push('renderer-crash'));
      };
      let rendererOrigin = 'http://127.0.0.1:4188';
      if (desktopMode) {
        desktopExecutable = resolve(root, isolatedDesktopMode
          ? 'release/local-auth-desktop/win-unpacked/Bauplan Buddy.exe'
          : 'release/win-unpacked/Bauplan Buddy.exe');
        if (installerMode) {
          stage = 'local-desktop-installation';
          installation = await createLocalDesktopInstallation(root);
          await installation.install();
          desktopExecutable = installation.executable;
        }
        stage = 'packaged-desktop-launch';
        desktopProfile = await mkdtemp(resolve(tmpdir(), 'bauplan-central-test-'));
        desktop = await _electron.launch({ executablePath: desktopExecutable,
          args: [`--user-data-dir=${desktopProfile}`], env: { ...process.env, BAUPLAN_DESKTOP_API_URL: base, BAUPLAN_DESKTOP_AUTH_URL: rendererAuthOrigin } });
        stage = 'packaged-desktop-first-window';
        page = await desktop.firstWindow();
        stage = 'packaged-desktop-startup-complete';
        await page.waitForFunction(async () => {
          const result = await (window as any).desktop?.getDiagnostics();
          return result?.ok && result.startupLogTail.includes('app:startup-complete');
        }, undefined, { timeout: 20000 });
        stage = 'packaged-desktop-origin';
        rendererOrigin = new URL(page.url()).origin;
        assert.equal(rendererOrigin, 'http://127.0.0.1:43877');
        context = page.context();
      } else {
        const { createServer, createLogger } = await import(pathToFileURL(rootRequire.resolve('vite')).href);
        const ownedViteCache = webStartupMode ? resolve(root, startupEvidenceRoot, `vite-cache-${randomUUID()}`) : authNetworkMode ? resolve(root, authNetworkEvidenceRoot, `vite-cache-${randomUUID()}`) : process.argv.includes('--sidebar-search-evidence') ? resolve(root, 'tmp', `sidebar-search-cache-${randomUUID()}`) : undefined;
        let scanOptions = {};
        if (webEntryIsolationMode) {
          await mkdir(ownedViteCache!, { recursive: true });
          entryScanFixture = resolve(ownedViteCache!, 'archived-document.html');
          await writeFile(entryScanFixture, '<!doctype html><script type="module">import "bauplan-archived-entry-probe-not-a-real-package";</script>');
          entryScanProbe = { scannedHtml: new Set<string>(), expectedEntry: resolve(root, 'index.html'), archivedFixture: entryScanFixture, errors: [] as string[] };
          const logger = createLogger('error');
          logger.error = (message: string) => entryScanProbe.errors.push(String(message).split('\n')[0].slice(0, 500));
          scanOptions = { customLogger: logger, optimizeDeps: { esbuildOptions: { plugins: [{ name: 'verify-owned-entry-scan', setup(build: any) { build.onLoad({ filter: /\.html$/ }, (args: any) => { entryScanProbe.scannedHtml.add(resolve(args.path)); }); } }] } } };
        }
        vite = await createServer({ root, envFile: false, ...(ownedViteCache ? { cacheDir: ownedViteCache } : {}), ...scanOptions, server: { host: '127.0.0.1', port: 4188, strictPort: true,
          watch: { ignored: ['**/tmp/**', '**/release/**', '**/output/**'] },
          proxy: { '/api': { target: base, changeOrigin: true },
            '/local-auth': { target: rendererAuthOrigin, changeOrigin: true, rewrite: (path: string) => path.replace(/^\/local-auth/, '') } } } });
        await vite.listen();
        browser = await chromium.launch();
        context = await browser.newContext({ serviceWorkers: 'block' });
        page = await context.newPage();
      }
      watchRenderer(page);
      page.on('console', (message: any) => {
        const text = message.text();
        if (text.includes('Auth Mode:') || text.startsWith('Supabase login failed') || text.startsWith('Supabase connection failed')) {
          console.log(text.slice(0, 220).replace(/eyJ[\w.-]+/g, '[token]'));
        }
      });
      page.on('response', (response: any) => {
        const url = new URL(response.url());
        if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/local-auth/auth/v1/')) console.log(`Browser HTTP ${response.status()} ${url.pathname}`);
      });
      page.setDefaultTimeout(15000);
      page.setDefaultNavigationTimeout(personalLaborMode ? 60000 : 20000);
      // No response mocking. Deny unexpected external calls to protect hosted environments.
      const external: string[] = [];
      const protectContext = async (targetContext: any) => targetContext.route('**/*', async (route: any) => {
        const target = new URL(route.request().url());
        if (['http:', 'https:'].includes(target.protocol) && !['127.0.0.1', 'localhost'].includes(target.hostname)) {
          external.push(target.hostname); await route.abort();
        } else await route.continue();
      });
      await protectContext(context);
      if (webStartupMode) {
        stage = 'fresh-web-startup-acceptance';
        const { rehearseWebStartup } = await import('./rehearse-auth-session');
        await rehearseWebStartup({ chromium, root, rendererOrigin, protectContext, expect, packaged: desktopMode, evidenceRoot: startupEvidenceRoot, entryScanProbe });
      }
      stage = 'browser-password-login';
      try {
        if (authSessionMode) {
          const { observeInitialNavigation } = await import('./rehearse-auth-session');
          await observeInitialNavigation(page, `${rendererOrigin}/#/login`, resolve(root, authNetworkMode ? authNetworkEvidenceRoot : webStartupMode ? startupAuthEvidenceRoot : 'tmp/auth-session-acceptance', desktop ? 'desktop' : 'browser'));
        } else await page.goto(`${rendererOrigin}/#/login`);
      }
      catch (error: any) {
        // This URL contains no credentials; keep navigation diagnostics bounded and omit provider responses.
        if (contactReviewMode) {
          console.log(`Contact-review login navigation: ${String(error.message).split('\n')[0].replace(/eyJ[\w.-]+/g, '[token]').slice(0, 300)}`);
          const directory = resolve(root, 'tmp/contact-review-2026-11-01', desktop ? 'desktop' : 'browser');
          await mkdir(directory, { recursive: true });
          await page.screenshot({ path: resolve(directory, 'login-load-failure.png'), timeout: 5000 }).catch(() => undefined);
        }
        throw error;
      }
      stage = 'browser-email-field';
      await page.getByLabel('E-Mail', { exact: true }).fill(email);
      stage = 'browser-password-field';
      await page.getByLabel('Passwort', { exact: true }).fill(password);
      stage = 'browser-submit-and-session';
      const sessionResponse = page.waitForResponse((response: any) => response.url().endsWith('/api/auth/session'), { timeout: 20000 });
      await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
      try { assert.equal((await sessionResponse).status(), 200); }
      catch (error) {
        console.log(`Browser session diagnostics: external requests=${external.length}; alert visible=${await page.getByRole('alert').isVisible().catch(() => false)}`);
        const alert = await page.getByRole('alert').textContent().catch(() => '');
        if (alert && !alert.includes(password) && !alert.includes(config.ANON_KEY)) console.log(`Login message: ${alert.slice(0, 250)}`);
        throw error;
      }
      stage = 'browser-dashboard';
      await expect(page).toHaveURL(/#\/dashboard/, { timeout: 20000 });
      stage = 'browser-central-procurement';
      await page.goto(`${rendererOrigin}/#/operations`);
      await expect(page.getByText('Zentraler, mandantengetrennter Einkaufsbestand.')).toBeVisible({ timeout: 20000 });
      if(process.argv.includes('--sidebar-search-evidence')){
        stage='sidebar-search-evidence';
        try { await rehearseSidebarSearch({page,expect,root,rendererOrigin,desktopMode}); }
        catch(error){console.error('Search acceptance failed:',String((error as Error).message).slice(0,400));throw error;}
      }
      await expect(page.getByText(/BE-company-a/).first()).toBeVisible();
      await expect(page.getByText(/BE-company-b/)).toHaveCount(0);
      if (authSessionMode) {
        stage = 'real-authentication-session-acceptance';
        const { rehearseAuthSession } = await import('./rehearse-auth-session');
        const restart = async (observe: (target: any) => void, beforeNavigate?: () => void) => {
          if (desktopMode) {
            await desktop.close();
            beforeNavigate?.();
            desktop = await _electron.launch({ executablePath: desktopExecutable,
              args: [`--user-data-dir=${desktopProfile}`], env: { ...process.env, BAUPLAN_DESKTOP_API_URL: base, BAUPLAN_DESKTOP_AUTH_URL: rendererAuthOrigin } });
            context = desktop.context(); observe(context); await protectContext(context);
            page = await desktop.firstWindow(); watchRenderer(page);
            await page.waitForFunction(async () => {
              const result = await (window as any).desktop?.getDiagnostics();
              return result?.ok && result.startupLogTail.includes('app:startup-complete');
            }, undefined, { timeout: 20000 });
          } else {
            const previous = page; page = await context.newPage(); watchRenderer(page);
            await previous.close(); beforeNavigate?.(); await page.goto(`${rendererOrigin}/#/login`);
          }
          return page;
        };
        const newPeer = async () => {
          if (!desktopMode) return context.newPage();
          const opened = desktop.waitForEvent('window');
          await desktop.evaluate(async ({ BrowserWindow }: any) => {
            const original = BrowserWindow.getAllWindows().find((window: any) => !window.isDestroyed());
            const prefs = original.webContents.getLastWebPreferences();
            const peer = new BrowserWindow({ show: false, webPreferences: { preload: prefs.preload,
              contextIsolation: prefs.contextIsolation, nodeIntegration: prefs.nodeIntegration, sandbox: prefs.sandbox } });
            await peer.loadURL(original.webContents.getURL());
          });
          return opened;
        };
        page = await rehearseAuthSession({ page, db, provider, users, base, root, rendererOrigin, expect, networkProbe: authNetworkProbe, restoreProbe: authRestoreMode ? authNetworkProbe : undefined, activeRefresh: authActiveRefreshMode, ...(authNetworkMode ? { evidenceRoot: authNetworkEvidenceRoot } : webStartupMode ? { evidenceRoot: startupAuthEvidenceRoot } : {}),
          managerEmail: email, managerPassword: password, newPeer, restart,
          bootstrapCount: () => authSessionBootstraps, desktopMode });
      }
      stage = 'browser-session-restoration';
      const restoredSession = page.waitForResponse((response: any) => response.url().endsWith('/api/auth/session'), { timeout: 20000 });
      await page.reload();
      assert.equal((await restoredSession).status(), 200);
      console.log(`Restored browser route: ${new URL(page.url()).hash}`);
      await expect(page.getByText('Zentraler, mandantengetrennter Einkaufsbestand.')).toBeVisible({ timeout: 20000 });
      await expect(page.getByText(/BE-company-a/).first()).toBeVisible();
      await expect(page.getByText(/BE-company-b/)).toHaveCount(0);
      if (commercialChainMode) {
        if (confirmationSearchRun) {
          stage = 'confirmation-search';
          const { rehearseConfirmationSearch } = await import('./rehearse-commercial-chain');
          await rehearseConfirmationSearch({ page, expect, db, root, rendererOrigin, fixture: commercialFixture, desktopMode });
        } else if (!invoiceOverviewRun) {
          stage = 'real-commercial-chain-ui';
          const { rehearseCommercialChainUi } = await import('./rehearse-commercial-chain');
          await rehearseCommercialChainUi({ page, expect, db, root, rendererOrigin, fixture: commercialFixture, desktopMode,captureScreenshots:!desktopMode||!cancellationRun });
        }
        if (eInvoiceDetailsMode) {
          stage = 'real-invoice-einvoice-details';
          const { rehearseInvoiceEInvoiceDetails } = await import('./rehearse-invoice-einvoice-details');
          await rehearseInvoiceEInvoiceDetails({ db, fixture:commercialFixture,page,expect,rendererOrigin,root,desktopMode,provider,publicAuth,users,electronicMode:eInvoiceContactsMode,pdfMode:pdfDetailsMode,desktop,xmlMode:xmlPreviewMode,orderXmlMode,adjustmentXmlMode,xmlArtifactMode,presenceMode,fieldsMode,overviewRun:invoiceOverviewRun,evidenceName:process.argv.includes('--invoice-refund-allocation-booking-evidence')?'refund-allocation-booking':refundAllocationReviewRun?'refund-allocation-review':bankRefundCreationRun?'bank-refund-creation':refundBankMatchRun?'refund-bank-match':cancellationRefundRun?'cancellation-refund':cancellationPaidRun?'cancellation-paid':cancellationCorrectedPaymentsRun?'cancellation-corrected-payments':cancellationEmailRun?'cancellation-email':cancellationPdfRun?'cancellation-pdf':cancellationExportRun?'cancellation-export':cancellationBookingRun?'cancellation-booking':cancellationApprovalRun?'cancellation-approval':cancellationRun?'cancellation':releaseEmailRun?'release-email':invoiceReleaseRun?'release':quotePresenceMode?'quote-presence-invoice-baseline':undefined,invoiceReleaseRun,releaseEmailRun,cancellationRun,cancellationApprovalRun,base,managerToken:token });
        }
        if (quotePresenceMode) {
          stage='real-quote-presence';const {rehearseQuotePresence}=await import('./rehearse-quote-presence');
          await rehearseQuotePresence({db,page,expect,base,managerToken:token,provider,publicAuth,users,rendererOrigin,root,desktopMode});
        }
        if (commercialTaxMode) {
          stage = 'real-commercial-tax-cases-ui';
          const { rehearseCommercialTaxCasesUi } = await import('./rehearse-commercial-tax-cases');
          await rehearseCommercialTaxCasesUi({ page, expect, fixture: commercialTaxFixture, rendererOrigin, desktopMode });
        }
        await page.goto(`${rendererOrigin}/#/operations`);
      }
      if (calculationMode) {
        stage = 'browser-calculation-assistant';
        const { rehearseCalculationAssistantUi,rehearseCalculationCatalogUi } = await import('./rehearse-calculation-assistant');
        try { await rehearseCalculationAssistantUi({ page, expect, db, root, rendererOrigin, desktop,catalogMode:calculationCatalogMode,onboardingMode:onboardingContactsMode,signatureMode:contactSignatureMode,duplicatesMode:contactDuplicatesMode,reviewMode:contactReviewMode });if(calculationCatalogMode)await rehearseCalculationCatalogUi({page,expect,db,root,rendererOrigin,desktop,base,managerToken:token,provider,publicAuth,users}); }
        catch (error: any) {
          const { mkdir,writeFile } = await import('node:fs/promises');
          const failureDirectory = resolve(root, calculationCatalogMode?'tmp/calculation-catalog-failure-2026-10-30':'tmp/calculation-reference-comparison', desktop ? 'desktop' : 'browser');
          await mkdir(failureDirectory, { recursive: true });
          await page.screenshot({ path: resolve(failureDirectory, 'failure.png') });
          const site = String(error.stack).split('\n').find(line => /rehearse-calculation-assistant\.ts:\d+/.test(line)); if (site) console.error(site.trim());
          if(calculationCatalogMode)await writeFile(resolve(failureDirectory,'failure.json'),JSON.stringify({message:String(error.message).replace(/eyJ[\w.-]+/g,'[token]').slice(0,800),actual:typeof error.actual==='number'?error.actual:undefined,expected:typeof error.expected==='number'?error.expected:undefined,site},null,2)+'\n');
          if (/^(?:Comparison|Calculation|Reading\/comparing)/.test(String(error.message))) console.error(String(error.message).split('\n')[0].slice(0, 240));
          // Only unmount this disposable run's synthetic form after failure.
          // Do not disable the production close guard to make a check pass.
          if (desktop) {
            await page.evaluate(() => { window.location.hash = '/operations'; });
            await expect(page.getByRole('heading', { name: 'Kalkulationsassistent', exact: true })).toHaveCount(0);
          }
          throw error;
        }
        if(onboardingContactsMode){
          stage='onboarding-contact-hints';
          const {rehearseOnboardingContactsUi}=await import('./rehearse-calculation-assistant');
          try{await rehearseOnboardingContactsUi({page,expect,db,root,rendererOrigin,desktop,managerToken:token,provider,email,password,signatureMode:contactSignatureMode,duplicatesMode:contactDuplicatesMode,reviewMode:contactReviewMode});}
          catch(error:any){const {mkdir,writeFile}=await import('node:fs/promises');const directory=resolve(root,contactReviewMode?'tmp/contact-review-onboarding-baseline-2026-11-01':contactDuplicatesMode?'tmp/contact-duplicates-onboarding-baseline-2026-11-01':contactSignatureMode?'tmp/contact-signature-onboarding-baseline-2026-10-30':'tmp/onboarding-contacts-2026-10-30',desktop?'desktop':'browser');await mkdir(directory,{recursive:true});await writeFile(resolve(directory,'failure.json'),JSON.stringify({message:String(error.message).replace(/eyJ[\w.-]+/g,'[token]').slice(0,1600),site:String(error.stack).split('\n').find(line=>/rehearse-calculation-assistant\.ts:\d+/.test(line))},null,2)+'\n');throw error;}
        }
        if (process.argv.includes('--dialog-windows')) {
          stage = 'browser-dialog-window-safety';
          const { rehearseDialogWindows } = await import('./rehearse-dialog-windows');
          try { await rehearseDialogWindows({ page, expect, db, root, rendererOrigin }); }
          catch (error: any) {
            console.error(`Synthetic window check: ${String(error.message).split('\n')[0].slice(0, 200)}`);
            await page.screenshot({ path: resolve(root, 'tmp/dialog-window-failure.png') });
            // Unmount only this run's unsaved synthetic form before closing the
            // test app, so failure cleanup does not wait in a native close guard.
            if (desktop) { await page.goto(`${rendererOrigin}/#/operations`); await expect(page.getByText('Zentraler, mandantengetrennter Einkaufsbestand.')).toBeVisible(); }
            throw error;
          }
        }
      }
      if (orderDocumentUiMode) {
        stage = 'browser-order-document-review';
        const { rehearseSupplierOrderDocumentsUi } = await import('./rehearse-supplier-order-documents');
        await rehearseSupplierOrderDocumentsUi({ page, expect, db, root, desktop: desktopMode, base, token, submit: submitWithBusyGuard });
      }
      if (taskPresenceMode) {
        stage = 'project-task-presence';
        const { rehearseProjectTaskPresence } = await import('./rehearse-project-task-presence');
        const rangeRun = process.argv.includes('--project-task-timeline-range-evidence');
        const navigationRun = rangeRun || process.argv.includes('--project-task-timeline-navigation-evidence');
        const timelineRun = navigationRun || process.argv.includes('--project-task-timeline-presence-evidence');
        await rehearseProjectTaskPresence({ db, base, provider, publicAuth, users, managerToken: token, page, expect, root, rendererOrigin, desktopMode,
          overviewRun: timelineRun || process.argv.includes('--project-task-overview-presence-evidence'), timelineRun, navigationRun, rangeRun });
        await page.goto(`${rendererOrigin}/#/operations`);
      }
      if (quotePositionMode) {
        stage = 'quote-position-presence';
        const { rehearseQuotePresence } = await import('./rehearse-quote-presence');
        await rehearseQuotePresence({ db, base, provider, publicAuth, users, managerToken: token, page, expect,
          root, rendererOrigin, desktopMode, positionRun: true,
          fieldRun: process.argv.includes('--quote-field-evidence'),
          overviewRun: process.argv.includes('--quote-overview-presence-evidence') });
        await page.goto(`${rendererOrigin}/#/operations`);
      }
      if (personalLaborMode) {
        stage = 'personal-project-labor-ui';
        const { rehearsePersonalProjectLaborUi } = await import('./rehearse-personal-project-labor');
        try { await rehearsePersonalProjectLaborUi({ page, expect, db, root, rendererOrigin, fixture: personalLaborFixture, managerEmail: email, managerPassword: password, desktop }); }
        catch (error: any) {
          console.error(`Personal time check: ${String(error.message).split('\n')[0].slice(0, 200)}`);
          for (const line of String(error.message).split('\n').filter(line => /waiting for|intercepts pointer events|resolved to/.test(line)).slice(0, 4)) console.error(line.replace(/(?:personal-labor-|gateway-)[a-f0-9-]+(?:@example\.test)?/g, '[synthetic account]').slice(0, 200));
            await page.screenshot({ path: resolve(root, 'tmp/personal-project-labor/failure.png') });
            if (desktop) { await page.goto(`${rendererOrigin}/#/operations`); await expect(page.getByText('Zentraler, mandantengetrennter Einkaufsbestand.')).toBeVisible(); }
            throw error;
        }
      }
      if (deliveryMode) {
        const procurementRequire = createRequire(resolve(originalCwd, 'services/procurement-service/package.json'));
        const { createCanvas } = procurementRequire('@napi-rs/canvas');
        if (multiDeliveryMode) {
          stage = 'multi-delivery-seed';
          await db.purchaseOrder.create({ data: { id: 'multi-order', number: 'BE-MULTI', organizationId: 'company-a',
            supplierId: 'supplier-company-a', status: 'ORDERED', totalAmount: 250,
            lines: { create: { id: 'multi-line', inventoryItemId: 'invoice-material', quantity: 5, receivedQuantity: 0, unitPrice: 50, totalPrice: 250 } } } });
          const canvas = createCanvas(1800, 1400); const drawing = canvas.getContext('2d');
          drawing.fillStyle = '#ffffff'; drawing.fillRect(0, 0, canvas.width, canvas.height);
          drawing.fillStyle = '#000000'; drawing.font = '36px Arial';
          ['Lieferschein', 'Lieferschein-Nr.: LS-MULTI', 'Lieferdatum: 28.09.2026', 'Lieferant: Synthetic Supplier',
            'Bestellnummer: BE-company-a', 'Bestellnummer: BE-MULTI', 'Pos. Bezeichnung Geliefert Einheit',
            '1 Profil 2,00 Stk.', '2 Profil 3,00 Stk.'].forEach((line, index) => drawing.fillText(line, 90, 100 + index * 100));
          const bytes = canvas.toBuffer('image/png');
          stage = 'multi-delivery-upload';
          const uploadResponse = page.waitForResponse((response: any) => response.url().endsWith('/api/procurement/document-inbox') && response.request().method() === 'POST');
          await page.getByLabel('Datei in den zentralen Dokumenteneingang hochladen').setInputFiles({ name: 'synthetic-multi.png', mimeType: 'image/png', buffer: bytes });
          const uploaded = await uploadResponse; assert.equal(uploaded.status(), 201);
          const id = (await uploaded.json()).data.id;
          const before = await db.documentInboxItem.findUniqueOrThrow({ where: { id } });
          const card = page.getByRole('article', { name: 'Dokument synthetic-multi.png', exact: true });
          const loadedResponse = page.waitForResponse((response: any) => response.url().endsWith(`/document-inbox/${id}/delivery-note-review`));
          if (!await card.getByRole('button', { name: 'Als Lieferschein prüfen', exact: true }).isVisible()) await card.locator('summary').click();
          await card.getByRole('button', { name: 'Als Lieferschein prüfen', exact: true }).click();
          const loaded = await loadedResponse; assert.equal(loaded.status(), 200);
          const review = (await loaded.json()).data;
          stage = 'multi-delivery-selection';
          const dialog = page.getByRole('dialog', { name: 'Lieferschein prüfen · synthetic-multi.png' });
          await inspectReceiptWindow({ page, expect, dialog, root, desktop, name: 'multi' });
          const check = dialog.getByRole('button', { name: 'Zuordnung prüfen', exact: true });
          await expect(check).toBeDisabled();
          const candidates = review.allocationCandidates.flatMap((order: any) => order.lines.map((line: any) => ({ ...line, orderId: order.orderId })));
          const first = candidates.findIndex((line: any) => line.orderLineId === 'invoice-order-line');
          const second = candidates.findIndex((line: any) => line.orderLineId === 'multi-line');
          assert(first >= 0 && second >= 0);
          await dialog.getByRole('combobox').nth(0).selectOption(String(first));
          await expect(check).toBeDisabled();
          await dialog.getByRole('combobox').nth(1).selectOption(String(second));
          page.once('dialog', (event: any) => event.dismiss());
          await dialog.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(dialog).toBeVisible();
          await expect(dialog.getByRole('combobox').nth(1)).toHaveValue(String(second));
          const checkedResponse = page.waitForResponse((response: any) => response.url().endsWith(`/document-inbox/${id}/delivery-note-review`) && response.request().method() === 'POST');
          await check.click();
          const checked = await checkedResponse; assert.equal(checked.status(), 200);
          const result = (await checked.json()).data;
          assert.equal(result.multiOrderBookingEnabled, true);
          assert.equal(result.multiOrderProposal.decision, 'READY_FOR_CONFIRMATION');
          assert.deepEqual(result.multiOrderProposal.lines.map((line: any) => line.remainingQuantity), [0, 2]);
          await expect(dialog.getByText('Mehrbestellungs-Zuordnung plausibel – nicht gebucht.', { exact: true })).toBeVisible();
          await expect(dialog.getByRole('button', { name: 'Wareneingang verbindlich buchen', exact: true })).toHaveCount(0);
          stage = 'multi-delivery-invalid-selection';
          await dialog.getByRole('combobox').nth(1).selectOption(String(first));
          await expect(dialog.getByText('Mehrbestellungs-Zuordnung plausibel – nicht gebucht.', { exact: true })).toHaveCount(0);
          await check.click();
          await expect(dialog.getByText('Mehrbestellungs-Zuordnung muss geklärt werden.', { exact: true })).toBeVisible({ timeout: 60000 });
          const stale = await context.request.post(`${base}/api/procurement/document-inbox/${id}/delivery-note-review`, { headers: { Authorization: `Bearer ${token}` },
            data: { expectedSha256: '0'.repeat(64), expectedExtractionHash: review.extractionHash, assignments: [] }, timeout: 60000 });
          assert.equal(stale.status(), 409);
          assert.equal(await db.goodsReceipt.count(), 0);
          assert.equal(await db.supplierInvoice.count(), 0);
          assert.deepEqual(await db.documentInboxItem.findUniqueOrThrow({ where: { id } }), before);
          const lines = await db.purchaseOrderLine.findMany({ where: { id: { in: ['invoice-order-line', 'multi-line'] } } });
          assert(lines.every(line => Number(line.receivedQuantity) === 0));
          console.log('PASS: real multi-order scan, explicit browser allocation, remainder 0/2, invalid selection clears success, stale hash rejected; no booking or data mutation.');
          stage = 'multi-delivery-batch-confirmation';
          const batchUrl = `${base}/api/procurement/document-inbox/${id}/convert-to-goods-receipt-batch`;
          const batchInput = { confirmation: 'CONFIRM_MULTI_ORDER_GOODS_RECEIPT', expectedSha256: review.sha256,
            expectedExtractionHash: review.extractionHash, expectedOrderVersions: result.multiOrderProposal.expectedOrderVersions,
            assignments: [{ deliveryLineNumber: 1, orderId: 'order-company-a', orderLineId: 'invoice-order-line' },
              { deliveryLineNumber: 2, orderId: 'multi-order', orderLineId: 'multi-line' }] };
          const bookBatch = (data: any) => context.request.post(batchUrl, { headers: { Authorization: `Bearer ${token}` }, data, timeout: 60000 });
          assert.equal((await bookBatch({ ...batchInput, confirmation: '' })).status(), 400);
          assert.equal((await bookBatch({ ...batchInput, expectedOrderVersions: batchInput.expectedOrderVersions.map((entry: any, index: number) => ({ ...entry, version: index === 1 ? entry.version - 1 : entry.version })) })).status(), 409);
          assert.equal(await db.goodsReceiptBatch.count(), 0);
          stage = 'multi-delivery-second-child-rollback';
          // This trigger exists ONLY in the fresh auth_gateway_test_* database.
          // Sorted creation inserts multi-order first, then fails the second receipt.
          await db.$executeRawUnsafe(`CREATE FUNCTION test_fail_second_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."purchaseOrderId" = 'order-company-a' THEN RAISE EXCEPTION 'synthetic_second_receipt_failure'; END IF; RETURN NEW; END $$`);
          await db.$executeRawUnsafe(`CREATE TRIGGER test_fail_second_receipt BEFORE INSERT ON "GoodsReceipt" FOR EACH ROW EXECUTE FUNCTION test_fail_second_receipt()`);
          try { assert.equal((await bookBatch(batchInput)).status(), 400); }
          finally {
            await db.$executeRawUnsafe(`DROP TRIGGER test_fail_second_receipt ON "GoodsReceipt"`);
            await db.$executeRawUnsafe(`DROP FUNCTION test_fail_second_receipt()`);
          }
          assert.equal(await db.goodsReceiptBatch.count(), 0);
          assert.equal(await db.goodsReceipt.count(), 0);
          assert.deepEqual(await db.documentInboxItem.findUniqueOrThrow({ where: { id } }), before);
          assert((await db.purchaseOrderLine.findMany({ where: { id: { in: ['invoice-order-line', 'multi-line'] } } })).every(line => Number(line.receivedQuantity) === 0));
          assert((await db.purchaseOrder.findMany({ where: { id: { in: ['order-company-a', 'multi-order'] } } })).every(order => order.version === 1));
          assert.equal(await db.procurementAuditEvent.count({ where: { action: { in: ['GOODS_RECEIPT_COMPLETED', 'GOODS_RECEIPT_BATCH_COMPLETED'] } } }), 0);
          stage = 'multi-delivery-concurrent-batch';
          if (process.argv.includes('--batch-race')) {
            const attempts = await Promise.all([bookBatch(batchInput), bookBatch(batchInput)]);
            assert.deepEqual(attempts.map(response => response.status()).sort(), [201, 409]);
          } else {
            stage = 'multi-delivery-browser-booking';
            await dialog.getByRole('combobox').nth(1).selectOption(String(second));
            await check.click();
            const batchButton = dialog.getByRole('button', { name: 'Alle Wareneingänge gemeinsam buchen', exact: true });
            await expect(batchButton).toBeDisabled({ timeout: 60000 });
            await dialog.getByRole('checkbox').check();
            await expect(batchButton).toBeEnabled();
            await submitWithBusyGuard({ page, expect, dialog, button: batchButton, path: `/api/procurement/document-inbox/${id}/convert-to-goods-receipt-batch` });
            await expect(dialog.getByText(/Sammel-Wareneingang erfolgreich gebucht/)).toBeVisible();
            await expect(batchButton).toHaveCount(0);
            await expect(dialog.getByRole('combobox')).toHaveCount(0);
          }
          assert.equal((await bookBatch(batchInput)).status(), 409);
          const batch = await db.goodsReceiptBatch.findFirstOrThrow({ include: { receipts: { include: { lines: true } } } });
          assert.equal(await db.goodsReceiptBatch.count(), 1); assert.equal(batch.receipts.length, 2);
          assert.equal(await db.goodsReceipt.count(), 2);
          assert.equal(batch.documentInboxItemId, id); assert.equal(batch.extractionHash, review.extractionHash);
          assert.deepEqual(batch.receipts.map(receipt => Number(receipt.lines[0].receivedQuantity)).sort(), [2, 3]);
          assert(batch.receipts.every(receipt => receipt.supplierDeliveryNoteNumber === 'LS-MULTI' && receipt.receivedBy === authId));
          const linked = await db.documentInboxItem.findUniqueOrThrow({ where: { id } });
          assert.equal(linked.linkedEntityType, 'GoodsReceiptBatch'); assert.equal(linked.linkedEntityId, batch.id);
          assert.deepEqual(Buffer.from(linked.content), bytes);
          assert((await db.purchaseOrder.findMany({ where: { id: { in: ['order-company-a', 'multi-order'] } } })).every(order => order.version === 2));
          console.log(`PASS: batch confirmation/current versions; forced second-child rollback; ${process.argv.includes('--batch-race') ? 'concurrent API' : 'checkbox-confirmed browser'} booking creates one batch with two children.`);
        } else for (const quantity of [3, 2]) {
          stage = `delivery-${quantity}-browser-upload`;
          const canvas = createCanvas(1700, 1000); const drawing = canvas.getContext('2d');
          drawing.fillStyle = '#ffffff'; drawing.fillRect(0, 0, canvas.width, canvas.height);
          drawing.fillStyle = '#000000'; drawing.font = '36px Arial';
          ['Lieferschein', `Lieferschein-Nr.: LS-${quantity}`, 'Lieferdatum: 27.09.2026',
            'Lieferant: Synthetic Supplier', 'Bestellnummer: BE-company-a',
            'Pos. Bezeichnung Geliefert Einheit', `1 Profil ${quantity},00 Stk.`]
            .forEach((line, index) => drawing.fillText(line, 90, 100 + index * 100));
          const bytes = canvas.toBuffer('image/png');
          const uploadedResponse = page.waitForResponse((response: any) => response.url().endsWith('/api/procurement/document-inbox') && response.request().method() === 'POST');
          await page.getByLabel('Datei in den zentralen Dokumenteneingang hochladen').setInputFiles({
            name: `synthetic-delivery-${quantity}.png`, mimeType: 'image/png', buffer: bytes,
          });
          const uploaded = await uploadedResponse; assert.equal(uploaded.status(), 201);
          const id = (await uploaded.json()).data.id;
          const before = await db.documentInboxItem.findUniqueOrThrow({ where: { id } });
          const url = `${base}/api/procurement/document-inbox/${id}/delivery-note-review`;
          stage = `delivery-${quantity}-review-api`;
          const reviewResponse = page.waitForResponse((response: any) => response.url().endsWith(`/document-inbox/${id}/delivery-note-review`), { timeout: 60000 });
          const card = page.getByRole('article', { name: `Dokument synthetic-delivery-${quantity}.png`, exact: true });
          if (!await card.getByRole('button', { name: 'Als Lieferschein prüfen', exact: true }).isVisible()) await card.locator('summary').click();
          await card.getByRole('button', { name: 'Als Lieferschein prüfen', exact: true }).click();
          const response = await reviewResponse;
          assert.equal(response.status(), 200);
          const review = (await response.json()).data;
          assert.equal(review.bookingEnabled, true);
          assert.equal(review.sha256, createHash('sha256').update(bytes).digest('hex'));
          assert.equal(review.extraction.deliveryNoteNumber, `LS-${quantity}`);
          assert.equal(review.extraction.format, 'OCR');
          assert.equal(review.proposal.decision, quantity === 3 ? 'REVIEW_REQUIRED' : 'READY_FOR_CONFIRMATION');
          if (quantity === 3) assert(review.proposal.reasons.includes('QUANTITY_EXCEEDS_OPEN'));
          else assert.equal(review.proposal.lines[0].remainingQuantity, 0);
          const dialog = page.getByRole('dialog', { name: `Lieferschein prüfen · synthetic-delivery-${quantity}.png` });
          await inspectReceiptWindow({ page, expect, dialog, root, desktop, name: `single-${quantity}` });
          stage = `delivery-${quantity}-dialog-number`;
          await expect(dialog.getByText(`LS-${quantity}`, { exact: true })).toBeVisible();
          await expect(dialog.getByText(quantity === 3 ? 'Klärung erforderlich – keine Buchung.' : 'Zuordnung plausibel – noch nicht gebucht.', { exact: true })).toBeVisible();
          if (quantity === 3) await expect(dialog.getByText('Die Liefermenge überschreitet die noch offene Bestellmenge.', { exact: true })).toBeVisible();
          stage = `delivery-${quantity}-dialog-buttons`;
          const receiptButton = dialog.getByRole('button', { name: 'Wareneingang verbindlich buchen', exact: true });
          if (quantity === 3) await expect(receiptButton).toHaveCount(0);
          else {
            await expect(receiptButton).toBeDisabled(); await dialog.getByRole('checkbox').check();
            page.once('dialog', (event: any) => event.dismiss()); await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
            await expect(dialog).toBeVisible(); await expect(dialog.getByRole('checkbox')).toBeChecked(); await dialog.getByRole('checkbox').uncheck();
          }
          stage = `delivery-${quantity}-dialog-close`;
          await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
          await expect(dialog).not.toBeVisible();
          assert.equal(await db.goodsReceipt.count(), 0);
          assert.equal(await db.supplierInvoice.count(), 0);
          const after = await db.documentInboxItem.findUniqueOrThrow({ where: { id } });
          assert.deepEqual(after, before);
          assert.equal(Number((await db.purchaseOrderLine.findUniqueOrThrow({ where: { id: 'invoice-order-line' } })).receivedQuantity), 0);
          stage = 'delivery-tenant-and-integrity-checks';
          // Originals are immutable: create separate synthetic evidence instead of
          // bypassing database protection to modify an uploaded original.
          const fixture = { fileName: before.fileName, mimeType: before.mimeType, byteSize: before.byteSize,
            content: before.content, createdBy: authId };
          const foreignItem = await db.documentInboxItem.create({ data: { ...fixture, organizationId: 'company-b', sha256: before.sha256 } });
          const foreign = await context.request.get(`${base}/api/procurement/document-inbox/${foreignItem.id}/delivery-note-review`, { headers: { Authorization: `Bearer ${token}`, 'x-tenant-id': 'company-b' } });
          assert.equal(foreign.status(), 404);
          const corruptItem = await db.documentInboxItem.create({ data: { ...fixture, organizationId: 'company-a', sha256: String(quantity).repeat(64) } });
          const corrupt = await context.request.get(`${base}/api/procurement/document-inbox/${corruptItem.id}/delivery-note-review`, { headers: { Authorization: `Bearer ${token}` } });
          assert.equal(corrupt.status(), 409);
          stage = `delivery-${quantity}-confirmed-booking`;
          const bookingUrl = `${base}/api/procurement/document-inbox/${id}/convert-to-goods-receipt`;
          const bookingInput = { confirmation: 'CONFIRM_DELIVERY_NOTE_GOODS_RECEIPT', orderId: review.proposal.orderId,
            expectedOrderVersion: review.proposal.expectedOrderVersion, expectedSha256: review.sha256,
            expectedExtractionHash: review.extractionHash };
          const book = (data: any) => context.request.post(bookingUrl, { headers: { Authorization: `Bearer ${token}` }, data, timeout: 60000 });
          if (quantity === 3) {
            assert.equal((await book(bookingInput)).status(), 409);
            assert.equal(await db.goodsReceipt.count(), 0);
          } else {
            assert.equal((await book({ ...bookingInput, confirmation: '' })).status(), 400);
            assert.equal((await book({ ...bookingInput, expectedExtractionHash: '0'.repeat(64) })).status(), 409);
            assert.equal((await book({ ...bookingInput, expectedOrderVersion: bookingInput.expectedOrderVersion - 1 })).status(), 409);
            assert.equal(await db.goodsReceipt.count(), 0);
            if (process.argv.includes('--delivery-race')) {
              const concurrent = await Promise.all([book(bookingInput), book(bookingInput)]);
              assert.deepEqual(concurrent.map(response => response.status()).sort(), [201, 409]);
            } else {
              stage = 'delivery-browser-confirm-and-book';
              await card.getByRole('button', { name: 'Als Lieferschein prüfen', exact: true }).click();
              await expect(receiptButton).toBeDisabled({ timeout: 60000 });
              await dialog.getByRole('checkbox').check();
              await expect(receiptButton).toBeEnabled();
              await submitWithBusyGuard({ page, expect, dialog, button: receiptButton, path: `/api/procurement/document-inbox/${id}/convert-to-goods-receipt` });
              await expect(dialog.getByText(/Wareneingang erfolgreich gebucht/)).toBeVisible();
              await expect(receiptButton).toHaveCount(0);
              await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
            }
            assert.equal((await book(bookingInput)).status(), 409);
            const receipt = await db.goodsReceipt.findFirstOrThrow({ include: { lines: true } });
            assert.equal(await db.goodsReceipt.count(), 1);
            assert.equal(Number(receipt.lines[0].receivedQuantity), 2);
            assert.equal(receipt.supplierDeliveryNoteNumber, 'LS-2');
            assert.equal(receipt.receivedBy, authId);
            const bookedOrder = await db.purchaseOrder.findUniqueOrThrow({ where: { id: 'order-company-a' } });
            assert.equal(bookedOrder.status, 'RECEIVED');
            assert.equal(bookedOrder.version, bookingInput.expectedOrderVersion + 1);
            const linked = await db.documentInboxItem.findUniqueOrThrow({ where: { id } });
            assert.equal(linked.linkedEntityId, receipt.id); assert.equal(linked.status, 'LINKED');
            assert.deepEqual(Buffer.from(linked.content), bytes);
            assert.equal(await db.supplierInvoice.count(), 0);
            stage = 'delivery-cross-route-duplicate';
            for (const suffix of ['manual-a', 'manual-b']) {
              await db.purchaseOrder.create({ data: { id: suffix, number: `BE-${suffix}`, organizationId: 'company-a',
                supplierId: 'supplier-company-a', status: 'ORDERED', totalAmount: 250,
                lines: { create: { id: `line-${suffix}`, inventoryItemId: 'invoice-material', quantity: 5, receivedQuantity: 0, unitPrice: 50, totalPrice: 250 } } } });
            }
            const manual = (suffix: string, number: string) => context.request.post(`${base}/api/procurement/orders/${suffix}/goods-receipts`, {
              headers: { Authorization: `Bearer ${token}` }, data: { expectedVersion: 1, supplierDeliveryNoteNumber: number,
                lines: [{ purchaseOrderLineId: `line-${suffix}`, quantity: 1 }] },
            });
            const duplicateManual = await manual('manual-a', '  ls-2  ');
            assert.equal(duplicateManual.status(), 409);
            assert.equal((await duplicateManual.json()).error, 'supplier_delivery_note_already_received');
            assert.equal(await db.goodsReceipt.count(), 1);
            assert.equal(Number((await db.purchaseOrderLine.findUniqueOrThrow({ where: { id: 'line-manual-a' } })).receivedQuantity), 0);
            stage = 'delivery-manual-cross-order-race';
            const manualRace = await Promise.all([manual('manual-a', 'LS-RACE'), manual('manual-b', ' ls-race ')]);
            assert.deepEqual(manualRace.map(response => response.status()).sort(), [201, 409]);
            assert.equal(await db.goodsReceipt.count(), 2);
            const manualOrders = await db.purchaseOrder.findMany({ where: { id: { in: ['manual-a', 'manual-b'] } }, include: { lines: true } });
            assert.equal(manualOrders.reduce((sum, entry) => sum + Number(entry.lines[0].receivedQuantity), 0), 1);
            console.log('PASS: inbox receipt blocks normalized manual duplicate on another order; concurrent manual receipts on distinct orders create only one additional receipt.');
            console.log('PASS: explicit receipt confirmation, stale review/version and overdelivery blocked; exactly one receipt and original link.');
          }
        }
        if (!multiDeliveryMode) console.log(`PASS: browser delivery-note upload and review; ${process.argv.includes('--delivery-race') ? 'concurrent API booking' : 'checkbox-confirmed browser booking'}; real OCR, tenant isolation and original integrity.`);
      }
      if (pdfMode) {
        const procurementRequire = createRequire(resolve(originalCwd, 'services/procurement-service/package.json'));
        const PDFDocument = procurementRequire('pdfkit');
        const { createDocumentExtractionWorker } = await import('../services/procurement-service/src/messaging/documentExtractionWorker');
        const worker = createDocumentExtractionWorker({ info() {}, warn() {}, error() {} });
        assert(worker.enabled);
        // First reject three invoiced pieces against two received; then accept two.
        for (const quantity of [3, 2]) {
          stage = `browser-pdf-${quantity}-upload`;
          const amount = quantity * 50;
          const money = (value: number) => value.toFixed(2).replace('.', ',');
          const fileName = `synthetic-browser-${scanMode ? 'scan-' : ''}${quantity}.pdf`;
          const pdf = await new Promise<Buffer>((done, reject) => {
            const document = new PDFDocument({ size: 'A4', margin: 40 });
            const chunks: Buffer[] = [];
            document.on('data', (chunk: Buffer) => chunks.push(chunk));
            document.on('error', reject);
            document.on('end', () => done(Buffer.concat(chunks)));
            const lines = [
              'Lieferant: Synthetic Supplier', 'Rechnung', `Rechnungsnummer: RE-PDF-${quantity}`,
              'Rechnungsdatum: 27.09.2026', 'Fällig: 27.10.2026', 'Bestellnummer: BE-company-a',
              `1 Profil ${quantity},00 Stk. 50,00 ${money(amount)} EUR`,
              `Nettobetrag: ${money(amount)} EUR`, `MwSt. 19 % ${money(amount * 0.19)} EUR`,
              `Gesamtbetrag: ${money(amount * 1.19)} EUR`,
            ];
            if (scanMode) {
              // Image-only PDF: there is no hidden text layer to bypass real OCR.
              const { createCanvas } = procurementRequire('@napi-rs/canvas');
              const canvas = createCanvas(1654, 2339);
              const drawing = canvas.getContext('2d');
              drawing.fillStyle = '#ffffff'; drawing.fillRect(0, 0, canvas.width, canvas.height);
              drawing.fillStyle = '#000000'; drawing.font = '36px Arial';
              lines.forEach((line, index) => drawing.fillText(line, 100, 150 + index * 75));
              document.image(canvas.toBuffer('image/png'), 0, 0, { width: 595.28, height: 841.89 });
            } else document.fontSize(11).text(lines.join('\n'));
            document.end();
          });
          const uploadedResponse = page.waitForResponse((response: any) => response.url().endsWith('/api/procurement/document-inbox')
            && response.request().method() === 'POST', { timeout: 30000 });
          await page.getByLabel('Datei in den zentralen Dokumenteneingang hochladen')
            .setInputFiles({ name: fileName, mimeType: 'application/pdf', buffer: pdf });
          const uploaded = await uploadedResponse;
          assert.equal(uploaded.status(), 201);
          const inboxId = (await uploaded.json()).data.id;
          stage = `browser-pdf-${quantity}-worker`;
          assert.equal(await worker.runOnce(), 1);
          assert.equal(await worker.runOnce(), 0);
          const original = await db.documentInboxItem.findUniqueOrThrow({ where: { id: inboxId } });
          assert.deepEqual(Buffer.from(original.content), pdf);
          assert.equal(original.sha256, createHash('sha256').update(pdf).digest('hex'));
          assert.equal(original.status, 'REVIEW_REQUIRED');
          const extracted = original.extraction as any;
          assert.equal(extracted.format, scanMode ? 'OCR' : 'PDF_TEXT');
          assert.equal(extracted.invoiceNumber, `RE-PDF-${quantity}`);
          assert.equal(extracted.invoiceDate, '2026-09-27');
          assert.equal(extracted.dueDate, '2026-10-27');
          assert.equal(extracted.supplierName, 'Synthetic Supplier');
          assert.deepEqual(extracted.orderReferences, ['BE-company-a']);
          assert.equal(extracted.taxAmount, Number((amount * 0.19).toFixed(2)));
          assert.equal(extracted.grossAmount, Number((amount * 1.19).toFixed(2)));
          assert.equal(extracted.netAmount, amount);
          assert.equal(extracted.positions[0].quantity, quantity);
          if (scanMode && quantity === 2) {
            stage = 'browser-scan-low-confidence-block';
            // Controlled safety test in the disposable DB, independent of model/font variation.
            await db.documentInboxItem.update({ where: { id: inboxId }, data: { extraction: { ...extracted, confidence: 0.4 } } });
            await page.reload();
            const lowCard = page.getByRole('article', { name: `Dokument ${fileName}`, exact: true });
            await lowCard.getByRole('button', { name: 'Erkannte Daten prüfen', exact: true }).click();
            const lowDialog = page.getByRole('dialog', { name: `Erkannte Rechnungsdaten · ${fileName}` });
            await expect(lowDialog.getByText(/Die OCR-Erkennung ist zu unsicher/)).toBeVisible();
            await expect(lowDialog.getByRole('button', { name: 'Als Eingangsrechnung übernehmen', exact: true })).toHaveCount(0);
            const order = await db.purchaseOrder.findUniqueOrThrow({ where: { id: 'order-company-a' } });
            const blocked = await context.request.post(`${base}/api/procurement/document-inbox/${inboxId}/convert-to-supplier-invoice`, {
              headers: { Authorization: `Bearer ${token}` }, data: {
                expectedOrderVersions: [{ orderId: order.id, version: order.version }],
                confirmation: 'CREATE_SUPPLIER_INVOICE_FROM_INBOX', taxTreatment: 'STANDARD',
              },
            });
            assert.equal(blocked.status(), 409);
            assert.equal((await blocked.json()).error, 'document_inbox_match_not_safe');
            assert.equal(await db.supplierInvoice.count(), 0);
            await lowDialog.getByRole('button', { name: 'Schließen', exact: true }).click();
            await db.documentInboxItem.update({ where: { id: inboxId }, data: { extraction: extracted } });
            console.log('PASS: low OCR confidence blocks browser and direct API conversion despite matching amounts; only synthetic extraction changed and restored.');
          }
          stage = `browser-pdf-${quantity}-review`;
          await page.reload();
          const card = page.getByRole('article', { name: `Dokument ${fileName}`, exact: true });
          const matchResponse = page.waitForResponse((response: any) => response.url().endsWith(`/document-inbox/${inboxId}/match-proposal`));
          await card.getByRole('button', { name: 'Erkannte Daten prüfen', exact: true }).click();
          const matched = await matchResponse;
          assert.equal(matched.status(), 200);
          const proposal = (await matched.json()).data;
          stage = `browser-pdf-${quantity}-matched-quantities`;
          assert.equal(proposal.lineComparisons[0].availableQuantity, 2);
          assert.equal(proposal.lineComparisons[0].invoiceQuantity, quantity);
          assert.equal(proposal.lineComparisons[0].status, quantity === 3 ? 'BLOCKED' : 'MATCHED');
          const dialog = page.getByRole('dialog', { name: `Erkannte Rechnungsdaten · ${fileName}` });
          await expect(dialog.getByText(scanMode ? 'Scan / Bild-OCR' : 'Digitales PDF', { exact: true })).toBeVisible();
          await inspectInvoiceWindow({ page, expect, dialog, root, desktop: desktopMode, name: `${scanMode ? 'scan' : 'pdf'}-${quantity}` });
          await expect(dialog.getByText(`Frei geliefert: 2 · Rechnungsmenge: ${quantity} · bereits berechnet: 0`)).toBeVisible();
          const convert = dialog.getByRole('button', { name: 'Als Eingangsrechnung übernehmen', exact: true });
          if (quantity === 3) {
            stage = 'browser-pdf-overquantity-server-block';
            await expect(convert).toHaveCount(0);
            const blocked = await context.request.post(`${base}/api/procurement/document-inbox/${inboxId}/convert-to-supplier-invoice`, {
              headers: { Authorization: `Bearer ${token}` }, data: {
                expectedOrderVersions: [{ orderId: 'order-company-a', version: proposal.candidates[0].orderVersion }],
                confirmation: 'CREATE_SUPPLIER_INVOICE_FROM_INBOX', taxTreatment: 'STANDARD',
              },
            });
            assert.equal(blocked.status(), 409);
            assert.equal((await blocked.json()).error, 'document_inbox_line_match_not_safe');
            assert.equal(await db.supplierInvoice.count(), 0);
            await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
          } else {
            stage = 'browser-pdf-conversion';
            const converted = await submitWithBusyGuard({ page, expect, dialog, button: convert, path: `/api/procurement/document-inbox/${inboxId}/convert-to-supplier-invoice` });
            assert.equal(converted.status(), 201);
            const invoiceId = (await converted.json()).data.id;
            const invoice = await db.supplierInvoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { lines: true } });
            assert.equal(Number(invoice.netAmount), 100);
            assert.equal(Number(invoice.lines[0].quantity), 2);
            assert.equal(invoice.organizationId, 'company-a');
            assert.equal(invoice.status, 'PENDING_REVIEW', 'Import must not approve or pay the invoice');
            assert.equal(await db.supplierInvoice.count(), 1);
            assert.equal((await db.documentInboxItem.findUniqueOrThrow({ where: { id: inboxId } })).linkedEntityId, invoiceId);
            await expect(dialog).not.toBeVisible();
            stage = 'browser-stored-scan-invoice-review';
            await inspectStoredInvoiceReview({ page, expect, db, invoiceId, root, desktop: desktopMode });
          }
        }
        console.log(`PASS: browser PDF upload, real extraction worker, original bytes/hash, received quantity block in UI and API, and valid PDF conversion. ${scanMode ? 'Synthetic image-only PDF with real local German OCR.' : 'Synthetic text PDF; not a scanned-image browser test.'}`);
      }
      if (invoiceMode) {
        stage = 'browser-xml-upload';
        const xml = Buffer.from((await readFile(resolve(originalCwd, 'quality/einvoice-corpus/adjusted-api-fixture.xml'), 'utf8'))
          .replace('<cbc:ID>BE-TEST</cbc:ID>', '<cbc:ID>BE-company-a</cbc:ID>'));
        const upload = page.getByLabel('Datei in den zentralen Dokumenteneingang hochladen');
        const uploadResponse = page.waitForResponse((response: any) => response.url().endsWith('/api/procurement/document-inbox')
          && response.request().method() === 'POST', { timeout: 90000 });
        await upload.setInputFiles({ name: 'synthetic-browser-invoice.xml', mimeType: 'application/xml', buffer: xml });
        const uploaded = await uploadResponse;
        assert.equal(uploaded.status(), 201, 'Browser upload must succeed');
        const inboxId = (await uploaded.json()).data.id;
        const original = await db.documentInboxItem.findUniqueOrThrow({ where: { id: inboxId },
          include: { eInvoiceValidations: true } });
        assert.equal(original.organizationId, 'company-a');
        assert.equal(original.sha256, createHash('sha256').update(xml).digest('hex'));
        assert.deepEqual(Buffer.from(original.content), xml);
        assert.equal(original.eInvoiceValidations.length, 1);
        assert.equal(original.eInvoiceValidations[0].accepted, true);
        assert.equal(original.eInvoiceValidations[0].documentSha256, original.sha256);
        stage = 'browser-invoice-review';
        await page.getByRole('button', { name: 'Erkannte Daten prüfen', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Erkannte Rechnungsdaten · synthetic-browser-invoice.xml' });
        await expect(dialog.getByText(/Normprüfung .*: bestanden/)).toBeVisible({ timeout: 20000 });
        await inspectInvoiceWindow({ page, expect, dialog, root, desktop: desktopMode, name: 'xml' });
        await expect(dialog.getByText(/Originalpreis:.*5.000,00.*je 100/)).toBeVisible();
        stage = 'browser-invoice-conversion';
        const converted = await submitWithBusyGuard({ page, expect, dialog, button: dialog.getByRole('button', { name: 'Als Eingangsrechnung übernehmen', exact: true }), path: `/api/procurement/document-inbox/${inboxId}/convert-to-supplier-invoice` });
        assert.equal(converted.status(), 201);
        const conversionInput = converted.request().postDataJSON();
        const invoiceId = (await converted.json()).data.id;
        await expect(dialog).not.toBeVisible();
        const invoice = await db.supplierInvoice.findUniqueOrThrow({ where: { id: invoiceId },
          include: { lines: { include: { adjustments: true } }, orderAllocations: true } });
        assert.equal(invoice.organizationId, 'company-a');
        assert.equal(invoice.status, 'PENDING_REVIEW');
        assert.equal(Number(invoice.netAmount), 99);
        assert.equal(Number(invoice.lines[0].netAmount), 99);
        assert.equal(invoice.lines[0].adjustments.length, 2);
        assert.deepEqual(invoice.lines[0].adjustments.map(adjustment => [adjustment.kind, Number(adjustment.netAmount)]).sort(),
          [['ALLOWANCE', 2], ['CHARGE', 1]]);
        assert.equal(Number(invoice.orderAllocations[0].allocatedNetAmount), 99);
        const linked = await db.documentInboxItem.findUniqueOrThrow({ where: { id: inboxId } });
        assert.equal(linked.status, 'LINKED'); assert.equal(linked.linkedEntityId, invoiceId);
        stage = 'reject-duplicate-browser-invoice';
        const duplicate = await context.request.post(`${base}/api/procurement/document-inbox/${inboxId}/convert-to-supplier-invoice`, {
          headers: { Authorization: `Bearer ${token}` }, data: conversionInput,
        });
        assert.equal(duplicate.status(), 409);
        assert.equal(await db.supplierInvoice.count(), 1);
        assert.equal(await db.supplierInvoice.count({ where: { organizationId: 'company-b' } }), 0);
        console.log('PASS: real browser XML upload → KoSIT evidence → review → conversion; original bytes, 99 EUR net, separate adjustments and duplicate protection verified in database.');
        stage = 'browser-stored-xml-invoice-review';
        await inspectStoredInvoiceReview({ page, expect, db, invoiceId, root, desktop: desktopMode });
        stage = 'browser-manager-approval';
        const approvalResponse = page.waitForResponse((response: any) => response.url().endsWith(`/supplier-invoices/${invoiceId}/approve`), { timeout: 20000 });
        await page.getByRole('button', { name: 'Rechnung freigeben', exact: true }).click();
        assert.equal((await approvalResponse).status(), 200);
        const approved = await db.supplierInvoice.findUniqueOrThrow({ where: { id: invoiceId } });
        assert.equal(approved.status, 'APPROVED');
        assert.equal(approved.approvedBy, authId);
        assert(approved.approvedAt);
        stage = 'manager-cannot-mark-paid';
        await expect(page.getByRole('button', { name: 'Als bezahlt markieren', exact: true })).toHaveCount(0);
        const forbiddenPay = await context.request.post(`${base}/api/procurement/supplier-invoices/${invoiceId}/pay`, {
          headers: { Authorization: `Bearer ${token}` }, data: { expectedVersion: approved.version },
        });
        assert.equal(forbiddenPay.status(), 403);
        assert.equal((await db.supplierInvoice.findUniqueOrThrow({ where: { id: invoiceId } })).status, 'APPROVED');
        stage = 'synthetic-admin-session';
        // Only this test-created identity is promoted, in both trusted provider claims and the test DB.
        const promoted = await provider.auth.admin.updateUserById(authId, { app_metadata: { organization_id: 'company-a', role: 'ADMIN' } });
        assert(!promoted.error);
        await db.user.update({ where: { id: mirror.id }, data: { role: 'ADMIN' } });
        // Company onboarding is outside this test and its service is not mounted here.
        await page.evaluate(() => localStorage.setItem('bauplan_first_setup:company-a', 'complete'));
        await page.reload();
        const paidButton = page.getByRole('button', { name: 'Als bezahlt markieren', exact: true });
        await expect(paidButton).toBeVisible({ timeout: 20000 });
        stage = 'browser-payment-consistency-block';
        // Controlled corruption in the disposable database must block the browser action.
        await db.supplierInvoiceLine.update({ where: { id: invoice.lines[0].id }, data: { netAmount: 100 } });
        await inspectStoredInvoiceReview({ page, expect, db, invoiceId, root, desktop: desktopMode, inconsistent: true });
        const blockedResponse = page.waitForResponse((response: any) => response.url().endsWith(`/supplier-invoices/${invoiceId}/pay`), { timeout: 20000 });
        await paidButton.click();
        const blocked = await blockedResponse;
        assert.equal(blocked.status(), 409);
        assert.equal((await blocked.json()).error, 'invoice_match_unreliable');
        const stillApproved = await db.supplierInvoice.findUniqueOrThrow({ where: { id: invoiceId } });
        assert.equal(stillApproved.status, 'APPROVED'); assert.equal(stillApproved.paidAt, null);
        assert.equal(stillApproved.version, approved.version);
        await expect(paidButton).toBeDisabled();
        stage = 'browser-payment-after-correction';
        await db.supplierInvoiceLine.update({ where: { id: invoice.lines[0].id }, data: { netAmount: 99 } });
        await page.reload();
        await expect(paidButton).toBeEnabled({ timeout: 20000 });
        const paidResponse = page.waitForResponse((response: any) => response.url().endsWith(`/supplier-invoices/${invoiceId}/pay`), { timeout: 20000 });
        await paidButton.click();
        assert.equal((await paidResponse).status(), 200);
        const paid = await db.supplierInvoice.findUniqueOrThrow({ where: { id: invoiceId } });
        assert.equal(paid.status, 'PAID'); assert.equal(paid.paidBy, authId); assert(paid.paidAt);
        assert.equal(paid.version, approved.version + 1);
        await expect(paidButton).toHaveCount(0);
        assert.equal(await db.supplierInvoice.count(), 1);
        console.log('PASS: browser approval; manager payment denied; admin payment blocked on inconsistent amount and succeeds only after correction; internal status only, no bank payment.');
      }
      if (maintenanceMode) {
        stage = 'installed-local-backup-and-print';
        const centralBefore = await db.purchaseOrder.findMany({ orderBy: { id: 'asc' }, include: { lines: true } });
        try { await testInstalledMaintenance(page, desktop, rendererOrigin, root, desktopProfile!, expect); }
        catch (error: any) { console.error(`Synthetic maintenance check: ${String(error.message).split('\n')[0].slice(0, 250)}`); throw error; }
        assert.deepEqual(await db.purchaseOrder.findMany({ orderBy: { id: 'asc' }, include: { lines: true } }), centralBefore);
        console.log('PASS: local restore leaves central purchase orders and lines unchanged.');
      }
      if (desktopMode) {
        stage = 'packaged-desktop-persistent-restart';
        await desktop.close();
        desktop = await _electron.launch({ executablePath: desktopExecutable,
          args: [`--user-data-dir=${desktopProfile}`], env: { ...process.env, BAUPLAN_DESKTOP_API_URL: base, BAUPLAN_DESKTOP_AUTH_URL: rendererAuthOrigin } });
        await protectContext(desktop.context());
        const restartedPage = await desktop.firstWindow();
        watchRenderer(restartedPage);
        await restartedPage.waitForFunction(async () => {
          const result = await (window as any).desktop?.getDiagnostics();
          return result?.ok && result.startupLogTail.includes('app:startup-complete');
        }, undefined, { timeout: 20000 });
        await restartedPage.goto(`${rendererOrigin}/#/operations`);
        await expect(restartedPage.getByText('Zentraler, mandantengetrennter Einkaufsbestand.')).toBeVisible({ timeout: 20000 });
        await expect(restartedPage.getByText(/BE-company-a/).first()).toBeVisible();
        await expect(restartedPage.getByText(/BE-company-b/)).toHaveCount(0);
        stage = 'packaged-desktop-restarted-session-endpoint';
        const restartedSession = restartedPage.waitForResponse((response: any) => response.url().endsWith('/api/auth/session'), { timeout: 20000 });
        await restartedPage.reload();
        assert.equal((await restartedSession).status(), 200);
        await expect(restartedPage.getByText('Zentraler, mandantengetrennter Einkaufsbestand.')).toBeVisible({ timeout: 20000 });
        await expect(restartedPage.getByText(/BE-company-a/).first()).toBeVisible();
        await expect(restartedPage.getByText(/BE-company-b/)).toHaveCount(0);
        console.log('PASS: packaged Desktop closes and restarts with its persisted central session and correct company data.');
        page = restartedPage;
      }
      if (process.argv.includes('--workspace-ui')) {
        stage = 'workspace-ui-tour';
        const { rehearseWorkspaceUi } = await import('./rehearse-workspace-ui');
        // Earlier real sign-outs revoke the original laboratory session.
        // New read-only endpoint checks need a fresh owned manager session.
        const workspaceUserSession = await publicAuth.auth.signInWithPassword({ email: personalLaborFixture.actors[0].email, password: personalLaborFixture.actors[0].password });
        const workspaceForeignSession = await publicAuth.auth.signInWithPassword({ email: personalLaborFixture.actors[2].email, password: personalLaborFixture.actors[2].password });
        assert(!workspaceUserSession.error && workspaceUserSession.data.session && !workspaceForeignSession.error && workspaceForeignSession.data.session, 'workspace owned USER endpoint test logins');
        const workspaceSession = await publicAuth.auth.signInWithPassword({ email, password });
        assert(!workspaceSession.error && workspaceSession.data.session, 'workspace endpoint test login');
        try { await rehearseWorkspaceUi({ page, expect, db, root, rendererOrigin, desktop, base, token: workspaceSession.data.session.access_token,
          userToken: workspaceUserSession.data.session.access_token, foreignToken: workspaceForeignSession.data.session.access_token, actorId: mirror.id }); }
        catch (error) {
          const { mkdir } = await import('node:fs/promises');
          const failureDirectory = resolve(root, 'tmp/workspace-ui', desktop ? 'desktop' : 'browser');
          await mkdir(failureDirectory, { recursive: true });
          await page.screenshot({ path: resolve(failureDirectory, 'failure.png') });
          if (desktop) { await page.goto(`${rendererOrigin}/#/operations`); }
          throw error;
        }
      }
      assert.equal(external.length, 0, 'Browser attempted an external request');
      assert.equal(rendererFailures.length, 0, 'Uncaught renderer error or crash in tested browser/desktop flow');
      console.log(`PASS: ${desktopMode ? 'packaged Electron' : 'Chromium'} login, real auth/session endpoint, session restoration and tenant-isolated central procurement screen; no mocked responses.`);
    }
    console.log('PASS: real local Supabase login → production auth middleware → production procurement proxy/router → isolated migrated database.');
    console.log('PASS: missing/invalid token, missing membership, suspension, changed role, wrong tenant and spoofed headers.');
  } finally {
    const failures: string[] = [];
    await browser?.close();
    await desktop?.close();
    try { await installation?.cleanup(); }
    catch { failures.push('local-installer-cleanup'); console.error(`Local test installation cleanup failed; preserved for inspection: ${installation?.runRoot}`); }
    if (desktopProfile) {
      try {
        assert(desktopProfile.startsWith(resolve(tmpdir(), 'bauplan-central-test-')));
        await rm(desktopProfile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch { failures.push('local-desktop-profile-cleanup'); }
    }
    await vite?.close();
    if (entryScanFixture) {
      try {
        assert(entryScanFixture.startsWith(resolve(originalCwd, '../tmp/web-entry-isolation-2026-11-02')));
        await rename(entryScanFixture, entryScanFixture + '.fixture.txt');
      } catch { failures.push('local-entry-fixture-cleanup'); }
    }
    process.chdir(originalCwd);
    for (const server of servers.reverse()) {
      server.closeAllConnections();
      await new Promise<void>(done => server.close(() => done()));
    }
    await calculationCleanup?.();
    await db?.$disconnect();
    for (const id of users) {
      const removed = await provider.auth.admin.deleteUser(id);
      if (removed.error) failures.push('local-user-cleanup');
    }
    if (created && /^auth_gateway_test_[a-f0-9]{32}$/.test(databaseName)) {
      try { await admin.query(`DROP DATABASE "${databaseName}" WITH (FORCE)`); }
      catch { failures.push('isolated-database-cleanup'); }
    }
    await admin.end();
    assert.equal(failures.length, 0, failures.join(','));
    console.log('Removed only synthetic users and the newly created test database.');
  }
}
main().catch(error => {
  if (process.argv.some(argument => ['--auth-session', '--auth-network', '--auth-restore', '--auth-active-refresh', '--navigation-startup', '--commercial-chain'].includes(argument))) {
    const message = String(error.message).split('\n')[0].replace(/eyJ[\w.-]+/g, '[token]')
      .replace(/(?:Test-|auth-session-|gateway-)[a-f0-9-]+(?:!|@example\.test)?/g, '[synthetic credential]').slice(0, 260);
    console.error(`Authentication acceptance detail: ${message}`);
    if (process.argv.includes('--commercial-chain')) {
      const site = String(error.stack).split('\n').find(line => /rehearse-(?:commercial-(?:chain|tax-cases)|invoice-einvoice-details)\.ts:\d+/.test(line));
      if (site) console.error(site.trim());
      if (typeof error.actual === 'number' && typeof error.expected === 'number') console.error(`Commercial status/value: ${error.actual} != ${error.expected}`);
    }
  }
  if (process.argv.some(argument => ['--delivery', '--delivery-multi', '--scan', '--pdf', '--invoice'].includes(argument))) {
    const message = String(error.message).trim().split('\n')[0].replace(/eyJ[\w.-]+/g, '[token]').slice(0, 240);
    console.error(`Document laboratory stage ${stage}: ${message}`);
    const site = String(error.stack).split('\n').find(line => /test-local-auth-gateway\.ts:\d+/.test(line)); if (site) console.error(site.trim());
  }
  if (stage === 'workspace-ui-tour') {
    const site = String(error.stack).split('\n').find(line => /rehearse-workspace-ui\.ts:\d+/.test(line));
    if (site) console.error(site.trim());
    // Only schema field names; never dump Prisma queries, credentials or provider bodies.
    const schemaHint = String(error.message).match(/(?:Argument|Unknown argument) `[A-Za-z][A-Za-z0-9_]*`(?: is missing)?/);
    if (schemaHint) console.error(`Workspace fixture schema: ${schemaHint[0]}`);
    const validation = String(error.message).trim().split('\n').at(-1) ?? '';
    console.error(`Workspace check detail: ${validation.replace(/eyJ[\w.-]+/g, '[token]').replace(/(?:Test-|personal-labor-|gateway-)[a-f0-9-]+(?:!|@example\.test)?/g, '[synthetic credential]').slice(0, 280)}`);
  }
  if (process.argv.includes('--personal-project-labor')) {
    const message = String(error.message).split('\n')[0].replace(/eyJ[\w.-]+/g, '[token]').replace(/(?:Test-|personal-labor-|gateway-)[a-f0-9-]+(?:!|@example\.test)?/g, '[synthetic credential]').slice(0, 240);
    console.error(`Personal time lab stage ${stage}: ${message}`);
    if (typeof error.actual === 'number' && typeof error.expected === 'number') console.error(`Personal time status/value: ${error.actual} != ${error.expected}`);
  }
  if (process.argv.includes('--field-documents') || process.argv.includes('--supplier-orders')) {
    const site = String(error.stack).split('\n').find(line => /rehearse-(?:personal-agenda|project-labor|project-costs|supplier-order-documents|field-documents-gateway|bank-csv-profiles|bank-receipt-creation|bank-payment-matching|bank-statement-import)\.ts:\d+/.test(line));
    if (site) console.error(site.trim());
    if (typeof error.actual === 'number' && typeof error.expected === 'number') console.error(`Status/value mismatch: ${error.actual} != ${error.expected}`);
  }
  const code = typeof error.code === 'string' && /^[A-Z0-9_]{3,40}$/.test(error.code) ? ` (${error.code})` : '';
  console.error(`Local auth/gateway integration failed at ${stage}${code}; secrets and provider responses suppressed.`);
  process.exitCode = 1;
});

async function rehearseSidebarSearch({page,expect,root,rendererOrigin,desktopMode}:any){
  const directory=resolve(root,'tmp/sidebar-search-2026-11-08',desktopMode?'desktop':'browser');await mkdir(directory,{recursive:true});
  await page.setViewportSize({width:1440,height:960});
  const input=page.getByRole('combobox',{name:'Suchen',exact:true});await expect(input).toHaveCount(1);await expect(input).toHaveAttribute('placeholder','Suchen');
  const geometry=await input.evaluate((node:HTMLInputElement)=>{const icon=node.closest('[data-sidebar-search]')!.querySelector('[data-search-icon]')!.getBoundingClientRect(),field=node.getBoundingClientRect();return {iconRight:icon.right,inputLeft:field.left,textLeft:field.left+parseFloat(getComputedStyle(node).paddingLeft)};});
  assert(geometry.inputLeft>=geometry.iconRight-1&&geometry.textLeft>=geometry.iconRight+4);
  await expect(page.getByPlaceholder('Dateiname, Absender oder Betreff',{exact:true})).toBeVisible({timeout:15000});
  const inboxSpacing=await page.getByPlaceholder('Dateiname, Absender oder Betreff',{exact:true}).evaluate((node:HTMLInputElement)=>{const icon=node.parentElement!.querySelector('svg')!.getBoundingClientRect();return node.getBoundingClientRect().left+parseFloat(getComputedStyle(node).paddingLeft)>=icon.right+4;});assert(inboxSpacing);
  await input.fill('Rechnung');await expect(page.getByRole('option',{name:/^Rechnungen/})).toBeVisible();await expect(input).toBeFocused();
  assert(await input.evaluate((node:HTMLInputElement)=>getComputedStyle(node).outlineStyle==='none'&&getComputedStyle(node.closest('[data-sidebar-search]')!).outlineStyle!=='none'));
  const popup=page.locator('[data-search-suggestions]');assert(await popup.evaluate((node:HTMLElement)=>{const box=node.getBoundingClientRect();return box.left>=0&&box.right<=innerWidth&&box.bottom<=innerHeight;}));
  await page.screenshot({path:resolve(directory,'search-desktop.png')});
  await input.press('ArrowDown');await expect(input).toHaveAttribute('aria-activedescendant',/suggestions-/);await input.press('Enter');await expect(page).toHaveURL(/#\/invoices/);
  await page.getByRole('combobox',{name:'Suchen',exact:true}).fill('Wareneingang');await page.getByRole('option',{name:/^Einkauf & Lieferungen/}).click();await expect(page).toHaveURL(/#\/operations/);
  await input.fill('zzzx-nicht-vorhanden');await expect(page.getByText(/Keine passende Seite gefunden/)).toBeVisible();await input.press('Escape');await expect(input).toHaveAttribute('aria-expanded','false');await expect(input).toHaveValue('zzzx-nicht-vorhanden');await expect(input).toBeFocused();
  await page.getByRole('button',{name:'Suche leeren',exact:true}).click();await expect(input).toHaveValue('');await expect(page.getByRole('listbox',{name:'Suchvorschläge'})).toBeVisible();await page.mouse.click(900,130);await expect(page.getByRole('listbox',{name:'Suchvorschläge'})).toHaveCount(0);
  await page.setViewportSize({width:390,height:844});assert(await page.getByPlaceholder('Dateiname, Absender oder Betreff',{exact:true}).evaluate((node:HTMLInputElement)=>node.getBoundingClientRect().left+parseFloat(getComputedStyle(node).paddingLeft)>=node.parentElement!.querySelector('svg')!.getBoundingClientRect().right+4));await page.getByRole('button',{name:'Navigation ein- oder ausklappen',exact:true}).click();
  const menu=page.getByRole('dialog'),mobileInput=menu.getByRole('combobox',{name:'Suchen',exact:true});
  await expect.poll(()=>menu.evaluate((node:HTMLElement)=>node.getBoundingClientRect().left>=-0.5)).toBe(true);
  await mobileInput.fill('Rechnung');await expect(menu.getByRole('listbox',{name:'Suchvorschläge'})).toBeVisible();
  const mobileGeometry=await mobileInput.evaluate((node:HTMLInputElement)=>{const icon=node.closest('[data-sidebar-search]')!.querySelector('[data-search-icon]')!.getBoundingClientRect(),field=node.getBoundingClientRect();return {right:icon.right,left:field.left,text:field.left+parseFloat(getComputedStyle(node).paddingLeft)};});assert(mobileGeometry.left>=mobileGeometry.right-1&&mobileGeometry.text>=mobileGeometry.right+4);
  assert(await menu.locator('[data-search-suggestions]').evaluate((node:HTMLElement)=>{const box=node.getBoundingClientRect(),sheet=node.closest('[role="dialog"]')!.getBoundingClientRect();return box.left>=0&&box.left>=sheet.left&&box.right<=sheet.right+1&&box.right<=innerWidth&&box.bottom<=innerHeight;}));
  await page.screenshot({path:resolve(directory,'search-mobile.png')});await mobileInput.press('Escape');await expect(menu).toBeVisible();await expect(mobileInput).toHaveValue('Rechnung');await expect(menu.getByRole('listbox')).toHaveCount(0);
  await mobileInput.fill('Projekte');await menu.getByRole('option',{name:/^Projekte/}).click();await expect(page).toHaveURL(/#\/projects/);await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.locator('[data-search-suggestions]')).toHaveCount(0);
  await page.setViewportSize({width:1440,height:960});await page.goto(`${rendererOrigin}/#/operations`);await expect(page.getByText('Zentraler, mandantengetrennter Einkaufsbestand.')).toBeVisible();
  await writeFile(resolve(directory,'result.json'),JSON.stringify({mode:desktopMode?'packaged-electron':'chromium',responsesMocked:false,checks:['single-search-label-no-icon-overlap-desktop-and-mobile','live-navigation-suggestions-keyboard-click-clear-and-empty-escape','mobile-dropdown-stays-in-sheet-and-selection-closes-navigation']},null,2)+'\n');
  console.log('PASS: sidebar search, measured icon spacing, actual navigation suggestions, keyboard, mobile sheet and clipped-dropdown guards.');
}
