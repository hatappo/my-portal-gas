import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browser } from './helpers.mjs';

function fixture(t) {
  const app = browser();
  t.after(() => app.dom.window.close());
  return app;
}

test('Refresh tooltips open on keyboard focus, follow language changes, close with Escape and keep the timestamp description', (t) => {
  const { dom, document: doc } = fixture(t);
  const button = doc.getElementById('refresh-actions');
  button.disabled = false;
  button.focus();
  const tooltip = doc.querySelector('[role="tooltip"]');
  assert.ok(tooltip);
  assert.equal(tooltip.textContent, '最新データを取得');
  assert.equal(button.title, '');
  assert.deepEqual(button.getAttribute('aria-describedby').split(' '), ['actions-freshness', tooltip.id]);
  doc.documentElement.lang = 'en';
  doc.dispatchEvent(new dom.window.Event('portal:languagechange'));
  assert.equal(tooltip.textContent, 'Fetch latest');
  button.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(doc.querySelector('[role="tooltip"]'), null);
  assert.equal(button.getAttribute('aria-describedby'), 'actions-freshness');
});

test('Theme group has an accessible name and keeps native radio inputs inside clickable preview cards', (t) => {
  const { document: doc, themeRequests } = fixture(t);
  const choice = doc.querySelector('input[name="portal-theme"][value="mint"]');
  assert.equal(choice.closest('[role="radiogroup"]').getAttribute('aria-labelledby'), 'theme-settings-title');
  choice.closest('label').click();
  assert.equal(themeRequests.length, 1);
  assert.equal(themeRequests[0].theme, 'mint');
  themeRequests[0].failure();
  assert.equal(doc.querySelector('input[name="portal-theme"]:checked').value, 'cerberus');
});
