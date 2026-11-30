import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base, calendarPage, pageFor, selectPortalTab } from './portal-fixture.mjs';

test('Calendar compact rows expand on hover and focus, and remain available across main tabs', async t => {
  const page = await calendarPage(t, 'overlap', { viewport: { width: 1440, height: 1000 } });
  assert.equal(await page.locator('.calendar-event[data-state="current"]:not(.is-gap)').count(), 2);
  assert.equal(await page.locator('.calendar-event[data-state="next"][data-expanded="true"]').count(), 1);
  const later = page.locator('.calendar-event[data-state="future"]:not(.is-gap)').first();
  const before = await later.boundingBox();
  await later.hover();
  await page.waitForFunction(() => document.querySelector('.calendar-event[data-state="future"]:not(.is-gap)').dataset.expanded === 'true');
  await page.waitForTimeout(300);
  assert.ok((await later.boundingBox()).height > before.height + 30);
  assert.equal(await later.locator('.calendar-event-detail').getAttribute('inert'), null);
  await page.locator('#calendar-panel .calendar-panel-controls').hover();
  await page.waitForFunction(() => document.querySelector('.calendar-event[data-state="future"]:not(.is-gap)').dataset.expanded === 'false');
  assert.equal(await later.locator('.calendar-event-detail').getAttribute('inert'), '');
  const past = page.locator('.calendar-event[data-state="past"]:not(.is-gap)').first();
  await past.locator('button').focus();
  await page.waitForFunction(() => document.querySelector('.calendar-event[data-state="past"]:not(.is-gap)').dataset.expanded === 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await past.locator('button').evaluate(el => getComputedStyle(el).transitionDuration), '0s');
  await selectPortalTab(page, 'settings');
  assert.equal(await page.locator('#calendar-panel').isVisible(), false);
  await page.locator('#portal-back').click();
  assert.equal(await page.locator('#calendar-panel').isVisible(), true);
  await page.locator('#tab-calendar').click();
  assert.equal(await page.locator('#actions-panel').isVisible(), true);

});

test('Calendar settings persist, narrow screens remain usable and in-page notices can be enabled', async t => {
  const page = await calendarPage(t, 'alert', { viewport: { width: 390, height: 900 }, isMobile: true, hasTouch: true });
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-calendar').click();
  await page.locator('#settings-calendar-panel').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#settings-tab-calendar').textContent(), 'Calendar');
  assert.equal(await page.locator('#calendar-panel').isVisible(), false);
  assert.ok(await page.locator('#portal-back').isVisible());
  await page.getByRole('button', { name: 'Load calendars', exact: true }).click();
  await page.getByLabel('Personal', { exact: true }).check();
  await page.getByLabel('Calendar cache duration', { exact: true }).selectOption('900');
  await page.getByLabel('Upcoming-event notice', { exact: true }).selectOption('5');
  await page.getByRole('button', { name: 'Preview notice', exact: true }).click();
  await page.locator('#calendar-notice-sample').waitFor();
  assert.equal(await page.locator('#calendar-notice-sample .calendar-event.is-approaching').count(), 1);
  assert.match(await page.locator('#calendar-notice-sample').textContent(), /Next in 5′/);
  await page.getByRole('button', { name: 'Preview notice', exact: true }).click();
  await page.waitForFunction(() => document.activeElement?.getAttribute('aria-controls') === 'calendar-notice-sample');
  await page.locator('.calendar-settings button[type="submit"]').click();
  await page.waitForFunction(() => document.querySelector('.calendar-settings .settings-form-status')?.textContent === 'Saved');
  await page.reload();
  await page.locator('.calendar-settings fieldset:not([disabled])').waitFor();
  assert.equal(await page.getByLabel('Calendar cache duration', { exact: true }).inputValue(), '900');
  assert.equal(await page.getByLabel('Upcoming-event notice', { exact: true }).inputValue(), '5');
  assert.equal(await page.getByLabel('Animate upcoming events', { exact: true }).count(), 0);
  await selectPortalTab(page, 'actions');
  await selectPortalTab(page, 'calendar');
  await page.locator('.calendar-all-day-trigger').tap();
  assert.equal(await page.locator('.calendar-all-day-pin').getAttribute('aria-pressed'), 'true');
  await page.locator('.calendar-all-day-trigger').tap();
  assert.equal(await page.locator('.calendar-all-day').getAttribute('data-expanded'), 'false');
  const later = page.locator('.calendar-event[data-state="future"]:not(.is-gap)').first();
  await later.locator('button').tap();
  assert.equal(await later.getAttribute('data-expanded'), 'true');
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
  await page.locator('#tab-calendar').click();
  await selectPortalTab(page, 'actions');
  await page.locator('#calendar-panel').waitFor({ state: 'hidden' });
});

test('Calendar empty and partial states never imply false free time', async t => {
  const page = await calendarPage(t, 'partial');
  assert.ok(await page.locator('.calendar-event').count() > 0);
  assert.equal(await page.locator('.calendar-event.is-gap').count(), 0);
  assert.match(await page.locator('.calendar-notice').textContent(), /Some calendars could not be loaded/);
  await page.goto(base + '/?calendar=empty');
  await selectPortalTab(page, 'calendar');
  await page.getByText('No events today.', { exact: true }).waitFor();
  assert.equal(await page.locator('.calendar-event').count(), 0);
  await page.goto(base + '/?calendar=unauthorized');
  await selectPortalTab(page, 'calendar');
  await page.getByText('Calendar authorization is required. Run authorizePortal in the GAS editor and grant access.', { exact: true }).first().waitFor();
  assert.equal(await page.locator('#calendar-panel .refresh-catalog').isEnabled(), true);
});

