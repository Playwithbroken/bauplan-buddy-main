import { expect, test } from '@playwright/test';

test('confirms local company storage before completion and keeps the choice after restart', async ({ page }) => {
  const centralStorageCalls: string[] = [];
  await page.route('**/api/auth/storage**', async route => {
    centralStorageCalls.push(route.request().url());
    await route.abort();
  });
  await page.goto('/#/login');
  await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
  await expect(page).toHaveURL(/#\/dashboard/);
  const setup = page.getByRole('dialog', { name: 'Firma einrichten', exact: true });
  await expect(setup).toBeVisible();
  const local = setup.getByRole('radio', { name: /^Nur auf diesem Gerät/ });
  await expect(local).not.toBeChecked();
  await expect(setup.getByRole('radio', { name: /^Bauplan-Buddy-Cloud/ })).toBeDisabled();
  await expect(setup.getByRole('radio', { name: /^Eigener Firmenserver/ })).toBeDisabled();
  for (const [label, value] of [
    ['Firmenname einschließlich Rechtsform *', 'Speicher-Test GmbH'],
    ['Geschäftliche E-Mail *', 'storage@example.test'],
    ['Straße und Hausnummer *', 'Teststraße 1'], ['Postleitzahl *', '12345'], ['Ort *', 'Teststadt'],
  ]) await setup.getByLabel(label, { exact: true }).fill(value);
  await expect(setup.getByRole('button', { name: 'Weiter', exact: true })).toBeDisabled();
  await local.check();
  for (let step = 0; step < 3; step++) await setup.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect(setup.getByRole('region', { name: 'Speicherort für Ihre Firma' })).toContainText('kein unabhängig gesichertes Dateiarchiv');
  await setup.getByLabel('Firmenangaben und Logo bestätigen', { exact: true }).check();
  await setup.getByRole('button', { name: 'Einrichtung abschließen' }).click();
  await expect(setup).not.toBeVisible();
  const selected = await page.evaluate(() => JSON.parse(localStorage.getItem('bauplan_first_setup:offline-admin@bauplan.de:storage') || 'null'));
  expect(selected).toMatchObject({ version: 1, mode: 'local' });
  expect(Number.isFinite(Date.parse(selected.confirmedAt))).toBe(true);
  await page.reload();
  await expect(page).toHaveURL(/#\/dashboard/);
  await expect(page.getByRole('dialog', { name: 'Firma einrichten', exact: true })).not.toBeVisible();
  expect(centralStorageCalls).toEqual([]);
});
