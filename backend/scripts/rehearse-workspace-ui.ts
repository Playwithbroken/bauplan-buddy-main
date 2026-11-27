import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

/** Observe actual browser/native downloads; only synthetic lab files enter the ignored QA folder. */
async function captureWorkspacePdf({ page, expect, desktop, directory, path, filename, trigger }: any) {
  const requested = path ? page.waitForRequest((request: any) => new URL(request.url()).pathname.endsWith(path)) : null;
  if (desktop) {
    const savedPath = resolve(directory, filename);
    await desktop.evaluate(({ BrowserWindow }: any, savePath: string) => {
      const session = BrowserWindow.getAllWindows().find((window: any) => !window.isDestroyed()).webContents.session;
      (globalThis as any).__workspacePdfDownload = { state: 'waiting' };
      session.once('will-download', (_event: any, item: any) => {
        const filename = item.getFilename(); item.setSavePath(savePath);
        item.once('done', (_done: any, state: string) => { (globalThis as any).__workspacePdfDownload = { state, filename }; });
      });
    }, savedPath);
    await trigger();
    await expect.poll(async () => (await desktop.evaluate(() => (globalThis as any).__workspacePdfDownload)).state, { timeout: 30000 }).toBe('completed');
    assert.equal((await desktop.evaluate(() => (globalThis as any).__workspacePdfDownload)).filename, filename);
    assert.equal((await readFile(savedPath)).subarray(0, 5).toString(), '%PDF-');
  } else {
    const downloaded = page.waitForEvent('download'); await trigger(); const download = await downloaded;
    assert.equal(download.suggestedFilename(), filename); assert.equal(await download.failure(), null);
  }
  return requested ? new URL((await requested).url()) : null;
}

/** One deliberately saved synthetic invoice, before the existing read-only tour. */
async function rehearseInvoiceCreation({ page, expect, db, directory, desktop, rendererOrigin }: any) {
  const { Prisma } = await import('../libs/database/src');
  const { invoiceCreationTotals } = await import('../../src/domain/invoiceCreationTotals');
  let seed = 218106; const next = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed; };
  // Deterministic synthetic parity evidence in ordinary business ranges; no DB
  // reads/writes, no external sample data, not a complete tax/precision proof.
  for (let sample = 0; sample < 200; sample++) {
    let net = new Prisma.Decimal(0), tax = new Prisma.Decimal(0); const groups = new Map<number, InstanceType<typeof Prisma.Decimal>>();
    const lines = Array.from({ length: 1 + next() % 12 }, () => ({ quantity: (1 + next() % 1_000_000) / 10000, unitPrice: (next() % 10_000_000) / 10000, taxRate: [0, 7, 19][next() % 3] }));
    for (const line of lines) { const rounded = new Prisma.Decimal(line.quantity).times(line.unitPrice).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP); net = net.plus(rounded); groups.set(line.taxRate, (groups.get(line.taxRate) ?? new Prisma.Decimal(0)).plus(rounded)); }
    for (const [rate, base] of groups) tax = tax.plus(base.times(rate).dividedBy(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP));
    const result = invoiceCreationTotals(lines)!;
    assert.deepEqual([result.subtotal, result.taxAmount, result.total], [net, tax, net.plus(tax)].map(value => Number(value.toFixed(2))), `Invoice preview/server Decimal parity sample ${sample}`);
  }
  console.log('PASS: 200 independent Prisma Decimal parity samples for V1 line-net/group-VAT HALF_UP; mixed rates, unchanged unit prices, no general accounting certification.');
  const existing = await db.invoice.findMany({ orderBy: { id: 'asc' }, include: { items: true } });
  const dispatches = await db.invoiceDispatch.count();
  const writes: string[] = [], pdfReads: string[] = [], attemptReads: string[] = [];
  const observe = (request: any) => { const url = new URL(request.url()); if (!url.pathname.startsWith('/api/')) return;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) && !url.pathname.startsWith('/api/auth/')) writes.push(`${request.method()} ${url.pathname}`);
    if (/\/invoices\/[^/]+\/pdf$/.test(url.pathname)) pdfReads.push(url.pathname + url.search);
    if (url.pathname.startsWith('/api/invoices/creation-attempts/')) attemptReads.push(url.pathname + url.search);
  }; page.on('request', observe);
  try {
    await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto(`${rendererOrigin}/#/invoices`);
    const select = page.getByLabel('Projekt für neue Rechnung auswählen', { exact: true }); await expect(select.getByRole('option', { name: /Rechnungsanlage im Labor/ })).toHaveCount(1); await select.selectOption('ui-create-project');
    await page.getByRole('button', { name: 'Rechnung erstellen', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Rechnung erstellen', exact: true }); await expect(dialog).toHaveAttribute('aria-modal', 'true'); await expect(select).toBeDisabled();
    await expect(dialog.getByLabel('Rechnungsnummer', { exact: true })).toHaveValue('Wird beim zentralen Speichern vergeben');
    await expect(dialog.getByLabel('Kundenname', { exact: true })).toBeDisabled();
    await dialog.getByRole('tab', { name: '2. Positionen', exact: true }).click();
    const description = 'Nur synthetischer Montageauftrag, keine reale Leistung.\n'.repeat(12).slice(0, 500);
    await dialog.getByLabel('Beschreibung', { exact: true }).fill(description); await dialog.getByLabel('Menge', { exact: true }).fill('2'); await dialog.getByLabel('Einzelpreis (EUR)', { exact: true }).fill('185.5678');
    await dialog.getByRole('button', { name: 'Position übernehmen', exact: true }).click(); await expect(dialog.locator('.dialog-footer output')).toHaveText('441,66 €');
    for (const width of [1440, 900, 540, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      for (const [name, step] of [['1. Beleg und Kunde', 'details'], ['2. Positionen', 'positions'], ['3. Prüfen und PDF', 'review']]) {
        await dialog.getByRole('tab', { name, exact: true }).click();
        await expect.poll(() => dialog.evaluate((node: HTMLElement) => node.getBoundingClientRect().left >= -1 && node.getBoundingClientRect().right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1)).toBe(true);
        const footer = await dialog.locator('.dialog-footer').boundingBox(); assert(footer && footer.y >= -1 && footer.y + footer.height <= 1001);
        const controls = await dialog.locator('.dialog-footer button').evaluateAll((nodes: HTMLElement[]) => nodes.map(node => { const box = node.getBoundingClientRect(); return { left: box.left, right: box.right, height: box.height }; })); assert(controls.length === 2 && controls.every((box: any) => box.left >= -1 && box.right <= width + 1 && box.height >= 43));
        await page.screenshot({ path: resolve(directory, `invoice-create-${step}-${width}.png`), animations: 'disabled' });
      }
    }
    await page.setViewportSize({ width: 1440, height: 1000 }); await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(1024);
    await dialog.getByRole('tab', { name: '2. Positionen', exact: true }).click();
    for (const [width, columns] of [[540, 1], [900, 2]] as const) {
      const box = await dialog.boundingBox(), grip = await dialog.locator('[data-resize-direction="e"]').boundingBox(); assert(box && grip);
      await page.mouse.move(grip.x + 3, grip.y + 20); await page.mouse.down(); await page.mouse.move(grip.x + 3 + width - box.width, grip.y + 20); await page.mouse.up();
      await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(width);
      await expect.poll(() => dialog.getByLabel('Neue Rechnungsposition', { exact: true }).evaluate((node: HTMLElement) => getComputedStyle(node).gridTemplateColumns.split(' ').length)).toBe(columns);
      await page.screenshot({ path: resolve(directory, `invoice-create-window-${width}.png`), animations: 'disabled' });
    }
    await dialog.getByRole('button', { name: 'Fenster maximieren', exact: true }).click(); await dialog.getByRole('button', { name: 'Fenster wiederherstellen', exact: true }).click();
    await dialog.getByLabel('Beschreibung', { exact: true }).fill('Begonnene Reparatur – noch nicht übernehmen');
    page.once('dialog', (event: any) => event.dismiss()); await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(dialog).toBeVisible();
    page.once('dialog', (event: any) => event.accept()); await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'Rechnung erstellen', exact: true }).click(); await expect(dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true })).toBeVisible(); await dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }).click();
    await dialog.getByRole('tab', { name: '2. Positionen', exact: true }).click(); await expect(dialog.getByLabel('Beschreibung', { exact: true })).toHaveValue('Begonnene Reparatur – noch nicht übernehmen'); await dialog.getByLabel('Beschreibung', { exact: true }).fill('');
    await dialog.getByRole('tab', { name: '3. Prüfen und PDF', exact: true }).click(); await expect(dialog.getByRole('checkbox', { name: 'Rechnungsentwurf geprüft', exact: true })).not.toBeChecked(); await dialog.getByRole('checkbox', { name: 'Rechnungsentwurf geprüft', exact: true }).check();
    let savedKey = '';
    const loseCommittedResponse = async (route: any) => {
      if (route.request().method() !== 'POST') return route.continue();
      savedKey = route.request().postDataJSON().idempotencyKey;
      const response = await route.fetch(); assert.equal(response.status(), 201);
      await route.abort('failed'); // Real server commit; deliberately no reply to the renderer.
    };
    await page.route('**/api/invoices', loseCommittedResponse);
    try {
      await dialog.getByRole('button', { name: 'Entwurf speichern & PDF öffnen', exact: true }).click();
      await expect(dialog.getByRole('alert')).toContainText('Möglicherweise wurde bereits ein Entwurf');
    } finally { await page.unroute('**/api/invoices', loseCommittedResponse); }
    const saved = await db.invoice.findFirstOrThrow({ where: { organizationId: 'company-a', projectId: 'ui-create-project' }, include: { items: true } });
    assert(savedKey); assert.equal(saved.creationIdempotencyKey, savedKey); assert.equal(pdfReads.length, 0);
    // Changed live master data must not replace the already frozen recipient.
    await db.businessPartner.update({ where: { organizationId_id: { organizationId: 'company-a', id: 'ui-create-customer' } }, data: { legalName: 'Changed synthetic live customer', legacyAddress: 'Changed synthetic live address' } });
    page.once('dialog', (event: any) => event.accept()); await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'Rechnung erstellen', exact: true }).click();
    for (const width of [1440, 900, 540, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect.poll(() => dialog.evaluate((node: HTMLElement) => node.getBoundingClientRect().left >= -1 && node.getBoundingClientRect().right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1)).toBe(true);
      const button = await dialog.getByRole('button', { name: 'Gespeicherten Beleg suchen', exact: true }).boundingBox(); assert(button && button.height >= 43 && button.x >= -1 && button.x + button.width <= width + 1 && button.y + button.height <= 1001);
      await page.screenshot({ path: resolve(directory, `invoice-recovery-lookup-${width}.png`), animations: 'disabled' });
    }
    await dialog.getByRole('button', { name: 'Gespeicherten Beleg suchen', exact: true }).click(); await expect(dialog.getByRole('button', { name: 'Gespeichertes PDF öffnen', exact: true })).toBeEnabled();
    assert.equal(attemptReads.length, 1); assert(attemptReads[0].includes(encodeURIComponent(savedKey))); assert.equal(pdfReads.length, 0);
    await dialog.getByRole('tab', { name: '1. Beleg und Kunde', exact: true }).click();
    await expect(dialog.getByLabel('Kundenname', { exact: true })).toHaveValue(saved.customerSnapshot.name);
    await expect(dialog.getByLabel('Adresse', { exact: true })).toHaveValue(saved.customerSnapshot.address.legacyAddress);
    await dialog.getByRole('tab', { name: '3. Prüfen und PDF', exact: true }).click();
    await dialog.getByRole('button', { name: 'Gespeichertes PDF öffnen', exact: true }).click(); await expect(dialog.getByTitle('Rechnung PDF-Vorschau', { exact: true })).toBeVisible();
    await page.screenshot({ path: resolve(directory, 'invoice-recovery-saved-320.png'), animations: 'disabled' });
    await page.setViewportSize({ width: 1440, height: 1000 });
    assert.equal(saved.status, 'DRAFT'); assert.equal(saved.customerId, 'ui-create-customer'); assert.equal(saved.items.length, 1); assert.equal(saved.items[0].description, description.trim()); assert.equal(String(saved.items[0].unitPrice), '185.5678');
    assert.equal(String(saved.subtotalAmount), '371.14'); assert.equal(String(saved.taxAmount), '70.52'); assert.equal(String(saved.totalAmount), '441.66');
    assert.equal(saved.calculationSnapshot.policy, 'LINE_NET_VAT_GROUP_HALF_UP_V1');
    // V1 preview and frozen server calculation agree at the cent.
    await expect(dialog.locator('.dialog-footer output')).toHaveText('441,66 €');
    await dialog.getByRole('tab', { name: '2. Positionen', exact: true }).click(); await expect(dialog.getByLabel('Beschreibung', { exact: true })).toBeDisabled();
    await dialog.getByRole('tab', { name: '3. Prüfen und PDF', exact: true }).click(); await dialog.getByLabel('Rechnungsformat', { exact: true }).selectOption('landscape'); await dialog.getByRole('checkbox', { name: 'Mit Briefpapier für Rechnung', exact: true }).uncheck();
    await dialog.getByRole('button', { name: 'Gespeichertes PDF öffnen', exact: true }).click(); await expect(dialog.getByTitle('Rechnung PDF-Vorschau', { exact: true })).toBeVisible();
    assert.equal(pdfReads.length, 2); assert(pdfReads.every(path => path.startsWith(`/api/invoices/${saved.id}/pdf`))); assert(pdfReads[1].includes('orientation=landscape') && pdfReads[1].includes('paper=letterhead'));
    await captureWorkspacePdf({ page, expect, desktop, directory, filename: `Rechnung_${saved.number}.pdf`, trigger: () => dialog.getByRole('button', { name: 'PDF herunterladen', exact: true }).click() });
    await dialog.getByRole('button', { name: 'Zur Rechnungsübersicht', exact: true }).click(); await expect(dialog).toHaveCount(0);
    assert.deepEqual(writes, ['POST /api/invoices']); assert.equal(await db.invoice.count(), existing.length + 1); assert.equal(await db.invoiceDispatch.count(), dispatches);
    assert.deepEqual(await db.invoice.findMany({ where: { id: { not: saved.id } }, orderBy: { id: 'asc' }, include: { items: true } }), existing);
    console.log('PASS: real invoice creation three steps, five widths and 540/900px resize, one committed POST with deliberately lost reply, close/reopen and explicit GET-only recovery at five widths, frozen recipient despite changed synthetic live master data, V1 amounts/positions, two print choices and native PDF download; no second invoice or dispatch. Direct EUR invoices only, not general accounting certification.');
  } finally { page.off('request', observe); }
}

