import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base, calendarPage, pageFor, selectPortalTab } from './portal-fixture.mjs';

test('Tabs preserve drafts and history; defaults only apply after saving', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await page.locator('#tab-calendar').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.activeElement.id === 'tab-actions');
  assert.equal(await page.locator('#tab-calendar').getAttribute('aria-pressed'), 'true');
  await selectPortalTab(page, 'settings');
  await page.locator('#setting-name').fill('Draft portal');
  await page.locator('#settings-tab-sources').click();
  await page.locator('#settings-sources-panel').waitFor({ state: 'visible' });
  await page.goBack();
  await page.locator('#settings-appearance-panel').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#setting-name').inputValue(), 'Draft portal');
  await page.locator('#portal-settings-form [type="submit"]').click();
  await page.waitForFunction(() => document.querySelector('.brand-name').textContent === 'Draft portal');
  await page.locator('#reset-portal-settings').click();
  assert.equal(await page.locator('#setting-name').inputValue(), 'My Portal');
  assert.equal(await page.locator('.brand-name').textContent(), 'Draft portal');
  await page.locator('#setting-headline').fill('');
  await page.locator('#setting-description').fill('');
  await page.locator('#portal-settings-form [type="submit"]').click();
  await page.locator('.intro').waitFor({ state: 'hidden' });
  await page.reload();
  await page.locator('#setting-name').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#setting-name').inputValue(), 'My Portal');
  assert.equal(await page.locator('#setting-headline').inputValue(), '');
});

test('Disclosure keyboard operation keeps closed content inert and respects reduced motion', async t => {
  const page = await pageFor(t);
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-sources').click();
  const trigger = page.locator('.github-pat-help .disclosure-trigger');
  const content = page.locator('.github-pat-help .portal-disclosure-content');
  const body = page.locator('.github-pat-help .disclosure-body');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('.github-pat-help .disclosure-trigger').getAttribute('aria-expanded') === 'true');
  assert.notEqual(await body.evaluate(el => getComputedStyle(el).transitionDuration), '0s');
  await page.keyboard.press('Space');
  assert.equal(await content.getAttribute('inert'), '');
  await content.locator('a').first().evaluate(el => el.focus());
  assert.equal(await trigger.evaluate(el => el === document.activeElement), true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await body.evaluate(el => getComputedStyle(el).transitionDuration), '0s');
  await trigger.click();
  assert.ok((await body.boundingBox()).height > 0);
});

