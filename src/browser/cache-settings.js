import { createSaver } from './save-control.js';
export function initializeCacheSettings() {
  /** @param {string} key */
  const t = (key) => PortalI18n.t(key, document.documentElement.lang);
  const select = /** @type {HTMLSelectElement} */ (document.getElementById('actions-cache-seconds'));
  const status = /** @type {HTMLElement} */ (document.getElementById('actions-cache-settings-status'));
  // One option per choice, from the shared list. Language changes retranslate them through data-i18n.
  select.replaceChildren(...PortalCacheDurations.actions.choices.map((seconds) => {
    const option = document.createElement('option');
    const key = PortalCacheDurations.label('actions', seconds);
    option.value = String(seconds);
    option.dataset.i18n = key;
    option.textContent = t(key);
    return option;
  }));
  let saved = String(PortalCacheDurations.normalize('actions', select.dataset.savedValue || undefined));
  select.value = saved;
  const saveChoice = createSaver({ status, t, setBusy: (busy) => { select.disabled = busy; } });
  select.addEventListener('change', () => {
    const value = select.value;
    if (select.disabled || value === saved) return;
    saveChoice({
      send: (runner) => runner.saveActionsCacheTtl(Number(value)),
      confirm: (/** @type {{ok: boolean, seconds?: number}} */ response) => {
        if (!response?.ok || response.seconds !== Number(value)) return false;
        saved = value;
        select.dataset.savedValue = value;
        return t('Saved');
      },
      restore: () => { select.value = saved; },
      failureMessage: 'Could not save cache settings. Please try again.',
    });
  });
}