/** Actual confirmation window geometry and reading only, not an approval. */
async function rehearseConfirmationDetail({ page, expect, dialog, directory }: any) {
  for (const name of ['1. Beleg und Kunde', '2. Positionen und Beträge', '3. PDF und Druck', '4. Prüfung und Freigabe']) await expect(dialog.getByRole('heading', { name, exact: true })).toBeVisible();
  for (const text of ['Anschriften ansehen', 'Konditionen und gespeicherte Belegtexte']) { const summary = dialog.locator('summary').filter({ hasText: text }); await summary.focus(); await summary.press('Enter'); await expect(summary.locator('..')).toHaveAttribute('open', ''); await summary.press('Space'); }
  const position = dialog.getByRole('listitem', { name: 'Position 1', exact: true }); assert.equal((await position.locator('p.whitespace-pre-wrap').textContent()).length, 4000);
  const start = await dialog.boundingBox(), titlebar = await dialog.locator('[data-window-titlebar]').boundingBox(); assert(start && titlebar);
  await page.mouse.move(titlebar.x + 30, titlebar.y + 20); await page.mouse.down(); await page.mouse.move(titlebar.x + 50, titlebar.y + 38); await page.mouse.up();
  await expect.poll(async () => Math.round((await dialog.boundingBox())!.x - start.x)).toBe(20);
  for (const [width, columns] of [[540, 1], [900, 2]] as const) {
    const box = await dialog.boundingBox(), grip = await dialog.locator('[data-resize-direction="e"]').boundingBox(); assert(box && grip);
    await page.mouse.move(grip.x + 3, grip.y + 20); await page.mouse.down(); await page.mouse.move(grip.x + 3 + width - box.width, grip.y + 20); await page.mouse.up();
    await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(width);
    await expect.poll(() => dialog.getByRole('region', { name: 'Gespeicherte Belegdaten', exact: true }).locator('dl').first().evaluate((node: HTMLElement) => getComputedStyle(node).gridTemplateColumns.split(' ').length)).toBe(columns);
    assert(await dialog.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1)); await page.screenshot({ path: resolve(directory, `confirmation-detail-window-${width}.png`), animations: 'disabled' });
  }
  await dialog.getByRole('button', { name: 'Fenster maximieren', exact: true }).click(); await dialog.getByRole('button', { name: 'Fenster wiederherstellen', exact: true }).click();
  for (const width of [1440, 900, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect.poll(() => dialog.evaluate((node: HTMLElement) => node.getBoundingClientRect().left >= -1 && node.getBoundingClientRect().right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    assert(await position.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), `Full saved position wraps at ${width}px`);
    const footer = await dialog.locator('.dialog-footer').boundingBox(); assert(footer && footer.y >= -1 && footer.y + footer.height <= 1001);
    const controls = await dialog.locator('.dialog-footer button').evaluateAll((nodes: HTMLElement[]) => nodes.map(node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, height: r.height }; }));
    assert(controls.length === 3 && controls.every((control: any) => control.left >= -1 && control.right <= width + 1 && control.height >= 43));
    await page.screenshot({ path: resolve(directory, `confirmation-detail-${width}.png`), animations: 'disabled' });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

/** Read-only service/confirmation lists and deliberately unsaved preparation of existing forms. */
async function rehearseServiceOverview({ page, expect, db, directory, desktop }: any) {
  const snapshot = async () => JSON.stringify(await Promise.all([
    db.workSheet.findMany({ orderBy: { id: 'asc' }, include: { lines: true } }), db.customerOrderConfirmation.findMany({ orderBy: { id: 'asc' } }),
    db.invoice.findMany({ orderBy: { id: 'asc' } }), db.invoicePayment.count(), db.invoiceDispatch.count(),
  ]));
  const before = await snapshot();
  await page.getByRole('tab', { name: 'Arbeitszettel', exact: true }).click();
  const board = page.getByRole('region', { name: 'Arbeitszettel', exact: true });
  const card = board.getByRole('article', { name: 'Arbeitszettel AZ-UI-DRAFT', exact: true }); await expect(card).toBeVisible();
  const search = board.getByRole('textbox', { name: 'Arbeitszettel durchsuchen', exact: true });
  const status = board.getByLabel('Arbeitszettelstatus filtern', { exact: true });
  for (const query of ['az-ui-draft', 'monteur layoutlabor', 'baustellenweg', 'frau kundenkontakt']) { await search.fill(query); await expect(board.getByRole('article')).toHaveCount(1); await expect(card).toBeVisible(); }
  await status.selectOption('invoiced'); await expect(board.getByText('Keine Arbeitszettel passen zu diesen Filtern.', { exact: true })).toBeVisible();
  await board.getByRole('button', { name: 'Arbeitszettelfilter zurücksetzen', exact: true }).click(); await expect(search).toHaveValue(''); await expect(status).toHaveValue('all');
  for (const [number, action, count] of [['AZ-UI-DRAFT', 'Bestätigen', 3], ['AZ-UI-CONFIRMED', 'Preise prüfen', 2], ['AZ-UI-PRICED', 'Abrechnen', 3], ['AZ-UI-INVOICED', 'PDF ohne Preise', 1], ['AZ-UI-CANCELLED', 'PDF ohne Preise', 1]]) {
    const group = board.getByRole('group', { name: `Aktionen für Arbeitszettel ${number}`, exact: true }); await expect(group.getByRole('button')).toHaveCount(count); await expect(group.getByRole('button', { name: action, exact: true })).toBeVisible();
  }
  for (const width of [1440, 900, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 }); await card.scrollIntoViewIfNeeded();
    assert(await card.evaluate((node: HTMLElement) => document.documentElement.scrollWidth <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1), `Worksheet card/page fit ${width}px`);
    const controls = await card.locator('button,summary').evaluateAll((nodes: HTMLElement[]) => nodes.map(node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right, height: r.height }; }));
    assert(controls.every((control: any) => control.left >= -1 && control.right <= width + 1 && control.height >= 43));
    const summary = card.locator('summary'); await summary.focus(); await summary.press('Enter'); await expect(card.locator('details')).toHaveAttribute('open', '');
    assert(!(await card.innerText()).includes('€'), 'Even manager worksheet descriptions must not expose prices');
    assert(await card.locator('details').evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1));
    await summary.press('Space'); await expect(card.locator('details')).not.toHaveAttribute('open', '');
    await card.screenshot({ path: resolve(directory, `worksheet-card-${width}.png`), animations: 'disabled' });
    const trigger = card.getByRole('button', { name: 'Weitere Aktionen für Arbeitszettel AZ-UI-DRAFT', exact: true }); await trigger.focus(); await trigger.press('Enter');
    const menu = page.getByRole('menu'); await expect(menu.getByRole('menuitem', { name: 'Preise prüfen', exact: true })).toBeVisible();
    const box = await menu.boundingBox(); assert(box && box.x >= -1 && box.x + box.width <= width + 1 && box.y >= -1 && box.y + box.height <= 1001);
    await page.screenshot({ path: resolve(directory, `worksheet-menu-${width}.png`), animations: 'disabled' });
    await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0); await expect(trigger).toBeFocused();
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  const printSummary = board.locator('summary').filter({ hasText: /^Druckoptionen/ }); await printSummary.click();
  await board.getByLabel('PDF-Format für Arbeitszettel', { exact: true }).selectOption('landscape'); await board.getByRole('checkbox', { name: 'Mit Briefpapier für Arbeitszettel', exact: true }).uncheck();
  const pdf = await captureWorkspacePdf({ page, expect, desktop, directory, path: '/invoices/work-sheets/ui-worksheet-draft/pdf', filename: 'Arbeitszettel-AZ-UI-DRAFT-R1.pdf', trigger: () => card.getByRole('button', { name: 'PDF ohne Preise', exact: true }).click() });
  assert.equal(pdf.searchParams.get('orientation'), 'landscape'); assert.equal(pdf.searchParams.get('paper'), 'letterhead'); await printSummary.click();
  await card.getByRole('button', { name: 'Bestätigen', exact: true }).click(); const confirmation = page.getByRole('dialog', { name: 'Arbeitsleistung bestätigen', exact: true }); await expect(confirmation).toBeVisible();
  await confirmation.getByLabel('Name des bestätigenden Kunden / Bauleiters', { exact: true }).fill('Layoutprobe – nicht bestätigen');
  await expect(page.locator('[aria-label="Aktionen für Arbeitszettel AZ-UI-DRAFT"] button').filter({ hasText: /^Bestätigen$/ })).toBeDisabled();
  page.once('dialog', (event: any) => event.dismiss()); await confirmation.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(confirmation).toBeVisible();
  page.once('dialog', (event: any) => event.accept()); await confirmation.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(confirmation).toHaveCount(0);

  await page.getByRole('tab', { name: 'Auftragsbestätigungen', exact: true }).click();
  const orders = page.getByRole('region', { name: 'Kunden-Auftragsbestätigungen', exact: true });
  const order = orders.getByRole('article', { name: 'Auftragsbestätigung AB-UI-DRAFT', exact: true }); await expect(order).toBeVisible();
  const orderSearch = orders.getByRole('textbox', { name: 'Auftragsbestätigungen durchsuchen', exact: true });
  const orderStatus = orders.getByLabel('Auftragsbestätigungsstatus filtern', { exact: true });
  for (const query of ['ab-ui-draft', 'be-kunde-layout', 'bauleiter layoutlabor']) { await orderSearch.fill(query); await expect(orders.getByRole('article')).toHaveCount(1); await expect(order).toBeVisible(); }
  await orderStatus.selectOption('CONFIRMED'); await expect(orders.getByText('Keine Auftragsbestätigungen passen zu diesen Filtern.', { exact: true })).toBeVisible();
  await orders.getByRole('button', { name: 'Auftragsbestätigungsfilter zurücksetzen', exact: true }).click();
  for (const width of [1440, 900, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 }); await order.scrollIntoViewIfNeeded();
    assert(await order.evaluate((node: HTMLElement) => document.documentElement.scrollWidth <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1), `Confirmation card/page fit ${width}px`);
    await expect(order.getByRole('button')).toHaveCount(1);
    const summary = order.locator('summary'); await summary.focus(); await summary.press('Enter'); await expect(order.locator('details')).toHaveAttribute('open', '');
    assert(await order.locator('details').evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1));
    await summary.press('Space'); await order.screenshot({ path: resolve(directory, `confirmation-card-${width}.png`), animations: 'disabled' });
  }
  await page.setViewportSize({ width: 1440, height: 1000 }); await order.getByRole('button', { name: 'Prüfen / weiterführen', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'AB-UI-DRAFT – Entwurf', exact: true }); await expect(review).toBeVisible();
  await rehearseConfirmationDetail({ page, expect, dialog: review, directory });
  await review.locator('summary').filter({ hasText: /^Druckoptionen ·/ }).click();
  await review.getByLabel('PDF-Format', { exact: true }).selectOption('landscape'); await review.getByRole('checkbox', { name: 'Mit Briefpapier für Auftragsbestätigung', exact: true }).uncheck();
  const orderPdf = await captureWorkspacePdf({ page, expect, desktop, directory, path: '/invoices/customer-order-confirmations/ui-ab-draft/pdf', filename: 'AB-UI-DRAFT-landscape.pdf', trigger: () => review.getByRole('button', { name: 'PDF herunterladen', exact: true }).click() });
  assert.equal(orderPdf.searchParams.get('orientation'), 'landscape'); assert.equal(orderPdf.searchParams.get('paper'), 'letterhead');
  await review.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(review).toHaveCount(0);
  const billed = orders.getByRole('article', { name: 'Auftragsbestätigung AB-UI-CONFIRMED', exact: true }); await billed.getByRole('button', { name: 'Prüfen / weiterführen', exact: true }).click();
  const billing = page.getByRole('dialog', { name: 'AB-UI-CONFIRMED – Freigegeben', exact: true }); await expect(billing.getByLabel('Zugehöriges Projekt', { exact: true })).toBeVisible();
  await billing.locator('summary').filter({ hasText: 'Rechnungstexte und Briefpapier anpassen' }).click();
  // A textarea's populated text can enter Playwright's implicit-label text; use its unique textbox name.
  await billing.getByRole('button', { name: 'Texte und Abstände für diesen Beleg anpassen', exact: true }).click(); await expect(billing.getByRole('textbox', { name: /^Text vor den Positionen/ })).toBeVisible();
  await billing.locator('summary').filter({ hasText: 'Abstände und eigenes Briefpapier (Millimeter)' }).click();
  for (const [width, columns] of [[540, 1], [900, 3]] as const) {
    const box = await billing.boundingBox(), grip = await billing.locator('[data-resize-direction="e"]').boundingBox(); assert(box && grip);
    await page.mouse.move(grip.x + 3, grip.y + 20); await page.mouse.down(); await page.mouse.move(grip.x + 3 + width - box.width, grip.y + 20); await page.mouse.up();
    await expect.poll(async () => Math.round((await billing.boundingBox())!.width)).toBe(width);
    await expect.poll(() => billing.getByLabel('Rand links (mm)', { exact: true }).evaluate((node: HTMLElement) => getComputedStyle(node.closest('label')!.parentElement!).gridTemplateColumns.split(' ').length)).toBe(columns);
  }
  await billing.getByLabel('Rand links (mm)', { exact: true }).fill('999'); await billing.getByRole('checkbox', { name: /Gesamten bestätigten Auftrag/ }).check(); await expect(billing.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen', exact: true })).toBeDisabled();
  await billing.getByLabel('Rand links (mm)', { exact: true }).fill('20'); await expect(billing.getByRole('checkbox', { name: /Gesamten bestätigten Auftrag/ })).not.toBeChecked();
  for (const width of [390, 320]) { await page.setViewportSize({ width, height: 1000 }); await expect.poll(() => billing.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1)).toBe(true); await page.screenshot({ path: resolve(directory, `confirmation-invoice-template-${width}.png`), animations: 'disabled' }); }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await billing.getByLabel('Rechnungsdatum', { exact: true }).fill('2026-10-19');
  await expect(page.locator('[aria-label="Kunden-Auftragsbestätigungen"] button').filter({ hasText: /^Auftragsbestätigungen aktualisieren$/ })).toBeDisabled();
  page.once('dialog', (event: any) => event.dismiss()); await billing.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(billing).toBeVisible();
  page.once('dialog', (event: any) => event.accept()); await billing.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(billing).toHaveCount(0);
  await orders.getByRole('article', { name: 'Auftragsbestätigung AB-UI-INVOICED', exact: true }).getByRole('button', { name: 'Prüfen / weiterführen', exact: true }).click();
  const linked = page.getByRole('dialog', { name: 'AB-UI-INVOICED – Zur Rechnung übernommen', exact: true }); await expect(linked.getByRole('heading', { name: '4. Verknüpfte Rechnung', exact: true })).toBeVisible();
  await expect(linked.locator('.dialog-footer button')).toHaveCount(2); await expect(linked.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen', exact: true })).toHaveCount(0); await linked.getByRole('button', { name: 'Schließen', exact: true }).click();
  assert.equal(await snapshot(), before, 'Service/confirmation inspection, PDF and discarded preparation must not mutate sheets, signatures, prices, AB snapshots or invoice/payment/dispatch records');
  await page.getByRole('tab', { name: 'Rechnungen', exact: true }).click();
  console.log('PASS: actual worksheet/AB loaded metadata search/status/reset, status-specific guarded actions, price-free worksheet details, both print formats/papers, real PDF downloads, 1440/900/540/390/320px native menu/disclosure/focus and rejected/accepted dirty closing; no confirmation, pricing, signature or invoice write.');
  console.log('PASS: actual confirmation detail sections, 4,000-character saved text, dragging, 540/900px window resize, maximize/restore, reachable wrapping footer at five widths, real invoice-template load and 1/3-column spacing at fixed monitor, invalid spacing blocks billing and resets review; linked invoice has no second billing action. No business write.');
}

