import { createCell } from './view';
import { mountTabs } from './tabs';
import { mountPortalNavigation, panelIds, loadPanels } from './portal-navigation';

// Portal and settings tabs, kept in sync with the URL hash.
/** @param {ReturnType<typeof import('./motion.js').createMotion>} motion */
export function initializeNavigation(motion) {
  /** @type {Animation | undefined} */
  let animation;
  motion.onReduce(() => animation?.cancel());
  /** @param {string} id @returns {HTMLElement} */
  function element(id) {
    const node = document.getElementById(id);
    if (!node) throw new Error('Missing UI element: ' + id);
    return node;
  }

  const [panels, setPanels] = createCell(loadPanels());
  const [settings, setSettings] = createCell(false);
  const [visible, setVisible] = createCell(false);
  const calendarPanel = element('calendar-panel');
  const actionsPanel = element('actions-panel');
  const settingsPanel = element('settings-panel');
  function synchronize() {
    const calendarOpen = !settings() && panels().includes('calendar');
    const actionsOpen = !settings() && panels().includes('inbox-and-tasks');
    const entering = settings() && settingsPanel.hidden ? settingsPanel :
      calendarOpen && calendarPanel.hidden ? calendarPanel : actionsOpen && actionsPanel.hidden ? actionsPanel : null;
    calendarPanel.hidden = !calendarOpen;
    calendarPanel.dataset.stacked = String(actionsOpen);
    actionsPanel.hidden = !actionsOpen;
    settingsPanel.hidden = !settings();
    if (entering) { animation?.cancel(); animation = motion.appear(entering); }
    setVisible(calendarOpen);
    document.dispatchEvent(new Event('portal:tabchange'));
  }
  const settingsTabs = ['appearance', 'sources', 'calendar', 'extension'].map((id) => ({
    hash: id, button: element('settings-tab-' + id), panel: element('settings-' + id + '-panel'),
  }));
  const [activeSettingsTab, setActiveSettingsTab] = createCell(0);
  /** @param {number} index */
  function selectSettingsTab(index) {
    setActiveSettingsTab(index);
  }
  // GAS renders this code in a sandbox iframe. Its bridge controls the public URL;
  // the local preview uses the browser history API instead.
  const gasHistory = typeof google !== 'undefined' ? google.script?.history : undefined;
  const gasUrl = typeof google !== 'undefined' ? google.script?.url : undefined;
  const useGasHistory = typeof gasHistory?.push === 'function' && typeof gasHistory?.setChangeHandler === 'function' && typeof gasUrl?.getLocation === 'function';
  let routeHash = '';
  let navigationRevision = 0;

  /** @param {string | undefined} hash */
  function applyRoute(hash) {
    const next = typeof hash === 'string' ? hash.replace(/^#/, '') : '';
    if (routeHash === next) return;
    routeHash = next;
    // Preserve the skip-to-content link without treating it as a tab route.
    if (routeHash === 'main') return;
    const [main, section] = routeHash.split('/');
    if (main === 'settings') {
      const sectionIndex = settingsTabs.findIndex((tab) => tab.hash === section);
      selectSettingsTab(sectionIndex < 0 ? 0 : sectionIndex);
    } else if (panelIds.some(id => id === main)) {
      setPanels(panelIds.filter(id => id === main));
    }
    setSettings(main === 'settings');
    synchronize();
  }

  /** @param {string} hash */
  function navigate(hash) {
    navigationRevision++;
    if (routeHash === hash) return;
    applyRoute(hash);
    try {
      if (useGasHistory) gasHistory?.push(null, null, hash);
      else window.history.pushState(window.history.state, '', '#' + hash);
      routeHash = hash;
    } catch {
      // A bridge failure must not prevent switching tabs or discard form drafts.
      console.warn('PORTAL_NAVIGATION_UPDATE_FAILED');
    }
  }

  mountTabs(settingsTabs, activeSettingsTab, (index) => {
    selectSettingsTab(index);
    navigate('settings/' + settingsTabs[index].hash);
  });

  /** @param {string} id */
  function toggle(id) {
    if (settings() || !panelIds.some(panel => panel === id)) return;
    const next = panelIds.filter(panel => panel === id ? !panels().includes(panel) : panels().includes(panel));
    if (next.length === 0) return;
    setPanels(next);
    try { localStorage.setItem('portal-visible-panels', JSON.stringify(next)); } catch { /* Storage is optional. */ }
    if (routeHash && routeHash !== 'home') navigate('home');
    else { navigationRevision++; synchronize(); }
  }
  function openSettings() {
    navigate(activeSettingsTab() ? 'settings/' + settingsTabs[activeSettingsTab()].hash : 'settings');
  }
  const home = () => navigate('home');
  mountPortalNavigation({ panels, settings, toggle, openSettings, home });
  synchronize();

  if (useGasHistory) {
    try {
      gasHistory?.setChangeHandler((event) => {
        navigationRevision++;
        applyRoute(event.location?.hash);
      });
      const initialRevision = navigationRevision;
      gasUrl?.getLocation((location) => {
        if (navigationRevision === initialRevision) applyRoute(location.hash);
      });
    } catch { console.warn('PORTAL_NAVIGATION_INIT_FAILED'); }
  } else {
    const syncRoute = () => { navigationRevision++; applyRoute(window.location.hash); };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    applyRoute(window.location.hash);
  }

  return {
    calendar: { visible }, toggle, openSettings, home,
    snapshot() {
      const language = document.documentElement.lang === 'ja' ? 'ja' : 'en';
      return { language, page: settings() ? 'settings' : 'home', panels: panels() };
    },
    /** @param {() => void} listener */
    subscribe(listener) {
      document.addEventListener('portal:tabchange', listener);
      document.addEventListener('portal:languagechange', listener);
      return () => {
        document.removeEventListener('portal:tabchange', listener);
        document.removeEventListener('portal:languagechange', listener);
      };
    },
  };
}
