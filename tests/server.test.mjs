import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { server } from './helpers.mjs';

test("Use private deployer execution with Calendar, Gmail, and external API access", () => {
  const manifest = JSON.parse(readFileSync('src/appsscript.json', 'utf8'));
  assert.deepEqual(manifest.webapp, { access: 'MYSELF', executeAs: 'USER_DEPLOYING' });
  assert.deepEqual(manifest.oauthScopes, ['https://www.googleapis.com/auth/script.external_request', 'https://www.googleapis.com/auth/calendar.readonly', 'https://www.googleapis.com/auth/gmail.metadata']);
  assert.deepEqual(manifest.dependencies.enabledAdvancedServices, [{ userSymbol: 'Calendar', serviceId: 'calendar', version: 'v3' }, { userSymbol: 'Gmail', serviceId: 'gmail', version: 'v1' }]);
});

test("Generate the editor URL from the current project and set the page title", () => {
  for (const scriptId of ['project-one', 'project-two']) {
    let title;
    const output = { setTitle(value) { title = value; return this; }, setFaviconUrl() { return this; }, addMetaTag() { return this; } };
    const template = { evaluate() { return output; } };
    const { context } = server({
      HtmlService: { createTemplateFromFile(name) { assert.equal(name, 'Index'); return template; } },
      ScriptApp: { getScriptId() { return scriptId; } },
    });
    assert.equal(context.doGet(), output);
    assert.equal(template.projectUrl, `https://script.google.com/home/projects/${scriptId}/edit`);
    assert.equal(title, 'My Portal');
  }
});

test("Read display properties, apply defaults for missing fields, and reflect subsequent changes", () => {
  const userProperties = {};
  let title;
  const output = { setTitle(value) { title = value; return this; }, setFaviconUrl() { return this; }, addMetaTag() { return this; } };
  const template = { evaluate() { return output; } };
  const { context } = server({
    userProperties,
    HtmlService: { createTemplateFromFile() { return template; } },
    ScriptApp: { getScriptId() { return 'test-project'; } },
  });
  context.doGet();
  assert.equal(title, 'My Portal');
  assert.equal(template.portal.headline, 'One place to start your workday.');
  assert.equal(template.portal.description, 'Your inbox, tasks, and schedule for today.');
  userProperties.PORTAL_NAME = '  Fumi Workspace  ';
  userProperties.PORTAL_HEADLINE = '今日の仕事';
  userProperties.PORTAL_DESCRIPTION = 'リンクとタスク';
  context.doGet();
  assert.equal(title, 'Fumi Workspace');
  assert.equal(template.portal.brandLead + template.portal.brandRest, title);
  assert.equal(template.portal.headline, '今日の仕事');
  assert.equal(template.portal.description, 'リンクとタスク');
  userProperties.PORTAL_NAME = '仕事場';
  userProperties.PORTAL_HEADLINE = '  \n ';
  userProperties.PORTAL_DESCRIPTION = '';
  context.doGet();
  assert.equal(title, '仕事場');
  assert.equal(template.portal.brandLead, title);
  assert.equal(template.portal.brandRest, '');
  assert.equal(template.portal.headline, '');
  assert.equal(template.portal.description, '');
});
