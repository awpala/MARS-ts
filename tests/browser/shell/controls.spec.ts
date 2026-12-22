import { expect, test } from '@playwright/test';
import { openDesktop } from '../harness/openDesktop.js';

test('toolbar keeps shared commands and shows tools for the active view', async ({ page }) => {
  await openDesktop(page);
  const toolbar = page.getByRole('group', { name: 'Toolbar', exact: true });
  const groups = toolbar.getByRole('group');
  const action = (name: string) => toolbar.getByRole('button', { name, exact: true });
  const file = toolbar.getByRole('group', { name: 'File actions', exact: true });
  const display = toolbar.getByRole('group', { name: 'Display settings', exact: true });
  const execution = toolbar.getByRole('group', { name: 'Execution actions', exact: true });
  const edit = toolbar.getByRole('group', { name: 'Editing actions', exact: true });
  const settings = page.getByTestId('menu-settings-trigger');
  const labels = page.getByTestId('menu-settings-content').getByRole('checkbox', {
    name: 'Show Labels Window (symbol table)',
    exact: true
  });
  const switchTo = (view: string) => page.getByRole('button', { name: view, exact: true }).click();

  await expect(groups.first()).toHaveAccessibleName('File actions');
  await expect(action('Open ...')).toBeVisible();
  const sharedFiles = await file.getByRole('button').count();
  await expect(edit.getByRole('button', { name: 'Undo', exact: true })).toBeVisible();
  await expect(execution.getByRole('button')).toHaveCount(1);
  await expect(action('Assemble')).toBeVisible();
  await expect(action('Go')).toHaveCount(0);
  await expect(display).toHaveCount(0);
  await settings.click();
  await labels.uncheck();
  await settings.click();

  await switchTo('Execute');
  await expect(groups.first()).toHaveAccessibleName('File actions');
  await expect(action('Open ...')).toBeVisible();
  await expect(file.getByRole('button')).toHaveCount(sharedFiles);
  await expect(edit).toHaveCount(0);
  await expect(action('Assemble')).toHaveCount(0);
  await expect(action('Go')).toBeVisible();
  await expect(action('Toggle all breakpoints')).toBeVisible();
  await expect(
    display.getByRole('button', { name: 'Show Labels Window (symbol table)' })
  ).toHaveAttribute('aria-pressed', 'false');
  await settings.click();
  await expect(labels).not.toBeChecked();
  await settings.click();

  await switchTo('Edit');
  await expect(edit).toBeVisible();
  await expect(display).toHaveCount(0);
  await expect(execution.getByRole('button')).toHaveCount(1);
  await expect(action('Assemble')).toBeVisible();
});

test('keyboard menu dismissal restores the trigger even without native details grouping', async ({
  page
}) => {
  await openDesktop(page);
  const file = page.getByTestId('menu-file-trigger');
  const settings = page.getByTestId('menu-settings-trigger');
  for (const name of ['file', 'settings']) {
    await page.getByTestId(`menu-${name}`).evaluate((menu) => menu.removeAttribute('name'));
  }
  await file.press('Enter');
  await expect(page.getByTestId('menu-file-content')).toBeVisible();
  await settings.press('Space');
  await expect(page.getByTestId('menu-file-content')).toBeHidden();
  const content = page.getByTestId('menu-settings-content');
  await expect(content).toBeInViewport({ ratio: 1 });
  await settings.press('Tab');
  await expect(
    content.getByRole('checkbox', { name: 'Show Labels Window (symbol table)' })
  ).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(content).toBeHidden();
  await expect(settings).toBeFocused();
});