test('Calendar all-day card can be hovered, pinned and explicitly collapsed; upcoming motion respects reduced motion', async t => {
  const page = await calendarPage(t, 'pulse', { viewport: { width: 1440, height: 1000 } });
  const allDay = page.locator('.calendar-all-day');
  const header = allDay.locator('.calendar-all-day-trigger');
  assert.match(await header.textContent(), /All-day events.*4/);
  assert.equal(await allDay.getAttribute('data-expanded'), 'false');
  const closedHeight = (await allDay.boundingBox()).height;
  const pastHeight = (await page.locator('.calendar-event[data-state="past"]:not(.is-gap)').first().boundingBox()).height;
  assert.equal(closedHeight, pastHeight);
  assert.equal(await allDay.locator('.calendar-all-day-pin').isVisible(), false);
  const badge = page.locator('.calendar-next-badge');
  assert.equal(await badge.count(), 1);
  assert.equal(await badge.evaluate(el => getComputedStyle(el).animationName), 'none');
  assert.equal(await badge.textContent(), 'Next in 2′');
  assert.equal(await badge.evaluate(el => getComputedStyle(el).borderTopWidth), '0px');
  await allDay.hover();
  await page.waitForFunction(() => document.querySelector('.calendar-all-day').dataset.expanded === 'true');
  await page.waitForTimeout(250);
  assert.ok((await allDay.boundingBox()).height > closedHeight + 40);
  const pin = allDay.getByRole('button', { name: 'Keep all-day events expanded', exact: true });
  await pin.click();
  assert.equal(await pin.getAttribute('aria-pressed'), 'true');
  await page.locator('#calendar-panel .calendar-panel-controls').hover();
  await page.locator('#tab-calendar').focus();
  assert.equal(await allDay.getAttribute('data-expanded'), 'true');
  await pin.click();
  assert.equal(await allDay.getAttribute('data-expanded'), 'false', 'Unpin collapses even while hovered/focused');
  assert.equal(await allDay.locator('.calendar-all-day-body').getAttribute('inert'), '');
  await page.locator('#calendar-panel .calendar-panel-controls').hover();
  await allDay.hover();
  await page.waitForFunction(() => document.querySelector('.calendar-all-day').dataset.expanded === 'true');
  await page.locator('#calendar-panel .calendar-panel-controls').hover();
  assert.equal(await allDay.getAttribute('data-expanded'), 'false', 'First hover after unpin must close on pointer leave');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await badge.evaluate(el => getComputedStyle(el).animationName), 'none');
  assert.equal(await allDay.locator('.calendar-all-day-body').evaluate(el => getComputedStyle(el).transitionDuration), '0s');
  await page.locator('#calendar-panel .calendar-panel-controls').focus();
  await header.focus();
  await page.keyboard.press('Enter');
  assert.equal(await pin.getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Enter');
  assert.equal(await allDay.getAttribute('data-expanded'), 'false');
});

test('Calendar segmented filters preserve rows and always reserve layout space across screen sizes', async t => {
  const page = await calendarPage(t, '', { viewport: { width: 1000, height: 900 }, reducedMotion: 'reduce' });
  const count = await page.locator('.calendar-event').count();
  const filters = page.getByRole('radiogroup', { name: 'Schedule display' });
  await filters.locator('label').filter({ hasText: 'Free' }).click();
  assert.equal(await page.locator('.calendar-event').count(), count);
  assert.equal(await page.locator('.calendar-event:not(.is-gap)[data-expanded="true"]').count(), 0);
  assert.ok(await page.locator('.calendar-event.is-gap[data-expanded="true"]').count() > 0);
  for (const row of await page.locator('.calendar-event:not(.is-gap)').all()) {
    assert.equal((await row.locator('.calendar-event-trigger').boundingBox()).height, 10);
    assert.equal(await row.locator('.calendar-event-copy').evaluate(el => getComputedStyle(el).visibility), 'hidden');
  }
  assert.equal(await page.locator('.calendar-next-badge').isVisible(), false);
  await filters.locator('label').filter({ hasText: 'All' }).click();
  assert.equal(await page.locator('.calendar-event[data-expanded="true"]').count(), count);
  assert.equal(await page.locator('.calendar-all-day').getAttribute('data-expanded'), 'true');
  assert.equal(await page.locator('.calendar-all-day-pin').isVisible(), false);
  await filters.locator('label').filter({ hasText: 'Free' }).click();
  assert.equal(await page.locator('.calendar-event:not(.is-gap)[data-expanded="true"]').count(), 0);
  assert.equal(await page.locator('.calendar-all-day').getAttribute('data-expanded'), 'false');
  const current = page.locator('.calendar-event[data-state="current"]:not(.is-gap)').first();
  await current.hover();
  await page.waitForFunction(() => document.querySelector('.calendar-event[data-state="current"]:not(.is-gap)').dataset.expanded === 'true');
  await filters.hover();
  await page.waitForFunction(() => document.querySelector('.calendar-event[data-state="current"]:not(.is-gap)').dataset.expanded === 'false');
  await filters.locator('label').filter({ hasText: 'Nearby' }).click();
  assert.equal(await page.locator('.calendar-event[data-state="current"][data-expanded="true"]:not(.is-gap)').count(), 1);
  const fill = page.locator('.calendar-event[data-state="current"]:not(.is-gap)');
  assert.match(await fill.evaluate(el => getComputedStyle(el).backgroundImage), /linear-gradient/);
  assert.equal(await page.locator('.calendar-remaining-label').first().textContent(), '25′ left');
  assert.equal(await page.locator('.calendar-dock').count(), 0);
  const filterBox = await filters.boundingBox(), refreshBox = await page.locator('#calendar-panel .refresh-catalog').boundingBox();
  assert.ok(Math.abs(filterBox.y + filterBox.height / 2 - refreshBox.y - refreshBox.height / 2) < 2, 'Filter and refresh share one row');
  await filters.getByRole('radio', { name: 'Nearby', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await filters.getByRole('radio', { name: 'Free', exact: true }).isChecked(), true);
  for (const width of [1000, 800, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const main = await page.locator('#actions-panel').boundingBox(), panel = await page.locator('#calendar-panel').boundingBox();
    assert.ok(panel.y + panel.height <= main.y + 1, 'Docked panel does not cover main content at ' + width);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
  await page.reload();
  await page.locator('#calendar-panel').waitFor({ state: 'visible' });
  await page.locator('#tab-calendar').click();
  assert.equal(await page.locator('#calendar-panel').isVisible(), false);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('portal-visible-panels')).includes('calendar')), false);
});