/** Real offer editing and same-account recovery; all changes deliberately remain unsaved. */
async function rehearseQuoteDraftEditor({ page, expect, db, directory }: any) {
  const snapshot = async () => JSON.stringify(await Promise.all([db.quote.findMany({ orderBy: { id: 'asc' }, include: { items: { orderBy: { position: 'asc' } } } }), db.customerOrderConfirmation.count(), db.invoice.count()]));
  const before = await snapshot();
  const card = page.getByRole('article', { name: 'Angebot AN-UI-EDIT', exact: true }); await expect(card).toBeVisible(); await card.getByRole('button', { name: 'Bearbeiten', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'AN-UI-EDIT – Entwurf bearbeiten', exact: true }); await expect(dialog.getByLabel('Basispreis 1', { exact: true })).toHaveValue('100');
  const save = dialog.getByRole('button', { name: 'Änderungen speichern', exact: true }); await expect(save).toBeDisabled();
  for (const name of ['1. Auftrag und Kunde', '2. Positionen und Einzelpreise', '3. Konditionen des Gesamtbelegs', '4. Prüfen und speichern']) await expect(dialog.getByRole('heading', { name, exact: true })).toBeVisible();
  assert.equal((await dialog.getByLabel('Leistungsbeschreibung 1', { exact: true }).inputValue()).length, 4000);
  const rowDetails = dialog.locator('summary').filter({ hasText: 'Preisanpassung Position 1 · Keine' }); await rowDetails.focus(); await rowDetails.press('Enter'); await expect(dialog.getByLabel('Preisanpassung 1', { exact: true })).toBeVisible(); await rowDetails.press('Space');
  const rounding = dialog.locator('summary').filter({ hasText: 'Berechnung und Rundung verstehen' }); await rounding.focus(); await rounding.press('Enter'); await rounding.press('Space'); await expect(save).toBeDisabled();
  const first = dialog.getByRole('region', { name: 'Position 1', exact: true });
  for (const width of [1440, 900, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect.poll(() => dialog.evaluate((node: HTMLElement) => node.getBoundingClientRect().left >= -1 && node.getBoundingClientRect().right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    const footer = await dialog.locator('.dialog-footer').boundingBox(); assert(footer && footer.y >= -1 && footer.y + footer.height <= 1001);
    await expect(dialog.locator('.dialog-footer output')).toHaveText('220,00 €'); await expect(dialog.locator('.dialog-footer button')).toHaveCount(2);
    const controls = await dialog.locator('.dialog-footer button').evaluateAll((nodes: HTMLElement[]) => nodes.map(node => { const box = node.getBoundingClientRect(); return { left: box.left, right: box.right, height: box.height }; })); assert(controls.every((box: any) => box.left >= -1 && box.right <= width + 1 && box.height >= 43));
    await page.screenshot({ path: resolve(directory, `quote-edit-${width}.png`), animations: 'disabled' });
    const trigger = first.getByRole('button', { name: 'Aktionen für Position 1', exact: true }); await trigger.focus(); await trigger.press('Enter'); const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: 'Position 1 nach oben', exact: true })).toBeDisabled(); await expect(menu.getByRole('menuitem', { name: 'Position 1 nach unten', exact: true })).toBeEnabled();
    const box = await menu.boundingBox(); assert(box && box.x >= -1 && box.x + box.width <= width + 1 && box.y >= -1 && box.y + box.height <= 1001);
    // Geometry/ARIA visibility alone misses a portal painted behind its window.
    await expect.poll(() => menu.getByRole('menuitem', { name: 'Position 1 nach unten', exact: true }).evaluate((node: HTMLElement) => { const bounds = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)); })).toBe(true);
    await page.screenshot({ path: resolve(directory, `quote-edit-menu-${width}.png`), animations: 'disabled' }); await page.keyboard.press('Escape'); await expect(trigger).toBeFocused();
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  // Wait for the shared window's responsive restore before measuring the drag delta.
  await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(1024);
  for (const [width, columns] of [[540, 1], [900, 3]] as const) {
    const box = await dialog.boundingBox(), grip = await dialog.locator('[data-resize-direction="e"]').boundingBox(); assert(box && grip);
    await page.mouse.move(grip.x + 3, grip.y + 20); await page.mouse.down(); await page.mouse.move(grip.x + 3 + width - box.width, grip.y + 20); await page.mouse.up();
    await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(width);
    await expect.poll(() => dialog.locator('[aria-label="Menge und Basispreis Position 1"]').evaluate((node: HTMLElement) => getComputedStyle(node).gridTemplateColumns.split(' ').length)).toBe(columns);
    await page.screenshot({ path: resolve(directory, `quote-edit-window-${width}.png`), animations: 'disabled' });
  }
  await dialog.getByRole('button', { name: 'Fenster maximieren', exact: true }).click(); await dialog.getByRole('button', { name: 'Fenster wiederherstellen', exact: true }).click();
  await rowDetails.click(); await dialog.getByLabel('Preisanpassung 1', { exact: true }).selectOption('discount'); await dialog.getByLabel('Prozent 1', { exact: true }).fill('10');
  const globalDetails = dialog.locator('summary').filter({ hasText: /^Nachlass oder Zuschlag auf den Gesamtbeleg ·/ }); await globalDetails.click(); await dialog.getByLabel('Gesamtbeleg Art', { exact: true }).selectOption('discount'); await dialog.getByLabel('Gesamtbeleg Wert', { exact: true }).fill('5'); await expect(dialog.locator('.dialog-footer output')).toHaveText('190,00 €');
  await first.getByRole('button', { name: 'Aktionen für Position 1', exact: true }).click(); await page.getByRole('menuitem', { name: 'Position 1 nach unten', exact: true }).click(); await expect(dialog.getByLabel('Überschrift 1', { exact: true })).toHaveValue('Zweite Laborposition');
  await dialog.getByRole('button', { name: 'Position hinzufügen', exact: true }).click(); await expect(dialog.getByLabel('Leistungsbeschreibung 3', { exact: true })).toHaveValue(''); await expect(save).toBeDisabled();
  await dialog.getByRole('button', { name: 'Aktionen für Position 3', exact: true }).click(); await page.getByRole('menuitem', { name: 'Position 3 entfernen', exact: true }).click(); await expect(save).toBeEnabled(); await expect(dialog.locator('.dialog-footer output')).toHaveText('190,00 €');
  page.once('dialog', (event: any) => event.dismiss()); await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(dialog).toBeVisible();
  page.once('dialog', (event: any) => event.accept()); await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(dialog).toHaveCount(0);
  await card.getByRole('button', { name: 'Bearbeiten', exact: true }).click(); await expect(dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true })).toBeVisible(); await expect(dialog.getByLabel('Überschrift 1', { exact: true })).toHaveValue('Erste Laborposition');
  await dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }).click(); await expect(dialog.getByLabel('Überschrift 1', { exact: true })).toHaveValue('Zweite Laborposition'); await expect(dialog.getByLabel('Prozent 2', { exact: true })).toHaveValue('10'); await expect(dialog.locator('.dialog-footer output')).toHaveText('190,00 €');
  page.once('dialog', (event: any) => event.accept()); await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(dialog).toHaveCount(0);
  assert.equal(await snapshot(), before, 'Quote editor preview, row actions and explicit session restoration must not save offers, prices, provenance, status, versions, AB or invoices');
  console.log('PASS: actual offer edit sections, full 4,000-character text, one row menu, native optional corrections, live 220/190 EUR preview, five widths with reachable footer/menu and keyboard focus, actual 540/900px resize, maximize/restore, move/add/remove, dirty reject/accept and explicit same-account recovery. No offer, price, version, provenance, dispatch, AB or invoice write.');
}

/** Catalog presentation and discarded editing only; no template/price/status writes. */
async function rehearseCatalogOverview({ page, expect, db, directory }: any) {
  const snapshot = async () => JSON.stringify(await Promise.all([
    db.commercialPositionTemplate.findMany({ orderBy: { id: 'asc' } }), db.workSheet.findMany({ orderBy: { id: 'asc' }, include: { lines: true } }),
    db.quote.findMany({ orderBy: { id: 'asc' }, include: { items: true } }), db.invoice.findMany({ orderBy: { id: 'asc' }, include: { items: true } }),
  ]));
  const before = await snapshot(); await page.getByRole('tab', { name: 'Firmenkatalog', exact: true }).click();
  const board = page.getByRole('region', { name: 'Material- und Leistungskatalog', exact: true });
  const card = board.getByRole('article', { name: 'Firmenposition KAT-UI-MATERIAL', exact: true }); await expect(card).toBeVisible();
  const search = board.getByRole('textbox', { name: 'Firmenpositionen suchen', exact: true });
  for (const query of ['kat-ui-material', 'langerkatalogname', 'zuschnitt nach zeichnung', 'volltextsuchtreffer', 'metallbau']) { await search.fill(`  ${query}  `); await expect(board.getByRole('article')).toHaveCount(1); await expect(card).toBeVisible(); }
  await search.fill('Privater Einkaufspreis im Labor'); await expect(board.getByText('Keine Firmenpositionen passen zu diesen Filtern.', { exact: true })).toBeVisible();
  await search.fill('kat-ui-alt'); await board.getByLabel('Inaktive anzeigen', { exact: true }).check(); await board.getByLabel('Positionsart filtern', { exact: true }).selectOption('travel');
  await expect(board.getByRole('article', { name: 'Firmenposition KAT-UI-ALT', exact: true })).toBeVisible(); await board.getByRole('button', { name: 'Katalogfilter zurücksetzen', exact: true }).click();
  await expect(search).toHaveValue(''); await expect(board.getByLabel('Inaktive anzeigen', { exact: true })).not.toBeChecked(); await expect(board.getByLabel('Positionsart filtern', { exact: true })).toHaveValue('all');
  for (const width of [1440, 900, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 }); await card.scrollIntoViewIfNeeded();
    assert(await card.evaluate((node: HTMLElement) => document.documentElement.scrollWidth <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1), `Catalog card/page fit ${width}px`);
    await expect(card.getByRole('button')).toHaveCount(2); await expect(card.getByText(/0,5678/)).toBeVisible(); await expect(card.getByText('Nicht hinterlegt', { exact: true })).toBeVisible();
    const summary = card.locator('summary'); await summary.focus(); await summary.press('Enter'); await expect(card.locator('details')).toHaveAttribute('open', '');
    assert.equal((await card.locator('details div p:last-child').textContent()).length, 4000); assert(await card.locator('details').evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1));
    await summary.press('Space'); await card.screenshot({ path: resolve(directory, `catalog-card-${width}.png`), animations: 'disabled' });
    const trigger = card.getByRole('button', { name: 'Weitere Aktionen für Firmenposition KAT-UI-MATERIAL', exact: true }); await trigger.focus(); await trigger.press('Enter');
    const menu = page.getByRole('menu'); await expect(menu.getByRole('menuitem', { name: 'Deaktivieren', exact: true })).toBeVisible();
    const box = await menu.boundingBox(); assert(box && box.x >= -1 && box.x + box.width <= width + 1 && box.y >= -1 && box.y + box.height <= 1001);
    await page.screenshot({ path: resolve(directory, `catalog-menu-${width}.png`), animations: 'disabled' }); await page.keyboard.press('Escape'); await expect(trigger).toBeFocused();
  }
  await page.setViewportSize({ width: 1440, height: 1000 }); await board.getByRole('button', { name: 'Neue Firmenposition', exact: true }).click();
  const fresh = page.getByRole('dialog', { name: 'Neue Firmenposition anlegen', exact: true }); await expect(fresh).toBeVisible(); await fresh.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(fresh).toHaveCount(0);
  await card.getByRole('button', { name: 'Bearbeiten', exact: true }).click(); const review = page.getByRole('dialog', { name: 'Firmenposition bearbeiten', exact: true }); await expect(review).toBeVisible();
  await expect(review.getByLabel('Artikel-/Leistungsnummer', { exact: true })).toBeDisabled(); await review.getByLabel('Bezeichnung', { exact: true }).fill('Ungesicherter Katalogentwurf');
  await expect(page.locator('[aria-label="Material- und Leistungskatalog"] button').filter({ hasText: /^Neue Firmenposition$/ })).toBeDisabled();
  for (const [width, columns] of [[540, 1], [900, 2]] as const) {
    const box = await review.boundingBox(), grip = await review.locator('[data-resize-direction="e"]').boundingBox(); assert(box && grip);
    await page.mouse.move(grip.x + 3, grip.y + 20); await page.mouse.down(); await page.mouse.move(grip.x + 3 + width - box.width, grip.y + 20); await page.mouse.up();
    await expect.poll(async () => Math.round((await review.boundingBox())!.width)).toBe(width);
    await expect.poll(() => review.locator('form fieldset section').first().locator('div').first().evaluate((node: HTMLElement) => getComputedStyle(node).gridTemplateColumns.split(' ').length)).toBe(columns);
    assert(await review.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1)); await page.screenshot({ path: resolve(directory, `catalog-window-${width}.png`), animations: 'disabled' });
  }
  await review.getByRole('button', { name: 'Fenster maximieren', exact: true }).click(); await review.getByRole('button', { name: 'Fenster wiederherstellen', exact: true }).click();
  for (const width of [390, 320]) { await page.setViewportSize({ width, height: 1000 }); await expect.poll(() => review.evaluate((node: HTMLElement) => node.getBoundingClientRect().left >= -1 && node.getBoundingClientRect().right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1)).toBe(true); await page.screenshot({ path: resolve(directory, `catalog-window-${width}.png`), animations: 'disabled' }); }
  await expect(review.getByLabel('Bezeichnung', { exact: true })).toHaveValue('Ungesicherter Katalogentwurf');
  page.once('dialog', (event: any) => event.dismiss()); await review.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(review).toBeVisible();
  page.once('dialog', (event: any) => event.accept()); await review.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(review).toHaveCount(0);
  assert.equal(await snapshot(), before, 'Catalog search, disclosures, menu and discarded editing must leave templates/prices/status/version and used positions unchanged');
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.getByRole('tab', { name: 'Rechnungen', exact: true }).click();
  console.log('PASS: actual catalog metadata/full-text search, type/inactive/reset, exact unit prices/unknown costs, two actions, native disclosure/Radix keyboard/focus at 1440/900/540/390/320px; real 540/900px editor resize, maximize/restore, 390/320px fit and dirty cancel/reject/accept; no template, price, status, version or used-position write.');
}