test('narrow desktops keep menu actions, switches and the register pane reachable', async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await openDesktop(page);
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  await expect(page.getByRole('switch', { name: 'Register banks' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('link', { name: /MARS-ts on GitHub/ })).toBeInViewport({ ratio: 1 });
  const settings = page.getByTestId('menu-settings-trigger');
  await settings.press('Enter');
  const content = page.getByTestId('menu-settings-content');
  await expect(content).toBeInViewport({ ratio: 1 });
  const memory = content.getByRole('button', { name: 'Memory Configuration ...', exact: true });
  await memory.scrollIntoViewIfNeeded();
  await expect(memory).toBeInViewport({ ratio: 1 });
  await memory.press('Enter');
  await expect(page.getByRole('dialog', { name: 'MIPS Memory Configuration' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(settings).toBeFocused();
  const workspace = page.getByRole('main');
  await expect(workspace).toHaveCSS('overflow-x', 'auto');
  await workspace.evaluate((pane) => (pane.scrollLeft = pane.scrollWidth));
  await expect(page.getByRole('complementary', { name: 'Registers' })).toBeInViewport({ ratio: 1 });
});

test('shortcuts highlight only their matching enabled buttons', async ({ page }) => {
  await openDesktop(page);
  const step = page.getByRole('button', { name: 'Step', exact: true });
  await page.evaluate(() => {
    const events: string[] = [];
    Object.assign(window, { shortcutHighlights: events });
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        const button = mutation.target as HTMLButtonElement;
        if (button.classList.contains('shortcut-highlight'))
          events.push(button.getAttribute('aria-label') ?? button.textContent!.trim());
      }
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  const highlights = () =>
    page.evaluate(() => (window as unknown as { shortcutHighlights: string[] }).shortcutHighlights);
  await page.keyboard.press('F7');
  expect(await highlights()).toEqual([]);

  await page.getByRole('button', { name: 'New', exact: true }).click();
  const source = page.getByRole('textbox', { name: /^Source / });
  await source.fill('invalid_instruction');
  await page.keyboard.press('F3');
  await expect.poll(highlights).toContain('Assemble');
  await expect(page.getByRole('status', { name: 'Execution status' })).toHaveText('Status: error');

  await source.fill('.text\nnop\nnop\nnop\n');
  await page.keyboard.press('F3');
  await expect(step).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Assemble', exact: true })).toHaveCount(0);
  await page.keyboard.press('F7');
  await expect
    .poll(async () => (await highlights()).filter((name) => name === 'Step').length)
    .toBe(1);
  await expect(step).not.toHaveClass(/shortcut-highlight/);
  await expect(step).toBeEnabled();
  await page.keyboard.press('F7');
  await expect
    .poll(async () => (await highlights()).filter((name) => name === 'Step').length)
    .toBe(2);
  await page.keyboard.press('Control+l');
  await expect.poll(highlights).toContain('Clear');
  await page.keyboard.press('Alt+l');
  await expect.poll(highlights).toContain('Clear All');
  await expect(step).not.toHaveClass(/shortcut-highlight/);

  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const before = await highlights();
  await page.keyboard.press('F7');
  await page.keyboard.press('Control+l');
  expect(await highlights()).toEqual(before);
});

test('repository link opens a new tab and releases mouse tooltip while preserving keyboard help', async ({
  page,
  context
}) => {
  await context.route('https://github.com/awpala/MARS-ts', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Repository</title>' })
  );
  await openDesktop(page);
  const link = page.getByRole('link', { name: 'MARS-ts on GitHub (opens in a new tab)' });
  await expect(link.getByTestId('mask-icon-github')).toHaveCSS(
    'mask-image',
    /\/icons\/GitHub\.svg/
  );
  expect((await page.request.get('/icons/GitHub.svg')).ok()).toBe(true);
  const theme = page.getByRole('switch', { name: 'Dark theme' });
  const tooltip = page.getByTestId('tooltip-content');
  const themeBounds = (await theme.boundingBox())!;
  const linkBounds = (await link.boundingBox())!;
  expect(linkBounds.x).toBeGreaterThan(themeBounds.x + themeBounds.width);
  await link.hover();
  await expect(tooltip).toBeVisible();
  const opened = page.waitForEvent('popup');
  await link.click();
  const repository = await opened;
  await expect(repository).toHaveURL('https://github.com/awpala/MARS-ts');
  await repository.close();
  await page.bringToFront();
  await page.mouse.move(5, 200);
  await expect(tooltip).toBeHidden();
  await theme.focus();
  await theme.press('Tab');
  await expect(link).toBeFocused();
  await expect(link).toHaveAccessibleDescription('MARS-ts on GitHub (opens in a new tab)');
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();
});

test('tooltips support disabled controls, hover, focus, dismissal, themes, and keycaps', async ({
  page
}) => {
  await openDesktop(page);
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  const tooltip = page.getByTestId('tooltip-content');
  const step = page.getByRole('button', { name: 'Step', exact: true });
  await expect(step).toBeDisabled();
  await step.hover();
  await expect(tooltip).toBeVisible();
  await expect(step).toHaveAccessibleDescription('Step F7');
  await expect(step).not.toHaveAttribute('title');
  // Moving into an adjacent control must remove the old description in the same update.
  const remaining = await step.evaluate(async (element) => {
    element.dispatchEvent(
      new PointerEvent('pointerleave', { relatedTarget: element.parentElement })
    );
    await Promise.resolve();
    return document.querySelectorAll('[data-testid="tooltip-content"]').length;
  });
  expect(remaining).toBe(0);
  await page.mouse.move(5, 200);
  await step.hover();
  await expect(tooltip).toBeVisible();
  const triggerBounds = (await step.boundingBox())!;
  const tooltipBounds = (await tooltip.boundingBox())!;
  await page.mouse.move(
    triggerBounds.x + triggerBounds.width / 2,
    triggerBounds.y + triggerBounds.height - 1
  );
  await page.mouse.move(tooltipBounds.x + tooltipBounds.width / 2, tooltipBounds.y + 1, {
    steps: 12
  });
  await expect(tooltip).toBeHidden();
  await page.mouse.move(5, 200);
  await expect(tooltip).toBeHidden();

  const create = page.getByRole('button', { name: 'New', exact: true });
  await create.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(create).toHaveAccessibleDescription('New Alt/Option+N');
  await expect(tooltip.getByTestId('shortcut-key')).toHaveText(['Alt/Option', 'N']);
  await page.keyboard.press('Escape');
  await expect(tooltip).toBeHidden();
  await expect(create).toBeFocused();

  await page.getByTestId('menu-file-trigger').click();
  const save = page
    .getByTestId('menu-file-content')
    .getByRole('button', { name: 'Save Ctrl+S', exact: true });
  await expect(save.getByTestId('shortcut-key')).toHaveText(['Ctrl', 'S']);
  await page.keyboard.press('Escape');
  await page.getByRole('switch', { name: 'Dark theme' }).click();
  await create.hover();
  await expect(tooltip).toHaveCSS('background-color', 'rgb(52, 59, 50)');
  await expect(tooltip.getByTestId('shortcut-key').first()).toHaveCSS(
    'background-color',
    'rgb(22, 30, 39)'
  );

  await page.setViewportSize({ width: 800, height: 600 });
  const theme = page.getByRole('switch', { name: 'Dark theme' });
  await theme.hover();
  await expect(tooltip).toBeVisible();
  const bounds = (await tooltip.boundingBox())!;
  expect(bounds.x).toBeGreaterThanOrEqual(8);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(792);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(592);
  await page.screenshot({ path: '__build/venus-tooltip-dark.png' });
});

test('keyboard commands work in text inputs and respect disabled commands and dialogs', async ({
  page
}) => {
  await openDesktop(page);
  await page.keyboard.press('Alt+n');
  const source = page.getByRole('textbox', { name: /^Source / });
  await source.fill('.text\nloop: addiu $t0,$t0,1\nb loop\n');
  await source.press('F3');
  const breakpoint = page.getByLabel('Breakpoint 0x00400004', { exact: true });
  const toggle = page.getByRole('button', { name: 'Toggle all breakpoints', exact: true });
  const clear = page.getByRole('button', { name: 'Clear all breakpoints', exact: true });
  const minus = page.getByRole('button', { name: 'Decrease run speed', exact: true });
  const plus = page.getByRole('button', { name: 'Increase run speed', exact: true });
  await minus.click();
  await breakpoint.check();
  await breakpoint.press('Alt+t');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(breakpoint).toBeChecked();
  // Ctrl/Meta+T stay with the browser.
  await toggle.press('Control+t');
  await toggle.press('Meta+t');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.press('Alt+t');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.press('Alt+Shift+t');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  await page.getByLabel('$t0 value', { exact: true }).press('Control+k');
  await expect(breakpoint).not.toBeChecked();
  await breakpoint.check();
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(breakpoint).toBeChecked();
  await page.keyboard.press('Escape');
  await toggle.press('Alt+t');
  await plus.click();
  await expect(toggle).toBeDisabled();
  await page.getByLabel('$t0 value', { exact: true }).press('F5');
  await expect(toggle).toBeDisabled();
  await page.keyboard.press('Control+k');
  await expect(breakpoint).toBeChecked();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(clear).toBeDisabled();
  await minus.click();
  await expect(clear).toBeEnabled();
  await clear.press('Control+k');
  await expect(breakpoint).not.toBeChecked();
  await expect(clear).toBeDisabled();
});

test('file multiselect supports label clicks, keyboard deselection, and native submit buttons', async ({
  page
}) => {
  await openDesktop(page);
  await page.evaluate(() =>
    localStorage.setItem(
      'mars-ts:sources:v1',
      JSON.stringify([
        { name: 'beta.asm', source: '.text\nnop\n' },
        { name: 'alpha.asm', source: '.text\nnop\n' }
      ])
    )
  );
  await page.getByTestId('menu-file-trigger').click();
  await page.getByTestId('menu-file-content').getByRole('button', { name: /^Open/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Open', exact: true });
  const group = dialog.getByRole('group', { name: 'Source files stored in this browser' });
  const submit = dialog.getByRole('button', { name: 'Open', exact: true });
  await expect(submit).toBeDisabled();
  await group.getByText('beta.asm', { exact: true }).click();
  await group.getByText('alpha.asm', { exact: true }).click();
  await group.getByRole('checkbox', { name: 'beta.asm' }).press('Space');
  await expect(group.getByRole('checkbox', { name: 'alpha.asm' })).toBeChecked();
  await expect(group.getByRole('checkbox', { name: 'beta.asm' })).not.toBeChecked();
  await submit.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Source alpha.asm' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Close beta.asm', exact: true })).toHaveCount(0);
});

test('shared clear buttons retain independent and combined console clearing', async ({ page }) => {
  await openDesktop(page);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page
    .getByRole('textbox', { name: /^Source / })
    .fill('.text\nli $a0,7\nli $v0,1\nsyscall\nli $v0,10\nsyscall\n');
  await page.getByRole('button', { name: 'Assemble', exact: true }).click();
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  const output = page.getByRole('textbox', { name: 'Run I/O', exact: true });
  await expect(output).toHaveValue(/7\n-- program is finished running --/);
  await page.getByRole('button', { name: 'Mars Messages', exact: true }).click();
  const messages = page.getByRole('textbox', { name: 'Mars Messages', exact: true });
  await expect(messages).not.toHaveValue('');
  await page.getByRole('button', { name: 'Clear', exact: true }).press('Space');
  await expect(messages).toHaveValue('');
  await page.getByRole('button', { name: 'Run I/O', exact: true }).click();
  await expect(output).toHaveValue(/7\n-- program is finished running --/);
  const clearAll = page.getByRole('button', { name: 'Clear All', exact: true });
  await clearAll.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(clearAll).toHaveAccessibleDescription('Clear all outputs Alt/Option+L');
  await clearAll.press('Enter');
  await expect(output).toHaveValue('');
  await page.getByRole('button', { name: 'Mars Messages', exact: true }).click();
  await expect(messages).toHaveValue('');
});

test('console shortcuts clear selected or all output while preserving pending input and focus', async ({
  page
}) => {
  await openDesktop(page);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const source = page.getByRole('textbox', { name: /^Source / });
  await source.fill('.text\nli $a0,7\nli $v0,1\nsyscall\nli $v0,5\nsyscall\nli $v0,10\nsyscall\n');
  await page.getByRole('button', { name: 'Assemble', exact: true }).click();
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Run input', exact: true });
  const output = page.getByRole('textbox', { name: 'Run I/O', exact: true });
  await expect(input).toBeVisible();
  await input.fill('42');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const runTab = page.getByRole('button', { name: 'Run I/O', exact: true });
  const clearAll = page.getByRole('button', { name: 'Clear All', exact: true });
  const messages = page.getByRole('textbox', { name: 'Mars Messages', exact: true });
  await expect(runTab).toHaveCount(0);
  await expect(clearAll).toHaveCount(0);
  await expect(input).toHaveCount(0);
  await expect(messages).toHaveValue(/Go: running/);
  await source.press('Control+l');
  await expect(messages).toHaveValue('');
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  await expect(clearAll).toBeVisible();
  await expect(output).toHaveValue('7');
  await expect(input).toHaveValue('42');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await source.focus();
  // macOS Option+L can report a character rather than the letter L.
  expect(
    await source.evaluate((element) =>
      element.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: '¬',
          code: 'KeyL',
          altKey: true,
          bubbles: true,
          cancelable: true
        })
      )
    )
  ).toBe(false);
  await expect(messages).toHaveValue('');
  await expect(source).toBeFocused();
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  await expect(output).toHaveValue('');
  await expect(input).toHaveValue('42');
  await input.press('Control+l');
  await expect(output).toHaveValue('');
  await expect(input).toBeFocused();
  await input.press('Enter');
  await expect(input).toHaveCount(0);
  await expect(output).toHaveValue(/program is finished running/);
});

test('both consoles reveal the latest line after overflowing, appending, and switching tabs', async ({
  page
}) => {
  await openDesktop(page);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const source = page.getByRole('textbox', { name: /^Source / });
  const lines = Array.from({ length: 80 }, (_, index) => `line ${index}`).join('\\n');
  await source.fill(
    `.data\ntext: .asciiz "${lines}\\n"\n.text\nla $a0,text\nli $v0,4\nsyscall\nli $v0,5\nsyscall\nli $v0,10\nsyscall\n`
  );
  await page.getByRole('button', { name: 'Assemble', exact: true }).click();
  await page.getByRole('button', { name: 'Go', exact: true }).click();
  const output = page.getByRole('textbox', { name: 'Run I/O', exact: true });
  const input = page.getByRole('textbox', { name: 'Run input', exact: true });
  await expect(input).toBeVisible();
  await expect(output).toHaveValue(/line 79\n$/);
  const atBottom = (element: HTMLTextAreaElement) =>
    element.scrollHeight > element.clientHeight &&
    Math.abs(element.scrollHeight - element.clientHeight - element.scrollTop) <= 1;
  await expect.poll(() => output.evaluate(atBottom)).toBe(true);
  await output.evaluate((element) => (element.scrollTop = 0));
  await input.fill('42');
  await input.press('Enter');
  await expect(output).toHaveValue(/program is finished running/);
  await expect.poll(() => output.evaluate(atBottom)).toBe(true);
  await output.evaluate((element) => (element.scrollTop = 0));
  await page.getByRole('button', { name: 'Mars Messages', exact: true }).click();
  await page.getByRole('button', { name: 'Run I/O', exact: true }).click();
  await expect.poll(() => output.evaluate(atBottom)).toBe(true);

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  // A successful assembly can overflow the transcript with warnings while following new output.
  await source.fill('.text\n' + '.set noat\n'.repeat(80) + 'nop\n');
  await page.getByRole('button', { name: 'Assemble', exact: true }).click();
  const messages = page.getByRole('textbox', { name: 'Mars Messages', exact: true });
  await expect(messages).toHaveValue(/Warning in .*Assemble: operation completed successfully\./s);
  await expect.poll(() => messages.evaluate(atBottom)).toBe(true);
  const previousLength = (await messages.inputValue()).length;
  await messages.evaluate((element) => (element.scrollTop = 0));
  await page.keyboard.press('F3');
  await expect
    .poll(async () => (await messages.inputValue()).slice(previousLength))
    .toContain('Assemble: operation completed successfully.');
  await expect.poll(() => messages.evaluate(atBottom)).toBe(true);
  await messages.evaluate((element) => (element.scrollTop = 0));
  await page.getByRole('button', { name: 'Run I/O', exact: true }).click();
  await page.getByRole('button', { name: 'Mars Messages', exact: true }).click();
  await expect.poll(() => messages.evaluate(atBottom)).toBe(true);
  await messages.press('Control+l');
  await expect(messages).toHaveValue('');
  await page.getByRole('button', { name: 'Run I/O', exact: true }).click();
  await expect(output).toHaveValue(/program is finished running/);
  await output.press('Alt+l');
  await expect(output).toHaveValue('');
});

test('desktop shortcuts cancel browser defaults when modal-blocked and clipboard chords retain native behavior', async ({
  page
}) => {
  await openDesktop(page);
  await page.getByRole('button', { name: 'New', exact: true }).click();
  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const canceled = await page.evaluate(async () => {
    const path = '/src/lib/venus/utils/commands/actions.ts';
    const metadata = (await import(
      /* @vite-ignore */ path
    )) as typeof import('../../../src/lib/venus/utils/commands/actions.js');
    const actions = [
      ...metadata.fileActions,
      ...metadata.editActions,
      ...metadata.runActions,
      ...metadata.breakpointActions,
      ...metadata.consoleActions,
      ...metadata.helpActions
    ];
    const input = document.createElement('input');
    document.querySelector('dialog[open]')!.append(input);
    const targets = [document.body, document.querySelector('[data-testid="source-input"]')!, input];
    const results: { shortcut: string; shouldCancel: boolean; canceled: boolean }[] = [];
    for (const target of targets) {
      for (const action of actions) {
        for (const shortcut of action.shortcut?.split(' / ') ?? []) {
          const keys = shortcut.toLowerCase().split('+');
          results.push({
            shortcut,
            shouldCancel: !['cut', 'copy', 'paste'].includes(action.command),
            canceled: !target.dispatchEvent(
              new KeyboardEvent('keydown', {
                key: keys.at(-1)!,
                ctrlKey: keys.includes('ctrl'),
                altKey: keys.includes('alt/option'),
                shiftKey: keys.includes('shift'),
                bubbles: true,
                cancelable: true
              })
            )
          });
        }
      }
    }
    input.remove();
    return results;
  });
  expect(canceled.length).toBeGreaterThan(0);
  expect(canceled.filter((result) => result.canceled !== result.shouldCancel)).toEqual([]);
  await expect(page.getByRole('dialog', { name: 'MARS Help', exact: true })).toBeVisible();
});

test('Alt N creates buffers from console, source, and register focus', async ({ page }) => {
  await openDesktop(page);
  await page.getByRole('textbox', { name: 'Mars Messages', exact: true }).press('Alt+n');
  const first = page.getByRole('textbox', { name: 'Source mips1.asm', exact: true });
  await expect(first).toBeFocused();
  await first.fill('# retained');
  await first.press('Alt+n');
  await expect(page.getByRole('textbox', { name: 'Source mips2.asm', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  await page.getByLabel('$t0 value', { exact: true }).press('Alt+n');
  await expect(page.getByRole('textbox', { name: 'Source mips3.asm', exact: true })).toBeFocused();
  await page.getByRole('button', { name: '* mips1.asm', exact: true }).click();
  await expect(first).toHaveValue('# retained');
});

test('only toggle tooltips remain visible through pointer clicks until hover ends', async ({
  page
}) => {
  await openDesktop(page);
  const tooltip = page.getByRole('tooltip');
  const theme = page.getByRole('switch', { name: 'Dark theme', exact: true });
  await theme.hover();
  await expect(theme).toHaveAccessibleDescription('Switch to dark theme');
  const original = await tooltip.elementHandle();
  await theme.click();
  await expect(theme).toHaveAccessibleDescription('Switch to light theme');
  expect(await original!.isVisible()).toBe(true);
  await theme.click();
  await expect(theme).toHaveAccessibleDescription('Switch to dark theme');
  expect(await original!.isVisible()).toBe(true);
  // Toggle descriptions do not own hover: entering the tooltip itself ends their lifetime.
  const descriptionBounds = (await tooltip.boundingBox())!;
  await page.mouse.move(
    descriptionBounds.x + descriptionBounds.width / 2,
    descriptionBounds.y + descriptionBounds.height / 2,
    { steps: 12 }
  );
  await expect(tooltip).toHaveCount(0);
  expect(await original!.isVisible()).toBe(false);

  const banks = page.getByRole('switch', { name: 'Register banks', exact: true });
  await page.getByRole('button', { name: 'Execute', exact: true }).click();
  await banks.hover();
  await expect(banks).toHaveAccessibleDescription('Hide register banks');
  await banks.click();
  await expect(banks).toHaveAccessibleDescription('Show register banks');
  await expect(tooltip).toBeVisible();
  await page.mouse.move(5, 200);
  await expect(tooltip).toHaveCount(0);

  const create = page.getByRole('button', { name: 'New', exact: true });
  await create.hover();
  await expect(tooltip).toBeVisible();
  await create.click();
  await expect(tooltip).toHaveCount(0);
  await page
    .getByRole('textbox', { name: /^Source / })
    .fill(
      '.data\n' +
        Array.from({ length: 60 }, (_, i) => `item${i}: .word ${i}`).join('\n') +
        '\n.text\nmain: nop\n'
    );
  await page.getByRole('button', { name: 'Assemble', exact: true }).click();
  // Labels starts visible, so hide it and show it again under the same hover.
  const labelsToggle = page.getByRole('button', {
    name: 'Show Labels Window (symbol table)',
    exact: true
  });
  await expect(labelsToggle).toHaveAttribute('aria-pressed', 'true');
  await labelsToggle.hover();
  await expect(tooltip).toBeVisible();
  const toolbarDescription = await tooltip.elementHandle();
  await labelsToggle.click();
  await expect(labelsToggle).toHaveAttribute('aria-pressed', 'false');
  expect(await toolbarDescription!.isVisible()).toBe(true);
  await labelsToggle.click();
  await expect(labelsToggle).toHaveAttribute('aria-pressed', 'true');
  expect(await toolbarDescription!.isVisible()).toBe(true);
  await page.mouse.move(5, 200);
  await expect(tooltip).toHaveCount(0);

  const labels = page.getByRole('region', { name: 'Labels', exact: true });
  await labels
    .getByTestId('labels-scroll')
    .evaluate((element) => (element.scrollTop = element.scrollHeight));
  const data = labels.getByRole('checkbox', { name: 'Data', exact: true });
  await data.hover();
  await expect(data).toHaveAccessibleDescription('Show labels defined in the data segment');
  const checkboxDescription = await tooltip.elementHandle();
  await data.click();
  await expect(data).not.toBeChecked();
  expect(await checkboxDescription!.isVisible()).toBe(true);
  await page.mouse.move(5, 200);
  await expect(tooltip).toHaveCount(0);

  // Pressed navigation controls are selections, not binary toggles.
  const textLabel = labels.getByRole('button', { name: 'main', exact: true });
  await textLabel.hover();
  await expect(tooltip).toBeVisible();
  await textLabel.click();
  await expect(textLabel).toHaveAttribute('aria-pressed', 'true');
  await expect(tooltip).toHaveCount(0);
});

test('modal dialogs keep wheel scrolling from reaching the desktop in short viewports', async ({
  page
}) => {
  await page.setViewportSize({ width: 1000, height: 360 });
  await openDesktop(page);
  const documentScroll = () => page.evaluate(() => document.scrollingElement!.scrollTop);
  const wheelAt = async (x: number, y: number) => {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 300);
  };

  // The desktop's minimum height exceeds this viewport, so the document itself scrolls.
  await wheelAt(500, 200);
  await expect.poll(documentScroll).toBeGreaterThan(0);
  await page.evaluate(() => document.scrollingElement!.scrollTo(0, 0));

  await page.getByRole('button', { name: 'Help', exact: true }).click();
  const help = page.getByRole('dialog', { name: 'MARS Help', exact: true });
  await help
    .getByRole('group', { name: 'Help topics', exact: true })
    .getByRole('button', { name: 'MARS', exact: true })
    .click();
  await help
    .getByRole('group', { name: 'MARS topics', exact: true })
    .getByRole('button', { name: 'Debugging', exact: true })
    .click();
  const article = help.getByRole('region', { name: 'Interactive Debugging', exact: true });
  await expect(article).toContainText('2000');
  const articleBox = (await article.boundingBox())!;
  await wheelAt(articleBox.x + articleBox.width / 2, articleBox.y + articleBox.height / 2);
  await expect.poll(() => article.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

  // Neither the backdrop nor the dialog's non-scrolling header chains to the desktop.
  const dialogBox = (await help.boundingBox())!;
  await wheelAt(5, 5);
  await wheelAt(dialogBox.x + 40, dialogBox.y + 10);
  await page.evaluate(async () => {
    for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame);
  });
  expect(await documentScroll()).toBe(0);
});
