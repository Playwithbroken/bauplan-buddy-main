import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

async function captureInstalledDownload(desktop: any, path: string, trigger: () => Promise<void>) {
  // Electron exposes native session downloads, not Chromium's Playwright page event.
  await desktop.evaluate(({ BrowserWindow }: any, savePath: string) => {
    const session = BrowserWindow.getAllWindows().find((window: any) => !window.isDestroyed()).webContents.session;
    (globalThis as any).__maintenanceDownload = { state: 'waiting' };
    session.once('will-download', (_event: any, item: any) => {
      const filename = item.getFilename();
      item.setSavePath(savePath);
      item.once('done', (_event: any, state: string) => {
        (globalThis as any).__maintenanceDownload = { state, filename };
      });
    });
  }, path);
  await trigger();
  for (let i = 0; i < 150; i++) {
    const result = await desktop.evaluate(() => (globalThis as any).__maintenanceDownload);
    if (result.state !== 'waiting') { console.log(`Native maintenance download state: ${result.state}`); assert.equal(result.state, 'completed'); return result.filename as string; }
    await new Promise(done => setTimeout(done, 200));
  }
  throw new Error('native_download_timeout');
}

export async function testInstalledMaintenance(page: any, desktop: any, origin: string, root: string, profile: string, expect: any) {
  const settings = `${origin}/#/settings`;
  const heading = 'Synthetic Maintenance GmbH\nTestweg 12\n12345 Teststadt';
  await page.goto(settings);
  await mkdir(resolve(root, 'output/pdf/installed-maintenance'), { recursive: true });
  await page.screenshot({ path: resolve(root, 'output/pdf/installed-maintenance/settings-diagnostic.png'), fullPage: true });
  console.log('Maintenance stage: settings loaded, editing local letterhead.');
  await page.getByLabel('Briefkopf für Drucklayout').fill(heading);
  await page.getByLabel('Brieffuß für Drucklayout').fill('Synthetischer Test - keine echte Firma');
  await page.getByLabel('Ausrichtung für Drucklayout').selectOption('portrait');
  console.log('Maintenance stage: layout changed, requesting backup download.');
  const exportBackup = async (filename: string) => {
    const path = resolve(profile, filename);
    const suggested = await captureInstalledDownload(desktop, path, () => page.getByRole('button', { name: /^(Lokale )?Daten sichern$/ }).click());
    assert(suggested.includes('bauplan-buddy-beta-backup'));
    return { path, json: JSON.parse(await readFile(path, 'utf8')) };
  };
  const before = await exportBackup('maintenance-before.json');
  console.log('Maintenance stage: local backup downloaded.');
  assert.equal(before.json.printSettings.letterhead, heading);
  assert.equal(before.json.printSettings.orientation, 'portrait');
  await page.getByLabel('Datensicherung auswählen').setInputFiles({
    name: 'synthetic-invalid-backup.json', mimeType: 'application/json', buffer: Buffer.from('{not-json'),
  });
  await expect(page.getByLabel('Datensicherung auswählen')).toHaveAttribute('data-last-import-name', 'synthetic-invalid-backup.json');
  await expect(page.getByLabel('Briefkopf für Drucklayout')).toHaveValue(heading);
  const rejected = await exportBackup('maintenance-after-invalid.json');
  assert.deepEqual(rejected.json.store, before.json.store);
  assert.deepEqual(rejected.json.printSettings, before.json.printSettings);
  assert.deepEqual(rejected.json.auditJournal, before.json.auditJournal);
  console.log('PASS: malformed backup does not replace local store, layout or audit journal.');
  await page.getByLabel('Briefkopf für Drucklayout').fill('Synthetic changed setting');
  await page.getByLabel('Ausrichtung für Drucklayout').selectOption('landscape');
  const reload = page.waitForEvent('load');
  page.once('dialog', async (dialog: any) => {
    assert(dialog.message().includes('Datensicherung einspielen'));
    await dialog.accept();
  });
  await page.getByLabel('Datensicherung auswählen').setInputFiles(before.path);
  await reload;
  await page.goto(settings);
  await expect(page.getByLabel('Briefkopf für Drucklayout')).toHaveValue(heading);
  await expect(page.getByLabel('Ausrichtung für Drucklayout')).toHaveValue('portrait');
  const after = await exportBackup('maintenance-after.json');
  for (const key of ['store', 'printSettings', 'billingProfile', 'calculationProfile', 'numbering', 'auditJournal', 'bankTransactions']) {
    assert.deepEqual(after.json[key], before.json[key], `local backup roundtrip differs: ${key}`);
  }
  console.log('PASS: installed local backup export/restore preserves local store, layout, billing/calculation settings, numbering, audit and bank records; not a central backup.');

  const previewPending = desktop.waitForEvent('window');
  await page.getByRole('button', { name: 'Drucklayout-Vorschau öffnen' }).click();
  const preview = await previewPending;
  try {
    await preview.waitForLoadState('domcontentloaded');
    assert.equal(await preview.evaluate(() => typeof (window as any).desktop), 'undefined');
    await expect(preview.getByText('Synthetic Maintenance GmbH', { exact: false }).first()).toBeVisible();
    await preview.evaluate(() => { window.print = () => { document.body.dataset.printTriggered = 'true'; }; });
    await preview.getByRole('button', { name: 'Drucker-Einstellungen öffnen' }).click();
    await expect(preview.locator('body')).toHaveAttribute('data-print-triggered', 'true');
  } finally { await preview.close(); }
  console.log('PASS: installed print preview has no privileged desktop API; print button invokes window.print (no physical printer test).');

  const output = resolve(root, 'output/pdf/installed-maintenance');
  await mkdir(output, { recursive: true });
  for (const orientation of ['portrait', 'landscape']) {
    await page.goto(settings);
    await page.getByLabel('Ausrichtung für Drucklayout').selectOption(orientation);
    await page.goto(`${origin}/#/operations`);
    const path = resolve(output, `synthetic-order-${orientation}.pdf`);
    const suggested = await captureInstalledDownload(desktop, path, () => page.getByRole('button', { name: 'Bestellung als PDF', exact: true }).click());
    assert(suggested.endsWith('.pdf'));
    const bytes = await readFile(path);
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
    console.log(`PASS: installed central purchase order PDF downloaded (${orientation}); pending visual QA.`);
  }
}
