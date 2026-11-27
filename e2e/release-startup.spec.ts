import { expect, test } from '@playwright/test';

test('production renderer reaches login without JavaScript startup errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/#/login', { waitUntil: 'networkidle' });
  expect(errors, 'Production JavaScript startup errors').toEqual([]);
  await expect(page.getByRole('button', { name: 'Anmelden' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('production registration form renders without creating an account', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/#/register', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Neue Firma einrichten' })).toBeVisible();
  await expect(page.getByLabel('Firmenname')).toBeVisible();
  await expect(page.getByLabel('Geschäftliche E-Mail')).toBeVisible();
  expect(errors, 'Registration JavaScript startup errors').toEqual([]);
});
