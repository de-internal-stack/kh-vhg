// One-off tool: run the original prototype (vhg-qc.html) headless and dump the demo
// dataset it computes (seedDB + ensureDB migrations v2/v3 + portData) to JSON, so the
// server seed reproduces the prototype's data exactly instead of retyping it.
// Usage: node src/scripts/extract-prototype-demo.mjs ../../../vhg-qc.html prisma/seed-data/demo.json
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const [src, out] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(path.resolve(src)).href);
await page.waitForFunction(() => typeof window.ensureDB === 'function');
const data = await page.evaluate(() => {
  // eslint-disable-next-line no-undef
  if (!DB) loadDB();
  window.ensureDB();
  // eslint-disable-next-line no-undef
  return JSON.parse(JSON.stringify({ DB, POS, USERS, TYPES }));
});
writeFileSync(out, JSON.stringify(data, null, 1));
console.log('inspections', data.DB.inspections.length, 'ncrs', data.DB.ncrs.length, 'capas', data.DB.capas.length,
  'pos', data.POS.length, 'users', data.USERS.length, 'notifications', data.DB.notifications.length);
await browser.close();
