// Pictures of the flight at the places that matter: `npm run stills`, or `npm run stills -- 0 9 22.6`.
// With WORLD_URL set, it uses a server that's already running.
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { GPU_FLAGS } from './browser.mjs';

const USUAL = [0, 1, 2.6, 3.2, 4.1, 4.9, 15.2, 16.4, 17, 18.5, 22.6, 24.4, 25, 26.4, 27.3, 28.8];
const SIZES = { laptop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
const args = process.argv.slice(2), only = args.find((a) => a in SIZES), asked = args.map(Number).filter((n) => !isNaN(n));

let url = process.env.WORLD_URL, server;
if (!url) {
  const { preview } = await import('astro');
  server = await preview({ server: { port: 4398 }, logLevel: 'error' });
  url = `http://localhost:${server.port}`;
}
mkdirSync('stills', { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: GPU_FLAGS });
for (const [name, viewport] of Object.entries(SIZES)) {
  if (only && only !== name) continue;
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  page.on('pageerror', (e) => console.error(e));
  page.on('console', (m) => m.type() === 'error' && console.error(m.text().slice(0, 2000)));
  await page.goto(`${url}/?inspect`);
  await page.waitForFunction(() => window.flight?.state().ready);
  for (const p of asked.length ? asked : USUAL) {
    await page.evaluate((p) => window.flight.show(p, 1), p);
    await page.screenshot({ path: `stills/${name}-${p}.png` });
  }
}
await browser.close();
await server?.stop();
