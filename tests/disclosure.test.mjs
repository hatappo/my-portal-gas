import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browser } from './helpers.mjs';

test('Disclosure panels retain controller nodes and exclude closed content from interaction', (t) => {
  const app = browser();
  t.after(() => app.dom.window.close());
  const doc = app.document;
  assert.equal(doc.querySelectorAll('details').length, 0);
  const code = doc.querySelector('.github-pat-help .disclosure-body');
  const panel = code.closest('.portal-disclosure-content');
  const trigger = doc.querySelector('.github-pat-help .disclosure-trigger');
  assert.equal(trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(panel.getAttribute('aria-hidden'), 'true');
  assert.equal(panel.hasAttribute('inert'), true);
  const value = code.textContent;
  trigger.click();
  assert.equal(trigger.getAttribute('aria-expanded'), 'true');
  assert.equal(trigger.getAttribute('aria-controls'), panel.id);
  assert.equal(panel.getAttribute('aria-hidden'), 'false');
  assert.equal(panel.hasAttribute('inert'), false);
  trigger.click(); trigger.click();
  assert.equal(doc.querySelector('.github-pat-help .disclosure-body'), code);
  assert.equal(code.textContent, value);
});

test('Translated help preserves open state and focus', t => {
  const app = browser();
  t.after(() => app.dom.window.close());
  const doc = app.document;
  doc.getElementById('tab-settings').click();
  doc.getElementById('settings-tab-sources').click();
  const help = doc.querySelector('.github-pat-help .disclosure-trigger');
  help.click(); help.focus();
  const language = doc.getElementById('portal-language');
  language.value = 'en'; language.dispatchEvent(new app.dom.window.Event('change', { bubbles: true }));
  app.languageRequests[0].success({ ok: true, language: 'en' });
  assert.equal(help.textContent.trim(), 'PAT setup and permissions');
  assert.equal(help.getAttribute('aria-expanded'), 'true');
  assert.equal(doc.activeElement, help);
});
