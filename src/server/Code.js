/** @param {{parameter?: Record<string, string>}} [event]
 * @returns {GoogleAppsScript.HTML.HtmlOutput}
 */
function doGet(event) {
  const embedded = event?.parameter?.sidePanel === '1';
  const properties = getPortalUserProperties_();
  // Never accept an extension ID from the URL. Only trusted defaults and this user's settings apply.
  const extensionIds = PortalSidePanel.allowedIds(properties.SIDE_PANEL_EXTENSION_IDS);
  const nonce = event?.parameter?.panelNonce || '';
  if (embedded && (extensionIds.length === 0 || !/^[a-f0-9]{32}$/.test(nonce))) {
    return HtmlService.createHtmlOutput('Side panel is not configured. Open the portal in a browser tab.');
  }
  const template = HtmlService.createTemplateFromFile('Index');
  template.sidePanelHead = embedded
    ? '<style id="side-panel-guard">body{visibility:hidden}</style><meta name="portal-extensions" content="' + extensionIds.join(',') + '"><meta name="portal-panel-nonce" content="' + nonce + '"><meta name="portal-header" content="' + (event?.parameter?.header === 'external' ? 'external' : 'internal') + '">'
    : '';
  const portal = getPortalContent_(properties);
  template.portal = portal;
  template.theme = getPortalTheme_();
  // Skeleton palettes support both schemes; CSS follows the device for auto.
  // The value is allowlisted by getPortalTheme_, so it is safe to print unescaped.
  template.themeAttribute = PortalThemes.attributes(template.theme);
  template.webAppUrl = ScriptApp.getService().getUrl() || '';
  template.projectUrl = 'https://script.google.com/home/projects/' + encodeURIComponent(ScriptApp.getScriptId()) + '/edit';
  const output = template.evaluate()
    .setTitle(portal.name)
    .setFaviconUrl(getPortalFaviconUrl_(template.theme, portal.icon))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  if (embedded) output.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  return output;
}

/** Use defaults for missing fields; preserve explicitly empty intro text. Never interpret content as HTML.
 * @param {Record<string, string>} properties
 */
function getPortalContent_(properties) {
  const languagePreference = PortalI18n.preference(properties.PORTAL_LANGUAGE);
  const language = PortalI18n.resolve(languagePreference);
  const defaults = getPortalPropertyDefaults_(language);
  const original = getPortalPropertyDefaults_('ja');
  /** @param {'PORTAL_HEADLINE' | 'PORTAL_DESCRIPTION'} key */
  const content = (key) => {
    const value = properties[key]?.trim();
    if (key === 'PORTAL_DESCRIPTION' && (value === 'Keep your work tools, service links, and daily to-dos in one place.' ||
        value === '業務で使うツールやサービスへのリンクと、日々のToDoをひとつにまとめます。')) return defaults[key];
    return value === undefined || value === original[key] || value === getPortalPropertyDefaults_('en')[key] ? defaults[key] : value;
  };
  const name = properties.PORTAL_NAME?.trim() || defaults.PORTAL_NAME;
  const split = name.search(/\s/);
  return {
    name,
    language,
    languagePreference,
    actionsCacheSeconds: String(normalizeActionsCacheTtl_(properties.ACTIONS_CACHE_SECONDS)),
    sidePanelExtensionIds: PortalSidePanel.readAdditional(properties.SIDE_PANEL_EXTENSION_IDS).join('\n'),
    defaultsJson: JSON.stringify(defaults),
    icon: Array.from(normalizePortalIcon_(properties.PORTAL_ICON?.trim() || defaults.PORTAL_ICON))[0],
    brandLead: split < 0 ? name : name.slice(0, split),
    brandRest: split < 0 ? '' : name.slice(split),
    headline: content('PORTAL_HEADLINE'),
    description: content('PORTAL_DESCRIPTION'),
  };
}

/** Public static assets contain no user settings beyond the selected theme and letter.
 * Auto uses the light default because doGet cannot read the browser's color preference.
 * @param {string} theme @param {string} icon
 */
function getPortalFaviconUrl_(theme, icon) {
  const color = PortalThemes.resolve(theme).palette;
  const normalized = normalizePortalIcon_(icon);
  const supported = /^[A-Z\u3041-\u3096\u309d-\u309e\u30a1-\u30fa\u30fc-\u30fe]$/.test(normalized);
  if (!supported) return 'https://hatappo.github.io/my-portal-gas/favicons/fallback.png';
  const filename = /^[A-Z]$/.test(normalized) ? normalized : 'u' + normalized.charCodeAt(0).toString(16);
  return 'https://hatappo.github.io/my-portal-gas/favicons/' + color + '/' + filename + '.png';
}

/** Embed only the approved static files in the template. @param {string} filename */
function include_(filename) {
  if (!['Styles', 'Client'].includes(filename)) throw new Error('INVALID_INCLUDE');
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}