test('Past calendar rows remain reachable top-down, then collapse together outside the schedule', async t => {
  const page = await calendarPage(t, 'overlap', { viewport: { width: 1440, height: 1100 } });
  await page.locator('#tab-actions').click();
  await page.locator('.calendar-all-day').hover();
  await page.waitForTimeout(500);
  const rows = await page.locator('.calendar-event[data-state="past"]').all();
  for (const row of rows) {
    const box = await row.boundingBox();
    assert.ok(box.height >= 28, 'Inspection provides full-height hit targets');
    await page.mouse.move(box.x + 70, box.y + 14);
    await page.waitForTimeout(350);
    assert.equal(await row.getAttribute('data-expanded'), 'true', 'Moving down must not lose the next target');
  }
  await page.locator('#calendar-panel .calendar-panel-controls').hover();
  await page.waitForTimeout(350);
  assert.equal(await page.locator('.calendar-schedule').getAttribute('data-browsing-past'), 'false');
  assert.equal((await rows[0].boundingBox()).height, 10);
  assert.equal(await page.locator('.calendar-all-day').getAttribute('data-expanded'), 'false');
});

test('Calendar past inspection ends on current or future rows while explicit all-day pins remain', async t => {
  const page = await calendarPage(t, 'overlap', { viewport: { width: 1440, height: 1100 } });
  await selectPortalTab(page, 'calendar');
  const schedule = page.locator('.calendar-schedule');
  const allDay = page.locator('.calendar-all-day');
  const past = page.locator('.calendar-event[data-state="past"]:not(.is-gap)').first();
  for (const selector of ['[data-state="current"]:not(.is-gap)', '[data-state="next"]', '[data-state="future"]:not(.is-gap)', '[data-state="future"].is-gap']) {
    await allDay.hover();
    await page.waitForTimeout(300);
    await past.hover();
    await page.waitForTimeout(300);
    assert.equal(await schedule.getAttribute('data-browsing-past'), 'true');
    await page.locator('.calendar-event' + selector).first().hover();
    await page.waitForTimeout(350);
    assert.equal(await schedule.getAttribute('data-browsing-past'), 'false', selector);
    await page.waitForFunction(() => document.querySelector('.calendar-event[data-state="past"]:not(.is-gap)').getBoundingClientRect().height === 10);
    assert.equal(await allDay.getAttribute('data-expanded'), 'false');
  }
  // Keep the pointer outside the scrolling schedule while testing keyboard focus.
  await page.mouse.move(0, 0);
  await past.locator('button').focus();
  assert.equal(await schedule.getAttribute('data-browsing-past'), 'true');
  await page.locator('.calendar-event[data-state="next"] button').focus();
  assert.equal(await schedule.getAttribute('data-browsing-past'), 'false');
  await allDay.hover();
  await page.locator('.calendar-all-day-pin').click();
  await page.locator('.calendar-event[data-state="current"]:not(.is-gap)').first().hover();
  await page.waitForTimeout(350);
  assert.equal(await schedule.getAttribute('data-browsing-past'), 'false');
  assert.equal(await allDay.getAttribute('data-expanded'), 'true');
  assert.equal(await page.locator('.calendar-all-day-pin').getAttribute('aria-pressed'), 'true');
});

