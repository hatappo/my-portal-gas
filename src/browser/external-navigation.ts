import type { Readable } from 'svelte/store';
import type { CalendarReminder } from './calendar-types';
import type { initializeNavigation } from './navigation.js';
export type ReminderSource = Readable<CalendarReminder>;
export type PortalNavigation = ReturnType<typeof initializeNavigation>;
export type PanelConnection = { origin: string; nonce: string; external: boolean };

/** Navigation is an explicitly negotiated, UI-only capability. No arbitrary URLs or RPCs. */
export function installExternalNavigation(connection: PanelConnection, navigation: PortalNavigation, reminder?: ReminderSource) {
  let attached = false;
  let stopReminder: (() => void) | undefined;
  const header = document.querySelector<HTMLElement>('.site-header');
  const snapshot = () => ({ ...navigation.snapshot(), attached });
  const send = () => window.top?.postMessage({ type: 'my-portal:navigation-state', nonce: connection.nonce, state: snapshot() }, connection.origin);
  const restore = () => {
    stopReminder?.();
    stopReminder = undefined;
    attached = false;
    if (header) header.hidden = false;
    delete document.documentElement.dataset.externalNavigation;
  };
  const receive = (event: MessageEvent) => {
    if (event.source !== window.top || event.origin !== connection.origin || event.data?.nonce !== connection.nonce || event.data.type !== 'my-portal:navigation-command') return;
    const { action, panel } = event.data;
    if (action === 'connect') {
      attached = true;
      if (header) header.hidden = true;
      document.documentElement.dataset.externalNavigation = 'true';
      send();
      stopReminder?.();
      if (event.data.calendarBadge === true) {
        stopReminder = reminder?.subscribe(value => window.top?.postMessage({
          type: 'my-portal:calendar-badge', nonce: connection.nonce, reminder: value,
        }, connection.origin));
      }
    } else if (action === 'disconnect') { restore(); send(); }
    else if (attached && action === 'toggle' && typeof panel === 'string') navigation.toggle(panel);
    else if (attached && action === 'settings') navigation.openSettings();
    else if (attached && action === 'home') navigation.home();
  };
  window.addEventListener('message', receive);
  const unsubscribe = navigation.subscribe(() => { if (attached) send(); });
  window.addEventListener('pagehide', restore);
  return { snapshot, dispose() { restore(); unsubscribe(); window.removeEventListener('message', receive); window.removeEventListener('pagehide', restore); } };
}
