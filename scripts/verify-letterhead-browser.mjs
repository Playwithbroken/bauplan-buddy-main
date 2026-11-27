import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const input = process.argv[2];
if (!input) throw new Error('Pass the path of the reference letterhead PDF.');
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5197', '--strictPort'], { windowsHide: true, stdio: 'ignore' });
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch('http://127.0.0.1:5197')).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert(ready, 'Local development server did not start.');
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:5197');
  const result = await page.evaluate(async encodedPdf => {
    const module = await import('/src/domain/letterheadImport.ts');
    const preset = await module.loadHoefelmeyerLetterhead();
    const bytes = Uint8Array.from(atob(encodedPdf), character => character.charCodeAt(0));
    const imported = await module.importLetterhead(new File([bytes], 'reference.pdf', { type: 'application/pdf' }));
    return { presetName: preset.name, presetLength: preset.dataUrl.length, widthMm: imported.widthMm, heightMm: imported.heightMm, importedLength: imported.dataUrl.length, jpeg: imported.dataUrl.startsWith('data:image/jpeg;base64,') };
  }, (await readFile(input)).toString('base64'));
  assert.equal(result.presetName, 'MB Metallbau Höfelmeyer GmbH');
  assert(result.presetLength > 100_000 && result.presetLength < 1_400_000);
  assert(Math.abs(result.widthMm - 210) < 1 && Math.abs(result.heightMm - 297) < 1, 'PDF rotation was not respected.');
  assert(result.jpeg && result.importedLength < 1_400_000);
  console.log('PASS: real browser loads the offline preset and imports the rotated reference PDF at the correct A4 orientation.');
} finally {
  await browser?.close();
  server.kill();
}
