import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createGitHubPreview } from './github-preview.mjs';
import { createGmailPreview } from './gmail-preview.mjs';
import { createCalendarPreview } from './calendar-preview.mjs';
import { createSlackPreview } from './slack-preview.mjs';
import { withPreviewProject, withPreviewContent } from './preview-project.mjs';
import { sharedSources, serverSources } from './gas-sources.mjs';
import { withPortalAssets } from './portal-html.mjs';
// Re-exported so a consumer previewing a linked checkout resolves Tailwind from this package.
export { svelte } from '@sveltejs/vite-plugin-svelte';
export { default as tailwindcss } from '@tailwindcss/vite';

export function renderPreview(html, root, options = {}) {
  const context = vm.createContext({ console });
  const i18n = readFileSync(path.join(root, 'src/shared/i18n.js'), 'utf8');
  const sidePanel = readFileSync(path.join(root, 'src/shared/side-panel.js'), 'utf8');
  for (const file of sharedSources) vm.runInContext(readFileSync(path.join(root, file), 'utf8'), context);
  for (const file of serverSources) vm.runInContext(readFileSync(path.join(root, file), 'utf8'), context);
  const portal = context.getPortalContent_({});
  return withPreviewContent(withPreviewProject(withPortalAssets(html, root), options.configPath ?? path.join(root, '.clasp.json')), portal)
    .replace('placeholder="github_pat_…"', 'placeholder="demo"')
    .replace('placeholder="xoxp-…"', 'placeholder="demo"')
    .replace('<!-- preview-label -->', '<p class="preview-label badge preset-filled-warning-500" aria-label="Local preview with mock data" data-i18n-aria-label="Local preview with mock data" title="Local preview with mock data" data-i18n-title="Local preview with mock data">localhost</p>')
    .replace('<script type="module" src="/browser/main.js"></script>', () => `<script>
      ${i18n}
      ${sidePanel}
      ${readFileSync(path.join(root, 'src/shared/themes.js'), 'utf8')}
      ${readFileSync(path.join(root, 'src/shared/cache-durations.js'), 'utf8')}
      ${readFileSync(path.join(root, 'src/shared/slack-settings.js'), 'utf8')}
      ${readFileSync(path.join(root, 'src/shared/calendar.js'), 'utf8')}
      ${readFileSync(path.join(root, 'src/shared/gmail-settings.js'), 'utf8')}
      let previewPreference = 'auto';
      try { previewPreference = PortalI18n.preference(localStorage.getItem('portal-preview-language')); } catch { /* Storage may be unavailable. */ }
      const browserLanguages = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
      let previewLanguage = PortalI18n.resolve(previewPreference, browserLanguages);
      if (typeof document !== 'undefined') {
        document.documentElement.lang = previewLanguage;
        document.documentElement.dataset.languagePreference = previewPreference;
      }
      const getPortalPropertyDefaults_ = ${context.getPortalPropertyDefaults_.toString()};
      const normalizePortalIcon_ = ${context.normalizePortalIcon_.toString()};
      const validatePortalSettings_ = ${context.validatePortalSettings_.toString()};
      try {
        const stored = localStorage.getItem('portal-preview-settings');
        if (stored) {
          const settings = validatePortalSettings_(JSON.parse(stored), previewLanguage);
          Object.entries(settings).forEach(([key, value]) => {
            document.querySelector('#portal-settings-form [name="' + key + '"]').value = value;
          });
        }
      } catch { /* Use HTML defaults when stored values are invalid or browser storage is unavailable. */ }
      // Input checks come from the server code, so the preview accepts and rejects the same values.
      const isPortalLanguagePreference_ = ${context.isPortalLanguagePreference_.toString()};
      const isPortalTheme_ = ${context.isPortalTheme_.toString()};
      const normalizeActionsCacheTtl_ = ${context.normalizeActionsCacheTtl_.toString()};
      let previewActionsCacheSeconds = PortalCacheDurations.actions.defaultSeconds;
      try { previewActionsCacheSeconds = normalizeActionsCacheTtl_(localStorage.getItem('portal-preview-actions-cache-seconds')); } catch { /* Use defaults. */ }
      if (typeof document !== 'undefined') document.getElementById('actions-cache-seconds').dataset.savedValue = String(previewActionsCacheSeconds);
      try {
        const ids = PortalSidePanel.readAdditional(localStorage.getItem('portal-preview-extension-ids'));
        document.getElementById('side-panel-extension-ids').value = ids.join('\\n');
      } catch { /* Use defaults. */ }
      // Use browser storage locally; production uses GAS User Properties.
      try {
        const theme = localStorage.getItem('portal-preview-theme');
        const resolved = PortalThemes.resolve(theme);
        document.documentElement.dataset.theme = resolved.palette;
        document.documentElement.dataset.colorScheme = resolved.scheme;
      } catch { /* Use defaults when the browser denies storage access. */ }
      const createGitHubPreview = ${createGitHubPreview.toString()};
      const createGmailPreview = ${createGmailPreview.toString()};
      const createCalendarPreview = ${createCalendarPreview.toString()};
      const createSlackPreview = ${createSlackPreview.toString()};
      const google = {script: {run: {
        ...createGitHubPreview(new URLSearchParams(location.search).get('github'), () => previewActionsCacheSeconds),
        ...createGmailPreview(new URLSearchParams(location.search).get('gmail'), () => previewActionsCacheSeconds),
        ...createCalendarPreview(new URLSearchParams(location.search).get('calendar')),
        ...createSlackPreview(new URLSearchParams(location.search).get('slack'), () => previewActionsCacheSeconds),
        withSuccessHandler(fn) {return {...this, success: fn};},
        withFailureHandler(fn) {return {...this, failure: fn};},
        savePortalSettings(input, browserLanguage) {setTimeout(() => {
          try {
            const settings = validatePortalSettings_(input, PortalI18n.resolve(previewPreference, [browserLanguage || previewLanguage]));
            localStorage.setItem('portal-preview-settings', JSON.stringify(settings));
            this.success({ok:true, settings});
          } catch (error) { this.success({ok:false, error:error.message}); }
        }, 200);},
        saveLanguage(language) {setTimeout(() => {
          if (!isPortalLanguagePreference_(language)) return this.success({ok:false});
          try {
            localStorage.setItem('portal-preview-language', language);
            previewPreference = language;
            previewLanguage = PortalI18n.resolve(language, browserLanguages);
            this.success({ok:true, language});
          } catch { this.failure(); }
        }, 200);},
        saveTheme(theme) {setTimeout(() => {
          if (!isPortalTheme_(theme)) return this.success({ok:false});
          try {
            localStorage.setItem('portal-preview-theme', theme);
            this.success({ok:true, theme});
          } catch { this.failure(); }
        }, 200);},
        saveActionsCacheTtl(seconds) {setTimeout(() => {
          if (!PortalCacheDurations.isChoice('actions', seconds)) return this.success({ok:false});
          try {
            localStorage.setItem('portal-preview-actions-cache-seconds', String(seconds));
            previewActionsCacheSeconds = seconds;
            this.success({ok:true, seconds});
          } catch { this.failure(); }
        }, 200);},
        saveSidePanelExtensionIds(input) {setTimeout(() => {
          try {
            const ids = PortalSidePanel.parseAdditional(input);
            localStorage.setItem('portal-preview-extension-ids', ids.join('\\n'));
            this.success({ok:true, ids});
          } catch (error) { this.success({ok:false, error:error.message}); }
        }, 200);},
      }}};
    </script>\n<script type="module" src="/browser/main.js"></script>`);
}

/** Replace GAS templates and RPC locally. Vite handles serving and HMR. */
export function gasPreview(root, options = {}) {
  return {
    name: 'gas-preview',
    apply: 'serve',
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        if (context.path !== '/Index.html') return html;
        const prepared = options.prepareHtml ? options.prepareHtml(html) : html;
        const rendered = renderPreview(prepared, root, options);
        return options.finishHtml ? options.finishHtml(rendered) : rendered;
      },
    },
    configureServer(server) {
      const configPath = options.configPath ?? path.join(root, '.clasp.json');
      server.watcher.add([configPath, path.join(root, 'src/server'), path.join(root, 'src/assets'), path.join(root, 'src/shared')]);
      server.watcher.on('change', (file) => {
        if (file === configPath || file.startsWith(path.join(root, 'src/server/')) || file.startsWith(path.join(root, 'src/assets/')) || file.startsWith(path.join(root, 'src/shared/'))) {
          server.ws.send({ type: 'full-reload' });
        }
      });
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url, 'http://localhost');
        if (url.pathname === '/') request.url = '/Index.html' + url.search;
        if (url.pathname === '/mobile') request.url = '/mobile.html' + url.search;
        next();
      });
    },
  };
}
