import assert from 'node:assert/strict';
import { before, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { basename } from 'node:path';
import { chromium } from 'playwright';
import { createServer } from 'vite';

let server, browser;
export let base;
before(async () => {
  server = await createServer({
    configFile: fileURLToPath(new URL('../../vite.config.mjs', import.meta.url)),
    // Each concurrent preview owns its dependency optimizer cache.
    cacheDir: fileURLToPath(new URL('../../node_modules/.vite-browser-tests/' + basename(process.argv[1]), import.meta.url)),
    server: { port: 0 },
    logLevel: 'error',
  });
  await server.listen();
  base = 'http://127.0.0.1:' + server.httpServer.address().port;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); await server?.close(); });

export async function pageFor(t, options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'en-US', ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // The smoke suite uses only the local fixture, including its image fallbacks.
  await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
  t.after(async () => { await context.close(); assert.deepEqual(errors, []); });
  await page.goto(base);
  await page.waitForSelector('#actions-search');
  return page;
}

export async function selectPortalTab(page, tab) {
  const back = page.locator('#portal-back');
  if (await back.isVisible()) {
    if (tab === 'settings') return;
    await back.click();
  }
  const button = page.locator('#tab-' + tab);
  if (tab === 'settings' || await button.getAttribute('aria-pressed') !== 'true') await button.click();
}

export async function calendarPage(t, scenario = '', options = {}) {
  const page = await pageFor(t, { timezoneId: 'Asia/Tokyo', ...options });
  // Keep fixture events on the same day, regardless of when CI runs.
  await page.clock.setFixedTime(new Date('2026-11-07T03:00:00Z'));
  await page.goto(base + '/?calendar=' + scenario);
  await selectPortalTab(page, 'calendar');
  await page.locator('#calendar-panel .refresh-catalog[aria-busy="false"]').waitFor();
  await selectPortalTab(page, 'actions');
  return page;
}
