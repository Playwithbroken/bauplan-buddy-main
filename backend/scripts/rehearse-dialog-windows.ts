import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

/** Real dialog/typed-draft UI over the existing disposable auth/database lab. */
export async function rehearseDialogWindows({ page, expect, db, root, rendererOrigin }: { page: any; expect: any; db: any; root: string; rendererOrigin: string }) {
  await page.goto(`${rendererOrigin}/#/invoices`);
  await page.getByRole('tab', { name: 'Arbeitszettel', exact: true }).click();
  await page.getByRole('button', { name: 'Neuer Arbeitszettel', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Neuer Arbeitszettel', exact: true });
  await expect(dialog).toBeVisible();
  console.log('Window check: worksheet form opened');
  await page.setViewportSize({ width: 1440, height: 1100 });
  const before = await dialog.boundingBox(); assert(before);
  await dialog.getByLabel('Mitarbeiter / Monteur *', { exact: true }).fill('Fensterlabor Monteur');
  console.log('Window check: technician entered');
  await dialog.getByRole('button', { name: 'Position hinzufügen', exact: true }).click();
  await dialog.getByLabel('Positionsüberschrift 2', { exact: true }).fill('Zusatzreparatur');
  console.log('Window check: second heading entered');
  await dialog.getByLabel('Beschreibung 2', { exact: true }).fill('Befestigung ausgerichtet.\n'.repeat(20));
  console.log('Window check: both controlled positions filled');
  const header = dialog.locator('[data-dialog-drag-handle]').first();
  const headerBox = await header.boundingBox(); assert(headerBox);
  const beforeDrag = await dialog.boundingBox(); assert(beforeDrag);
  // Stay clear of the corner resize grip; drag the title area, not the frame edge.
  await page.mouse.move(headerBox.x + 110, headerBox.y + 32); await page.mouse.down(); await page.mouse.move(headerBox.x + 210, headerBox.y + 32); await page.mouse.up();
  await expect.poll(async () => (await dialog.boundingBox())?.x ?? 0).toBeGreaterThan(beforeDrag.x + 30);
  console.log('Window check: moved window within viewport');
  const grip = dialog.locator('[data-resize-direction="se"]'); const gripBox = await grip.boundingBox(); assert(gripBox);
  await page.mouse.move(gripBox.x + 5, gripBox.y + 5); await page.mouse.down(); await page.mouse.move(gripBox.x + 45, gripBox.y + 25); await page.mouse.up();
  await expect(dialog.getByRole('button', { name: 'Größe an Inhalt anpassen' })).toBeVisible();
  console.log('Window check: resized window');
  const images = resolve(root, 'tmp/dialog-windows-2026-10-06'); await mkdir(images, { recursive: true });
  // Keep the app at desktop width: resizing the browser alone cannot prove
  // that an independently resized dialog reflows its own form and footer.
  const formGrid = dialog.getByLabel('Mitarbeiter / Monteur *', { exact: true }).locator('..').locator('..');
  const resizeWindow = async (width: number, height: number) => {
    const box = await dialog.boundingBox(), handle = await grip.boundingBox(); assert(box && handle);
    await page.mouse.move(handle.x + 5, handle.y + 5); await page.mouse.down();
    await page.mouse.move(handle.x + 5 + width - box.width, handle.y + 5 + height - box.height); await page.mouse.up();
    await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(width);
  };
  for (const [width, columns] of [[520, 1], [820, 2]] as const) {
    await resizeWindow(width, 650);
    await expect.poll(async () => formGrid.evaluate((node: HTMLElement) => getComputedStyle(node).gridTemplateColumns.split(/\s+/).length)).toBe(columns);
    await expect.poll(async () => dialog.locator('.dialog-footer').evaluate((node: HTMLElement) => getComputedStyle(node).flexDirection)).toBe(width < 640 ? 'column-reverse' : 'row');
    assert(await dialog.locator('[data-dialog-body]').evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), 'Worksheet form overflows its own window');
    for (const button of await dialog.locator('.dialog-footer').getByRole('button').all()) {
      const buttonBox = await button.boundingBox(), box = await dialog.boundingBox();
      assert(buttonBox && box && buttonBox.x >= box.x && buttonBox.x + buttonBox.width <= box.x + box.width + 1 && buttonBox.y + buttonBox.height <= box.y + box.height + 1, 'Worksheet footer action is clipped');
    }
    await dialog.getByLabel('Mitarbeiter / Monteur *', { exact: true }).scrollIntoViewIfNeeded();
    await dialog.screenshot({ path: resolve(images, `window-${width}.png`) });
  }
  await dialog.getByRole('button', { name: 'Fenster maximieren', exact: true }).click();
  await dialog.getByRole('button', { name: 'Fenster wiederherstellen', exact: true }).click();
  await expect.poll(async () => Math.round((await dialog.boundingBox())!.width)).toBe(820);
  await expect(dialog.getByLabel('Positionsüberschrift 2', { exact: true })).toHaveValue('Zusatzreparatur');
  console.log('Window check: independent 520/820px dialog at 1440px app width reflows fields and footer, fits 650px height and retains inputs across maximize/restore');
  await dialog.screenshot({ path: resolve(images, 'desktop.png') });
  page.once('dialog', (prompt: any) => { assert.equal(prompt.type(), 'confirm'); void prompt.dismiss(); });
  await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click();
  await expect(dialog.getByLabel('Positionsüberschrift 2', { exact: true })).toHaveValue('Zusatzreparatur');
  page.once('dialog', (prompt: any) => { assert.equal(prompt.type(), 'confirm'); void prompt.accept(); });
  await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(dialog).toHaveCount(0);
  console.log('Window check: close canceled, then explicitly accepted');
  // A real renderer reload loses component state. Only a same-account draft may restore it.
  await page.reload(); await page.getByRole('tab', { name: 'Arbeitszettel', exact: true }).click();
  await page.getByRole('button', { name: 'Neuer Arbeitszettel', exact: true }).click();
  await expect(dialog.getByLabel('Mitarbeiter / Monteur *', { exact: true })).toHaveValue('');
  await dialog.getByRole('button', { name: 'Zwischenentwurf wiederherstellen', exact: true }).click();
  await expect(dialog.getByLabel('Mitarbeiter / Monteur *', { exact: true })).toHaveValue('Fensterlabor Monteur');
  await expect(dialog.getByLabel('Positionsüberschrift 2', { exact: true })).toHaveValue('Zusatzreparatur');
  console.log('Window check: typed draft restored after renderer reload');
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeVisible();
  const box = await dialog.boundingBox(); assert(box && box.x >= 7 && box.y >= 7 && box.x + box.width <= 383 && box.y + box.height <= 893, 'Dialog exceeds phone viewport');
  assert(await dialog.evaluate((node: HTMLElement) => node.scrollWidth <= node.clientWidth + 1), 'Dialog has horizontal overflow');
  await dialog.screenshot({ path: resolve(images, 'mobile.png') });
  page.once('dialog', (prompt: any) => { void prompt.accept(); }); await dialog.getByRole('button', { name: 'Dialog schließen', exact: true }).click(); await expect(dialog).toHaveCount(0);
  assert.equal(await db.workSheet.count(), 0, 'Close/recovery unexpectedly saved a worksheet');
  await page.setViewportSize({ width: 1440, height: 1100 }); await page.goto(`${rendererOrigin}/#/operations`);
  console.log('PASS: real worksheet window moves/resizes, protects canceled close, restores both positions after renderer reload, fits 390px phone width and performs no worksheet API write.');
}
