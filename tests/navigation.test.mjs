import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browser } from './helpers.mjs';

const pageOf = doc => doc.getElementById('settings-panel').hidden ? 'home' : 'settings';
const visible = doc => ['calendar', 'actions'].filter(id => !doc.getElementById(id + '-panel').hidden);

test('Open the main page with both panels, honor direct links and validate stored preferences', t => {
  for (const [hash, saved, expected] of [['', null, ['calendar','actions']], ['#calendar',null,['calendar']],
    ['#inbox-and-tasks',null,['actions']], ['#unknown','invalid',['calendar','actions']], ['#home','[]',['calendar','actions']],
    ['#home','["inbox-and-tasks"]',['actions']]]) {
    const app = browser(window => {
      window.history.replaceState(null, '', '/?state=empty' + hash);
      if (saved) window.localStorage.setItem('portal-visible-panels', saved);
    });
    t.after(() => app.dom.window.close());
    assert.deepEqual(visible(app.document), expected);
    assert.equal(app.dom.window.history.length, 1);
  }
});

test('Independent panel choices persist and settings round trips preserve queries and drafts', async t => {
  const app = browser();
  t.after(() => app.dom.window.close());
  const {document: doc, dom: {window}} = app;
  const click = id => doc.getElementById(id).click();
  doc.getElementById('actions-search').value = 'guide';
  click('tab-calendar'); click('tab-actions');
  assert.deepEqual(visible(doc), ['actions']);
  assert.equal(window.localStorage.getItem('portal-visible-panels'), '["inbox-and-tasks"]');
  click('tab-settings');
  assert.equal(pageOf(doc), 'settings');
  assert.deepEqual(visible(doc), []);
  doc.getElementById('setting-name').value = 'Draft';
  click('portal-back');
  assert.deepEqual(visible(doc), ['actions']);
  click('tab-actions');
  assert.deepEqual(visible(doc), ['actions']);
  assert.equal(doc.getElementById('actions-search').value, 'guide');
  const back = new Promise(resolve => window.addEventListener('popstate', resolve, {once:true}));
  window.history.back(); await back;
  assert.equal(pageOf(doc), 'settings');
  assert.equal(doc.getElementById('setting-name').value, 'Draft');
});

function gasBrowser(t) {
  const pushes = [];
  let initialLocation;
  let historyChanged;
  const app = browser((window) => {
    window.history.replaceState(null, '', '/iframe#unrelated');
    window.google.script.url = { getLocation(callback) { initialLocation = callback; } };
    window.google.script.history = {
      push(...args) { pushes.push(args); },
      setChangeHandler(callback) { historyChanged = callback; },
    };
  });
  t.after(() => app.dom.window.close());
  return { ...app, pushes, initial: (hash) => initialLocation({ hash }), pop: (hash) => historyChanged({ location: { hash } }) };
}

test('GAS reads and updates the outer web app URL while retaining query parameters', (t) => {
  const app = gasBrowser(t);
  app.initial('settings');
  assert.equal(pageOf(app.document), 'settings');
  app.document.getElementById('portal-back').click();
  assert.deepEqual(JSON.parse(JSON.stringify(app.pushes)), [[null, null, 'home']]);
  assert.equal(app.dom.window.location.hash, '#unrelated', 'Never route the sandbox iframe URL');
  app.pop('links');
  assert.equal(pageOf(app.document), 'home');
  app.pop('settings');
  assert.equal(pageOf(app.document), 'settings');
  assert.equal(app.pushes.length, 1, 'History replay must not push another entry');
});

test('Delayed initial GAS location cannot override user navigation or a newer history event', (t) => {
  const clicked = gasBrowser(t);
  clicked.document.getElementById('tab-actions').click();
  clicked.initial('settings');
  assert.equal(pageOf(clicked.document), 'home');
  const popped = gasBrowser(t);
  popped.pop('settings');
  popped.initial('inbox-and-tasks');
  assert.equal(pageOf(popped.document), 'settings');
});

test('The skip link hash keeps the current tab and unavailable history does not break the UI', (t) => {
  const app = gasBrowser(t);
  app.initial('settings');
  app.pop('main');
  assert.equal(pageOf(app.document), 'settings');
  app.dom.window.google.script.history.push = () => { throw new Error('unavailable'); };
  app.document.getElementById('portal-back').click();
  assert.equal(pageOf(app.document), 'home');
});

test('Settings subroutes open the correct panel and safely handle unknown section links', (t) => {
  for (const [hash, section] of [['settings', 'appearance'], ['settings/appearance', 'appearance'], ['settings/sources', 'sources'], ['settings/extension', 'extension'], ['settings/missing', 'appearance']]) {
    const app = browser((window) => window.history.replaceState(null, '', '#' + hash));
    t.after(() => app.dom.window.close());
    assert.equal(pageOf(app.document), 'settings');
    assert.equal(app.document.querySelector('.settings-tabs [aria-selected="true"]').id, 'settings-tab-' + section);
    assert.equal(app.document.querySelectorAll('.settings-subpanel:not([hidden])').length, 1);
    assert.equal(app.document.getElementById('settings-' + section + '-panel').hidden, false);
    assert.equal(app.dom.window.history.length, 1);
  }
});

test('Settings keyboard navigation and history preserve drafts and keep parent tab selection separate', async (t) => {
  const app = browser((window) => window.history.replaceState(null, '', '#settings/appearance'));
  t.after(() => app.dom.window.close());
  const { document: doc, dom: { window } } = app;
  doc.getElementById('setting-name').value = 'Draft title';
  doc.getElementById('settings-tab-appearance').focus();
  doc.getElementById('settings-tab-appearance').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(window.location.hash, '#settings/sources');
  assert.equal(doc.activeElement.id, 'settings-tab-sources');
  assert.equal(pageOf(doc), 'settings');
  doc.getElementById('settings-tab-sources').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(window.location.hash, '#settings/extension');
  const length = window.history.length;
  doc.getElementById('settings-tab-extension').click();
  assert.equal(window.history.length, length);
  const back = new Promise((resolve) => window.addEventListener('popstate', resolve, { once: true }));
  window.history.back(); await back;
  assert.equal(doc.getElementById('settings-sources-panel').hidden, false);
  assert.equal(doc.getElementById('setting-name').value, 'Draft title');
  doc.getElementById('portal-back').click(); doc.getElementById('tab-settings').click();
  assert.equal(window.location.hash, '#settings/sources');
  doc.getElementById('settings-tab-sources').focus();
  doc.getElementById('settings-tab-sources').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(window.location.hash, '#settings/appearance');
  doc.getElementById('settings-tab-appearance').focus();
  doc.getElementById('settings-tab-appearance').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(window.location.hash, '#settings/extension');
});

test('GAS settings subtabs use the outer history bridge', (t) => {
  const app = gasBrowser(t);
  app.initial('settings/sources');
  assert.equal(app.document.getElementById('settings-sources-panel').hidden, false);
  app.document.getElementById('portal-back').click();
  app.document.getElementById('tab-settings').click();
  app.document.getElementById('settings-tab-sources').click();
  assert.equal(app.document.getElementById('settings-sources-panel').hidden, false);
  assert.equal(app.pushes.at(-1)[2], 'settings/sources');
  const count = app.pushes.length;
  app.pop('settings/appearance');
  assert.equal(app.document.getElementById('settings-appearance-panel').hidden, false);
  assert.equal(app.pushes.length, count);
});
