<script lang="ts">
  import { prefersReducedMotion } from 'svelte/motion';
  import { slide } from 'svelte/transition';
  import { MIN_REGISTER_WIDTH } from '#lib/browser/preferences/PaneLayout.js';
  import { REGISTER_BANKS } from '#lib/browser/session/DesktopSession.js';
  import Tooltip from '../feedback/Tooltip.svelte';
  import InlineAlert from '../feedback/InlineAlert.svelte';
  import SelectAllNone from '../controls/SelectAllNone.svelte';
  import MultiSelect from '../controls/MultiSelect.svelte';
  import TabbedPane from '../layout/TabbedPane.svelte';
  import PaneDivider from '../layout/PaneDivider.svelte';
  import { formatInteger } from '../../utils/debugger/tableCells.js';
  import { DEFAULT_REGISTER_WIDTH } from '../../utils/geometry/layout.js';
  import MachineTable from './MachineTable.svelte';
  import CellInput from './CellInput.svelte';
  import { registerDescriptions } from './registerDescriptions.js';
  /**
   * Ports mars/venus/RegistersPane.java, RegistersWindow.java,
   * Coprocessor0Window.java, and Coprocessor1Window.java.
   * Copyright (c) 2003–2013 Pete Sanderson and Kenneth Vollmar. MIT license.
   */
  import type { RegisterFile } from '#lib/engine/hardware/registers/RegisterFile.js';
  import type { Coprocessor0 } from '#lib/engine/hardware/registers/Coprocessor0.js';
  import type { Coprocessor1 } from '#lib/engine/hardware/registers/Coprocessor1.js';
  import { AccessNotice } from '#lib/engine/hardware/notices/AccessNotice.js';
  import { Binary } from '#lib/engine/formatting/Binary.js';
  import { JavaFloatingPoint } from '#lib/engine/formatting/JavaFloatingPoint.js';
  import { getDesktop } from '../../context/desktop.js';
  import type { RunController } from '../../RunController.js';
  /** Register-bank display contract; the parent session owns all hardware instances, while the selected bank, display base, and edit availability come from the desktop context. */
  type Props = {
    /** Required pane ID, used by the resize separator to identify its controlled region. */
    id: string;
    /** Required session-owned general registers; never replaced while a run is active. */
    registers: RegisterFile;
    /** Required session-owned exception registers. */
    coprocessor0: Coprocessor0;
    /** Required session-owned floating-point registers. */
    coprocessor1: Coprocessor1;
    /** Required refresh sequence for silent resets and condition flag changes. */
    machineRevision: number;
    /** Required session controller supplies assembly/reset identity and explicit backstep context for write highlighting. */
    controller: RunController;
  };
  let { id, registers, coprocessor0, coprocessor1, machineRevision, controller }: Props = $props();
  const desktop = getDesktop();
  const { display, simulation } = desktop;
  /** Selected bank; execution errors select Coproc 0 and Reset selects Registers. */
  const selected = $derived(display.registerTab);
  const hexValues = $derived(display.hexValues);
  /** True while executing; editing resumes at a paused or stepped boundary. */
  const running = $derived(simulation.running);
  const general = $derived([
    ...registers.getRegisters(),
    registers.getProgramCounterRegister(),
    registers.getHighOrderRegister(),
    registers.getLowOrderRegister()
  ]);
  let revision = $state(0);
  let error = $state('');
  let changed = $state<Record<string, string>>({});
  // Keep keyed row identities until the bank changes; only values depend on refreshes.
  const rows = $derived.by(() => {
    return (
      selected === 'Registers'
        ? general
        : selected === 'Coproc 0'
          ? coprocessor0.getRegisters()
          : coprocessor1.getRegisters()
    ).map((register, index) => {
      const value = $derived.by(() => {
        void revision;
        void machineRevision;
        return register.getValueNoNotify();
      });
      return {
        tooltip: registerDescriptions[selected][index],
        name: register.getName(),
        number: register.getNumber(),
        get value() {
          return value;
        }
      };
    });
  });
  $effect(() => {
    // Keep observing across view changes when the user has enabled the sidebar.
    if (!display.showRegisters) return;
    let statements = controller.getState().statements;
    const banks = [
      { name: 'Registers' as const, registers: general },
      { name: 'Coproc 0' as const, registers: coprocessor0.getRegisters() },
      { name: 'Coproc 1' as const, registers: coprocessor1.getRegisters() }
    ];
    let observing = false;
    let releases: (() => void)[] = [];
    const releaseController = controller.subscribe((state) => {
      if (state.statements !== statements) changed = {};
      statements = state.statements;
      const observe = state.status !== 'running' || controller.isObservingWrites();
      if (observe === observing) return;
      observing = observe;
      releases.forEach((release) => release());
      releases = observe
        ? banks.flatMap((bank) =>
            bank.registers.map((register) =>
              register.subscribe((notice) => {
                if (notice.getAccessType() === AccessNotice.WRITE) {
                  if (
                    register !== registers.getProgramCounterRegister() &&
                    (controller.isObservingWrites() || controller.isBackStepping())
                  ) {
                    changed[bank.name] = register.getName();
                    display.registerTab = bank.name;
                  }
                  revision++;
                }
              })
            )
          )
        : [];
    });
    return () => {
      releaseController();
      releases.forEach((release) => release());
      changed = {};
      error = '';
    };
  });
  function format(value: number, unsigned = false) {
    return formatInteger(value, hexValues, unsigned);
  }
  function update(number: number, input: HTMLInputElement) {
    try {
      const value = Binary.stringToInt(input.value.trim());
      if (selected === 'Registers') registers.updateRegister(number, value);
      else coprocessor0.updateRegister(number, value);
      error = '';
      simulation.refresh();
    } catch {
      error = 'Invalid 32-bit integer. Use decimal or a hexadecimal value beginning with 0x.';
    }
    input.value = format(
      selected === 'Registers'
        ? general.find((register) => register.getNumber() === number)!.getValueNoNotify()
        : coprocessor0
            .getRegisters()
            .find((register) => register.getNumber() === number)!
            .getValueNoNotify()
    );
  }
  function floatValue(number: number) {
    void revision;
    void machineRevision;
    return hexValues
      ? Binary.intToHexString(coprocessor1.getRegisters()[number].getValueNoNotify())
      : JavaFloatingPoint.formatFloat(coprocessor1.getFloatFromRegisterNoNotify(number));
  }
  function doubleValue(number: number) {
    void revision;
    void machineRevision;
    return hexValues
      ? Binary.longToHexString(
          Binary.twoIntsToLong(
            coprocessor1.getRegisters()[number + 1].getValueNoNotify(),
            coprocessor1.getRegisters()[number].getValueNoNotify()
          )
        )
      : JavaFloatingPoint.formatDouble(coprocessor1.getDoubleFromRegisterPairNoNotify(number));
  }
  function updateFloat(number: number, pair: boolean, input: HTMLInputElement) {
    try {
      const text = input.value.trim();
      if (pair) {
        if (Binary.isHex(text))
          coprocessor1.setRegisterPairToLong(number, Binary.stringToLong(text));
        else coprocessor1.setRegisterPairToDouble(number, JavaFloatingPoint.parseDouble(text));
      } else {
        if (Binary.isHex(text)) coprocessor1.updateRegister(number, Binary.stringToInt(text));
        else coprocessor1.setRegisterToFloat(number, JavaFloatingPoint.parseFloat(text));
      }
      error = '';
      simulation.refresh();
    } catch {
      error = 'Invalid floating-point value or hexadecimal bit pattern.';
    }
    input.value = pair ? doubleValue(number) : floatValue(number);
  }
  const conditionFlagOptions = $derived(
    Array.from({ length: coprocessor1.getConditionFlagCount() }, (_, flag) => ({
      value: flag,
      label: String(flag),
      accessibleLabel: `Condition flag ${flag}`,
      tooltip: 'checked == 1, unchecked == 0'
    }))
  );
  const conditionFlags = $derived.by(() => {
    void machineRevision;
    return coprocessor1.getConditionFlagsNoNotify();
  });
  const selectedConditionFlags = $derived(
    conditionFlagOptions
      .filter((option) => Binary.bitValue(conditionFlags, option.value) === 1)
      .map((option) => option.value)
  );
  // Like the legacy checkbox listener, a click writes only its own flag, even during execution.
  function updateConditionFlags(selection: number[]) {
    for (const { value: flag } of conditionFlagOptions) {
      const checked = selection.includes(flag);
      if (checked === (Binary.bitValue(conditionFlags, flag) === 1)) continue;
      if (checked) coprocessor1.setConditionFlag(flag);
      else coprocessor1.clearConditionFlag(flag);
    }
    simulation.refresh();
  }