test('Calendar uses Lucide pin actions, stronger Next badges and vertical details when stacked', async t => {
  const page = await calendarPage(t, '', { viewport: { width: 700, height: 1100 }, reducedMotion: 'reduce' });
  await page.locator('.calendar-all-day').hover();
  const pin = page.locator('.calendar-all-day-pin');
  await pin.waitFor({ state: 'visible' });
  assert.equal(await pin.locator('svg:visible').count(), 1);
  assert.equal(await pin.locator('svg:visible path[d="m2 2 20 20"]').count(), 1);
  await pin.click();
  assert.equal(await pin.locator('svg:visible path[d="m2 2 20 20"]').count(), 1);
  await pin.click();
  await page.waitForFunction(() => document.querySelector('.calendar-all-day').dataset.expanded === 'false');
  const current = page.locator('.calendar-event[data-state="current"]:not(.is-gap)').first();
  // Measure together so a surrounding card's layout cannot change between reads.
  const layout = await current.evaluate(el => {
    const title = el.querySelector('.calendar-event-trigger').getBoundingClientRect();
    const detail = el.querySelector('.calendar-event-detail').getBoundingClientRect();
    return { titleBottom: title.bottom, detailTop: detail.top };
  });
  assert.ok(layout.detailTop >= layout.titleBottom - 1);
  assert.ok(await page.locator('.calendar-next-badge').evaluate(el => parseFloat(getComputedStyle(el).fontSize)) >= 11);
  for (const width of [1440, 1280, 1000, 700]) {
    await page.setViewportSize({ width, height: 1100 });
    await selectPortalTab(page, 'actions');
    const toolbar = page.locator('.actions-toolbar');
    const counts = await toolbar.locator('.queue-counts').boundingBox();
    const controls = await toolbar.locator('#refresh-actions').boundingBox();
    assert.ok(Math.abs(counts.y + counts.height / 2 - controls.y - controls.height / 2) < 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
});

test('Calendar hover waits 150ms, cancels brief passes, and keeps keyboard expansion immediate', async t => {
  const page = await pageFor(t, { timezoneId: 'Asia/Tokyo', reducedMotion: 'reduce', viewport: { width: 1440, height: 1100 } });
  await page.clock.install({ time: new Date('2026-11-07T03:00:00Z') });
  await page.goto(base + '/?calendar=overlap');
  await page.locator('#tab-actions').click();
  await page.locator('#calendar-panel .refresh-catalog[aria-busy="false"]').waitFor();
  await page.clock.pauseAt(new Date('2026-11-07T03:01:00Z'));
  const header = page.locator('#calendar-panel .calendar-panel-controls');
  const move = async locator => { const box = await locator.boundingBox(); await page.mouse.move(box.x + 10, box.y + box.height / 2); };
  for (const selector of ['.calendar-all-day', '.calendar-event[data-state="past"]:not(.is-gap)', '.calendar-event[data-state="future"]:not(.is-gap)']) {
    const row = page.locator(selector).first();
    await move(row);
    await page.clock.runFor(149);
    assert.equal(await row.getAttribute('data-expanded'), 'false', selector + ' should wait');
    if (!selector.includes('future')) assert.equal(await page.locator('.calendar-schedule').getAttribute('data-browsing-past'), 'false');
    await move(header);
    await page.clock.runFor(500);
    assert.equal(await row.getAttribute('data-expanded'), 'false', selector + ' should cancel');
    assert.equal(await page.locator('.calendar-schedule').getAttribute('data-browsing-past'), 'false');
    await move(row);
    await page.clock.runFor(150);
    assert.equal(await row.getAttribute('data-expanded'), 'true', selector + ' should expand');
    await move(header);
    await page.clock.runFor(500);
  }
  const future = page.locator('.calendar-event[data-state="future"]:not(.is-gap)').first();
  await future.locator('button').focus();
  assert.equal(await future.getAttribute('data-expanded'), 'true');
  await page.locator('.calendar-all-day-trigger').focus();
  assert.equal(await page.locator('.calendar-all-day').getAttribute('data-expanded'), 'true');
});

test('The default preview starts with a 15-minute reminder and keeps its appointment through refreshes', async t => {
  const page = await pageFor(t, { timezoneId: 'Asia/Tokyo', reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-11-07T03:00:00Z'));
  await page.goto(base);
  const badge = page.locator('#calendar-panel .is-approaching .calendar-next-badge');
  await badge.getByText('Next in 15′', { exact: true }).waitFor();
  await page.clock.setFixedTime(new Date('2026-11-07T03:06:00Z'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const refresh = page.locator('#calendar-panel .refresh-catalog[aria-busy="false"]');
  await refresh.waitFor();
  assert.equal(await badge.textContent(), 'Next in 9′');
  await refresh.click();
  await refresh.waitFor();
  assert.equal(await badge.textContent(), 'Next in 9′');
});

test('Calendar countdown changes at remaining-minute boundaries using the existing clock', async t => {
  const page = await pageFor(t, { timezoneId: 'Asia/Tokyo', reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-11-07T03:00:00Z') });
  await page.goto(base + '/?calendar=pulse');
  await selectPortalTab(page, 'calendar');
  await page.locator('#calendar-panel .refresh-catalog[aria-busy="false"]').waitFor();
  await page.clock.pauseAt(new Date('2026-11-07T03:00:30Z'));
  const badge = page.locator('#calendar-panel .calendar-next-badge');
  assert.equal(await badge.textContent(), 'Next in 2′');
  await page.clock.runFor(30000);
  assert.equal(await badge.textContent(), 'Next in 1′');
  await page.clock.runFor(60000);
  assert.match(await badge.textContent(), /^Next in \d+′$/);
});

test('Current calendar cards keep colored remaining minutes readable through the final minute', async t => {
  const page = await pageFor(t, { timezoneId: 'Asia/Tokyo', viewport: { width: 1280, height: 1100 }, reducedMotion: 'reduce' });
  await page.addInitScript(() => localStorage.setItem('portal-preview-calendar', JSON.stringify({ calendarIds: ['primary'], cacheSeconds: 21600, alertMinutes: 3 })));
  await page.clock.setFixedTime(new Date('2026-11-07T03:00:00Z'));
  await page.goto(base + '/?calendar=overlap');
  await selectPortalTab(page, 'calendar');
  await page.locator('#calendar-panel .refresh-catalog[aria-busy="false"]').waitFor();
  assert.equal(await page.locator('.calendar-remaining-label').count(), 2);
  assert.equal(await page.locator('.calendar-event mask').count(), 0);
  const current = page.locator('.calendar-event').filter({ has: page.locator('.calendar-remaining-label', { hasText: '25′' }) });
  assert.match(await current.locator('.calendar-event-trigger').getAttribute('aria-label'), /25 min remaining/);
  assert.match(await current.locator('.calendar-event-time').textContent(), /45′/);
  assert.equal(await current.locator('.calendar-remaining-label').evaluate(el => getComputedStyle(el).fontSize), await current.locator('.calendar-event-time').evaluate(el => getComputedStyle(el).fontSize));
  await page.clock.setFixedTime(new Date('2026-11-07T03:24:00Z'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const ending = page.locator('.calendar-event').filter({ has: page.locator('.calendar-remaining-label', { hasText: /^1′ left$/ }) });
  assert.equal(await ending.count(), 1);
  assert.equal(await ending.evaluate(el => el.style.getPropertyValue('--event-progress')), '97.78%');
  assert.equal(await ending.locator('.calendar-remaining-label').isVisible(), true);
  assert.notEqual(await ending.locator('.calendar-remaining-label').evaluate(el => getComputedStyle(el).color), 'rgba(0, 0, 0, 0)');
  assert.match(await ending.locator('.calendar-event-trigger').getAttribute('title'), /1 min remaining/);
  for (const width of [700, 320]) {
    await page.setViewportSize({ width, height: 1100 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
  await page.clock.setFixedTime(new Date('2026-11-07T03:25:00Z'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  assert.equal(await page.locator('.calendar-remaining-label').count(), 1);
  assert.equal(await page.locator('.calendar-remaining-label').textContent(), '20′ left');
});

test('Calendar upcoming card pulses without a modal or focus changes, and stops at start', async t => {
  const page = await pageFor(t, { timezoneId: 'Asia/Tokyo', viewport: { width: 1200, height: 900 } });
  await page.clock.install({ time: new Date('2026-11-07T03:00:00Z') });
  await page.goto(base + '/?calendar=pulse');
  await selectPortalTab(page, 'calendar');
  const card = page.locator('.calendar-event.is-approaching');
  await card.waitFor();
  assert.equal(await page.locator('[role=dialog]').count(), 0);
  assert.equal(await card.evaluate(el => getComputedStyle(el, '::before').animationName), 'calendar-upcoming-pulse');
  assert.equal(await card.evaluate(el => getComputedStyle(el, '::before').animationDuration), '1.8s');
  assert.equal(await card.locator('.calendar-next-badge').evaluate(el => getComputedStyle(el).animationName), 'none');
  await selectPortalTab(page, 'actions');
  const search = page.locator('#actions-search');
  await search.fill('Address');
  await page.clock.runFor(60000);
  assert.equal(await search.evaluate(el => el === document.activeElement), true);
  assert.equal(await card.locator('.calendar-next-badge').textContent(), 'Next in 1′');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await card.evaluate(el => getComputedStyle(el, '::before').animationName), 'none');
  await page.clock.runFor(60000);
  assert.equal(await card.count(), 0);
  assert.equal(await page.locator('[role=dialog]').count(), 0);
});

test('Calendar countdowns glitch only on value changes and honor reduced motion', async t => {
  const page = await calendarPage(t, 'pulse', { viewport: { width: 1000, height: 900 } });
  const times = page.locator('.calendar-changing-time');
  assert.equal(await times.evaluateAll(elements => elements.flatMap(el => el.getAnimations()).length), 0);
  await page.evaluate(() => {
    const original = Element.prototype.animate;
    window.__calendarGlitches = [];
    Element.prototype.animate = function(frames, options) {
      if (this.matches('.calendar-changing-time')) window.__calendarGlitches.push({ text: this.textContent, duration: options.duration });
      return original.call(this, frames, options);
    };
  });
  await page.clock.setFixedTime(new Date('2026-11-07T03:01:00Z'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  const glitches = await page.evaluate(() => window.__calendarGlitches);
  assert.equal(glitches.length, 2, 'Both current remaining minutes and the Next countdown change');
  assert.equal(glitches.every(item => item.duration === 320), true);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  assert.equal(await page.evaluate(() => window.__calendarGlitches.length), 2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(new Date('2026-11-07T03:02:00Z'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  assert.equal(await page.evaluate(() => window.__calendarGlitches.length), 2);
  assert.equal(await page.locator('#calendar-panel h2').count(), 0);

});

test('Calendar refresh is compact and Japanese countdowns keep clear of event links', async t => {
  const page = await calendarPage(t, 'pulse', { viewport: { width: 1000, height: 900 } });
  await page.evaluate(() => { document.documentElement.lang = 'ja'; document.dispatchEvent(new Event('portal:languagechange')); });
  const badge = page.locator('.calendar-next-badge');
  assert.equal(await badge.textContent(), '次の予定 2分後');
  assert.equal(await page.locator('.calendar-remaining-label').textContent(), '残り25分');
  const refresh = page.locator('#calendar-panel .refresh-catalog');
  assert.equal((await refresh.locator('svg').boundingBox()).width, 14);
  assert.ok((await refresh.boundingBox()).height <= 28);
  assert.equal((await page.locator('#refresh-actions svg').boundingBox()).width, 18, 'Tools keeps its usual size');
  for (const width of [1000, 700, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const badgeBox = await badge.boundingBox();
    const links = await page.locator('.calendar-event[data-state="next"] .calendar-event-detail a').all();
    for (const link of links) {
      const box = await link.boundingBox();
      assert.ok(box.x + box.width <= badgeBox.x || box.y + box.height <= badgeBox.y || box.y >= badgeBox.y + badgeBox.height);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
});

test('Calendar reminder can be silenced by keyboard and touch without changing notice settings', async t => {
  const page = await calendarPage(t, 'pulse', { viewport: { width: 1000, height: 900 } });
  const card = page.locator('.calendar-event[data-state="next"]').first();
  const button = card.getByRole('button', { name: 'Silence this reminder', exact: true });
  const badge = card.locator('.calendar-next-badge');
  const buttonBox = await button.boundingBox(), badgeBox = await badge.boundingBox();
  assert.ok(badgeBox.x + badgeBox.width <= buttonBox.x);
  assert.equal(await button.locator('svg').count(), 1);
  await button.focus();
  await page.keyboard.press('Enter');
  assert.equal(await card.getAttribute('data-reminder-active'), 'false');
  assert.equal(await card.evaluate(el => getComputedStyle(el, '::before').animationName), 'none');
  assert.equal(await badge.textContent(), 'Next in 2′');
  assert.equal(await card.locator('.calendar-event-trigger').evaluate(el => el === document.activeElement), true);
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-calendar').click();
  assert.equal(await page.getByLabel('Upcoming-event notice', { exact: true }).inputValue(), '3');
  await page.getByRole('button', { name: 'Preview notice', exact: true }).click();
  const sample = page.locator('#calendar-notice-sample');
  await sample.getByRole('button', { name: 'Silence this reminder', exact: true }).click();
  assert.equal(await sample.locator('.is-approaching.calendar-event').count(), 0);
  await page.getByRole('button', { name: 'Preview notice', exact: true }).click();
  await page.getByRole('button', { name: 'Preview notice', exact: true }).click();
  assert.equal(await sample.locator('.is-approaching.calendar-event').count(), 1);
  const mobile = await calendarPage(t, 'pulse', { viewport: { width: 390, height: 900 }, isMobile: true, hasTouch: true });
  await mobile.getByRole('button', { name: 'Silence this reminder', exact: true }).tap();
  assert.equal(await mobile.locator('.calendar-event.is-approaching').count(), 0);
});

test('Calendar authorization feedback stays near its control and uses themed error styling', async t => {
  const page = await calendarPage(t, 'unauthorized');
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-calendar').click();
  const load = page.getByRole('button', { name: 'Load calendars', exact: true });
  await load.click();
  const error = page.locator('#calendar-choices-error');
  await error.waitFor();
  assert.equal(await error.getAttribute('role'), 'alert');
  assert.equal(await load.getAttribute('aria-describedby'), 'calendar-choices-error');
  assert.equal(await page.locator('.calendar-settings > .portal-alert-error').count(), 0);
  assert.equal(await page.locator('#calendar-panel .portal-alert-error').count(), 1);
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForFunction(compact => document.documentElement.dataset.compact === String(compact), width <= 760);
    // Read both positions in the same frame while the responsive panel settles.
    const { buttonBox, errorBox } = await page.evaluate(() => ({
      buttonBox: document.querySelector('button[aria-describedby="calendar-choices-error"]').getBoundingClientRect().toJSON(),
      errorBox: document.querySelector('#calendar-choices-error').getBoundingClientRect().toJSON(),
    }));
    assert.ok(errorBox.y >= buttonBox.y + buttonBox.height);
    assert.ok(errorBox.y - buttonBox.y - buttonBox.height < 24);
    assert.ok(errorBox.x >= 0 && errorBox.x + errorBox.width <= width);
  }
  const colors = await error.evaluate(el => ({ text: getComputedStyle(el).color, background: getComputedStyle(el).backgroundColor, normalSurface: getComputedStyle(document.body).backgroundColor }));
  assert.notEqual(colors.background, colors.normalSurface, 'Error backgrounds must stand out even when both use black foreground text');
  assert.notEqual(colors.background, 'rgba(0, 0, 0, 0)');
  await page.screenshot({ path: '/tmp/calendar-authorization-feedback.png', fullPage: true });
});

test('Calendar names survive reload and update on explicit discovery without changing the selection', async t => {
  const page = await pageFor(t);
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-calendar').click();
  await page.getByRole('button', { name: 'Load calendars', exact: true }).click();
  const choices = page.locator('.calendar-choices');
  await choices.getByLabel('Personal', { exact: true }).check();
  await page.locator('.calendar-settings button[type="submit"]').click();
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.reload();
  await choices.getByLabel('Work calendar', { exact: true }).waitFor();
  assert.equal(await choices.getByLabel('Work calendar', { exact: true }).isChecked(), true);
  assert.equal(await choices.getByLabel('Personal', { exact: true }).isChecked(), true);
  await page.evaluate(() => localStorage.setItem('portal-preview-calendar-names', JSON.stringify({ primary: 'Old name', personal: 'Personal' })));
  await page.reload();
  await choices.getByLabel('Old name', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Load calendars', exact: true }).click();
  await choices.getByLabel('Work calendar', { exact: true }).waitFor();
  await page.reload();
  await choices.getByLabel('Work calendar', { exact: true }).waitFor();
  assert.equal(await choices.getByLabel('Personal', { exact: true }).isChecked(), true);
});

test('Restored Calendar checkboxes stay visible and focused when unchecked, including after saving', async t => {
  const page = await pageFor(t);
  await page.evaluate(() => {
    localStorage.setItem('portal-preview-calendar', JSON.stringify({ calendarIds: ['primary', 'personal'], cacheSeconds: 300, alertMinutes: 0 }));
    localStorage.setItem('portal-preview-calendar-names', JSON.stringify({ primary: 'Work', personal: 'Personal' }));
  });
  await page.goto(base + '/#settings/calendar');
  await page.reload();
  const personal = page.locator('.calendar-choices').getByLabel('Personal', { exact: true });
  await personal.waitFor();
  await personal.focus();
  await page.keyboard.press('Space');
  assert.equal(await personal.isChecked(), false);
  assert.equal(await personal.isVisible(), true);
  assert.equal(await personal.evaluate(el => el === document.activeElement), true);
  await page.locator('.calendar-settings button[type="submit"]').click();
  await page.getByText('Saved', { exact: true }).waitFor();
  await personal.check();
  assert.equal(await personal.isChecked(), true);
});

test('Calendar direct links open a single unpinned panel and preserve the route on reload', async t => {
  const page = await pageFor(t);
  await page.goto(base + '/#calendar');
  await page.locator('#calendar-panel').waitFor();
  assert.equal(await page.locator('#calendar-panel').count(), 1);
  assert.equal(await page.locator('#actions-panel').isVisible(), false);
  assert.equal(await page.locator('.calendar-panel-pin').count(), 0);
  await page.reload();
  await page.locator('#calendar-panel').waitFor();
  assert.equal(await page.locator('#tab-calendar').getAttribute('aria-pressed'), 'true');
});

test('Calendar stays above Inbox & Tasks at all widths without overflow', async t => {
  const page = await calendarPage(t, 'overlap', { reducedMotion: 'reduce' });
  {
    for (const width of [1280, 761, 760, 390, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      const panel = await page.locator('#calendar-panel').boundingBox();
      const content = await page.locator('#actions-panel').boundingBox();
      const toolbar = await page.locator('.inbox-tasks-toolbar').boundingBox();
      assert.equal(content.x, panel.x);
      assert.equal(content.width, panel.width);
      const inbox = await page.locator('#inbox-title:visible, #inbox-services').first().boundingBox();
      assert.ok(Math.abs(content.y - (panel.y + panel.height) - 24) < 1);
      assert.equal(await page.locator('#actions-panel').evaluate(el => getComputedStyle(el).borderTopWidth), '1px');
      assert.ok(Math.abs(toolbar.y - content.y - 25) < 1);
      const toolbarGap = inbox.y - (toolbar.y + toolbar.height);
      assert.ok(Math.abs(toolbarGap - 8) < 1, `Inbox spacing at ${width}px: ${toolbarGap}px`);
      assert.ok(panel.height <= 450);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    }
  }
});

test('Calendar tab shares selected, idle and hover styles with the other tabs', async t => {
  const page = await pageFor(t, { reducedMotion: 'reduce' });
  const appearance = locator => locator.evaluate(el => ({ filter: getComputedStyle(el).filter, color: getComputedStyle(el).color, background: getComputedStyle(el).backgroundColor, stroke: getComputedStyle(el.querySelector('svg')).strokeWidth }));
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await selectPortalTab(page, 'calendar');
    await selectPortalTab(page, 'actions');
    const toggles = page.locator('#portal-navigation button');
    assert.deepEqual(await toggles.allInnerTexts(), ['', '']);
    assert.deepEqual(await toggles.evaluateAll(buttons => buttons.map(button => button.title)), ['Calendar', 'Inbox & Tasks']);
    const seam = await page.locator('#portal-navigation').evaluate(group => {
      const [left, right] = group.querySelectorAll('button');
      return [right.getBoundingClientRect().left - left.getBoundingClientRect().right,
        getComputedStyle(left).borderTopRightRadius, getComputedStyle(right).borderTopLeftRadius];
    });
    assert.deepEqual(seam, [0, '0px', '0px'], 'Selected neighbors meet at a straight edge');
    if (await page.locator('#tab-calendar').getAttribute('aria-pressed') === 'true') await page.locator('#tab-calendar').click();
    await page.mouse.move(0, 0);
    const selected = await appearance(page.locator('#tab-actions'));
    const idle = await appearance(page.locator('#tab-calendar'));
    assert.notDeepEqual(selected, idle);
    await page.locator('#tab-actions').hover();
    assert.deepEqual(await appearance(page.locator('#tab-actions')), selected, 'Selected tabs do not change on hover');
    await page.locator('#tab-calendar').hover();
    assert.notDeepEqual(await appearance(page.locator('#tab-calendar')), idle, 'Idle tabs respond to hover');
    await selectPortalTab(page, 'calendar'); await page.locator('#tab-actions').click(); await page.mouse.move(0, 0);
    assert.deepEqual(await appearance(page.locator('#tab-calendar')), selected);
    assert.deepEqual(await appearance(page.locator('#tab-actions')), idle);
  }
});

test('Calendar free slots show coffee after the time and animate only on interaction', async t => {
  const page = await calendarPage(t, 'overlap', { viewport: { width: 1440, height: 1100 } });
  const gaps = page.locator('.calendar-event.is-gap');
  assert.ok(await gaps.count() > 0);
  assert.equal(await gaps.locator('.calendar-event-time > .calendar-coffee').count(), await gaps.count());
  assert.equal(await page.locator('.calendar-event:not(.is-gap) .calendar-coffee').count(), 0);
  const gap = page.locator('.calendar-event.is-gap:not([data-state="past"])').first();
  const steam = gap.locator('.coffee-steam').first();
  const animation = () => steam.evaluate(el => getComputedStyle(el).animationName);
  const timings = () => gap.locator('.coffee-steam').evaluateAll(nodes => nodes.map(el => {
    const style = getComputedStyle(el);
    return [style.animationDelay, style.animationDuration];
  }));
  const expectedTimings = [['0s, 0s', '1.8s, 1.8s'], ['0.3s, 0.3s', '1.8s, 1.8s'], ['0.6s, 0.6s', '1.8s, 1.8s']];
  assert.equal(await animation(), 'none');
  assert.equal(await gap.locator('.calendar-coffee').getAttribute('aria-hidden'), 'true');
  await gap.hover();
  assert.equal(await animation(), 'coffee-steam-draw, coffee-steam-drift');
  assert.deepEqual(await timings(), expectedTimings);
  const strokeFrames = await steam.evaluate(el => {
    const animations = el.getAnimations();
    const frame = time => {
      for (const animation of animations) { animation.pause(); animation.currentTime = time; }
      const style = getComputedStyle(el);
      return { length: parseFloat(style.strokeDasharray), offset: parseFloat(style.strokeDashoffset), drift: style.translate };
    };
    return [frame(450), frame(1350)];
  });
  assert.ok(strokeFrames.every(frame => frame.length > .01 && frame.length < 1));
  assert.equal(strokeFrames[0].offset, 0);
  assert.ok(strokeFrames[1].offset < 0, 'The stroke redraws from the opposite end');
  assert.ok(parseFloat(strokeFrames[0].drift) > 0 && parseFloat(strokeFrames[1].drift) < 0);
  await page.mouse.move(0, 0);
  assert.equal(await animation(), 'none');
  await gap.locator('.calendar-event-trigger').focus();
  assert.equal(await animation(), 'coffee-steam-draw, coffee-steam-drift');
  assert.deepEqual(await timings(), expectedTimings);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await animation(), 'none');
  await page.setViewportSize({ width: 390, height: 900 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert.equal(await gap.locator('.calendar-coffee').evaluate(el => el.getBoundingClientRect().width), 14);
});

test('Next countdown is visible before alerts and shares the current countdown typography', async t => {
  const page = await calendarPage(t, 'overlap', { viewport: { width: 1280, height: 1000 }, reducedMotion: 'reduce' });
  const next = page.locator('.calendar-next-badge');
  assert.equal(await next.textContent(), 'Next in 40′');
  assert.equal(await page.locator('.calendar-event[data-state="next"]').getAttribute('data-reminder-active'), 'false');
  const typography = locator => locator.evaluate(el => {
    const s = getComputedStyle(el);
    return [s.fontFamily, s.fontSize, s.fontWeight, s.lineHeight, s.letterSpacing, s.fontVariantNumeric];
  });
  assert.deepEqual(await typography(next), await typography(page.locator('.calendar-remaining-label').first()));
  await page.evaluate(() => { document.documentElement.lang = 'ja'; document.dispatchEvent(new Event('portal:languagechange')); });
  assert.equal(await next.textContent(), '次の予定 40分後');
});

test('Calendar header controls fit one row in both languages at sidebar and compact widths', async t => {
  for (const locale of ['en-US', 'ja-JP']) {
    const page = await calendarPage(t, 'overlap', { locale, reducedMotion: 'reduce' });
    for (const width of [1280, 1100, 900, 761, 760, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await page.locator('.calendar-panel-controls').evaluate(el => {
        const box = el.getBoundingClientRect();
        const controls = [...el.children].map(child => child.getBoundingClientRect());
        return {
          fits: controls.every(rect => rect.left >= box.left - 1 && rect.right <= box.right + 1),
          separate: controls.every((rect, i) => i === 0 || rect.left >= controls[i - 1].right - 1),
          centered: controls.every(rect => Math.abs(rect.top + rect.height / 2 - box.top - box.height / 2) < 1),
          anchored: Math.abs(controls[0].left - box.left) < 1 && Math.abs(controls.at(-1).right - box.right) < 1,
        };
      });
      assert.deepEqual(layout, { fits: true, separate: true, centered: true, anchored: true }, `${locale}, ${width}px`);
    }
    await page.setViewportSize({ width: 900, height: 900 });
    await page.screenshot({ path: `/tmp/portal-calendar-header-${locale}.png` });
    await page.locator('#tab-calendar').click();
    await page.locator('#calendar-panel').waitFor({ state: 'hidden' });
  }
});

test('Calendar state and node identity survive section toggles, settings and resizing', async t => {
  const page = await calendarPage(t, 'pulse', { reducedMotion: 'reduce' });
  await page.getByRole('radiogroup', { name: 'Schedule display' }).locator('label').filter({ hasText: 'All' }).click();
  await page.evaluate(() => { window.savedCalendarNode = document.querySelector('.calendar-schedule'); });
  await page.locator('#tab-calendar').click();
  for (const tab of ['calendar', 'settings', 'calendar', 'actions', 'calendar']) await selectPortalTab(page, tab);
  await page.setViewportSize({ width: 390, height: 900 });
  assert.equal(await page.getByRole('radio', { name: 'All', exact: true }).isChecked(), true);
  assert.equal(await page.evaluate(() => window.savedCalendarNode !== null && window.savedCalendarNode === document.querySelector('.calendar-schedule')), true);
  assert.equal(await page.locator('#calendar-panel').evaluate(el => el.hidden || el.inert), false);
});

test('Calendar filter icons provide localized hover and keyboard hints without losing radio behavior', async t => {
  for (const locale of ['en-US', 'ja-JP']) {
    const page = await calendarPage(t, '', { locale, reducedMotion: 'reduce', viewport: { width: 390, height: 900 } });
    const hints = locale === 'ja-JP' ? ['直近の予定を強調', '空き時間のみ', 'すべての予定'] : ['Highlight current and next events', 'Free time only', 'All events'];
    for (const [index, value] of ['nearby', 'free', 'all'].entries()) {
      const label = page.locator('#calendar-filter-' + value);
      assert.equal(await label.locator('svg').count(), 1);
      assert.deepEqual(await label.evaluate(el => {
        const icon = el.querySelector('svg').getBoundingClientRect(), box = el.getBoundingClientRect();
        return [Math.round(icon.width), Math.round(icon.height), Math.round(box.width), Math.round(box.height)];
      }), [18, 18, 28, 28]);
      assert.equal(await label.evaluate(el => {
        const icon = el.querySelector('svg').getBoundingClientRect(), box = el.getBoundingClientRect();
        return Math.abs(icon.x + icon.width / 2 - box.x - box.width / 2) < 1 &&
          Math.abs(icon.y + icon.height / 2 - box.y - box.height / 2) < 1;
      }), true, 'Every filter icon is centered');
      await label.hover();
      const hint = page.getByRole('tooltip', { name: hints[index], exact: true });
      await hint.waitFor();
      await label.click();
      assert.equal(await label.getByRole('radio').isChecked(), true);
      assert.equal(await page.locator('.calendar-schedule').getAttribute('data-filter'), value);
      await page.mouse.move(0, 0); await label.getByRole('radio').blur();
      await hint.waitFor({ state: 'hidden' });
    }
    const first = page.locator('#calendar-filter-nearby').getByRole('radio');
    await first.focus();
    await page.getByRole('tooltip', { name: hints[0], exact: true }).waitFor();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#calendar-filter-free').getByRole('radio').isChecked(), true);
    assert.equal(await page.locator('.preview-label').textContent(), 'localhost');
    await page.mouse.move(0, 0); await page.locator('#calendar-filter-free').getByRole('radio').blur();
    await page.screenshot({ path: '/tmp/calendar-icon-controls-' + locale + '.png' });
  }
});

test('Calendar dots relight in order while the frame stays still; moving view artwork returns from above', async t => {
  const page = await calendarPage(t);
  const calendar = page.locator('#tab-calendar');
  await calendar.hover();
  const dotStates = await calendar.locator('.icon-dot').evaluateAll(dots => {
    const sample = time => dots.map(dot => {
      const animation = dot.getAnimations()[0]; animation.pause(); animation.currentTime = time;
      return Number(getComputedStyle(dot).opacity);
    });
    return [sample(0), sample(720), sample(1440)];
  });
  assert.deepEqual(dotStates, [[0, 0, 0, 0, 0], [1, 1, 0, 0, 0], [1, 1, 1, 1, 1]]);
  assert.equal(await calendar.locator('svg > rect').evaluate(el => el.getAnimations().length), 0);
});

test('All-day pin icons show state at rest and the next state on hover', async t => {
  const page = await calendarPage(t, 'overlap', { reducedMotion: 'reduce' });
  await selectPortalTab(page, 'calendar');
  const slashCount = pin => pin.locator('svg:visible path[d="m2 2 20 20"]').count();
  await page.locator('.calendar-all-day-trigger').hover();
  const allDayPin = page.locator('.calendar-all-day-pin');
  await allDayPin.waitFor();
  assert.equal(await slashCount(allDayPin), 1);
  await allDayPin.hover();
  assert.equal(await slashCount(allDayPin), 0);
  await allDayPin.click();
  await page.mouse.move(0, 0); await allDayPin.blur();
  assert.equal(await allDayPin.getAttribute('aria-pressed'), 'true');
  assert.equal(await slashCount(allDayPin), 0);
  await allDayPin.hover();
  assert.equal(await slashCount(allDayPin), 1);
  for (const pin of [allDayPin]) {
    assert.deepEqual(await pin.evaluate(el => {
      const box = el.getBoundingClientRect();
      const icon = [...el.querySelectorAll('svg')].find(svg => svg.getBoundingClientRect().width > 0).getBoundingClientRect();
      return [box.width, box.height, icon.width, icon.height];
    }), [24, 24, 14, 14]);
  }
  await page.mouse.move(0, 0); await page.keyboard.press('Tab'); await allDayPin.focus();
  assert.equal(await slashCount(allDayPin), 1, 'Keyboard focus previews unpinning');
  await allDayPin.click();
  assert.equal(await page.locator('.calendar-all-day').getAttribute('data-expanded'), 'false');
});

for (const locale of ['en-US', 'ja-JP']) test(`Optional work hours persist and create an empty-day free slot (${locale})`, async t => {
  const page = await calendarPage(t, 'empty', { locale, viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
  assert.equal(await page.locator('.calendar-event.is-gap').count(), 0);
  await selectPortalTab(page, 'settings');
  await page.locator('#settings-tab-calendar').click();
  const start = page.locator('#calendar-work-start'), end = page.locator('#calendar-work-end');
  await start.waitFor();
  assert.equal(await start.inputValue(), '');
  assert.equal(await start.locator('option').count(), 49);
  assert.equal(await end.locator('option').last().getAttribute('value'), '24:00');
  await start.selectOption('09:00');
  const save = page.locator('.calendar-settings button[type="submit"]');
  assert.equal(await save.isDisabled(), true);
  await end.selectOption('17:30');
  await save.click();
  await page.locator('.calendar-settings .settings-form-status').waitFor();
  await page.reload();
  await page.locator('.calendar-settings fieldset:not([disabled])').waitFor();
  assert.equal(await start.inputValue(), '09:00'); assert.equal(await end.inputValue(), '17:30');
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.locator('.calendar-work-hours').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `/tmp/my-portal-gas-work-hours-${locale}.png`, fullPage: true });
  await selectPortalTab(page, 'calendar');
  await page.locator('.calendar-event.is-gap').waitFor();
  assert.equal(await page.locator('.calendar-event.is-gap').count(), 1);
  assert.match(await page.locator('.calendar-event.is-gap .calendar-event-time').textContent(), /09:00/);
  await selectPortalTab(page, 'settings');
  await start.selectOption(''); await end.selectOption(''); await save.click();
  await page.locator('.calendar-settings .settings-form-status').waitFor();
  await selectPortalTab(page, 'calendar');
  await page.waitForFunction(() => !document.querySelector('.calendar-event.is-gap'));
});
