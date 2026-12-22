<script lang="ts">
  import { getDesktopCommands } from '../../context/commands.js';
  import {
    helpActions,
    toolbarGroups,
    memoryConfigurationAction,
    type Action
  } from '../../utils/commands/actions.js';
  import IconButton from '../controls/IconButton.svelte';
  import SpeedSlider from './SpeedSlider.svelte';
  import ToolbarGroup from './ToolbarGroup.svelte';
  /** Commands and display toggles come from the desktop command capability; only these view-owned values remain props. */
  type Props = {
    /** Required line-number preference, bindable to its owner. */
    showLines: boolean;
    /** Required current-line highlighting preference, bindable to its owner. */
    highlightCurrentLine: boolean;
    /** Required editor hover-hint preference, bindable to its owner. */
    showHoverHints: boolean;
    /** Required run-speed slider position (0–40), bindable to its owner. */
    speed: number;
    /** Whether to show execution tools in place of editing tools. */
    executeView: boolean;
    /** Momentary keyboard-activated command to highlight, or null when none. */
    highlightedShortcut: string | null;
  };
  let {
    showLines = $bindable(),
    highlightCurrentLine = $bindable(),
    showHoverHints = $bindable(),
    speed = $bindable(),
    executeView,
    highlightedShortcut
  }: Props = $props();
  const commands = getDesktopCommands();
</script>

<!-- @component Composes generic toolbar groups/buttons from shared command definitions, with a parent-owned run-speed slider. -->
{#snippet commandButton(item: Action)}
  {@const icon = item.icon!}
  {@const suspended =
    'glyph' in icon && icon.glyph === 'Breakpoints' && !commands.isPressed(item.command)}
  {@const reason = item.unavailable ? 'not yet available' : commands.disabledReason(item)}
  <IconButton
    label={item.label}
    tooltip={reason ? `${item.label} — ${reason}` : item.label}
    shortcut={item.shortcut}
    pressed={commands.isPressed(item.command)}
    highlighted={highlightedShortcut === item.command}
    disabled={!commands.isEnabled(item)}
    onclick={() => void commands.execute(item.command)}
    icon={suspended ? { glyph: 'BreakpointsDisabled' } : icon}
  />
{/snippet}
<div class="toolbar" role="group" aria-label="Toolbar">
  {#each toolbarGroups as group (group.id)}
    {#if group.id !== 'edit' || !executeView}
      <ToolbarGroup label={group.label}>
        {#each group.actions as item (item.command)}
          {#if group.id !== 'run' || (executeView ? item.command !== 'assemble' : item.command === 'assemble')}
            {@render commandButton(item)}
          {/if}
        {/each}
        {#if group.id === 'edit'}
          <IconButton
            label="Show line numbers"
            icon={{ glyph: 'Lines' }}
            pressed={showLines}
            onclick={() => (showLines = !showLines)}
          />
          <IconButton
            label="Highlight current line"
            icon={{ glyph: 'Highlight' }}
            pressed={highlightCurrentLine}
            onclick={() => (highlightCurrentLine = !highlightCurrentLine)}
          />
          <IconButton
            label="Show hover hints"
            icon={{ glyph: 'Hint' }}
            pressed={showHoverHints}
            onclick={() => (showHoverHints = !showHoverHints)}
          />
        {/if}
      </ToolbarGroup>
    {/if}
  {/each}
  {#if executeView}
    <ToolbarGroup label="Display settings">
      {#each commands.displayToggles() as toggle (toggle.icon)}
        <IconButton
          label={toggle.label}
          icon={{ glyph: toggle.icon }}
          pressed={toggle.active}
          disabled={toggle.disabled}
          onclick={toggle.toggle}
        />
      {/each}
      {@render commandButton(memoryConfigurationAction)}
    </ToolbarGroup>
  {/if}
  <ToolbarGroup label="Help actions">{@render commandButton(helpActions[0])}</ToolbarGroup>
  {#if executeView}<SpeedSlider bind:value={speed} />{/if}
</div>

<style>
  .toolbar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
    padding: 3px;
    border-bottom: 1px solid var(--theme-border, #999);
  }
  .toolbar :global(button) {
    transition: opacity 0s 150ms;
  }
</style>