</script>

<!-- @component Execute register banks sidebar, including its width divider. Observes engine-owned hardware across view changes while the sidebar preference is enabled. -->
{#if display.view === 'Execute'}
  {#if display.showRegisters}
    <div
      class="register-sidebar"
      data-testid="register-sidebar"
      style:--register-width={`${display.displayedRegisterWidth}px`}
      transition:slide={{
        axis: 'x',
        duration: desktop.visible && !prefersReducedMotion.current ? 220 : 0
      }}
    >
      <PaneDivider
        class="register-divider"
        label="Register panel width"
        controls={id}
        orientation="vertical"
        min={MIN_REGISTER_WIDTH}
        max={display.maxRegisterWidth}
        value={display.displayedRegisterWidth}
        reverse
        onchange={display.setRegisterWidth}
        oncommit={display.persistLayout}
      />
      <TabbedPane
        element="aside"
        label="Registers"
        tabs={REGISTER_BANKS}
        bind:selected={display.registerTab}
        --pane-flex="0 0 auto"
        --pane-min-width={`${MIN_REGISTER_WIDTH}px`}
        --pane-width={`var(--register-width, ${DEFAULT_REGISTER_WIDTH}px)`}
        --pane-overflow="auto"
        --pane-background="var(--theme-surface, #fafafa)"
        --tab-padding="4px 9px"
        {id}
        class="register-pane"
      >
        <div class="register-scroll">
          <MachineTable>
            {#snippet header()}
              <th>Name</th><th>{selected === 'Coproc 1' ? 'Float' : 'Number'}</th><th
                >{selected === 'Coproc 1' ? 'Double' : 'Value'}</th
              >
            {/snippet}
            <tbody>
              {#each rows as row (row.number)}<tr
                  data-testid="register-row"
                  data-highlight={changed[selected] === row.name ? 'register' : undefined}
                  ><td class="identifier" data-testid="register-name-cell">
                    <Tooltip text={row.tooltip}>
                      {#snippet children(trigger, description)}
                        <span
                          data-testid="register-name"
                          class="block cursor-pointer"
                          {@attach trigger}
                          aria-describedby={description}>{row.name}</span
                        >
                      {/snippet}
                    </Tooltip>
                  </td>{#if selected === 'Coproc 1'}<td class="numeric" data-testid="register-float"
                      ><CellInput
                        aria-label={`${row.name} float value`}
                        value={floatValue(row.number)}
                        readonly={running}
                        onchange={(event) => updateFloat(row.number, false, event.currentTarget)}
                      /></td
                    ><td class="numeric" data-testid="register-double"
                      >{#if row.number % 2 === 0}<CellInput
                          aria-label={`${row.name} double value`}
                          value={doubleValue(row.number)}
                          readonly={running}
                          onchange={(event) => updateFloat(row.number, true, event.currentTarget)}
                        />{/if}</td
                    >{:else}<td class="numeric" data-testid="register-number"
                      >{row.number < 32 ? row.number : ''}</td
                    ><td data-testid="register-value" class="numeric"
                      ><CellInput
                        aria-label={`${row.name} value`}
                        value={format(row.value, selected === 'Registers' && row.number === 32)}
                        readonly={running ||
                          (selected === 'Registers' && [0, 31, 32].includes(row.number))}
                        onchange={(event) => update(row.number, event.currentTarget)}
                      /></td
                    >{/if}</tr
                >{/each}
            </tbody>
          </MachineTable>
        </div>
        {#if selected === 'Coproc 1'}
          <!-- Fit-width wrapper centers the caption, flags, and bulk actions as one left-aligned group. -->
          <div class="mx-auto flex w-fit flex-col p-1.25" data-testid="condition-flags-controls">
            <MultiSelect
              class="flags [--selector-gap:3px]"
              label="Condition flags"
              tooltip="flags are used by certain floating point instructions, default flag is 0"
              options={conditionFlagOptions}
              value={selectedConditionFlags}
              onchange={updateConditionFlags}
            />
            <div class="mt-1">
              <SelectAllNone
                values={conditionFlagOptions.map((option) => option.value)}
                value={selectedConditionFlags}
                onchange={updateConditionFlags}
              />
            </div>
          </div>
        {/if}
        <InlineAlert message={error} />
      </TabbedPane>
    </div>
  {/if}
{/if}

<style>
  .register-sidebar {
    display: flex;
    flex: 0 0 auto;
    min-height: 0;
    padding-left: 5px;
    gap: 5px;
    overflow: hidden;
  }
  .register-scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
</style>
