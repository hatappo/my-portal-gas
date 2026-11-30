import assert from 'node:assert/strict';
import { test } from 'node:test';
import { base, calendarPage, pageFor, selectPortalTab } from './portal-fixture.mjs';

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

test(`Optional work hours persist and create an empty-day free slot (en-US)`, async t => {
  const page = await calendarPage(t, 'empty', { locale: 'en-US', viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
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
