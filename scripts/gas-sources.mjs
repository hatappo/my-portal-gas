/**
 * Shared files, in load order. Each defines one global used by both the server and the browser.
 * The server build places them at the start of Code.js; src/browser/main.js imports the same files.
 */
export const sharedSources = [
  'src/shared/i18n.js',
  'src/shared/side-panel.js',
  'src/shared/themes.js',
  'src/shared/cache-durations.js',
  'src/shared/slack-settings.js',
  'src/shared/calendar.js',
  'src/shared/gmail-settings.js',
];

// Keep editor entry points in their own file for easy discovery in the GAS editor.
export const serverGroups = {
  'Authorization.js': ['Authorization'],
  'Code.js': ['Settings', 'GitHub', 'Slack', 'Code'],
  // Preserve the deployed filenames when pushing into existing GAS projects.
  'Catalog.js': ['Calendar'],
  'SheetCatalog.js': ['Gmail'],
};
export const serverSources = Object.values(serverGroups).flat().map((name) => `src/server/${name}.js`);