/** Saved customer invoices: presentation and preparation only, no dispatch or receipt writes. */
async function rehearseInvoiceOverview({ page, expect, db, directory, desktop }: any) {
  const snapshot = async () => JSON.stringify(await Promise.all([
    db.invoice.findMany({ orderBy: { id: 'asc' }, include: { items: true } }), db.invoicePayment.count(), db.invoiceDispatch.count(),
  ]));
  const before = await snapshot();
  const list = page.getByRole('region', { name: 'Rechnungsliste', exact: true });
  const card = list.getByRole('article', { name: 'Rechnung RE-UI-UEBERSICHT', exact: true });
  const search = list.getByRole('textbox', { name: 'Rechnungen durchsuchen', exact: true });
  const status = list.getByLabel('Rechnungsstatus filtern', { exact: true });
  await expect(card).toBeVisible();
  const count = await list.getByRole('article').count(); assert(count >= 4);
  for (const query of ['re-ui-uebersicht', 'ui-overview-project', 'LangerProjektname', 'BE-UI-KUNDE', 'bauleiter layoutlabor']) {
    await search.fill(query); await expect(list.getByRole('article')).toHaveCount(1); await expect(card).toBeVisible();
  }
  await status.selectOption('paid'); await expect(list.getByText('Keine Rechnungen passen zu diesen Filtern.', { exact: true })).toBeVisible();
  await list.getByRole('button', { name: 'Filter zurücksetzen', exact: true }).click();
  await expect(search).toHaveValue(''); await expect(status).toHaveValue('all'); await expect(list.getByRole('article')).toHaveCount(count);
  await expect(card.getByText('185,56 €', { exact: true })).toHaveCount(1);
  const group = card.getByRole('group', { name: 'Aktionen für Rechnung RE-UI-UEBERSICHT', exact: true });
  await expect(group.getByRole('button')).toHaveCount(2);
  const trigger = group.getByRole('button', { name: 'Weitere Aktionen für Rechnung RE-UI-UEBERSICHT', exact: true });
  for (const width of [1440, 900, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 }); await card.scrollIntoViewIfNeeded();
    const geometry = await card.evaluate((node: HTMLElement) => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, width: node.clientWidth, content: node.scrollWidth,
      controls: Array.from(node.querySelectorAll('button,summary')).map(element => { const rect = element.getBoundingClientRect(); return { left: rect.left, right: rect.right, height: rect.height }; }) }));
    assert(geometry.document <= width + 1 && geometry.content <= geometry.width + 1, `Invoice page and card must fit ${width}px`);
    assert(geometry.controls.every((control: any) => control.left >= -1 && control.right <= width + 1 && control.height >= 43), 'Invoice controls must fit and remain touch-sized');
    const summary = card.locator('summary'); await summary.focus(); await summary.press('Enter'); await expect(card.locator('details')).toHaveAttribute('open', '');
    assert(await card.locator('details').evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), 'Full customer references must wrap');
    await summary.press('Space'); await expect(card.locator('details')).not.toHaveAttribute('open', '');
    await card.screenshot({ path: resolve(directory, `invoice-card-${width}.png`), animations: 'disabled' });
    await trigger.focus(); await trigger.press('Enter'); const menu = page.getByRole('menu'); await expect(menu).toBeVisible();
    await expect.poll(() => menu.evaluate((node: HTMLElement) => getComputedStyle(node).opacity)).toBe('1');
    for (const name of ['Zahlungseingänge & Restbetrag', 'Per E-Mail senden']) await expect(menu.getByRole('menuitem', { name, exact: true })).toBeVisible();
    await expect(menu.getByRole('menuitemradio', { name: 'A4 Hochformat', exact: true })).toHaveAttribute('aria-checked', 'true');
    const box = await menu.boundingBox(); assert(box && box.x >= -1 && box.x + box.width <= width + 1 && box.y >= -1 && box.y + box.height <= 1001, 'Invoice menu must fit the viewport');
    await page.screenshot({ path: resolve(directory, `invoice-menu-${width}.png`), animations: 'disabled' });
    await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0); await expect(trigger).toBeFocused();
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await trigger.click(); await page.getByRole('menuitem', { name: 'Zahlungseingänge & Restbetrag', exact: true }).click();
  const payments = page.getByRole('dialog', { name: 'Zahlungseingänge · RE-UI-UEBERSICHT', exact: true }); await expect(payments).toBeVisible();
  await payments.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(payments).toHaveCount(0);
  const invoiceBeforePreflight=JSON.stringify(await db.invoice.findMany({ orderBy:{ id:'asc' },include:{ items:true } }));
  const preflightRequest=page.waitForResponse((response:any)=>new URL(response.url()).pathname==='/api/invoices/ui-invoice-sent/e-invoice-preflight');
  await trigger.click();await page.getByRole('menuitem',{ name:'E-Rechnung: Daten prüfen',exact:true }).click();
  const preflight=page.getByRole('dialog',{ name:'E-Rechnung prüfen · RE-UI-UEBERSICHT',exact:true });
  const preflightResponse=await preflightRequest;assert.equal(preflightResponse.status(),200);
  // The packaged loopback proxy deliberately replaces upstream headers with
  // no-store (electron/api-proxy.cjs); direct browser preserves private as well.
  assert.equal(preflightResponse.headers()['cache-control'],desktop?'no-store':'private, no-store');
  await expect(preflight.getByText('Kein unterstützter, widerspruchsfreier Summennachweis. Keine Neuberechnung.',{ exact:true })).toBeVisible();
  for(const width of [1440,900,540,390,320]){
    await page.setViewportSize({ width,height:1000 });
    await expect.poll(()=>preflight.evaluate((node:HTMLElement)=>node.scrollWidth<=node.clientWidth+1 && node.getBoundingClientRect().left>=-1 && node.getBoundingClientRect().right<=innerWidth+1)).toBe(true);
    await expect(preflight.getByRole('button',{ name:'Schließen',exact:true })).toBeVisible();
    await preflight.getByRole('region',{ name:'Ausgabe und Validierung',exact:true }).scrollIntoViewIfNeeded();
    const preflightFooter=await preflight.locator('.dialog-footer').boundingBox();assert(preflightFooter&&preflightFooter.y>=-1&&preflightFooter.y+preflightFooter.height<=1001,'Preflight close footer must remain in viewport after body scroll');
    await page.screenshot({ path:resolve(directory,`invoice-einvoice-preflight-${width}.png`),animations:'disabled' });
  }
  await preflight.getByRole('button',{ name:'Schließen',exact:true }).click();await expect(preflight).toHaveCount(0);
  assert.equal(JSON.stringify(await db.invoice.findMany({ orderBy:{ id:'asc' },include:{ items:true } })),invoiceBeforePreflight);
  console.log('PASS: actual central E-invoice preflight reads the saved invoice only, exposes missing facts and NOT_RUN validation, fits five widths with reachable close footer; no XML, invoice mutation or dispatch.');
  await page.setViewportSize({ width:1440,height:1000 });
  await trigger.click(); await page.getByRole('menuitem', { name: 'Per E-Mail senden', exact: true }).click();
  const email = page.getByRole('dialog', { name: 'Rechnung per E-Mail senden', exact: true }); await expect(email).toBeVisible();
  await expect(email.getByRole('checkbox', { name: 'Rechnungsversand bestätigen', exact: true })).not.toBeChecked();
  await email.getByRole('button', { name: 'Schließen', exact: true }).click(); await expect(email).toHaveCount(0);
  // Explicit settings are local presentation preferences, not a document mutation.
  await trigger.click(); await page.getByRole('menuitemradio', { name: 'A4 Querformat', exact: true }).click();
  await card.getByRole('checkbox', { name: 'Mit Briefpapier für Rechnung RE-UI-UEBERSICHT', exact: true }).uncheck();
  await expect(card.getByText('PDF: Querformat · Ohne Briefpapier', { exact: true })).toBeVisible();
  const pdfRequest = page.waitForRequest((request: any) => request.url().includes('/invoices/ui-invoice-sent/pdf'));
  const expectedFilename = 'RE-UI-UEBERSICHT-landscape-letterhead.pdf';
  const triggerDownload = () => card.getByRole('button', { name: 'Gespeicherten Beleg als PDF laden', exact: true }).click();
  if (desktop) {
    // As in the existing installed-maintenance probe, Electron reports downloads
    // through its native session, not Playwright's Chromium page download event.
    // Route only this synthetic file into the owned ignored QA directory.
    const savedPath = resolve(directory, expectedFilename);
    await desktop.evaluate(({ BrowserWindow }: any, savePath: string) => {
      const session = BrowserWindow.getAllWindows().find((window: any) => !window.isDestroyed()).webContents.session;
      (globalThis as any).__workspaceInvoiceDownload = { state: 'waiting' };
      session.once('will-download', (_event: any, item: any) => {
        const filename = item.getFilename(); item.setSavePath(savePath);
        item.once('done', (_done: any, state: string) => { (globalThis as any).__workspaceInvoiceDownload = { state, filename }; });
      });
    }, savedPath);
    await triggerDownload();
    await expect.poll(async () => (await desktop.evaluate(() => (globalThis as any).__workspaceInvoiceDownload)).state, { timeout: 30000 }).toBe('completed');
    const downloaded = await desktop.evaluate(() => (globalThis as any).__workspaceInvoiceDownload);
    assert.equal(downloaded.filename, expectedFilename);
    assert.equal((await readFile(savedPath)).subarray(0, 5).toString(), '%PDF-');
  } else {
    const downloaded = page.waitForEvent('download'); await triggerDownload(); const download = await downloaded;
    assert.equal(download.suggestedFilename(), expectedFilename); assert.equal(await download.failure(), null);
  }
  const request = await pdfRequest; const url = new URL(request.url());
  assert.equal(url.searchParams.get('orientation'), 'landscape'); assert.equal(url.searchParams.get('paper'), 'letterhead');
  const cancelled = list.getByRole('article', { name: 'Rechnung RE-UI-CANCELLED', exact: true });
  await cancelled.getByRole('button', { name: 'Weitere Aktionen für Rechnung RE-UI-CANCELLED', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Per E-Mail senden', exact: true })).toHaveAttribute('aria-disabled', 'true'); await page.keyboard.press('Escape');
  assert.equal(await snapshot(), before, 'Invoice inspection and PDF download must preserve invoices, saved items, payment and dispatch counts');
  console.log('PASS: actual invoice search/status/reset, exact amount, two direct actions, references and native menu keyboard/focus at 1440/900/540/390/320px, existing payment/email preparation and selected landscape/letterhead PDF download; no receipt, invoice or dispatch mutation.');
}

/** Read-only presentation probe; the caller has already asserted the owned disposable database. */
async function rehearseProjectOverview({ page, expect, db, directory }: any) {
  const project = await db.project.findUniqueOrThrow({ where: { id: 'ui-overview-project' } });
  assert.equal(project.organizationId, 'company-a');
  const snapshot = () => db.project.findMany({ orderBy: { id: 'asc' } });
  const before = JSON.stringify(await snapshot());
  const list = page.getByRole('region', { name: 'Projektliste', exact: true });
  const card = list.getByRole('article', { name: `Projekt ${project.name}`, exact: true });
  const search = page.getByRole('textbox', { name: 'Projekte durchsuchen', exact: true });
  const status = page.getByLabel('Projektstatus filtern', { exact: true });
  await expect(card).toBeVisible();
  await expect(list.getByRole('article', { name: 'Projekt Archivprojekt im UI-Labor', exact: true })).toHaveCount(0);
  await expect(list.getByText('Labor Eigenzeiten', { exact: true })).toHaveCount(1);
  // Name, location and the real central identifier are searchable; no hidden server search claim.
  for (const value of ['LangerProjektname', 'werkstraße', 'ui-overview-project']) {
    await search.fill(value); await expect(list.getByRole('article')).toHaveCount(1); await expect(card).toBeVisible();
  }
  await search.fill('Kein Projekt mit diesem Text');
  await expect(list.getByText(/Keine Projekte passen zu dieser Ansicht/)).toBeVisible();
  await page.getByRole('button', { name: 'Filter zurücksetzen', exact: true }).click();
  await expect(search).toHaveValue(''); await expect(status).toHaveValue('all');
  const group = card.getByRole('group', { name: 'Aktionen für Projekt ui-overview-project', exact: true });
  await expect(group.getByRole('button')).toHaveCount(3);
  await expect(card.getByText('185,56 €', { exact: true })).toHaveCount(1);
  await expect(card.getByText('Fortschritt nicht erfasst', { exact: true })).toBeVisible();
  await card.getByRole('button', { name: 'Als Favorit markieren', exact: true }).click();
  await expect(card.getByRole('button', { name: 'Favorit entfernen', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const summary = card.locator('summary');
  const details = card.locator('details');
  for (const width of [1440, 900, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await card.scrollIntoViewIfNeeded();
    await expect(details).not.toHaveAttribute('open', '');
    const geometry = await card.evaluate((element: HTMLElement) => ({ width: element.clientWidth, content: element.scrollWidth, viewport: innerWidth, document: document.documentElement.scrollWidth,
      controls: Array.from(element.querySelectorAll('button,summary')).filter(node => node.getClientRects().length > 0).map(node => { const rect = node.getBoundingClientRect(); return { label: node.textContent, left: rect.left, right: rect.right, height: rect.height }; }) }));
    assert(geometry.document <= geometry.viewport + 1, `Project page must fit ${width}px`);
    assert(geometry.content <= geometry.width + 1, `Project card must fit internally at ${width}px`);
    assert(geometry.controls.every((control: any) => control.left >= -1 && control.right <= width + 1 && control.height >= 43), `Project controls must be reachable at ${width}px`);
    await card.screenshot({ path: resolve(directory, `project-card-${width}.png`) });
    await summary.focus(); await summary.press('Enter'); await expect(details).toHaveAttribute('open', '');
    await expect(card.getByText('Team im Projektdetail', { exact: true })).toBeVisible();
    assert(await details.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), 'Expanded project text must wrap');
    await summary.press('Space'); await expect(details).not.toHaveAttribute('open', '');
    const trigger = group.getByRole('button', { name: 'Weitere Aktionen für Projekt ui-overview-project', exact: true });
    await trigger.focus(); await trigger.press('Enter');
    const menu = page.getByRole('menu'); await expect(menu).toBeVisible();
    // Visibility can become true during the 150-ms enter animation. Inspect its final state.
    await expect.poll(() => menu.evaluate((node: HTMLElement) => getComputedStyle(node).opacity)).toBe('1');
    const paint = await menu.evaluate((node: HTMLElement) => ({ background: getComputedStyle(node).backgroundColor, color: getComputedStyle(node).color }));
    assert.equal(paint.background, 'rgb(255, 255, 255)', 'Default light menu must have a solid, readable background after its animation');
    assert.notEqual(paint.color, paint.background, 'Menu text must not disappear against its background');
    for (const name of ['Nachkalkulation', 'Rechnung', 'Chat starten', 'Archivieren']) await expect(menu.getByRole('menuitem', { name, exact: true })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Wiederherstellen', exact: true })).toHaveCount(0);
    const rect = await menu.boundingBox(); assert(rect && rect.x >= -1 && rect.x + rect.width <= width + 1 && rect.y >= -1 && rect.y + rect.height <= 1001, 'Native project menu must fit the viewport');
    await page.screenshot({ path: resolve(directory, `project-menu-${width}.png`), animations: 'disabled' });
    await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0); await expect(trigger).toBeFocused();
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await card.getByRole('button', { name: 'Favorit entfernen', exact: true }).click();
  await status.selectOption('archived');
  const archived = list.getByRole('article', { name: 'Projekt Archivprojekt im UI-Labor', exact: true }); await expect(archived).toBeVisible();
  await archived.getByRole('button', { name: 'Weitere Aktionen für Projekt ui-overview-archived', exact: true }).click();
  await expect(page.getByRole('menuitem', { name: 'Wiederherstellen', exact: true })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Archivieren', exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Filter zurücksetzen', exact: true }).click();
  await card.getByRole('button', { name: 'Details & Dokumente', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Projekt: ${project.name}`, exact: true }); await expect(dialog).toBeVisible();
  const tabs = dialog.getByRole('tablist', { name: 'Projektbereiche', exact: true });
  const overview = dialog.getByRole('region', { name: 'Projektüberblick', exact: true });
  await expect(dialog.getByRole('tab', { name: 'Überblick', exact: true })).toHaveAttribute('data-state', 'active');
  // Resize the actual window at a fixed monitor size, not just the browser viewport.
  for (const [width, columns] of [[540, 1], [900, 2]] as const) {
    const box = await dialog.boundingBox(), grip = await dialog.locator('[data-resize-direction="e"]').boundingBox(); assert(box && grip);
    await page.mouse.move(grip.x + 3, grip.y + 20); await page.mouse.down();
    await page.mouse.move(grip.x + 3 + width - box.width, grip.y + 20); await page.mouse.up();
    await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(width);
    await expect.poll(() => overview.getByLabel('Projektangaben', { exact: true }).evaluate((node: HTMLElement) => getComputedStyle(node).gridTemplateColumns.split(' ').length)).toBe(columns);
    await expect.poll(() => dialog.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    await page.screenshot({ path: resolve(directory, `project-detail-window-${width}.png`), animations: 'disabled' });
  }
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect.poll(() => dialog.evaluate((node: HTMLElement) => node.getBoundingClientRect().left >= -1 && node.getBoundingClientRect().right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    const tabGeometry = await tabs.evaluate((node: HTMLElement) => Array.from(node.querySelectorAll('[role="tab"]')).map(tab => { const r = tab.getBoundingClientRect(); return { left: r.left, right: r.right, height: r.height }; }));
    assert(tabGeometry.every((item: any) => item.left >= -1 && item.right <= width + 1 && item.height >= 43), 'Project tabs must wrap within a small window with touch-sized targets');
    await overview.locator('summary').focus(); await overview.locator('summary').press('Enter');
    await expect(overview.locator('details')).toHaveAttribute('open', '');
    assert(await overview.locator('details').evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), 'Full project description must wrap in the detail window');
    await overview.locator('summary').press('Space');
    await page.screenshot({ path: resolve(directory, `project-detail-phone-${width}.png`), animations: 'disabled' });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await overview.getByRole('button', { name: 'Projektnachweise öffnen', exact: true }).click();
  await expect(dialog.getByRole('tab', { name: 'Projektnachweise', exact: true })).toHaveAttribute('data-state', 'active');
  await expect(dialog.getByText('Zentrale Projektnachweise', { exact: true })).toBeVisible();
  const task = dialog.getByRole('tab', { name: 'Aufgaben', exact: true }); await task.focus(); await task.press('ArrowRight');
  await expect(dialog.getByRole('tab', { name: 'Überblick', exact: true })).toBeFocused();
  await task.click(); await expect(task).toHaveAttribute('data-state', 'active');
  await dialog.getByRole('button', { name: 'Fenster schließen', exact: true }).click();
  await card.getByRole('button', { name: 'Details & Dokumente', exact: true }).click();
  await expect(dialog.getByRole('tab', { name: 'Überblick', exact: true })).toHaveAttribute('data-state', 'active');
  await dialog.getByRole('button', { name: 'Fenster schließen', exact: true }).click(); await expect(dialog).toHaveCount(0);
  // The linked project has real, explicitly allocated laboratory invoice costs.
  const financialCard = list.getByRole('article', { name: 'Projekt Zweites Bauvorhaben im Beleglabor', exact: true });
  await financialCard.getByRole('button', { name: 'Details & Dokumente', exact: true }).click();
  const projectWindow = page.getByRole('dialog', { name: 'Projekt: Zweites Bauvorhaben im Beleglabor', exact: true });
  await projectWindow.getByRole('button', { name: 'Nachkalkulation öffnen', exact: true }).click();
  const costs = page.getByRole('dialog', { name: 'Nachkalkulation · Zweites Bauvorhaben im Beleglabor', exact: true });
  await expect(costs).toHaveAttribute('aria-modal', 'true');
  await expect(costs.getByRole('tab', { name: 'Soll / Ist', exact: true })).toHaveAttribute('data-state', 'active');
  await expect(costs.getByRole('region', { name: 'Soll-Ist-Vergleich des Bauvorhabens', exact: true })).toBeVisible();
  await costs.getByRole('tab', { name: 'Einkauf', exact: true }).click();
  await expect(costs.getByText('Freigegebene Einkaufs-Istkosten', { exact: true })).toBeVisible();
  const costSearch = costs.getByRole('textbox', { name: 'Projektkosten durchsuchen', exact: true });
  await costSearch.fill('Nicht vorhandener Beleg'); await expect(costs.getByText('Keine passenden Beleganteile.', { exact: true })).toBeVisible();
  await costs.getByLabel('Projektkosten-Status', { exact: true }).selectOption('review');
  await costs.getByRole('button', { name: 'Kostenfilter zurücksetzen', exact: true }).click();
  await expect(costSearch).toHaveValue(''); await expect(costs.getByLabel('Projektkosten-Status', { exact: true })).toHaveValue('approved');
  await expect(costs.getByRole('button', { name: 'Beleg ER-BELEGBEZUG ansehen', exact: true }).first()).toBeVisible();
  for (const width of [1440, 540, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect.poll(() => costs.evaluate((node: HTMLElement) => node.getBoundingClientRect().left >= -1 && node.getBoundingClientRect().right <= innerWidth + 1 && node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    const table = costs.getByRole('region', { name: 'Projektkosten-Belegnachweis, seitlich scrollbar', exact: true });
    await table.scrollIntoViewIfNeeded();
    const geometry = await table.evaluate((node: HTMLElement) => ({ left: node.getBoundingClientRect().left, right: node.getBoundingClientRect().right, width: node.clientWidth, content: node.scrollWidth }));
    assert(geometry.left >= -1 && geometry.right <= width + 1, 'Cost table scroll area must stay within the window');
    if (width <= 540) assert(geometry.content > geometry.width, 'Only the explicitly labelled cost-table region may scroll horizontally');
    await page.screenshot({ path: resolve(directory, `project-cost-window-${width}.png`), animations: 'disabled' });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await costs.getByRole('button', { name: 'Fenster maximieren', exact: true }).click();
  await expect.poll(() => costs.evaluate((node: HTMLElement) => Math.abs(node.getBoundingClientRect().width - innerWidth) < 2)).toBe(true);
  await costs.getByRole('button', { name: 'Fenster wiederherstellen', exact: true }).click();
  await costs.getByRole('tab', { name: 'Arbeitszeiten', exact: true }).click();
  await expect(costs.getByRole('region', { name: 'Zentrale Projekt-Arbeitszeiten', exact: true })).toBeVisible();
  await costs.getByLabel('Arbeitszeiten filtern', { exact: true }).selectOption('ALL');
  await costs.getByRole('button', { name: 'Nachkalkulation schließen', exact: true }).click(); await expect(costs).toHaveCount(0);
  await expect(projectWindow).toBeVisible(); await projectWindow.getByRole('button', { name: 'Fenster schließen', exact: true }).click();
  assert.equal(JSON.stringify(await snapshot()), before, 'Project inspection must preserve all project fields and lifecycle timestamps');
  console.log('PASS: real project overview search/reset, long content/favorites, 1440/900/540/390/320px controls, native disclosure/menu keyboard and focus, archive-specific menu and server-ID-bound detail; no project write.');
}

/** Actual app, disposable local JWT and database; never a hosted tenant. */
export async function rehearseWorkspaceUi({ page, expect, db, root, rendererOrigin, desktop, base, token, userToken, foreignToken, actorId }: any) {
  assert(['http://127.0.0.1:4188', 'http://127.0.0.1:43877'].includes(rendererOrigin));
  const label = desktop ? 'desktop' : 'browser';
  const directory = resolve(root, 'tmp/workspace-ui', label); await mkdir(directory, { recursive: true });
  const audit: unknown[] = [];
  const [database] = await db.$queryRawUnsafe('SELECT current_database() AS name');
  assert.match(database.name, /^auth_gateway_test_[a-f0-9]{32}$/, 'UI metadata fixtures must stay in the disposable auth test database');
  assert.equal(await db.documentInboxItem.count(), 0, 'The metadata-only inbox tour must not replace existing test documents');
  // Explicit metadata fixtures, not proof of OCR, file validation or booking.
  const fixtureNames = ['Rechnung-Baustelle-Nord.pdf', 'Lieferanten-AB-Nord.pdf', `CAD-${'sehr-langer-dateiname-'.repeat(8)}.step`, 'Bereits-zugeordnet.pdf', 'Dokumentart-offen.pdf'];
  const fixtureTypes = ['SUPPLIER_INVOICE', 'SUPPLIER_ORDER_CONFIRMATION', 'CAD_STEP', 'SUPPLIER_INVOICE', 'OTHER_BUSINESS_DOCUMENT'];
  for (let index = 0; index < fixtureNames.length; index++) await db.documentInboxItem.create({ data: {
    id: `ui-lab-document-${index}`,
    organizationId: 'company-a', source: 'EMAIL', status: index === 2 ? 'RECEIVED' : index === 3 ? 'LINKED' : 'REVIEW_REQUIRED',
    fileName: fixtureNames[index], mimeType: index === 2 ? 'model/step' : 'application/pdf', byteSize: 3, content: Buffer.from('lab'), sha256: String(index + 1).repeat(64),
    senderEmail: 'lieferant@example.test', emailSubject: 'Material für Baustelle Nord', documentType: fixtureTypes[index], extractionScore: index === 2 ? null : 0.9,
    linkedEntityId: index === 3 ? 'ui-lab-linked-document' : null, linkedEntityType: index === 3 ? 'SUPPLIER_INVOICE' : null, createdBy: 'ui-lab', receivedAt: new Date(`2026-10-16T09:0${index}:00Z`),
  } });
  await db.documentInboxItem.create({ data: { organizationId: 'company-b', fileName: 'Privat-Fremdfirma.pdf', mimeType: 'application/pdf', byteSize: 3, content: Buffer.from('lab'), sha256: 'f'.repeat(64), createdBy: 'ui-lab' } });
  for (const rejected of [false, true]) await db.documentInboxEmail.create({ data: { organizationId: 'company-a', messageId: rejected ? '<bad-ui@example.test>' : '<good-ui@example.test>',
    subject: rejected ? 'Unsicherer Anhang im Labor' : 'Originalmail im Labor', senderEmail: 'lieferant@example.test', receivedAt: new Date('2026-10-16T09:00:00Z'),
    status: rejected ? 'REJECTED' : 'PROCESSED', rawSha256: (rejected ? 'e' : 'd').repeat(64), rawByteSize: 3, rawMime: rejected ? null : Buffer.from('lab'), rejectionReason: rejected ? 'metadata_lab_quarantine' : null,
  } });
  const oldName = 'Altbeleg-100%_Sondertreffer.pdf';
  await db.documentInboxItem.createMany({ data: Array.from({ length: 220 }, (_, index) => ({ organizationId: 'company-a', source: 'UPLOAD', status: index === 5 ? 'REJECTED' : index === 6 ? 'PROCESSING' : 'RECEIVED',
    fileName: index === 219 ? oldName : index < 4 ? `Belegketten-Nachweis-${index}.pdf` : index === 4 ? 'Lieferschein-offen-Labor.pdf' : index === 5 ? 'Abgelehnt-Labor.pdf' : index === 6 ? 'Verarbeitung-Labor.pdf' : `Archiv-Nachweis-${String(index).padStart(3, '0')}.step`, mimeType: index === 219 || index < 7 ? 'application/pdf' : 'model/step',
    byteSize: 3, content: Buffer.from('lab'), sha256: (index + 100).toString(16).padStart(64, '0'), documentType: index === 4 ? 'DELIVERY_NOTE' : index === 5 || index === 6 ? 'SUPPLIER_INVOICE' : index === 219 || index < 4 ? 'OTHER_BUSINESS_DOCUMENT' : 'CAD_STEP',
    extractionScore: index === 5 || index === 6 ? 0.9 : null,
    createdBy: 'ui-lab', receivedAt: new Date(index === 219 ? '2024-01-01T00:00:00Z' : '2025-01-01T00:00:00Z'),
  })) });
  // Explicit synthetic links, not proof of an OCR result, commercial approval or dispatch.
  const secondProject = await db.project.create({ data: { id: 'ui-links-project', organizationId: 'company-a', customerId: 'personal-customer-company-a', number: 'BV-BELEGBEZUG', name: 'Zweites Bauvorhaben im Beleglabor' } });
  await db.project.create({ data: { id: 'ui-overview-project', organizationId: 'company-a', customerId: 'personal-customer-company-a', number: 'BV-UI-UEBERSICHT',
    name: `Projektübersicht – ${'LangerProjektname'.repeat(8)}`, address: 'Werkstraße 7\n34117 Kassel', description: `Nur synthetische Layoutdaten.\n${'Beschreibung mit Arbeitsumfang und Zeichnungsbezug. '.repeat(100)}`,
    startDate: new Date('2026-10-01'), endDate: new Date('2026-12-31'), budget: '185.56', status: 'ACTIVE',
  } });
  await db.project.create({ data: { id: 'ui-overview-archived', organizationId: 'company-a', customerId: 'personal-customer-company-a', number: 'BV-UI-ARCHIV', name: 'Archivprojekt im UI-Labor', archivedAt: new Date('2026-10-01') } });
  await db.businessPartner.create({ data: { id: 'ui-create-customer', organizationId: 'company-a', number: 'K-UI-ANLAGE', legalName: 'Synthetischer Rechnungskunde', roles: ['CUSTOMER'], status: 'ACTIVE', legacyAddress: 'Laborweg 7\n34117 Kassel' } });
  await db.project.create({ data: { id: 'ui-create-project', organizationId: 'company-a', customerId: 'ui-create-customer', number: 'BV-UI-ANLAGE', name: 'Rechnungsanlage im Labor' } });
  await db.inventoryItem.create({ data: { id: 'ui-links-material', organizationId: 'company-a', sku: 'UI-LINKS', name: 'Laborprofil', category: 'Labor', unit: 'Stk.', unitPrice: 100 } });
  const linkOrders = [];
  for (const [index, projectId] of ['personal-project-company-a', secondProject.id, null].entries()) linkOrders.push(await db.purchaseOrder.create({ data: {
    organizationId: 'company-a', supplierId: 'supplier-company-a', projectId, number: `BE-BELEGBEZUG-${index + 1}`, status: 'RECEIVED', totalAmount: 200,
    lines: { create: { inventoryItemId: 'ui-links-material', quantity: 2, receivedQuantity: 2, unitPrice: 100, totalPrice: 200 } },
  }, include: { lines: true } }));
  const linkInvoice = await db.supplierInvoice.create({ data: { organizationId: 'company-a', supplierId: 'supplier-company-a', purchaseOrderId: linkOrders[0].id,
    number: 'ER-BELEGBEZUG', invoiceNumber: 'SUP-BELEGBEZUG', invoiceDate: new Date('2026-10-01'), dueDate: new Date('2026-10-31'), status: 'APPROVED', approvedAt: new Date('2026-10-02'), approvedBy: 'synthetic-lab', netAmount: 660,
    lines: { create: linkOrders.map(order => ({ purchaseOrderLineId: order.lines[0].id, description: 'Laborprofil', unit: 'Stk.', quantity: 2, unitPrice: 100, netAmount: 200, priceDeviationPercent: 0 })) },
    orderAllocations: { create: linkOrders.map(order => ({ purchaseOrderId: order.id, allocatedNetAmount: 220 })) },
    ancillaryCosts: { create: { invoiceLineNumber: 4, description: 'Gemeinsame Rüstkosten im Labor', costType: 'SETUP', netAmount: 60, allocationMethod: 'EQUAL_ORDERS', confirmedBy: 'synthetic-lab',
      allocations: { create: linkOrders.map(order => ({ purchaseOrderId: order.id, projectId: order.projectId, allocatedNetAmount: 20, sharePercent: '33.3333' })) } } },
  } });
  await db.documentInboxItem.update({ where: { id: 'ui-lab-document-3' }, data: { linkedEntityType: 'SupplierInvoice', linkedEntityId: linkInvoice.id } });
  const archiveLinks = [];
  for (let index = 0; index < 4; index++) archiveLinks.push(await db.documentInboxItem.findFirstOrThrow({ where: { organizationId: 'company-a', fileName: `Belegketten-Nachweis-${index}.pdf` } }));
  const dispatch = await db.purchaseOrderDispatch.create({ data: { organizationId: 'company-a', purchaseOrderId: linkOrders[0].id, orderVersion: 1, channel: 'OTHER', recipient: 'labor@example.test', snapshot: {}, snapshotHash: '0'.repeat(64), sentBy: 'synthetic-lab' } });
  const confirmation = await db.supplierOrderConfirmation.create({ data: { organizationId: 'company-a', purchaseOrderId: linkOrders[0].id, dispatchId: dispatch.id,
    confirmationNumber: 'AB-BELEGBEZUG', status: 'CONFIRMED', confirmedTotalAmount: 200, confirmedCurrency: 'EUR', recordedBy: 'synthetic-lab', isCurrentRevision: false } });
  const batch = await db.goodsReceiptBatch.create({ data: { organizationId: 'company-a', documentInboxItemId: archiveLinks[3].id, extractionHash: '0'.repeat(64), assignments: [], createdBy: 'synthetic-lab' } });
  const linkReceipts = [];
  for (const [index, order] of linkOrders.entries()) linkReceipts.push(await db.goodsReceipt.create({ data: { organizationId: 'company-a', purchaseOrderId: order.id, number: `WE-BELEGBEZUG-${index + 1}`, supplierDeliveryNoteNumber: 'LS-BELEGBEZUG', status: 'COMPLETED', receivedBy: 'synthetic-lab', batchId: index ? batch.id : null,
    lines: { create: { purchaseOrderLineId: order.lines[0].id, inventoryItemId: 'ui-links-material', receivedQuantity: 2, qualityCheck: 'PASSED' } },
  } }));
  for (const [index, [linkedEntityType, linkedEntityId]] of [['PurchaseOrder', linkOrders[0].id], ['SupplierOrderConfirmation', confirmation.id], ['GoodsReceipt', linkReceipts[0].id], ['GoodsReceiptBatch', batch.id]].entries()) {
    assert.equal(typeof linkedEntityType, 'string'); assert.equal(typeof linkedEntityId, 'string'); assert.equal(typeof archiveLinks[index].id, 'string');
    const changed = await db.documentInboxItem.updateMany({ where: { organizationId: 'company-a', id: archiveLinks[index].id }, data: { status: 'LINKED', linkedEntityType, linkedEntityId,
      documentType: linkedEntityType === 'PurchaseOrder' ? 'PURCHASE_ORDER' : linkedEntityType === 'SupplierOrderConfirmation' ? 'SUPPLIER_ORDER_CONFIRMATION' : 'SUPPLIER_DELIVERY_NOTE',
      ...(linkedEntityType === 'PurchaseOrder' ? { extraction: { schemaVersion: 1, kind: 'PURCHASE_ORDER', documentNumber: linkOrders[0].number } }
        : linkedEntityType === 'SupplierOrderConfirmation' ? { extraction: { schemaVersion: 1, kind: 'SUPPLIER_ORDER_CONFIRMATION', documentNumber: confirmation.confirmationNumber, confirmationLines: [] } } : {}),
    } });
    assert.equal(changed.count, 1, `Synthetic reference ${index} must update exactly one document`);
  }
  assert.equal(new URL(base).hostname, '127.0.0.1');
  const search = async (params = '', bearer: string | null = token) => fetch(`${base}/api/procurement/document-inbox/search?${params}`, { headers: { ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), 'x-tenant-id': 'company-b', 'x-user-role': 'ADMIN' } });
  assert.equal((await search('', null)).status, 401, 'search: missing token'); assert.equal((await search('', 'invalid-token')).status, 401, 'search: invalid token');
  assert.equal((await search()).status, 200, 'search: fresh authorized session');
  const actor = await db.user.findUniqueOrThrow({ where: { id: actorId } });
  const links = async (id: string, bearer: string | null = token, params = '') => fetch(`${base}/api/procurement/document-inbox/${id}/links${params}`, { headers: { ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}), 'x-tenant-id': 'company-b', 'x-user-role': 'ADMIN' } });
  const ownLinks = await links('ui-lab-document-3'); assert.equal(ownLinks.status, 200); assert.equal(ownLinks.headers.get('cache-control'), 'private, no-store');
  const ownReferences = (await ownLinks.json()).data; assert.equal(ownReferences.state, 'RESOLVED'); assert.equal(ownReferences.orders.length, 3); assert.equal(ownReferences.orders.filter((order: any) => order.projectAssignment === 'PROJECT').length, 2); assert(ownReferences.orders.some((order: any) => order.projectAssignment === 'COMPANY'));
  assert(!/"(?:netAmount|totalAmount|unitPrice|content|extraction|budget)"/.test(JSON.stringify(ownReferences)), 'Reference endpoint must never expose prices, budgets, extraction or bytes');
  assert.equal((await links('ui-lab-document-3', null)).status, 401); assert.equal((await links('ui-lab-document-3', 'invalid')).status, 401);
  assert.equal((await links('ui-lab-document-3', token, '?organizationId=company-b')).status, 400); assert.equal((await links('missing-document')).status, 404);
  const foreignDocument = await db.documentInboxItem.findFirstOrThrow({ where: { organizationId: 'company-b' } }); assert.equal((await links(foreignDocument.id)).status, 404);
  assert.equal((await links('ui-lab-document-3', foreignToken)).status, 404, 'Actual foreign account cannot resolve another company document');
  for (const [index, kind] of ['PurchaseOrder', 'SupplierOrderConfirmation', 'GoodsReceipt', 'GoodsReceiptBatch'].entries()) {
    const response = await links(archiveLinks[index].id); assert.equal(response.status, 200); const data = (await response.json()).data; assert.equal(data.target.kind, kind); assert.equal(data.state, 'RESOLVED');
    if (kind === 'SupplierOrderConfirmation') assert.equal(data.target.isCurrentRevision, false);
    if (kind === 'GoodsReceiptBatch') { assert.equal(data.orders.length, 2); assert.equal(data.receipts.length, 2); }
  }
  try {
    assert.equal((await links('ui-lab-document-3', userToken)).status, 200, 'Actual USER can read reference metadata');
    assert.equal((await fetch(`${base}/api/procurement/projects/personal-project-company-a/costs`, { headers: { Authorization: `Bearer ${userToken}` } })).status, 403, 'Reference access must not grant USER project costs');
    await db.user.update({ where: { id: actorId }, data: { role: 'GUEST' } }); assert.equal((await links('ui-lab-document-3')).status, 403);
  } finally { await db.user.update({ where: { id: actorId }, data: { role: actor.role } }); }
  try {
    await db.documentInboxItem.update({ where: { id: 'ui-lab-document-3' }, data: { linkedEntityId: 'order-company-b', linkedEntityType: 'PurchaseOrder' } });
    const response = await links('ui-lab-document-3'); assert.equal(response.status, 200); const data = (await response.json()).data; assert.equal(data.state, 'UNAVAILABLE'); assert.equal(data.target, null); assert.deepEqual(data.orders, []);
    await db.documentInboxItem.update({ where: { id: 'ui-lab-document-3' }, data: { linkedEntityType: 'Legacy' } }); assert.equal((await (await links('ui-lab-document-3')).json()).data.state, 'UNSUPPORTED');
  } finally { await db.documentInboxItem.update({ where: { id: 'ui-lab-document-3' }, data: { linkedEntityType: 'SupplierInvoice', linkedEntityId: linkInvoice.id } }); }
  console.log('PASS: real JWT read-only inbox references resolve invoice/order/AB/receipt/collective receipt, all invoice projects plus company orders; foreign targets remain unavailable, metadata has no costs and USER project-cost permission stays denied.');
  try {
    await db.user.update({ where: { id: actorId }, data: { role: 'GUEST' } }); assert.equal((await search()).status, 403, 'search: changed guest role');
  } finally { await db.user.update({ where: { id: actorId }, data: { role: actor.role } }); }
  for (const invalid of ['limit=101', 'status=INVALID', 'cursor=invalid', 'organizationId=company-b', 'query=a&query=b']) assert.equal((await search(invalid)).status, 400, `search: reject ${invalid}`);
  const deliveryResponse = await search('kind=DELIVERY_NOTE'); assert.equal(deliveryResponse.status, 200); const deliveryPage = (await deliveryResponse.json()).data;
  assert.equal(deliveryPage.page.total, 3); assert.equal(deliveryPage.items.filter((item: any) => item.documentType === 'SUPPLIER_DELIVERY_NOTE').length, 2);
  assert.equal(deliveryPage.items.filter((item: any) => item.documentType === 'DELIVERY_NOTE').length, 1);
  const linkedDelivery = (await (await search('kind=DELIVERY_NOTE&status=LINKED&query=Lieferschein')).json()).data;
  assert.equal(linkedDelivery.page.total, 2); assert(linkedDelivery.items.every((item: any) => item.documentType === 'SUPPLIER_DELIVERY_NOTE'));
  const otherPage = (await (await search('kind=other')).json()).data; assert(otherPage.items.every((item: any) => !['DELIVERY_NOTE', 'SUPPLIER_DELIVERY_NOTE'].includes(item.documentType)));
  const deliveryIds = new Set<string>(); let deliveryCursor: string | null = null;
  do {
    const params = new URLSearchParams({ kind: 'DELIVERY_NOTE', limit: '1', ...(deliveryCursor ? { cursor: deliveryCursor } : {}) });
    const response = await search(params.toString()); assert.equal(response.status, 200); const data = (await response.json()).data;
    assert.equal(data.page.total, 3); assert(!deliveryIds.has(data.items[0].id)); deliveryIds.add(data.items[0].id); deliveryCursor = data.page.nextCursor;
  } while (deliveryCursor);
  assert.equal(deliveryIds.size, 3);
  console.log('PASS: real tenant-scoped delivery-note search/filter includes pending and booked stored types, combines LINKED/translated query, excludes them from other, and paginates the combined type group without duplicate metadata.');
  for (const query of ['Sondertreffer', '%', '_']) {
    const response = await search(new URLSearchParams({ query }).toString()); assert.equal(response.status, 200, `search: literal ${query} status`);
    const result = (await response.json()).data; assert.equal(result.page.total, 1, `search: literal ${query} count`); assert.equal(result.items[0].fileName, oldName, `search: literal ${query} filename`);
    assert(!('content' in result.items[0]) && !('extraction' in result.items[0]), 'Search metadata must not expose original bytes or extraction payloads');
  }
  const firstResponse = await search('limit=17'); assert.equal(firstResponse.status, 200); const first = (await firstResponse.json()).data;
  assert.equal(first.page.total, 225); const ids = new Set(first.items.map((item: any) => item.id));
  const nextAtStart = first.page.nextCursor; assert(nextAtStart);
  assert.equal((await search(new URLSearchParams({ limit: '17', query: 'anders', cursor: nextAtStart }).toString())).status, 400);
  await db.documentInboxItem.create({ data: { organizationId: 'company-a', fileName: 'Neuer-Beleg-waehrend-Blaettern.step', mimeType: 'model/step', documentType: 'CAD_STEP', byteSize: 3, content: Buffer.from('lab'), sha256: 'c'.repeat(64), createdBy: 'ui-lab', receivedAt: new Date('2027-01-01T00:00:00Z') } });
  let cursor = nextAtStart;
  while (cursor) {
    const response = await search(new URLSearchParams({ limit: '17', cursor }).toString()); assert.equal(response.status, 200); const result = (await response.json()).data;
    for (const item of result.items) { assert(!ids.has(item.id), 'Stable timestamp/id pagination must not duplicate equal-date records'); assert.notEqual(item.fileName, 'Privat-Fremdfirma.pdf'); ids.add(item.id); }
    cursor = result.page.nextCursor;
  }
  assert.equal(ids.size, 225, 'Inserting a newer record must not shift or duplicate the original continuation');
  const legacy = await fetch(`${base}/api/procurement/document-inbox`, { headers: { Authorization: `Bearer ${token}` } }); assert.equal(legacy.status, 200);
  const oldList = (await legacy.json()).data; assert.equal(oldList.length, 200); assert(!oldList.some((item: any) => item.fileName === oldName));
  console.log('PASS: real JWT server inbox search finds older-than-200 documents, treats %/_ literally, rejects invalid queries/guest/forged tenant authority and paginates equal timestamps without duplicates after a newer insertion; metadata only.');
  // Layout fixtures only, after the disposable database assertion above. No hosted tenant.
  for (const status of ['SENT', 'PAID', 'CANCELLED', 'DRAFT']) await db.invoice.create({ data: {
    id: `ui-invoice-${status.toLowerCase()}`, organizationId: 'company-a', projectId: status === 'SENT' ? 'ui-overview-project' : 'personal-project-company-a', customerId: 'personal-customer-company-a',
    number: status === 'SENT' ? 'RE-UI-UEBERSICHT' : `RE-UI-${status}`, status, currency: 'EUR', issueDate: new Date('2026-10-01'), dueDate: new Date('2026-10-20'), subtotalAmount: '155.93', taxAmount: '29.63', totalAmount: '185.56',
    issuerSnapshot: { name: 'Synthetischer Aussteller', street: 'Laborstraße 1', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'Labor-keine-echte-Steuernummer' },
    customerSnapshot: { name: 'Synthetischer Kunde', address: { street: 'Laborweg 2', postalCode: '34117', city: 'Kassel', countryCode: 'DE' }, ...(status === 'SENT' ? { customerOrderNumber: 'BE-UI-KUNDE', customerReference: `Bauleiter Layoutlabor ${'LangeReferenz'.repeat(8)}` } : {}) },
    items: { create: { description: 'Synthetische Layoutleistung, keine echte Abrechnung', quantity: 1, unit: 'Psch.', unitPrice: '155.93', taxRate: 19 } },
  } });
  // Additional presentation fixtures, still inside the asserted disposable database.
  await db.quote.create({ data: { id: 'ui-quote-edit', organizationId: 'company-a', customerId: 'personal-customer-company-a', number: 'AN-UI-EDIT', status: 'DRAFT', currency: 'EUR', totalAmount: 220, validUntil: new Date('2026-12-31'),
    items: { create: [
      { id: 'ui-quote-edit-line-1', position: 1, description: 'Synthetischer Leistungsumfang nach Zeichnung.\n'.repeat(100).slice(0, 4000), quantity: 2, unit: 'm', unitPrice: 100, metadata: { positionTitle: 'Erste Laborposition', quoteContext: { projectName: `Angebotsbearbeitung – ${'LangerProjektname'.repeat(8)}`, approvalStatus: 'draft' }, calculationReference: { laboratory: true } } },
      { id: 'ui-quote-edit-line-2', position: 2, description: 'Zweite synthetische Position, keine echte Leistung', quantity: 1, unit: 'Std.', unitPrice: 20, metadata: { positionTitle: 'Zweite Laborposition' } },
    ] },
  } });
  // They are not evidence of approval/signing/billing or a substitute for the domain API tests.
  const { chainHash, quoteContentHash } = await import('../services/invoice-service/src/domain/customerOrderConfirmation');
  const issuer = { name: 'Synthetischer Aussteller', street: 'Laborstraße 1', postalCode: '34117', city: 'Kassel', countryCode: 'DE', taxNumber: 'Labor-keine-echte-Steuernummer' };
  const customer = { id: 'personal-customer-company-a', number: 'K-UI-LABOR', name: 'Kundenfirma im Layoutlabor GmbH', address: { street: 'Laborweg 2', postalCode: '34117', city: 'Kassel', countryCode: 'DE' } };
  for (const status of ['DRAFT', 'CONFIRMED', 'INVOICED']) {
    const lower = status.toLowerCase();
    const projectName = status === 'DRAFT' ? `Auftrag ${'LangerVorhabenName'.repeat(7)}` : `Auftragslabor ${status}`;
    const quote = await db.quote.create({ data: { id: `ui-ab-quote-${lower}`, organizationId: 'company-a', customerId: customer.id, number: `AN-UI-${status}`, status: 'APPROVED', currency: 'EUR', totalAmount: 100,
      items: { create: { position: 1, description: 'Synthetische Layoutleistung – keine echte Beauftragung', quantity: 1, unit: 'Psch.', unitPrice: 100, metadata: { projectName } } },
    }, include: { items: { orderBy: { position: 'asc' } } } });
    const project = await db.project.create({ data: { id: `ui-ab-project-${lower}`, quoteId: quote.id, organizationId: 'company-a', customerId: customer.id, number: `BV-UI-AB-${status}`, name: projectName } });
    if (status === 'INVOICED') await db.invoice.create({ data: { id: 'ui-ab-invoice', organizationId: 'company-a', projectId: project.id, customerId: customer.id, number: 'RE-UI-AB', status: 'DRAFT', issueDate: new Date('2026-10-18'), dueDate: new Date('2026-11-01'), subtotalAmount: 100, taxAmount: 19, totalAmount: 119, issuerSnapshot: issuer, customerSnapshot: customer,
      items: { create: { description: 'Synthetische Layoutleistung', quantity: 1, unit: 'Psch.', unitPrice: 100, taxRate: 19 } },
    } });
    const snapshot = { schemaVersion: 1, quote: { id: quote.id, number: quote.number, updatedAt: quote.updatedAt.toISOString(), projectName }, issuer, customer, deliveryAddress: status === 'DRAFT' ? { street: 'Abweichender Baustellenweg 8', postalCode: '34225', city: 'Baunatal', countryCode: 'DE' } : null,
      issueDate: '2026-10-18', deliveryDate: '2026-11-01', paymentTerms: '14 Tage netto', deliveryTerms: 'Nach Vereinbarung', currency: 'EUR', taxTreatment: 'STANDARD', taxRate: '19', taxNote: null, subtotalAmount: '100.00', taxAmount: '19.00', totalAmount: '119.00',
      ...(status === 'DRAFT' ? { customerOrderNumber: 'BE-KUNDE-LAYOUT', customerReference: `Bauleiter Layoutlabor ${'LangeKundenreferenz'.repeat(6)}` } : {}),
      lines: [{ position: 1, title: 'Layoutleistung – gespeicherte Positionsüberschrift', description: status === 'DRAFT' ? 'Nur synthetische Sichtprüfung, keine echte Leistung.\n'.repeat(100).slice(0, 4000) : 'Nur synthetische Sichtprüfung, keine echte Leistung.', quantity: '1', unit: 'Psch.', unitPrice: '100.00', taxRate: '19', netAmount: '100.00' }],
    };
    await db.customerOrderConfirmation.create({ data: { id: `ui-ab-${lower}`, organizationId: 'company-a', quoteId: quote.id, customerId: customer.id, projectId: project.id, number: `AB-UI-${status}`, status,
      snapshot, snapshotHash: chainHash(snapshot), sourceHash: quoteContentHash(quote), idempotencyKey: `ui-ab-${lower}`, requestHash: chainHash({ laboratory: lower }), createdBy: actorId,
      ...(status === 'DRAFT' ? {} : { confirmedAt: new Date('2026-10-18'), confirmedBy: actorId }), ...(status === 'INVOICED' ? { invoiceId: 'ui-ab-invoice', invoicedAt: new Date('2026-10-18'), invoiceRequestHash: chainHash({ laboratory: 'invoice' }) } : {}),
    } });
  }
  // Tiny image is a synthetic layout marker, never an actual customer's signature.
  const layoutMarker = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  for (const stage of ['DRAFT', 'CONFIRMED', 'PRICED', 'INVOICED', 'CANCELLED']) await db.workSheet.create({ data: {
    id: `ui-worksheet-${stage.toLowerCase()}`, organizationId: 'company-a', customerId: customer.id,
    projectId: stage === 'DRAFT' ? 'ui-overview-project' : stage === 'INVOICED' ? 'ui-ab-project-invoiced' : 'personal-project-company-a', number: `AZ-UI-${stage}`,
    status: stage === 'PRICED' ? 'CONFIRMED' : stage, workDate: new Date('2026-10-18'), technicianName: stage === 'DRAFT' ? 'Monteur Layoutlabor' : `Monteur ${stage}`,
    serviceLocation: stage === 'DRAFT' ? 'Baustellenweg 7\n34117 Kassel' : '', customerContact: stage === 'DRAFT' ? 'Frau Kundenkontakt' : '', notes: 'Nur interner Laborhinweis – nicht im Kundenbeleg', issuerSnapshot: issuer, customerSnapshot: customer,
    ...(['CONFIRMED', 'PRICED', 'INVOICED'].includes(stage) ? { confirmedAt: new Date('2026-10-18'), confirmedBy: actorId, customerConfirmedName: 'Synthetische Layoutmarke – keine Kundenunterschrift', customerSignature: layoutMarker, customerSignatureMimeType: 'image/png', customerSignatureSha256: createHash('sha256').update(layoutMarker).digest('hex') } : {}),
    ...(stage === 'PRICED' || stage === 'INVOICED' ? { pricedAt: new Date('2026-10-18'), pricedBy: actorId } : {}), ...(stage === 'INVOICED' ? { invoiceId: 'ui-ab-invoice', invoicedAt: new Date('2026-10-18'), invoicedBy: actorId } : {}),
    lines: { create: { position: 1, type: 'REPAIR', description: `Synthetischer Langtext: ${'Tür neu ausrichten und Funktion prüfen. '.repeat(25)}`, quantity: '2.5', unit: 'Std.', unitPrice: '88.1234', taxRate: 19, metadata: { positionTitle: 'Türreparatur im Layoutlabor' } } },
  } });
  // Catalog layout-only fixtures, under the disposable database guard above.
  for (const [code, type, active, costPrice] of [['KAT-UI-MATERIAL', 'MATERIAL', true, null], ['KAT-UI-LOHN', 'LABOR', true, '35.1234'], ['KAT-UI-ALT', 'TRAVEL', false, '0']] as const) await db.commercialPositionTemplate.create({ data: {
    id: `ui-catalog-${type.toLowerCase()}`, organizationId: 'company-a', code, type, active,
    name: type === 'MATERIAL' ? `Stahlprofil – ${'LangerKatalogname'.repeat(6)}` : `Synthetische ${type}`, positionTitle: type === 'MATERIAL' ? 'Zuschnitt nach Zeichnung' : 'Synthetische Leistung',
    description: type === 'MATERIAL' ? `Volltextsuchtreffer\n${'Langer Belegtext ohne private Kosten.\n'.repeat(120)}`.slice(0, 4000) : 'Synthetische Laborleistung', category: type === 'MATERIAL' ? 'Metallbau' : 'Labor',
    unit: type === 'MATERIAL' ? 'kg' : type === 'LABOR' ? 'Std.' : 'km', unitPrice: '0.5678', costPrice, costNote: 'Privater Einkaufspreis im Labor', taxRate: 19,
  } });
  const workerCatalog = await fetch(`${base}/api/invoices/position-templates?includeInactive=true`, { headers: { Authorization: `Bearer ${userToken}` } }); assert.equal(workerCatalog.status, 200);
  const workerCatalogData = (await workerCatalog.json()).data; assert(workerCatalogData.length >= 3);
  for (const entry of workerCatalogData) { assert.equal(entry.canManagePricing, false); for (const key of ['unitPrice', 'costPrice', 'costNote', 'taxRate']) assert(!(key in entry)); }
  console.log('PASS: real local USER catalog projection omits prices, costs and private notes; catalog layout fixtures do not grant commercial rights.');
  const workerSheets = await fetch(`${base}/api/invoices/work-sheets`, { headers: { Authorization: `Bearer ${userToken}` } }); assert.equal(workerSheets.status, 200);
  const workerData = (await workerSheets.json()).data; assert(workerData.length >= 5);
  for (const sheet of workerData) { assert.equal(sheet.canManagePricing, false); assert(!('netAmount' in sheet)); for (const line of sheet.lines) for (const key of ['unitPrice', 'taxRate', 'netAmount']) assert(!(key in line)); }
  const workerOrders = await fetch(`${base}/api/invoices/customer-order-confirmations`, { headers: { Authorization: `Bearer ${userToken}` } }); assert.equal(workerOrders.status, 403);
  console.log('PASS: actual local USER sees price-free worksheet projections and cannot read commercial customer confirmations. Synthetic layout fixtures are not a business approval/signature proof.');
  // Intentional single-draft lab write is isolated from the read-only tour below.
  await rehearseInvoiceCreation({ page, expect, db, directory, desktop, rendererOrigin });
  const before = { projects: await db.project.count(), quotes: await db.quote.count(), inbox: await db.documentInboxItem.count(), emails: await db.documentInboxEmail.count() };
  const commercialSnapshot = async () => JSON.stringify(await Promise.all([
    db.purchaseOrder.findMany({ orderBy: { id: 'asc' }, select: { id: true, status: true, version: true, updatedAt: true } }),
    db.supplierInvoice.findMany({ orderBy: { id: 'asc' }, select: { id: true, status: true, version: true, updatedAt: true } }),
    db.goodsReceipt.count(), db.supplierInvoiceOrderAllocation.count(), db.supplierInvoiceAncillaryCostAllocation.count(), db.procurementAuditEvent.count(),
  ]));
  const commercialBefore = await commercialSnapshot();
  const mutations: string[] = [];
  const localDeliveryRequests: string[] = [];
  const pending = new Set<unknown>();
  const onRequest = (request: any) => {
    const path = new URL(request.url()).pathname;
    if (!path.startsWith('/api/')) return;
    if (path.includes('/delivery/projects/PRJ-001/')) localDeliveryRequests.push(path);
    pending.add(request);
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) && !path.startsWith('/api/auth/')) mutations.push(`${request.method()} ${path}`);
  };
  const onFinished = (request: unknown) => pending.delete(request);
  page.on('request', onRequest); page.on('requestfinished', onFinished); page.on('requestfailed', onFinished);
  const routes: Record<string, string> = { dashboard: 'Ihre Firma in Zahlen', projects: 'Projekte', quotes: 'Angebote', invoices: 'Buchhaltung & Leistungen', calendar: 'Zentrale Terminplanung', operations: 'Einkauf und Lieferungen', customers: 'Kunden', documents: 'Dokumente', settings: 'Einstellungen', team: 'Team & Benutzer', 'access-control': 'Team & Benutzer' };
  let navigation: string[] | undefined;
  let workspaceBrand: string | undefined;
  for (const [route, heading] of Object.entries(routes)) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`${rendererOrigin}/#/${route}`);
    await expect(page.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible();
    if (route === 'dashboard') {
      await expect(page.getByText('Fakturiert netto', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Agenda erneut laden' })).toHaveCount(0);
    }
    await expect.poll(() => pending.size).toBe(0);
    if (route === 'projects') await rehearseProjectOverview({ page, expect, db, directory });
    if (route === 'quotes') await rehearseQuoteDraftEditor({ page, expect, db, directory });
    if (route === 'invoices') { await rehearseInvoiceOverview({ page, expect, db, directory, desktop }); await rehearseServiceOverview({ page, expect, db, directory, desktop }); await rehearseCatalogOverview({ page, expect, db, directory }); }
    if (route === 'customers') {
      const customers = await db.businessPartner.findMany({ where: { organizationId: 'company-a', status: 'ACTIVE', roles: { has: 'CUSTOMER' } } });
      assert(customers.length > 0, 'The tour must have real central customer fixtures');
      for (const customer of customers) await expect(page.getByRole('article', { name: `Kunde ${customer.number}`, exact: true })).toBeVisible();
      await expect(page.getByLabel('Zentrale Kunden suchen')).toBeVisible();
      await expect(page.getByText('Lokale Einträge auf diesem Gerät.', { exact: false })).toHaveCount(0);
      const first = customers[0]; await page.getByLabel('Zentrale Kunden suchen').fill(first.number);
      await expect(page.getByRole('article', { name: `Kunde ${first.number}`, exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Suche leeren', exact: true }).click();
    }
    if (route === 'documents') {
      await expect(page.getByText('Zentraler Dokumenteneingang', { exact: true })).toBeVisible();
      await expect(page.getByText('Geladen: 50 · Treffer beim letzten Abruf: 226', { exact: true })).toBeVisible();
      await expect(page.getByRole('article', { name: 'Dokument Privat-Fremdfirma.pdf', exact: true })).toHaveCount(0);
      await page.getByLabel('Dokumente suchen', { exact: true }).fill('LIEFERANT@EXAMPLE.TEST');
      await expect(page.getByText('Geladen: 5 · Treffer beim letzten Abruf: 5', { exact: true })).toBeVisible();
      await page.getByLabel('Dokumentenstatus', { exact: true }).selectOption('REVIEW_REQUIRED');
      await page.getByLabel('Dokumentart filtern', { exact: true }).selectOption('SUPPLIER_INVOICE');
      await expect(page.getByText('Geladen: 1 · Treffer beim letzten Abruf: 1', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Serverdaten aktualisieren', exact: true }).click();
      await expect(page.getByText('Geladen: 1 · Treffer beim letzten Abruf: 1', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Dokumente suchen', { exact: true })).toHaveValue('LIEFERANT@EXAMPLE.TEST');
      await expect(page.getByLabel('Dokumentenstatus', { exact: true })).toHaveValue('REVIEW_REQUIRED');
      await expect(page.getByLabel('Dokumentart filtern', { exact: true })).toHaveValue('SUPPLIER_INVOICE');
      const invoice = page.getByRole('article', { name: `Dokument ${fixtureNames[0]}`, exact: true });
      await expect(invoice.getByRole('button', { name: 'Erkannte Daten prüfen', exact: true })).toBeVisible();
      await expect(invoice.getByRole('button', { name: 'Original herunterladen', exact: true })).toBeHidden();
      await invoice.getByText('Details & weitere Aktionen', { exact: true }).click();
      await expect(invoice.getByRole('button', { name: 'Original herunterladen', exact: true })).toBeVisible();
      await expect(invoice.getByText('Auslesewert: 90 % · keine fachliche Freigabe', { exact: true })).toBeVisible();
      await page.getByLabel('Dokumente suchen', { exact: true }).fill('Kein passender Beleg');
      await expect(page.getByText(/Keine Dokumente passen zu diesen Filtern/)).toBeVisible();
      await expect(page.getByText('Noch keine Dokumente eingegangen.', { exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: 'Filter zurücksetzen', exact: true }).click();
      await expect(page.getByText('Geladen: 50 · Treffer beim letzten Abruf: 226', { exact: true })).toBeVisible();
      for (const loaded of [100, 150, 200, 226]) {
        await page.getByRole('button', { name: 'Weitere Dokumente laden', exact: true }).click();
        await expect(page.getByText(`Geladen: ${loaded} · Treffer beim letzten Abruf: 226`, { exact: true })).toBeVisible();
      }
      await expect(page.getByRole('button', { name: 'Weitere Dokumente laden', exact: true })).toHaveCount(0);
      await expect(page.getByRole('article', { name: `Dokument ${oldName}`, exact: true })).toBeVisible();
      await page.getByLabel('Dokumente suchen', { exact: true }).fill('Sondertreffer');
      await expect(page.getByText('Geladen: 1 · Treffer beim letzten Abruf: 1', { exact: true })).toBeVisible();
      await expect(page.getByRole('article', { name: `Dokument ${oldName}`, exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Filter zurücksetzen', exact: true }).click();
      await expect(page.getByText('Geladen: 50 · Treffer beim letzten Abruf: 226', { exact: true })).toBeVisible();
      await invoice.getByText('Details & weitere Aktionen', { exact: true }).click();
      await page.getByLabel('Dokumentart filtern', { exact: true }).selectOption('DELIVERY_NOTE');
      await expect(page.getByText('Geladen: 3 · Treffer beim letzten Abruf: 3', { exact: true })).toBeVisible();
      await expect(page.getByRole('article')).toHaveCount(3);
      for (const name of ['Belegketten-Nachweis-2.pdf', 'Belegketten-Nachweis-3.pdf']) {
        const receipt = page.getByRole('article', { name: `Dokument ${name}`, exact: true });
        await expect(receipt.getByText('Lieferschein', { exact: true })).toBeVisible(); await expect(receipt.getByRole('button', { name: 'Beleg & Projektbezug', exact: true })).toBeVisible();
        await expect(receipt.getByRole('button', { name: 'Als Lieferschein prüfen', exact: true })).toHaveCount(0);
      }
      const pendingDelivery = page.getByRole('article', { name: 'Dokument Lieferschein-offen-Labor.pdf', exact: true });
      await expect(pendingDelivery.getByRole('button', { name: 'Als Lieferschein prüfen', exact: true })).toBeVisible();
      await expect(pendingDelivery.getByRole('button', { name: 'Bestellung / Lieferanten-AB prüfen', exact: true })).toHaveCount(0);
      await page.getByLabel('Dokumentenstatus', { exact: true }).selectOption('LINKED');
      await page.getByLabel('Dokumente suchen', { exact: true }).fill('LIEFERSCHEIN');
      await expect(page.getByText('Geladen: 2 · Treffer beim letzten Abruf: 2', { exact: true })).toBeVisible();
      await page.setViewportSize({ width: 390, height: 1000 }); await page.getByRole('article').first().scrollIntoViewIfNeeded();
      const deliveryBounds = await page.getByLabel('Zentraler Dokumenteneingang', { exact: true }).evaluate((element: HTMLElement) => ({ width: element.clientWidth, contentWidth: element.scrollWidth,
        clipped: Array.from(element.querySelectorAll('button,select,input,summary')).filter(node => node.getClientRects().length > 0).filter(node => node.getBoundingClientRect().left < -1 || node.getBoundingClientRect().right > innerWidth + 1).map(node => node.getAttribute('aria-label') || node.textContent),
      }));
      assert(deliveryBounds.contentWidth <= deliveryBounds.width + 1); assert.deepEqual(deliveryBounds.clipped, []);
      await page.screenshot({ path: resolve(directory, 'document-delivery-filter-390.png') });
      await page.getByLabel('Dokumentart filtern', { exact: true }).selectOption('other');
      await expect(page.getByText(/Keine Dokumente passen zu diesen Filtern/)).toBeVisible();
      await page.getByRole('button', { name: 'Filter zurücksetzen', exact: true }).click();
      for (const name of ['Abgelehnt-Labor.pdf', 'Verarbeitung-Labor.pdf']) {
        await page.getByLabel('Dokumente suchen', { exact: true }).fill(name);
        await expect(page.getByText('Geladen: 1 · Treffer beim letzten Abruf: 1', { exact: true })).toBeVisible();
        const blocked = page.getByRole('article', { name: `Dokument ${name}`, exact: true });
        await expect(blocked.getByRole('button', { name: 'Erkannte Daten prüfen', exact: true })).toHaveCount(0);
        await blocked.getByText('Details & weitere Aktionen', { exact: true }).click();
        await expect(blocked.getByRole('button', { name: 'Original herunterladen', exact: true })).toBeVisible();
        await expect(blocked.getByRole('button', { name: 'Erneut auslesen', exact: true })).toHaveCount(0);
      }
      await page.getByRole('button', { name: 'Filter zurücksetzen', exact: true }).click();
      await expect(page.getByText('Geladen: 50 · Treffer beim letzten Abruf: 226', { exact: true })).toBeVisible();
      await invoice.getByText('Details & weitere Aktionen', { exact: true }).click();
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 1000 });
        const linked = page.getByRole('article', { name: `Dokument ${fixtureNames[3]}`, exact: true });
        await expect(linked.getByRole('button', { name: 'Erkannte Daten prüfen', exact: true })).toHaveCount(0);
        await linked.getByRole('button', { name: 'Beleg & Projektbezug', exact: true }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByText('Eingangsrechnung · ER-BELEGBEZUG', { exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Serverdaten aktualisieren', exact: true, includeHidden: true })).toBeDisabled();
        await expect(dialog.getByText('BV-BELEGBEZUG · Zweites Bauvorhaben im Beleglabor', { exact: true })).toBeVisible();
        await expect(dialog.getByText('Firmenbestellung · keinem Bauvorhaben zugeordnet', { exact: true })).toBeVisible();
        assert.equal(await dialog.getByRole('button', { name: /^Einkaufs-Nachkalkulation ·/ }).count(), 2);
        const geometry = await dialog.evaluate((element: HTMLElement) => ({ viewport: innerWidth, left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right,
          clipped: Array.from(element.querySelectorAll('button')).filter(node => node.getClientRects().length > 0).filter(node => node.getBoundingClientRect().left < -1 || node.getBoundingClientRect().right > innerWidth + 1).map(node => node.textContent),
        }));
        assert(geometry.left >= -1 && geometry.right <= geometry.viewport + 1, 'Reference dialog must fit the window'); assert.deepEqual(geometry.clipped, [], 'Reference actions must remain inside the window');
        await page.screenshot({ path: resolve(directory, `document-project-links-${width}.png`) });
        await dialog.getByRole('button', { name: 'Einkaufs-Nachkalkulation · SELF-company-a', exact: true }).click();
        await expect(dialog.getByText('Freigegebene Einkaufs-Istkosten', { exact: true }).locator('..')).toContainText('220,00');
        await expect(dialog.getByText('Gemeinsame Rüstkosten im Labor', { exact: true })).toBeVisible();
        await page.screenshot({ path: resolve(directory, `document-project-costs-${width}.png`) });
        await dialog.getByRole('button', { name: 'Zurück zum Belegbezug', exact: true }).click();
        await expect(dialog.getByText('Eingangsrechnung · ER-BELEGBEZUG', { exact: true })).toBeVisible();
        await dialog.getByRole('button', { name: 'Schließen', exact: true }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page.getByRole('article', { name: `Dokument ${fixtureNames[4]}`, exact: true }).getByText('Belegart festlegen & Details', { exact: true }).click();
      const filenameSizes = await page.getByRole('article').locator('h3').evaluateAll((nodes: HTMLElement[]) => nodes.map(node => parseFloat(getComputedStyle(node).fontSize)));
      assert(filenameSizes.length === 50 && filenameSizes.every(size => size <= 18), 'Document filenames must use compact text rather than global oversized h3 styles');
      await expect(page.getByText('· Quarantäne vorhanden', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Originalmail (.eml)', exact: true })).toBeHidden();
      await page.getByText('Original-E-Mails (2)', { exact: false }).click();
      await expect(page.getByText('Unsicherer Anhang im Labor', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Originalmail (.eml)', exact: true })).toHaveCount(1);
      await expect(page.getByRole('button', { name: 'Serverdaten aktualisieren', exact: true })).toBeEnabled();
      for (const text of ['Bestellungen gesamt', 'Gebuchte Wareneingänge', 'Eingang aktualisieren', 'Serverbestand neu laden']) await expect(page.getByText(text, { exact: true })).toHaveCount(0);
      await expect(page.getByRole('alert')).toHaveCount(0);
    }
    const currentBrand = await page.locator('[data-sidebar="header"] a').first().innerText();
    if (workspaceBrand) assert.equal(currentBrand, workspaceBrand, `${route}: company branding must not change between departments`);
    else workspaceBrand = currentBrand;
    await expect(page.getByLabel('Suchen', { exact: true })).toHaveCount(1);
    const links = await page.locator('[data-sidebar="content"] a').evaluateAll((nodes: HTMLAnchorElement[]) => nodes.map(node => node.getAttribute('href')).sort());
    if (navigation) assert.deepEqual(links, navigation, `${route}: navigation must not change between departments`);
    else navigation = links;
    if (['projects', 'quotes'].includes(route)) {
      const name = route === 'projects' ? 'Neues Projekt' : 'Neues Angebot';
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(1);
      await expect(page.getByRole('tab', { name, exact: true })).toHaveCount(0);
      if (route === 'quotes') await expect(page.getByRole('button', { name: 'Filter', exact: true })).toHaveCount(1);
    }
    await page.getByRole('heading', { level: 1, name: heading, exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: resolve(directory, `${route}-desktop.png`) });
    const desktopSnapshot = await page.evaluate(() => {
      return { actualRoute: location.hash, headings: Array.from(document.querySelectorAll('h1')).filter(node => node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0 && !node.closest('[hidden]')).map(node => node.textContent),
        links: Array.from(document.querySelectorAll('[data-sidebar="content"] a')).filter(node => node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0 && !node.closest('[hidden]')).map(node => ({ label: node.textContent?.trim(), href: node.getAttribute('href') })),
        buttons: Array.from(document.querySelectorAll('button,[role="tab"]')).filter(node => node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0 && !node.closest('[hidden]')).map(node => ({ name: node.getAttribute('aria-label') || node.textContent?.trim(), role: node.getAttribute('role'), y: Math.round(node.getBoundingClientRect().y) })),
        searches: Array.from(document.querySelectorAll('input')).filter(node => node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0 && !node.closest('[hidden]')).filter(node => /such|search|bereich finden/i.test(node.getAttribute('placeholder') || '')).length,
        alerts: Array.from(document.querySelectorAll('[role="alert"]')).map(node => node.textContent?.trim()) };
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('heading', { level: 1, name: heading, exact: true }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: resolve(directory, `${route}-phone.png`) });
    const phone = await page.evaluate(() => ({ width: innerWidth, contentWidth: document.documentElement.scrollWidth }));
    assert(phone.contentWidth <= phone.width + 1, `${route}: page must not overflow on phone`);
    if (route === 'documents') {
      const inbox = page.getByLabel('Zentraler Dokumenteneingang', { exact: true });
      const geometry = await inbox.evaluate((element: HTMLElement) => ({ width: element.clientWidth, contentWidth: element.scrollWidth,
        clipped: Array.from(element.querySelectorAll('input,select,button,summary')).filter(node => node.getClientRects().length > 0).filter(node => node.getBoundingClientRect().left < -1 || node.getBoundingClientRect().right > innerWidth + 1).map(node => node.getAttribute('aria-label') || node.textContent),
      }));
      assert(geometry.contentWidth <= geometry.width + 1, 'Document inbox must not internally overflow'); assert.deepEqual(geometry.clipped, [], 'Document controls and expanded email actions must fit a narrow window');
      await page.getByRole('article', { name: `Dokument ${fixtureNames[0]}`, exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: resolve(directory, 'document-actions-390.png') });
    }
    audit.push({ requestedRoute: route, desktop: desktopSnapshot, phone });
    console.log(`Workspace UI: ${route}, phone overflow ${Math.max(0, phone.contentWidth - phone.width)}px.`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const route of ['projects', 'quotes']) {
    await page.goto(`${rendererOrigin}/#/${route}`);
    const name = route === 'projects' ? 'Neues Projekt' : 'Neues Angebot';
    await page.getByRole('button', { name, exact: true }).click();
    const input = page.getByLabel(route === 'projects' ? 'Projektname' : 'Projektname *', { exact: true });
    const value = `UI-Prüfung ${route} – nicht speichern`;
    await input.fill(value);
    if (route === 'projects') await expect(page.getByLabel('Projektübersicht in Zahlen')).toBeHidden();
    await page.getByRole('button', { name: 'Zur Übersicht', exact: true }).click();
    await expect(input).toBeHidden();
    await page.getByRole('button', { name, exact: true }).click();
    await expect(input).toHaveValue(value);
    await page.screenshot({ path: resolve(directory, `${route}-retained-form.png`) });
    await page.getByRole('button', { name: 'Zur Übersicht', exact: true }).click();
  }
  await page.goto(`${rendererOrigin}/#/operations`);
  await expect(page.getByText('Zentraler, mandantengetrennter Einkaufsbestand.')).toBeVisible();
  const deliveryForm = page.getByLabel('Lieferscheinanlage', { exact: true });
  await expect(deliveryForm).toBeHidden();
  await page.getByRole('button', { name: 'Lieferschein anlegen', exact: true }).click();
  console.log('Delivery UI: waiting for central project/customer choices.');
  const centralProject = await db.project.findFirstOrThrow({ where: { organizationId: 'company-a', archivedAt: null }, select: { id: true, name: true, customerId: true } });
  await expect(deliveryForm.getByRole('option', { name: centralProject.name, exact: true })).toHaveCount(1);
  await deliveryForm.getByLabel('Projekt', { exact: true }).selectOption(centralProject.id);
  console.log('Delivery UI: selected real central project, checking customer and position readiness.');
  await expect(deliveryForm.getByLabel('Kunde', { exact: true })).toHaveValue(centralProject.customerId);
  await expect(deliveryForm.getByRole('button', { name: '1 Position verbindlich erstellen' })).toBeEnabled();
  await deliveryForm.getByLabel('Position 1', { exact: true }).fill('UI-Prüfung – nicht verbindlich erstellen');
  await page.getByRole('button', { name: 'Anlage ausblenden', exact: true }).click();
  await expect(deliveryForm).toBeHidden();
  await page.getByRole('button', { name: 'Lieferschein anlegen', exact: true }).click();
  await expect(deliveryForm.getByLabel('Position 1', { exact: true })).toHaveValue('UI-Prüfung – nicht verbindlich erstellen');
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await deliveryForm.scrollIntoViewIfNeeded();
    const bounds = await page.evaluate(() => ({ viewport: innerWidth, width: document.documentElement.scrollWidth }));
    assert(bounds.width <= bounds.viewport + 1, 'Delivery form must fit the viewport');
    const geometry = await deliveryForm.evaluate((element: HTMLElement) => ({
      width: element.clientWidth, contentWidth: element.scrollWidth,
      clippedFields: Array.from(element.querySelectorAll('input,select,textarea,button')).filter(node => node.getClientRects().length > 0).filter(node => node.getBoundingClientRect().left < -1 || node.getBoundingClientRect().right > innerWidth + 1).map(node => node.getAttribute('aria-label') || node.tagName),
    }));
    assert(geometry.contentWidth <= geometry.width + 1, `Delivery form must not internally overflow at ${width}px`);
    assert.deepEqual(geometry.clippedFields, [], `Delivery fields/actions must not be clipped at ${width}px`);
    await page.screenshot({ path: resolve(directory, `delivery-form-${width}.png`) });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Anlage ausblenden', exact: true }).click();
  assert.deepEqual(localDeliveryRequests, [], 'Central delivery must not request legacy local project IDs');
  assert.deepEqual({ projects: await db.project.count(), quotes: await db.quote.count(), inbox: await db.documentInboxItem.count(), emails: await db.documentInboxEmail.count() }, before);
  assert.equal(await commercialSnapshot(), commercialBefore, 'Reference/cost drilldown must not change commercial revisions, statuses, allocation counts or audit records');
  assert.deepEqual(mutations, [], 'UI inspection must not create, send, approve or delete business records');
  page.off('request', onRequest); page.off('requestfinished', onFinished); page.off('requestfailed', onFinished);
  await writeFile(resolve(directory, 'audit.json'), JSON.stringify(audit, null, 2));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${rendererOrigin}/#/operations`);
  await expect(page.getByText('Zentraler, mandantengetrennter Einkaufsbestand.')).toBeVisible();
  console.log('PASS: 11 workspace routes, consistent navigation/branding, real central customer records/search and document inbox without local fallback/duplicate purchasing actions, single creation actions, retained unsaved forms, central delivery project/customer selection with no local PRJ-001 request, no phone/form overflow and no business mutations; actual local JWT/services, no mocked responses.');
}
