import { chromium } from '@playwright/test';

export default async function warmup() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto('http://127.0.0.1:4173/#/login', { waitUntil: 'domcontentloaded', timeout: 90_000 });
    await page.getByRole('button', { name: 'Anmelden' }).waitFor({ state: 'visible', timeout: 90_000 });
  } finally {
    await browser.close();
  }
}
