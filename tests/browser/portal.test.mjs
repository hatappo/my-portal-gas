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

  }
  const touch = await pageFor(t, { hasTouch: true, viewport: { width: 390, height: 1000 }, reducedMotion: 'reduce' });
  await touch.goto(base + '/?gmail=ready#inbox-and-tasks');
  await touch.locator('#refresh-actions[aria-busy="false"]').waitFor();
  const button = touch.locator('.inbox-summary'); await button.waitFor();
  await button.tap(); await touch.locator('.inbox-message-title').first().waitFor();
  assert.equal(await button.getAttribute('aria-expanded'), 'true');
  assert.equal(await touch.locator('.inbox-message-title svg').first().evaluate(el => getComputedStyle(el).display), 'inline-block');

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

test(`Additional extension ID validates and persist in settings (ja-JP)`, async t => {
  const page = await pageFor(t, { locale: 'ja-JP', viewport: { width: 390, height: 844 } });
  await page.evaluate(() => { location.hash = '#settings/extension'; });
  await page.locator('#side-panel-url').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#side-panel-url').inputValue(), '');
  assert.match(await page.locator('#side-panel-url-help').textContent(), /ローカルプレビュー/);
  const input = page.locator('#side-panel-extension-ids');
  const save = page.locator('#side-panel-settings-form button[type="submit"]');
  const status = page.locator('#side-panel-settings-status');
  const first = 'a'.repeat(32);
  assert.equal(await input.evaluate(el => el.tagName), 'INPUT');
  await input.fill(first);
  await save.click();
  await page.waitForFunction(() => document.getElementById('side-panel-settings-status').getAttribute('aria-busy') === 'false');
  assert.equal(await input.inputValue(), first);
  assert.match(await status.textContent(), /保存しました/);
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
