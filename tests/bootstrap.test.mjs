import assert from 'node:assert/strict';
import { test } from 'node:test';
import { browser, server } from './helpers.mjs';

test('Open Inbox & Tasks by default with no bookmarks integration', t => {
  const app = browser();
  t.after(() => app.dom.window.close());
  assert.equal(app.document.getElementById('tab-actions').getAttribute('aria-pressed'), 'true');
  assert.equal(app.document.getElementById('actions-panel').hidden, false);
  assert.equal(app.githubRequests[0].kind, 'connections');
  assert.equal(app.document.getElementById('directory'), null);
  const { context } = server();
  for (const method of ['getCatalog', 'getSlackBookmarks', 'importBookmarks', 'createPortalSpreadsheet']) {
    assert.equal(typeof context[method], 'undefined');
  }
});
