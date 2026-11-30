import { mountView, element, type Cell } from './view';
import PortalNavigation from './PortalNavigation.svelte';

export const panelIds = ['calendar', 'inbox-and-tasks'] as const;
export type PanelId = typeof panelIds[number];
export interface CalendarPlacement { visible: Cell<boolean> }
export interface MainNavigation {
  panels: Cell<PanelId[]>;
  settings: Cell<boolean>;
  toggle(id: PanelId): void;
  openSettings(): void;
  home(): void;
}
export function loadPanels(): PanelId[] {
  try {
    const saved = JSON.parse(localStorage.getItem('portal-visible-panels') || 'null');
    if (Array.isArray(saved) && saved.length > 0 && saved.every(id => panelIds.includes(id))) return panelIds.filter(id => saved.includes(id));
  } catch { /* Use both panels when local storage is unavailable. */ }
  return [...panelIds];
}
export function mountPortalNavigation(props: MainNavigation) {
  const list = element('portal-navigation');
  const icons = Array.from(list.querySelectorAll('svg'));
  const host = document.createElement('div');
  host.className = 'header-navigation';
  list.replaceWith(host);
  mountView(PortalNavigation, host, { ...props, icons });
}
