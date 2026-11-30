import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';
import { renderPreview } from '../scripts/preview.mjs';
import { previewPage, runPreviewMock } from './helpers.mjs';

const source = readFileSync('src/Index.html', 'utf8');

test("Resolve GAS templates and include the mock and Vite module entry", (t) => {
  const html = renderPreview(source, process.cwd());
  assert.doesNotMatch(html, /<\?|__preview\/version|location.reload|setInterval/);
  const dom = new JSDOM(html);
  t.after(() => dom.window.close());
  assert.equal(dom.window.document.title, 'My Portal');
  assert.equal(dom.window.document.querySelector('.intro .preview-label'), null);
  assert.equal(dom.window.document.querySelector('.site-header > .preview-label.preset-filled-warning-500').textContent, 'localhost');
  assert.equal(dom.window.document.querySelector('script[type="module"]').getAttribute('src'), '/browser/main.js');
  assert.equal(dom.window.document.querySelectorAll('.external-link-icon').length >= 1, true);
  for (const id of ['calendar-nearby-icon', 'calendar-coffee-icon', 'calendar-expand-icon']) {
    assert.ok(dom.window.document.getElementById(id).content.querySelector('svg'), id + ' is embedded');
  }
  for (const [tab, icon] of [['actions', 'list-checks'], ['settings', 'settings']]) {
    const svg = dom.window.document.querySelector('#tab-' + tab + ' > svg');
    assert.equal(svg.getAttribute('class'), icon + '-icon');
    assert.equal(svg.getAttribute('aria-hidden'), 'true');
    assert.equal(svg.getAttribute('focusable'), 'false');
  }
});

test("Restore and save themes without mixing concurrent response handlers", (t) => {
  const dom = previewPage(t);
  let stored = 'dracula';
  const pending = [];
  const { run } = runPreviewMock(dom, {
    localStorage: { getItem: () => stored, setItem(key, value) { assert.equal(key, 'portal-preview-theme'); stored = value; } },
    setTimeout(fn) { pending.push(fn); },
  });
  assert.equal(dom.window.document.documentElement.dataset.theme, 'dracula');
  let settings;
  let theme;
  run.withSuccessHandler((value) => { settings = value; }).getGmailSettings();
  run.withSuccessHandler((value) => { theme = value; }).saveTheme('modern');
  pending.forEach((fn) => fn());
  assert.equal(settings.ok, true);
  assert.equal(theme.theme, 'modern');
  assert.equal(stored, 'modern');
});

test("Save, restore, and reset display settings while preserving the theme", (t) => {
  const settings = { PORTAL_NAME: 'Local Portal', PORTAL_ICON: 'l', PORTAL_HEADLINE: 'Local headline', PORTAL_DESCRIPTION: 'Local description' };
  const storage = { 'portal-preview-settings': JSON.stringify(settings), 'portal-preview-theme': 'dracula' };
  const dom = previewPage(t);
  const { context, run } = runPreviewMock(dom, { storage });
  assert.equal(dom.window.document.querySelector('#setting-name').value, 'Local Portal');
  assert.equal(dom.window.document.querySelector('#setting-icon').value, 'L');
  let result;
  run.withSuccessHandler((value) => { result = value; }).savePortalSettings({ ...settings, PORTAL_NAME: 'Updated' });
  assert.equal(result.settings.PORTAL_NAME, 'Updated');
  assert.equal(result.settings.PORTAL_ICON, 'L');
  assert.equal(JSON.parse(storage['portal-preview-settings']).PORTAL_ICON, 'L');
  assert.equal(JSON.parse(storage['portal-preview-settings']).PORTAL_NAME, 'Updated');
  run.withSuccessHandler((value) => { result = value; }).savePortalSettings(vm.runInContext("getPortalPropertyDefaults_('en')", context));
  assert.equal(result.settings.PORTAL_NAME, 'My Portal');
  assert.equal(storage['portal-preview-theme'], 'dracula');
});


test('The preview mock checks input with the server code and replies like the server', (t) => {
  const storage = {};
  const create = (search = '') => {
    const { call } = runPreviewMock(previewPage(t), { storage, search });
    return (method, ...args) => JSON.parse(JSON.stringify(call(method, ...args)));
  };
  const call = create();
  assert.deepEqual(call('saveTheme', 'no-such-theme'), { ok: false });
  assert.deepEqual(call('saveTheme', 'modern'), { ok: true, theme: 'modern' });
  assert.deepEqual(call('saveLanguage', 'fr'), { ok: false });
});
