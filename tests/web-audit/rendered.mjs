// Scan the HTML MARS-ts actually serves and renders for legacy web platform patterns.
// The source scan (npm run audit:web) reads authored files; this audit builds the static site
// from a private snapshot, serves it on an available port from 6279 (never the human's 6277),
// and captures the prerendered shells plus the hydrated DOM in representative desktop states.
// Findings are advisory; a failed build, capture, or unscanned page fails the command.
import { chromium, expect } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const base = resolve(root, '__build/web-audit');
mkdirSync(base, { recursive: true });
const run = mkdtempSync(resolve(base, 'run-'));
const app = resolve(run, 'app');
const pages = resolve(run, 'pages');
mkdirSync(pages);
console.log('Evidence:', run);

// Freeze the application inputs so working-tree edits cannot change a build in progress.
// Dependencies resolve upward to the shared, read-only root node_modules.
for (const path of [
  'src',
  'schemas',
  'static',
  'vite.config.ts',
  'tsconfig.json',
  'package.json'
]) {
  cpSync(resolve(root, path), resolve(app, path), { recursive: true });
}
const vite = resolve(root, 'node_modules/vite/bin/vite.js');
// Validation mode keeps generated files and output under the snapshot's own __build/, including
// in SvelteKit's post-build analysis, which reloads the configuration without CLI flags.
const env = { ...process.env, MARS_VALIDATION: '1' };
const build = spawnSync(process.execPath, [vite, 'build', app, '--mode', 'browser-test'], {
  cwd: app,
  env,
  stdio: 'inherit'
});
if (build.status !== 0) throw new Error(`Static build failed with status ${build.status}`);
const site = resolve(app, '__build/browser-site');

/**
 * Write one HTML capture for the scanner, which skips compact HTML with very long lines.
 * @param {string} name
 * @param {string} html
 */
function capture(name, html) {
  writeFileSync(resolve(pages, `${name}.html`), html.replaceAll('><', '>\n<'));
  console.log('Captured:', name);
}

// Prerendered documents as served before any script runs.
capture('shell', readFileSync(resolve(site, 'index.html'), 'utf8'));
capture('fallback-shell', readFileSync(resolve(site, '404.html'), 'utf8'));

/** Find an available local port from 6279; 6277 is the human's and 6278 starts the browser suite. */
async function freePort() {
  for (let port = 6279; port < 6400; port++) {
    const available = await new Promise((done) => {
      const server = createServer();
      server.once('error', () => done(false));
      server.listen(port, '127.0.0.1', () => server.close(() => done(true)));
    });
    if (available) return port;
  }
  throw new Error('No available audit port between 6279 and 6399');
}

const port = await freePort();
const origin = `http://127.0.0.1:${port}`;
const preview = spawn(
  process.execPath,
  [vite, 'preview', app, '--mode', 'browser-test', '--port', String(port), '--host', '127.0.0.1'],
  { cwd: app, env, stdio: ['ignore', 'inherit', 'inherit'] }
);
const browser = await chromium.launch();
try {
  for (let attempt = 0; ; attempt++) {
    try {
      if ((await fetch(origin)).ok) break;
    } catch {
      // The preview server is still starting.
    }
    if (preview.exitCode !== null || attempt > 100) throw new Error('Preview server did not start');
    await new Promise((done) => setTimeout(done, 200));
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const button = (/** @type {string} */ name) => page.getByRole('button', { name, exact: true });
  const dom = () => page.evaluate(() => `<!doctype html>\n${document.documentElement.outerHTML}`);

  await page.goto(origin);
  await expect(page.getByTestId('desktop-controls')).toHaveAttribute('aria-busy', 'false', {
    timeout: 30000
  });
  await button('New').click();
  await page.getByRole('textbox', { name: /^Source / }).fill('.text\nli $v0, 10\nsyscall\n');
  capture('desktop-edit', await dom());

  await page.getByTestId('menu-settings-trigger').click();
  await page
    .getByTestId('menu-settings-content')
    .getByRole('button', { name: 'Memory Configuration ...', exact: true })
    .click();
  await expect(page.getByRole('dialog', { name: 'MIPS Memory Configuration' })).toBeVisible();
  capture('settings-dialog', await dom());
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  await button('Assemble').click();
  await expect(button('Go')).toBeEnabled();
  capture('desktop-execute', await dom());

  await button('Help').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  capture('help-dialog', await dom());

  await page.goto(`${origin}/missing-web-audit-route`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  capture('not-found', await dom());
  if (errors.length) throw new Error(`Page errors during capture:\n${errors.join('\n')}`);
} finally {
  await browser.close();
  preview.kill('SIGTERM');
}

const expected = 7;
const scan = spawnSync(
  resolve(root, 'node_modules/.bin/modern-web-guidance'),
  ['legacy-scan', '.', '--include-docs-and-tests', '--json', '--telemetry=false'],
  { cwd: pages, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }
);
if (scan.status !== 0) throw new Error(`legacy-scan failed with status ${scan.status}`);
writeFileSync(resolve(run, 'report.json'), scan.stdout);
const report = JSON.parse(scan.stdout);
for (const guide of report.guides ?? []) console.log(JSON.stringify(guide, null, 2));
console.log(
  `Findings: ${report.totalFindings}; scanned ${report.scannedFileCount} of ${expected} pages`
);
console.log('Report:', resolve(run, 'report.json'));
if (report.scannedFileCount !== expected) {
  throw new Error(`Scanned ${report.scannedFileCount} of ${expected} rendered pages`);
}
