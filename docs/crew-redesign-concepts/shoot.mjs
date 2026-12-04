// Usage: node shoot.mjs            (all)   |   node shoot.mjs 05 06   (just those numbers)
import { chromium } from '../../node_modules/playwright/index.mjs';
import { readdirSync, mkdirSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(here, 'src');
const want = process.argv.slice(2);
const files = readdirSync(src).filter(f => /^\d\d-.*\.html$/.test(f)).filter(f => !want.length || want.includes(f.slice(0, 2))).sort();
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
for (const f of files) {
  errors.length = 0;
  await page.goto(pathToFileURL(path.join(src, f)).href);
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(250);
  const out = path.join(here, f.replace(/\.html$/, '.png'));
  await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1600, height: 1000 } });
  console.log(f, errors.length ? 'JS ERRORS: ' + errors.join(' | ') : 'ok');
}
await browser.close();