test('GitHub and Slack share one refresh control; Slack settings work on a narrow screen', async t => {
  const page = await pageFor(t, { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await selectPortalTab(page, 'actions');
  await page.waitForSelector('#action-items[aria-busy="false"] .action-item-list');
  assert.equal(await page.locator('#actions-panel button#refresh-actions').count(), 1);
  assert.ok(await page.locator('.action-service', { hasText: 'GitHub' }).count() > 0);
  assert.equal(await page.locator('.action-service', { hasText: 'Slack' }).count(), 2);
  assert.match(await page.locator('.action-item-list').textContent(), /Posted/);
  await page.locator('#refresh-actions').click();
  assert.equal(await page.locator('#refresh-actions').getAttribute('aria-busy'), 'true');
  assert.equal(await page.locator('.action-service', { hasText: 'Slack' }).count(), 2);
  await page.waitForSelector('#refresh-actions[aria-busy="false"]');
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-sources').click();
  await page.locator('#settings-sources-panel').waitFor({ state: 'visible' });
  const disclosure = page.locator('.slack-token-help .disclosure-trigger');
  await disclosure.focus(); await page.keyboard.press('Enter');
  assert.match(await page.locator('.slack-token-help').textContent(), /User Token Scopes/);
  assert.match(await page.locator('.slack-token-help').textContent(), /search:read/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.locator('#slack-connections button').first().click();
  await page.locator('#replace-slack-token').click();
  await page.locator('#slack-token').fill('demo');
  await page.locator('#slack-settings-form [type="submit"]').click();
  assert.equal(await page.locator('#slack-token').inputValue(), '');
  await page.locator('#slack-settings-form').waitFor({ state: 'hidden' });
  assert.match(await page.locator('#slack-settings-status').textContent(), /Connected/);
  page.once('dialog', dialog => dialog.accept());
  await page.locator('#slack-connections button').nth(1).click();
  await page.waitForFunction(() => document.querySelector('#slack-connections').children.length === 0);
  await page.locator('#add-slack').click();
  await page.locator('#slack-token').fill('demo');
  await page.locator('#slack-settings-form [type="submit"]').click();
  await page.locator('#slack-settings-form').waitFor({ state: 'hidden' });
  await selectPortalTab(page, 'actions');
  await page.waitForSelector('#action-items[aria-busy="false"] .action-item-list');
  assert.equal(await page.locator('.action-service', { hasText: 'Slack' }).count(), 2);
});

test('Slack uses a fixed 200-item limit and shows remaining-results information without a setting', async t => {
  const page = await pageFor(t, { viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await page.goto(base + '/?github=empty&slack=more#inbox-and-tasks');
  await page.waitForSelector('#action-items[aria-busy="false"] .action-item-list');
  assert.equal(await page.locator('.action-item-list > li').count(), 200);
  assert.match(await page.locator('.action-more-results').textContent(), /200-item check limit/);
  assert.equal(await page.locator('#actions-status').isVisible(), false);
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-sources').click();
  assert.equal(await page.locator('#slack-bookmark-limit').count(), 0);
  assert.match(await page.locator('.slack-settings').textContent(), /200 To-do posts/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});

test('Task reason badges remain readable across light and dark themes without type filters', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await selectPortalTab(page, 'actions');
  await page.waitForSelector('#action-items[aria-busy="false"] .action-item-list');
  assert.equal(await page.locator('#action-filters').count(), 0);
  for (const theme of ['cerberus-light', 'dracula-dark']) {
    await page.evaluate(theme => { const selection = PortalThemes.resolve(theme); document.documentElement.dataset.theme = selection.palette; document.documentElement.dataset.colorScheme = selection.scheme; }, theme);
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      // Floating tooltips reposition on animation frames after a viewport resize.
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
    const colors = await page.locator('.action-item-kind').evaluateAll(nodes => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d');
      const rgb = value => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = value; ctx.fillRect(0, 0, 1, 1); return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      return nodes.map(node => ({ bg: rgb(getComputedStyle(node).backgroundColor), fg: rgb(getComputedStyle(node).color) }));
    });
    assert.ok(new Set(colors.map(color => color.bg.join())).size >= 2);
    for (const { bg, fg } of colors) {
      const luminance = rgb => rgb.map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4).reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
      const values = [luminance(bg), luminance(fg)].sort((a, b) => b - a);
      assert.ok((values[0] + .05) / (values[1] + .05) >= 4.5, 'Badges must retain readable contrast');
    }
  }
  assert.equal(await page.locator('.action-item-list > li').count(), 7);
});

test('Action search filters locally and remains usable at narrow widths', async t => {
  const page = await pageFor(t);
  await selectPortalTab(page, 'actions');
  await page.locator('.action-item-list > li').first().waitFor();
  const titles = await page.locator('.action-item-title').allTextContents();
  const search = page.getByRole('combobox', { name: 'Search inbox and tasks' });
  await search.fill(titles[0]);
  assert.ok((await page.locator('.action-item-title').allTextContents()).every(title => title.toLowerCase().includes(titles[0].toLowerCase())));
  assert.equal(await search.evaluate(node => node === document.activeElement), true);
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const bounds = await search.boundingBox();
    assert.ok(bounds.width > 150, 'Search remains usable');
  }
  await search.fill('no matching title xyz');
  await page.locator('#action-items').getByRole('button', { name: 'Clear filters' }).click();
  assert.equal(await search.inputValue(), '');
  assert.equal(await page.locator('.action-item-title').count(), titles.length);
});

test('Connection editors show masked suffixes and require an explicit switch to password entry', async t => {
  const page = await pageFor(t);
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-sources').click();
  for (const service of ['github', 'slack']) {
    await page.locator('#' + service + '-connections button').first().click();
    const field = page.locator('#' + service + '-token');
    assert.equal(await field.inputValue(), '••••••••mo');
    assert.equal(await field.getAttribute('readonly'), '');
    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    await page.locator('#replace-' + service + '-token').click();
    assert.equal(await field.inputValue(), '');
    assert.equal(await field.getAttribute('type'), 'password');
    assert.equal(await field.evaluate(node => node === document.activeElement), true);
    await field.fill('demo');
    await page.locator('#' + service + '-settings-form button[type="submit"]').click();
    await page.locator('#' + service + '-settings-form').waitFor({ state: 'hidden' });
    await page.locator('#' + service + '-connections button').first().click();
    assert.equal(await field.inputValue(), '••••••••mo');
    await page.locator('#cancel-' + service).click();
  }
});

test('Description preserves line breaks and Skeleton tabs indicate the selected panel', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await selectPortalTab(page, 'settings');
  const description = 'First line\nSecond line\n\nPlain <b>text</b>';
  await page.getByLabel('Notes', { exact: true }).fill(description);
  await page.locator('#portal-settings-form [type="submit"]').click();
  await page.waitForFunction(value => document.querySelector('.intro-copy').textContent === value, description);
  const copy = page.locator('.intro-copy');
  assert.equal(await copy.evaluate(el => getComputedStyle(el).whiteSpace), 'pre-line');
  assert.equal(await copy.locator('b').count(), 0);
  const lineTops = await copy.evaluate(el => {
    const text = el.firstChild;
    return [0, 11, 24].map(start => { const range = document.createRange(); range.setStart(text, start); range.setEnd(text, start + 1); return range.getBoundingClientRect().top; });
  });
  assert.ok(lineTops[1] > lineTops[0] && lineTops[2] > lineTops[1]);
  await page.reload();
  assert.equal(await copy.textContent(), description);
  await selectPortalTab(page, 'actions');
  assert.equal(await page.locator('#tab-actions').getAttribute('aria-pressed'), 'true');
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-sources').click();
  await page.waitForFunction(() => {
    const tab = document.querySelector('.settings-tabs [aria-selected="true"]').getBoundingClientRect();
    const indicator = document.querySelector('.settings-tabs [data-part="indicator"]').getBoundingClientRect();
    return Math.abs(tab.x - indicator.x) < 1 && Math.abs(tab.width - indicator.width) < 1;
  });

});

test('Gmail settings persist and the shared search filters Inbox and Tasks', async t => {
  const page = await pageFor(t);
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-sources').click();
  const settings = page.locator('#settings-sources-panel');
  const headings = await settings.locator('h2').allTextContents();
  assert.deepEqual(headings.filter(text => ['Gmail', 'Slack', 'GitHub'].includes(text)), ['Gmail', 'Slack', 'GitHub']);
  await page.locator('#gmail-enabled:enabled').waitFor();
  await page.locator('.gmail-enabled [data-part="control"]').click();
  assert.equal(await page.getByLabel('Show unread Gmail in Inbox', { exact: true }).isChecked(), true);
  await page.getByLabel('Maximum unread messages', { exact: true }).selectOption('50');
  await page.locator('#gmail-settings-form button[type="submit"]').click();
  await page.locator('#gmail-settings-host').getByText('Saved', { exact: true }).waitFor();
  await page.reload();
  await page.locator('#gmail-enabled:enabled').waitFor();
  assert.equal(await page.getByLabel('Show unread Gmail in Inbox', { exact: true }).isChecked(), true);
  assert.equal(await page.getByLabel('Maximum unread messages', { exact: true }).inputValue(), '50');
  await selectPortalTab(page, 'actions');
  const card = page.locator('.inbox-card');
  await card.locator('.inbox-count').getByText('3', { exact: true }).waitFor();
  assert.equal(await card.locator('.inbox-summary').getAttribute('aria-expanded'), 'false');
  await card.locator('.inbox-summary').click();
  await card.locator('.inbox-message-list').waitFor();
  assert.equal(await card.locator('.inbox-message-list > li').count(), 3);
  assert.equal(await page.locator('.action-item-list > li').count(), 7);
  await page.getByRole('combobox', { name: 'Search inbox and tasks', exact: true }).fill('proposal');
  assert.equal(await page.locator('.action-item-list > li').count(), 0);
  assert.equal(await card.locator('.inbox-count').textContent(), '1');
  assert.equal(await card.locator('.inbox-message-list li').count(), 1);
  assert.match(await card.locator('a').first().getAttribute('href'), /^https:\/\/mail.google.com\/mail\/\?authuser=demo%40example.com#all\//);
  await page.locator('#refresh-actions').click();
  await page.locator('#refresh-actions[aria-busy="false"]').waitFor();
  assert.equal(await card.locator('.inbox-summary').getAttribute('aria-expanded'), 'true');
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.screenshot({ path: '/tmp/gmail-action-items-mobile.png', fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});

test('Service logos are embedded, accessible, and visible in Actions and Settings in both themes', async t => {
  const page = await pageFor(t);
  await page.goto(base + '/?gmail=ready#inbox-and-tasks');
  await page.locator('#refresh-actions[aria-busy="false"]').waitFor();
  for (const name of ['GitHub', 'Slack']) {
    const logo = page.locator('.action-service').getByRole('img', { name, exact: true }).first();
    await logo.waitFor();
    assert.equal(await logo.getAttribute('title'), name);
    assert.equal(await logo.locator('.visually-hidden').textContent(), name);
  }
  for (const theme of ['cerberus-light', 'dracula-dark']) {
    await page.evaluate(theme => { const selection = PortalThemes.resolve(theme); document.documentElement.dataset.theme = selection.palette; document.documentElement.dataset.colorScheme = selection.scheme; }, theme);
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      await page.screenshot({ path: '/tmp/service-logos-' + theme + '-' + width + '.png', fullPage: true });
    }
  }
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-sources').click();
  for (const service of ['gmail', 'slack', 'github']) assert.equal(await page.locator('#' + service + '-settings-title .service-logo[aria-hidden="true"]').count(), 1);
  await page.locator('#settings-tab-sources').click();
  await page.locator('#settings-tab-calendar').click();
  await page.locator('.calendar-settings h2 .service-logo-calendar').waitFor();
  // All brand SVGs decode from data URLs, including when every external request is blocked.
  const loaded = await page.locator('.service-logo').evaluateAll(async logos => {
    const urls = [...new Set(logos.map(logo => getComputedStyle(logo).backgroundImage.slice(5, -2)))];
    return Promise.all(urls.map(async url => { const image = new Image(); image.src = url; await image.decode(); return { inline: url.startsWith('data:image/svg+xml'), width: image.naturalWidth }; }));
  });
  assert.equal(loaded.length, 4);
  assert.ok(loaded.every(image => image.inline && image.width > 0));
});

test('Cache settings lead each panel and changes persist', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-sources').click();
  const before = async (a, b) => assert.ok((await page.locator(a).boundingBox()).y < (await page.locator(b).boundingBox()).y);
  const offset = async selector => (await page.locator(selector).boundingBox()).y - (await page.locator('.settings-tabs').boundingBox()).y;
  const cacheOffset = await offset('#actions-cache-seconds');
  const common = await page.locator('#actions-cache-help').textContent();
  await page.locator('#actions-cache-seconds').selectOption('3600');
  await before('#actions-cache-seconds', '#gmail-settings-title');
  assert.equal(await page.locator('.sources-cache-settings').evaluate(el => getComputedStyle(el).borderBottomWidth), '1px');
  assert.equal(await page.locator('.sources-cache-settings br').count(), 0);
  for (const width of [760, 390]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('#settings-tab-calendar').click();
  await before('[aria-labelledby="calendar-cache-label"]', '#calendar-settings-title');
  assert.ok((await page.locator('#calendar-cache-help').textContent()).startsWith(common.split(' Saved automatically.')[0]));
  assert.match(await page.locator('#calendar-cache-help').textContent(), /Use Save changes to apply/);
  assert.ok(Math.abs(await offset('[aria-labelledby="calendar-cache-label"]') - cacheOffset) <= 1);
  await page.locator('[aria-labelledby="calendar-cache-label"]').selectOption('900');
  await page.locator('.calendar-settings button[type="submit"]').click();
  await page.locator('.calendar-settings').getByText('Saved', { exact: true }).waitFor();
  await page.reload();
  await page.locator('.calendar-settings fieldset:not([disabled])').waitFor();
  assert.equal(await page.locator('[aria-labelledby="calendar-cache-label"]').inputValue(), '900');
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.screenshot({ path: '/tmp/cache-settings-calendar.png', fullPage: true });
  await page.locator('#settings-tab-sources').click();
  await page.screenshot({ path: '/tmp/cache-settings-tools.png', fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});

test('Inbox previews expand on hover, support keyboard and touch, and do not issue extra requests', async t => {
  const page = await pageFor(t);
  await page.goto(base + '/?gmail=ready#inbox-and-tasks');
  const summary = page.locator('.inbox-summary');
  await page.locator('#refresh-actions[aria-busy="false"]').waitFor();
  assert.equal(await page.locator('#tab-actions').getAttribute('aria-label'), 'Inbox & Tasks');
  assert.equal(await summary.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('.inbox-message-list').isVisible(), false);
  const retrieved = await page.locator('#actions-freshness').textContent();
  await summary.hover();
  await page.locator('.inbox-summary[aria-expanded="true"]').waitFor();
  await page.locator('.inbox-message-title').first().waitFor();
  assert.equal(await page.locator('.inbox-message-list li').count(), 3);
  await page.locator('#tasks-title').hover();
  await page.locator('.inbox-summary[aria-expanded="false"]').waitFor();
  await summary.focus(); await page.keyboard.press('Enter');
  await page.locator('.inbox-summary[aria-expanded="true"]').waitFor();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  assert.equal(await summary.getAttribute('aria-expanded'), 'false');
  assert.equal(await summary.evaluate(el => el === document.activeElement), true);
  assert.equal(await page.locator('#actions-freshness').textContent(), retrieved);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.inbox-message-list').waitFor({ state: 'hidden' });
  for (const theme of ['cerberus-light', 'dracula-dark']) {
    await page.evaluate(theme => { const selection = PortalThemes.resolve(theme); document.documentElement.dataset.theme = selection.palette; document.documentElement.dataset.colorScheme = selection.scheme; }, theme);
    await page.screenshot({ path: '/tmp/inbox-tasks-' + theme + '.png', fullPage: true });
  }
  const touch = await pageFor(t, { hasTouch: true, viewport: { width: 390, height: 1000 }, reducedMotion: 'reduce' });
  await touch.goto(base + '/?gmail=ready#inbox-and-tasks');
  await touch.locator('#refresh-actions[aria-busy="false"]').waitFor();
  const button = touch.locator('.inbox-summary'); await button.waitFor();
  await button.tap(); await touch.locator('.inbox-message-title').first().waitFor();
  assert.equal(await button.getAttribute('aria-expanded'), 'true');
  assert.equal(await touch.locator('.inbox-message-title svg').first().evaluate(el => getComputedStyle(el).display), 'inline-block');
  await touch.screenshot({ path: '/tmp/inbox-tasks-mobile.png', fullPage: true });
  await button.tap();
  assert.equal(await button.getAttribute('aria-expanded'), 'false');
  assert.equal(await touch.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});

test('Inbox distinguishes an empty inbox, a capped preview and failed retrieval', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  for (const [scenario, count, empty] of [['empty', '0', 'true'], ['more', '20+', 'false'], ['unauthorized', '—', 'false']]) {
    await page.goto(base + '/?gmail=' + scenario + '#inbox-and-tasks');
    await page.locator('#refresh-actions[aria-busy="false"]').waitFor();
    const card = page.locator('.inbox-card');
    assert.equal(await card.locator('.inbox-count').textContent(), count);
    assert.equal(await card.getAttribute('data-empty'), empty);
    await card.locator('.inbox-summary').click();
    if (scenario === 'empty') await card.getByText('No unread items.', { exact: true }).waitFor();
    if (scenario === 'more') { assert.equal(await card.locator('.inbox-message-list li').count(), 20); await card.locator('.inbox-more-results').waitFor(); }
    if (scenario === 'unauthorized') await card.locator('[role="alert"]').waitFor();
  }
});

test('Inbox count badges sit at the icon shoulder and fit zero, capped and unavailable counts', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce', viewport: { width: 390, height: 900 } });
  for (const [scenario, count] of [['ready', '3'], ['more', '20+'], ['empty', '0'], ['unauthorized', '—']]) {
    await page.goto(base + '/?gmail=' + scenario + '#inbox-and-tasks');
    await page.locator('#refresh-actions[aria-busy="false"]').waitFor();
    const service = page.locator('.inbox-service');
    assert.equal(await service.locator('.inbox-count').textContent(), count);
    for (const theme of ['cerberus-light', 'dracula-dark']) {
      await page.evaluate(theme => { const selection = PortalThemes.resolve(theme); document.documentElement.dataset.theme = selection.palette; document.documentElement.dataset.colorScheme = selection.scheme; }, theme);
      const layout = await service.evaluate(el => {
        const icon = el.querySelector('.service-logo').getBoundingClientRect();
        const badge = el.querySelector('.inbox-count');
        const box = badge.getBoundingClientRect();
        const summary = el.closest('.inbox-summary').getBoundingClientRect();
        return { icon: { top: icon.top, right: icon.right }, badge: { top: box.top, left: box.left, bottom: box.bottom }, summaryTop: summary.top, font: parseFloat(getComputedStyle(badge).fontSize), fits: badge.scrollWidth <= badge.clientWidth };
      });
      assert.ok(layout.badge.top < layout.icon.top);
      assert.ok(Math.abs(layout.badge.left - layout.icon.right) <= 6);
      assert.ok(layout.badge.top >= layout.summaryTop);
      assert.ok(layout.font >= 11);
      assert.equal(layout.fits, true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
  }
});

test('Setup guidance links open their settings section by keyboard and preserve browser history', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await page.goto(base + '/?github=disconnected&slack=disconnected#inbox-and-tasks');
  for (const host of ['#inbox-services', '#action-items']) {
    const link = page.locator(host + ' a.settings-guidance-link');
    await link.waitFor();
    assert.equal(await link.getAttribute('href'), '#settings/sources');
    await link.focus(); await page.keyboard.press('Enter');
    await page.locator('#settings-sources-panel').waitFor({ state: 'visible' });
    assert.ok(page.url().endsWith('#settings/sources'));
    assert.equal(await page.evaluate(() => document.activeElement.id), 'settings-tab-sources');
    await page.goBack();
    await page.locator('#actions-panel').waitFor({ state: 'visible' });
  }
  await page.goto(base + '/?calendar=partial#inbox-and-tasks');
  await selectPortalTab(page, 'calendar');
  const calendarLink = page.locator('#calendar-panel a.settings-guidance-link');
  await calendarLink.waitFor();
  await calendarLink.click();
  await page.locator('#settings-calendar-panel').waitFor({ state: 'visible' });
  assert.ok(page.url().endsWith('#settings/calendar'));
});

test('Queue counters follow shared search, stay beside refresh and retain counts while loading', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await page.goto(base + '/?gmail=ready#inbox-and-tasks');
  await page.locator('#refresh-actions[aria-busy="false"]').waitFor();
  const inbox = page.locator('#inbox-total-count'), tasks = page.locator('#actions-count');
  assert.equal(await inbox.textContent(), '3 / 3 items');
  assert.equal(await tasks.textContent(), '7 / 7 items');
  assert.equal(await page.locator('.tasks-heading .count').count(), 0);
  const search = page.locator('#actions-search');
  await search.fill('proposal');
  assert.equal(await inbox.textContent(), '1 / 3 items');
  assert.equal(await tasks.textContent(), '0 / 7 items');
  assert.equal(await page.locator('.inbox-summary').getAttribute('aria-expanded'), 'false');
  await page.locator('#refresh-actions').click();
  assert.equal(await inbox.textContent(), '1 / 3 items');
  assert.equal(await tasks.textContent(), '0 / 7 items');
  await page.locator('#refresh-actions[aria-busy="false"]').waitFor();
  for (const width of [1440, 1000, 900, 820, 780, 740, 700, 660, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    // Let the refresh tooltip reposition after resizing before checking overflow.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const box = await page.locator('.queue-counts').boundingBox();
    const refresh = await page.locator('#refresh-actions').boundingBox();
    const input = await search.boundingBox();
    assert.ok(box.x + box.width <= refresh.x + 1);
    assert.ok(Math.abs(box.y + box.height / 2 - refresh.y - refresh.height / 2) < 2);
    assert.ok(input.width > 150);
    const contentWidth = await page.locator('main').evaluate(el => {
      const style = getComputedStyle(el);
      return el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    });
    if (width > 760 && contentWidth > 560) {
      assert.ok(Math.abs(input.y + input.height / 2 - refresh.y - refresh.height / 2) < 2, `Keep one row at ${contentWidth}px content width`);
    } else {
      assert.ok(input.y + input.height <= box.y, `Wrap only at narrow content widths: ${contentWidth}px`);
      const toolbar = await page.locator('.inbox-tasks-toolbar').boundingBox();
      assert.ok(Math.abs(box.x - toolbar.x) < 1, 'Wrapped counters start at the left edge');
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
});

test('Inbox hover opens after 150ms and cancels a brief pass', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-11-09T12:00:00Z') });
  await page.goto(base + '/?gmail=ready#inbox-and-tasks');
  await page.locator('#refresh-actions[aria-busy="false"]').waitFor();
  await page.clock.pauseAt(new Date('2026-11-09T12:01:00Z'));
  const summary = page.locator('.inbox-summary');
  const move = async locator => { const box = await locator.boundingBox(); await page.mouse.move(box.x + 10, box.y + box.height / 2); };
  await move(summary); await page.clock.runFor(149);
  assert.equal(await summary.getAttribute('aria-expanded'), 'false');
  await move(page.locator('#inbox-title')); await page.clock.runFor(500);
  assert.equal(await summary.getAttribute('aria-expanded'), 'false');
  await move(summary); await page.clock.runFor(150);
  assert.equal(await summary.getAttribute('aria-expanded'), 'true');
});

test('Header tabs support keyboard navigation at every width and preserve drafts and history', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  const navigation = page.locator('#portal-navigation');
  assert.equal(await navigation.getByRole('button').count(), 2);
  for (const width of [760, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await navigation.isVisible());
  }
  await page.locator('#tab-calendar').focus();
  await page.keyboard.press('Space');
  await page.locator('#calendar-panel').waitFor({ state: 'hidden' });
  assert.ok(await page.locator('#actions-panel').isVisible());
  await selectPortalTab(page, 'settings');
  await page.locator('#setting-name').fill('Preserved draft');
  await selectPortalTab(page, 'actions');
  await page.goBack();
  await page.locator('#setting-name').waitFor();
  assert.equal(await page.locator('#setting-name').inputValue(), 'Preserved draft');
  for (const width of [1280, 760, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: '/tmp/calendar-header-' + width + '.png' });
  }
});

test('Each nonempty home layout survives settings and reload; the last selected panel stays on', async t => {
  const page = await calendarPage(t, 'overlap', { viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
  const calendar = page.locator('#calendar-panel'), tasks = page.locator('#actions-panel');
  for (const [toggle, expected] of [[null,[true,true]], ['actions',[true,false]], ['actions',[true,true]], ['calendar',[false,true]]]) {
    if (toggle) await page.locator('#tab-' + toggle).click();
    if (expected.includes(false)) {
      assert.equal(await tasks.evaluate(el => getComputedStyle(el).marginTop), '0px');
      assert.equal(await tasks.evaluate(el => getComputedStyle(el).borderTopWidth), '0px');
      assert.equal(await tasks.evaluate(el => getComputedStyle(el).paddingTop), '0px');
    }
    assert.deepEqual([await calendar.isVisible(),await tasks.isVisible()], expected);
    await selectPortalTab(page, 'settings');
    assert.deepEqual([await calendar.isVisible(),await tasks.isVisible()], [false,false]);
    await page.locator('#portal-back').click();
    assert.deepEqual([await calendar.isVisible(),await tasks.isVisible()], expected);
    if (expected.includes(false)) {
      const last = page.locator(expected[0] ? '#tab-calendar' : '#tab-actions');
      await last.press('Space');
      assert.equal(await last.getAttribute('aria-pressed'), 'true');
    }
    await page.reload();
    await page.locator('.header-tabs').waitFor();
    assert.deepEqual([await calendar.isVisible(), await tasks.isVisible()], expected);
  }
});

test('Slack To-dos show unknown state and explain bounded checks and scopes in Settings', async t => {
  const page = await pageFor(t);
  await page.goto(base + '/?github=disconnected&slack=unknown#inbox-and-tasks');
  await page.waitForSelector('#action-items[aria-busy="false"] .action-item-list');
  assert.equal(await page.locator('.action-item-list > li').count(), 2);
  assert.match(await page.locator('.action-item-list').textContent(), /To-do \(status unknown\)/);
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-sources').click();
  assert.match(await page.locator('.slack-settings').textContent(), /31 days/);
  assert.equal(await page.locator('#slack-bookmark-limit').count(), 0);
  await page.locator('.slack-token-help .disclosure-trigger').click();
  await page.locator('#slack-token-permissions').waitFor({ state: 'visible' });
  for (const scope of ['search:read', 'channels:history', 'groups:history', 'im:history', 'mpim:history']) assert.ok((await page.locator('#slack-token-permissions').textContent()).includes(scope));
  await page.screenshot({ path: '/tmp/slack-todo-settings.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 900 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});

test('Diagnostics are collapsed below Tasks and remain readable on narrow screens', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await page.goto(base + '/?github=disconnected&slack=unknown#inbox-and-tasks');
  await page.waitForSelector('#action-items[aria-busy="false"] .action-item-list');
  const host = page.locator('#action-diagnostics');
  const trigger = host.locator('.disclosure-trigger');
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(await host.locator('.portal-disclosure-content').getAttribute('inert'), '');
  await trigger.click();
  assert.match(await host.textContent(), /Completed To-dos/);
  assert.equal(await host.locator('.diagnostics-metrics > li').count(), 8);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await host.scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
  await page.screenshot({ path: '/tmp/portal-diagnostics-mobile.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: '/tmp/portal-diagnostics-desktop.png', fullPage: true });
});

test('Skeleton palettes and appearance persist independently, with automatic device switching', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce', viewport: { width: 390, height: 900 } });
  await selectPortalTab(page, 'settings');
  await page.getByRole('radio', { name: 'Dark', exact: true }).focus();
  await page.keyboard.press('Space');
  await page.locator('html[data-color-scheme="dark"]').waitFor();
  await page.waitForFunction(() => !document.querySelector('.theme-choice input').disabled);
  await page.getByRole('radio', { name: 'Dracula', exact: true }).focus();
  await page.keyboard.press('Space');
  await page.locator('html[data-theme="dracula"][data-color-scheme="dark"]').waitFor();
  await page.waitForFunction(() => !document.querySelector('.theme-choice input').disabled);
  await page.reload();
  await page.locator('html[data-theme="dracula"][data-color-scheme="dark"]').waitFor();
  assert.equal(await page.getByRole('radio', { name: 'Dracula', exact: true }).isChecked(), true);
  assert.equal(await page.getByRole('radio', { name: 'Dark', exact: true }).isChecked(), true);
  const background = () => page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor);
  const dark = await background();
  await page.getByRole('radio', { name: 'Automatic', exact: true }).focus();
  await page.keyboard.press('Space');
  await page.locator('html[data-theme="dracula"][data-color-scheme="auto"]').waitFor();
  await page.emulateMedia({ colorScheme: 'dark' });
  assert.equal(await background(), dark);
  await page.emulateMedia({ colorScheme: 'light' });
  assert.notEqual(await background(), dark);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});

test('Skeleton segmented controls track selection, keyboard changes and explicit appearance overrides', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce', colorScheme: 'light' });
  await selectPortalTab(page, 'settings');
  const colors = async () => page.locator('.theme-mode [data-part="item-text"][data-state="checked"]').evaluate(el => ({
    text: getComputedStyle(el).color,
    fill: getComputedStyle(document.querySelector('.theme-mode [data-part="indicator"]')).backgroundColor,
  }));
  await page.locator('.theme-mode label').filter({ hasText: 'Dark' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'dark');
  const forcedDark = await colors();
  await page.emulateMedia({ colorScheme: 'dark' });
  assert.deepEqual(await colors(), forcedDark, 'Explicit dark appearance ignores the device setting');
  await page.locator('.theme-mode label').filter({ hasText: 'Light' }).click();
  await page.waitForFunction(() => document.documentElement.dataset.colorScheme === 'light');
  const forcedLight = await colors();
  assert.notEqual(forcedLight.text, forcedDark.text);
  assert.notEqual(forcedLight.fill, forcedDark.fill);
  await page.emulateMedia({ colorScheme: 'light' });
  assert.deepEqual(await colors(), forcedLight, 'Explicit light appearance ignores the device setting');
});

test('Inbox content fills its card and fully collapses; task rows retain padding and readable badges', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await page.goto(base + '/?gmail=ready#inbox-and-tasks');
  await page.locator('#refresh-actions[aria-busy="false"]').waitFor();
  const summary = page.locator('.inbox-summary');
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForFunction(compact => document.documentElement.dataset.compact === String(compact), width <= 760);
    assert.equal(await page.locator('.inbox-card .portal-disclosure-content').evaluate(el => el.getBoundingClientRect().height), 0);
    const closed = await page.locator('.inbox-card').evaluate(el => ({ card: el.getBoundingClientRect().height, summary: el.querySelector('.inbox-summary').getBoundingClientRect().height }));
    assert.equal(closed.card - closed.summary, 2, 'Only the card border remains around a closed summary');
    await summary.click();
    await page.locator('.inbox-message-title').first().waitFor();
    const open = await page.locator('.inbox-card').evaluate(el => ({
      card: el.getBoundingClientRect().width,
      content: el.querySelector('.portal-disclosure-content').getBoundingClientRect().width,
      list: el.querySelector('.inbox-message-list').getBoundingClientRect().width,
    }));
    assert.ok(Math.abs(open.card - open.content - 2) < 1);
    assert.ok(open.card - open.list <= 32, 'Inbox messages use the full card width apart from deliberate gutters');
    const row = await page.locator('.action-item-list > li').first().evaluate(el => ({
      left: parseFloat(getComputedStyle(el).paddingLeft),
      right: parseFloat(getComputedStyle(el).paddingRight),
      badge: parseFloat(getComputedStyle(el.querySelector('.action-item-kind')).fontSize),
    }));
    assert.equal(row.left, 16);
    assert.equal(row.right, 16);
    assert.equal(row.badge, 12);
    await summary.click();
    assert.equal(await page.locator('.inbox-message-list').isVisible(), false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
});

test('Compact header icons remain small, centered and aligned across sections and screen widths', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  for (const width of [600, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForFunction(() => document.documentElement.dataset.compact === 'true');
    await page.locator('#portal-navigation').waitFor({ state: 'visible' });
    {
      const icons = await page.locator('.header-tab').evaluateAll(buttons => buttons.map(button => {
        const box = button.getBoundingClientRect(), icon = button.querySelector('svg').getBoundingClientRect();
        return { buttonWidth: box.width, buttonHeight: box.height, width: icon.width, height: icon.height, centerY: icon.y + icon.height / 2, dx: box.x + box.width / 2 - icon.x - icon.width / 2, dy: box.y + box.height / 2 - icon.y - icon.height / 2 };
      }));
      assert.equal(icons.length, 3);
      for (const icon of icons) {
        assert.equal(icon.buttonWidth, 30); assert.equal(icon.buttonHeight, 30);
        assert.equal(icon.width, 18); assert.equal(icon.height, 18);
        assert.ok(Math.abs(icon.dx) < 1 && Math.abs(icon.dy) < 1);
        assert.ok(Math.abs(icons[0].centerY - icon.centerY) < 1);
      }
      assert.equal(await page.locator('.header-tab[aria-pressed="true"]').count(), 2);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.ok((await page.locator('.site-header').boundingBox()).height <= 44);
  }
});

test('Skeleton forms normalize checkboxes and selects and keep input and button sizes consistent', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-sources').click();
  const font = locator => locator.evaluate(el => getComputedStyle(el).fontSize);
  const select = page.locator('#actions-cache-seconds');
  assert.equal(await font(select), '14px');
  assert.equal(await font(page.locator('#add-slack')), '12px');
  assert.equal(await select.evaluate(el => getComputedStyle(el).appearance), 'none');
  await select.selectOption('3600');
  await page.locator('#actions-cache-settings-status').getByText('Saved', { exact: true }).waitFor();
  await page.reload();
  assert.equal(await select.inputValue(), '3600');
  await page.setViewportSize({ width: 390, height: 900 });
  assert.equal(await font(select), '16px');
  await selectPortalTab(page, 'actions');
  const search = page.locator('#actions-search');
  await search.fill('Expense');
  assert.equal(await search.evaluate(el => getComputedStyle(el).boxShadow), 'none');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});

test('Skeleton tag sizing and outlined connection buttons work in light and dark modes', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-sources').click();
  for (const scheme of ['light', 'dark']) {
    await page.evaluate(scheme => { document.documentElement.dataset.colorScheme = scheme; }, scheme);
    for (const id of ['add-slack', 'add-github']) {
      const button = page.locator('#' + id);
      const style = await button.evaluate(el => {
        const s = getComputedStyle(el);
        return { background: s.backgroundColor, border: s.borderTopWidth, font: s.fontSize };
      });
      assert.equal(style.background, 'rgba(0, 0, 0, 0)');
      assert.equal(style.border, '1px');
      assert.equal(style.font, '12px');
    }
  }
});

test('Type suggestions show service icons, combine OR chips with text, and filter both queue counts', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await page.goto(base + '/?gmail=ready#inbox-and-tasks');
  await page.locator('#refresh-actions[aria-busy="false"]').waitFor();
  const search = page.locator('#actions-search');
  const rows = page.locator('.action-item-list > li');
  const total = await rows.count();
  assert.ok(total > 1);
  await search.fill('is:');
  await page.getByRole('option', { name: 'Slack · To-do', exact: true }).waitFor();
  assert.equal(await page.getByRole('option').count(), 6);
  assert.equal(await page.locator('.action-type-option .service-logo').count(), 6);
  await page.getByRole('option', { name: 'Slack · To-do', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.action-type-chip[data-filter-type="todo"]'));
  assert.equal(await search.inputValue(), '');
  const slackCount = await rows.count();
  assert.ok(slackCount > 0 && slackCount < total);
  assert.equal(await rows.locator('.service-logo:not(.service-logo-slack)').count(), 0);
  assert.match(await page.locator('#inbox-total-count').textContent(), /^0 \/ /);
  await search.fill('is:mail');
  await page.getByRole('option', { name: 'Gmail · Unread mail', exact: true }).waitFor();
  await search.press('ArrowDown');
  await search.press('Enter');
  await page.locator('.action-type-chip[data-filter-type="mail"]').waitFor();
  assert.equal(await page.locator('.action-type-chip .service-logo').count(), 2);
  assert.equal(await rows.count(), slackCount);
  assert.doesNotMatch(await page.locator('#inbox-total-count').textContent(), /^0 \/ /);
  const title = (await rows.first().locator('.action-item-title').textContent()).trim();
  await search.fill(title);
  await page.waitForFunction(() => document.querySelectorAll('.action-item-list > li').length === 1);
  await page.locator('#refresh-actions').click();
  await page.locator('#refresh-actions[aria-busy="false"]').waitFor();
  assert.equal(await search.inputValue(), title);
  assert.equal(await page.locator('.action-type-chip').count(), 2);
  await selectPortalTab(page, 'actions');
  await selectPortalTab(page, 'actions');
  assert.equal(await search.inputValue(), title);
  await search.fill('');
  await search.press('Backspace');
  assert.equal(await page.locator('.action-type-chip[data-filter-type="mail"]').evaluate(el => el === document.activeElement), true);
  await page.keyboard.press('Backspace');
  assert.equal(await page.locator('.action-type-chip').count(), 1);
  await page.locator('.action-type-chip').click();
  assert.equal(await rows.count(), total);
  await search.fill('release is:issue');
  await page.getByRole('option', { name: 'GitHub · Assigned issue', exact: true }).click();
  assert.equal(await search.inputValue(), 'release');
  assert.equal(await page.locator('.action-type-chip[data-filter-type="issue"]').count(), 1);
});

test('Type search supports Japanese, IME, dismissal, duplicate prevention and compact themes', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  await selectPortalTab(page, 'actions');
  const search = page.locator('#actions-search');
  await search.fill('release is:');
  await page.getByRole('option').first().waitFor();
  await search.press('Escape');
  await page.getByRole('listbox').waitFor({ state: 'hidden' });
  assert.equal(await search.inputValue(), 'release is:');
  await search.fill('is:nosuchtype');
  await page.getByText('No matching types', { exact: true }).waitFor();
  await search.press('Enter');
  assert.equal(await search.inputValue(), 'is:nosuchtype');
  assert.equal(await page.getByRole('listbox').isVisible(), true, 'Enter with no candidate keeps suggestions open');
  assert.equal(await page.locator('.action-type-chip').count(), 0);
  await search.fill('is:issue');
  await page.getByRole('option', { name: 'GitHub · Assigned issue', exact: true }).waitFor();
  await search.dispatchEvent('compositionstart');
  await search.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
  assert.equal(await page.locator('.action-type-chip').count(), 0);
  await search.dispatchEvent('compositionend');
  await page.evaluate(() => { document.documentElement.lang = 'ja'; document.dispatchEvent(new Event('portal:languagechange')); });
  await search.fill('is:レビュー');
  await page.getByRole('option').first().waitFor();
  assert.equal(await page.getByRole('option').count(), 2);
  await page.getByRole('option', { name: 'GitHub · チームへのレビュー依頼', exact: true }).click();
  await search.fill('is:team-review');
  assert.equal(await page.getByRole('option').count(), 0);
  for (const scheme of ['light', 'dark']) {
    await page.evaluate(scheme => { document.documentElement.dataset.colorScheme = scheme; }, scheme);
    for (const width of [1280, 760, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await search.fill('is:');
      await page.getByRole('option').first().waitFor();
      await page.waitForFunction(() => {
        const box = document.querySelector('.action-type-options')?.getBoundingClientRect();
        return box && box.x >= 0 && box.right <= innerWidth + 1;
      });
      const box = await page.getByRole('listbox').boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width + 1);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
  }
  await selectPortalTab(page, 'settings');
  assert.equal(await page.getByRole('listbox').isVisible(), false);
});

test('Search shortcut focuses the visible field without clearing text or type chips', async t => {
  const page = await pageFor(t);
  const shortcut = await page.evaluate(() => /Mac|iPhone|iPad|iPod/.test(navigator.platform) ? 'Meta+k' : 'Control+k');
  await page.locator('#actions-search').fill('portal');
  await page.locator('#tab-actions').focus();
  await page.keyboard.press(shortcut);
  assert.equal(await page.locator('#actions-search').evaluate(el => el === document.activeElement), true);
  assert.equal(await page.locator('#actions-search').inputValue(), 'portal');
  await selectPortalTab(page, 'actions');
  await page.locator('#actions-search').fill('is:todo');
  await page.getByRole('option', { name: /Slack.*To-do/ }).click();
  await page.locator('#actions-search').fill('draft');
  await page.locator('#tab-actions').focus();
  await page.keyboard.press(shortcut);
  assert.equal(await page.locator('#actions-search').evaluate(el => el === document.activeElement), true);
  assert.equal(await page.locator('#actions-search').inputValue(), 'draft');
  assert.equal(await page.locator('[data-filter-type="todo"]').count(), 1);
  for (const width of [1280, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.locator('.action-search-control').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
    assert.ok(await page.locator('.action-search-control .search-shortcut').textContent());
  }
  await selectPortalTab(page, 'settings');
  await page.locator('#setting-name').focus();
  assert.equal(await page.evaluate(() => {
    const mac = /Mac|iPhone|iPad|iPod/.test(navigator.platform);
    const event = new KeyboardEvent('keydown', { key: 'k', metaKey: mac, ctrlKey: !mac, bubbles: true, cancelable: true });
    document.activeElement.dispatchEvent(event);
    return event.defaultPrevented;
  }), false);
  assert.equal(await page.locator('#setting-name').evaluate(el => el === document.activeElement), true);
});

for (const locale of ['en-US', 'ja-JP']) {
  test(`Additional extension ID validates and persist in settings (${locale})`, async t => {
    const page = await pageFor(t, { locale, viewport: { width: 390, height: 844 } });
    await page.evaluate(() => { location.hash = '#settings/extension'; });
    await page.locator('#side-panel-url').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#side-panel-url').inputValue(), '');
    assert.match(await page.locator('#side-panel-url-help').textContent(), locale === 'ja-JP' ? /ローカルプレビュー/ : /local preview/);
    const input = page.locator('#side-panel-extension-ids');
    const save = page.locator('#side-panel-settings-form button[type="submit"]');
    const status = page.locator('#side-panel-settings-status');
    const first = 'a'.repeat(32);
    assert.equal(await input.evaluate(el => el.tagName), 'INPUT');
    await input.fill(first);
    await save.click();
    await page.waitForFunction(() => document.getElementById('side-panel-settings-status').getAttribute('aria-busy') === 'false');
    assert.equal(await input.inputValue(), first);
    assert.match(await status.textContent(), locale === 'ja-JP' ? /保存しました/ : /Saved/);
    await page.reload();
    assert.equal(await input.inputValue(), first);
    await input.fill('not-an-extension-id');
    await save.click();
    assert.equal(await input.getAttribute('aria-invalid'), 'true');
    assert.match(await status.textContent(), /32/);
    await page.reload();
    assert.equal(await input.inputValue(), first, 'invalid input does not replace saved IDs');
    await input.fill('');
    await save.click();
    await page.waitForFunction(() => document.getElementById('side-panel-settings-status').getAttribute('aria-busy') === 'false');
    await page.reload();
    assert.equal(await input.inputValue(), '');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  });
}

test('Navigation and view icons animate on hover at one cadence, reset on leave and honor reduced motion', async t => {
  const page = await calendarPage(t, 'overlap');
  const selectors = ['#tab-actions', '#tab-calendar', '#tab-settings', '#calendar-filter-nearby', '#calendar-filter-free', '#calendar-filter-all'];
  const animations = control => control.locator('.icon-motion-part, .coffee-steam').evaluateAll(parts => parts.flatMap(el => el.getAnimations()).map(animation => animation.effect.getTiming().duration));
  for (const selector of selectors) {
    const control = page.locator(selector);
    await page.mouse.move(0, 0);
    assert.deepEqual(await animations(control), [], selector + ' is still at rest');
    const before = await control.boundingBox();
    await control.hover();
    const durations = await animations(control);
    assert.ok(durations.length > 0, selector + ' animates');
    assert.ok(durations.every(duration => duration === 1800), selector + ' shares the cadence');
    const after = await control.boundingBox();
    assert.equal(after.width, before.width); assert.equal(after.height, before.height);
    await page.mouse.move(0, 0);
    assert.deepEqual(await animations(control), [], selector + ' stops on leave');
  }
  await page.keyboard.press('Tab');
  await page.locator('#tab-settings').focus();
  assert.deepEqual(await animations(page.locator('#tab-settings')), [1800], 'Keyboard focus also animates');
  await page.locator('#tab-settings').blur();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const selector of selectors) {
    const control = page.locator(selector);
    await control.hover();
    assert.deepEqual(await animations(control), [], selector + ' respects reduced motion');
  }
});

test('Appearance mode icons have localized tooltips, preserve selection and respect reduced motion', async t => {
  for (const locale of ['en-US', 'ja-JP']) {
    const page = await pageFor(t, { locale, viewport: { width: 390, height: 844 } });
    await selectPortalTab(page, 'settings');
    const labels = locale === 'ja-JP' ? ['自動', 'ライト', 'ダーク'] : ['Automatic', 'Light', 'Dark'];
    const modes = ['auto', 'light', 'dark'];
    for (const [index, mode] of modes.entries()) {
      const control = page.locator('#theme-mode-' + mode);
      const parts = control.locator('.icon-motion-part');
      const animations = () => parts.evaluateAll(elements => elements.flatMap(el => el.getAnimations()).map(a => a.effect.getTiming().duration));
      // Tooltips intentionally close on scroll. Finish bringing these below-fold
      // controls into view before testing a pointer that rests over the icon.
      await page.locator('#settings-panel').evaluate(el => Promise.all(el.getAnimations().map(animation => animation.finished)));
      await control.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.mouse.move(0, 0);
      const box = await control.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.getByRole('tooltip', { name: labels[index], exact: true }).waitFor();
      assert.equal(await control.locator('svg').count(), 1);
      assert.ok((await animations()).length > 0);
      assert.ok((await animations()).every(duration => duration === 1800));
      assert.equal(await control.getByRole('radio', { name: labels[index], exact: true }).count(), 1);
      await page.mouse.move(0, 0);
      assert.deepEqual(await animations(), [], 'Motion stops when the pointer leaves');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await control.hover();
      assert.deepEqual(await animations(), []);
      await control.click();
      await page.waitForFunction(mode => document.documentElement.dataset.colorScheme === mode, mode);
      assert.equal(await control.getByRole('radio').isChecked(), true);
      await page.waitForFunction(() => !document.querySelector('.theme-mode input').disabled);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await control.getByRole('radio').blur();
    }
    await page.mouse.move(0, 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({ path: '/tmp/appearance-mode-icons-' + locale + '.png', fullPage: true });
  }
});

test('Header stays visible while scrolling at desktop and compact widths, with usable navigation', async t => {
  for (const width of [1280, 390]) {
    const page = await pageFor(t, { viewport: { width, height: 720 }, reducedMotion: 'reduce' });
    await selectPortalTab(page, 'settings');
    const header = page.locator('.site-header');
    const before = await header.boundingBox();
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForFunction(() => window.scrollY > 300);
    const after = await header.boundingBox();
    assert.ok(Math.abs(after.y) < 1, 'Header stays at the top');
    assert.equal(after.height, before.height);
    assert.equal(await header.evaluate(el => getComputedStyle(el).backgroundColor), await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor));
    assert.equal(await page.locator('#portal-back').evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), true, 'Scrolled content does not cover navigation');
    await page.locator('#setting-description').evaluate(el => el.scrollIntoView({ block: 'start' }));
    assert.ok((await page.locator('#setting-description').boundingBox()).y >= after.height, 'Scroll targets remain below the header');
    await page.screenshot({ path: '/tmp/portal-sticky-header-' + width + '.png' });
    await selectPortalTab(page, 'actions');
    await page.locator('#actions-panel').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#tab-actions').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
});
