<script lang="ts">
  import { ToggleGroup } from '@skeletonlabs/skeleton-svelte';
  import { onMount } from 'svelte';
  import { language } from './language-store';
  import { type MainNavigation, panelIds } from './portal-navigation';
  import Existing from './Existing.svelte';
  let { panels, settings, toggle, openSettings, home, icons }: MainNavigation & {icons: SVGElement[]} = $props();
  const labels = ['Calendar', 'Inbox & Tasks'];
  const t = (key: string) => PortalI18n.t(key, $language);
  onMount(() => {
    const layout = window.matchMedia?.('(max-width: 760px)');
    const sync = () => { document.documentElement.dataset.compact = String(layout?.matches ?? false); };
    sync();
    layout?.addEventListener('change', sync);
    return () => layout?.removeEventListener('change', sync);
  });
</script>

{#if $settings}
  <button id="portal-back" class="btn btn-sm hover:preset-tonal" onclick={() => { home(); document.getElementById('tab-settings')?.focus(); }}>← {t('Back')}</button>
{:else}
  <ToggleGroup ids={{root: 'portal-navigation', item: id => id === 'calendar' ? 'tab-calendar' : 'tab-actions'}} class="header-tabs" multiple value={$panels} aria-label={t('Portal sections')}
    onValueChange={({value}) => { const id = panelIds.find(id => value.includes(id) !== $panels.includes(id)); if (id) toggle(id); }}>
    {#each panelIds as id, index}
      <ToggleGroup.Item value={id} class="header-tab"
        aria-disabled={$panels.length === 1 && $panels[0] === id}
        aria-controls={index === 0 ? 'calendar-panel' : 'actions-panel'} aria-label={t(labels[index])} title={t(labels[index])}>
        <Existing nodes={[icons[index]]} />
      </ToggleGroup.Item>
    {/each}
  </ToggleGroup>
  <button id="tab-settings" class="header-tab btn-icon btn-icon-sm hover:preset-tonal" onclick={() => { openSettings(); document.getElementById('portal-back')?.focus(); }} aria-label={t('Settings')} title={t('Settings')}><Existing nodes={[icons[2]]} /></button>
{/if}
