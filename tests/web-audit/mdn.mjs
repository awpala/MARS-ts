// Look up named web features in live MDN browser compatibility data and their linked Web
// Platform Status Baseline. Usage: npm run audit:mdn [-- <bcd.key> ...]. The MDN endpoint and
// its analytics opt-out header come from the shared Claude Code MCP declaration.
import { readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync(new URL('../../.mcp.json', import.meta.url), 'utf8'));
const { url, headers } = config.mcpServers.mdn;

/** Features the shipped desktop relies on; keep in step with the web audit guide. */
const defaultKeys = [
  'html.elements.details.name',
  'html.elements.dialog',
  'html.elements.output',
  'html.global_attributes.inert',
  'css.at-rules.media.forced-colors',
  'css.at-rules.media.prefers-reduced-motion',
  'css.properties.forced-color-adjust.none',
  'css.types.color.system-color',
  'css.selectors.has',
  'css.properties.overscroll-behavior',
  'css.properties.caret-shape',
  'html.elements.meta.name.color-scheme',
  'html.elements.meta.name.text-scale',
  'api.Window.showSaveFilePicker',
  'javascript.builtins.Array.toSorted',
  'javascript.builtins.Array.toReversed',
  'javascript.builtins.Promise.withResolvers'
];

/** Browsers reported for each feature: the desktop and mobile engines Baseline tracks. */
const browsers = [
  'chrome',
  'chrome_android',
  'edge',
  'firefox',
  'firefox_android',
  'safari',
  'safari_ios'
];

const keys = process.argv.slice(2);
if (!keys.length) keys.push(...defaultKeys);

/**
 * Send one MCP JSON-RPC message over streamable HTTP; notifications (no id) return nothing.
 * @param {string} method
 * @param {object} params
 * @param {number} [id]
 */
async function rpc(method, params, id) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      ...headers,
      Accept: 'application/json, text/event-stream',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ jsonrpc: '2.0', method, params, id }),
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error(`MDN ${method} returned HTTP ${response.status}`);
  if (id === undefined) return;
  const { result, error } = await response.json();
  if (error) throw new Error(error.message);
  if (result.isError) throw new Error(result.content[0].text);
  return result;
}

/**
 * Print one feature's MDN status, linked Baseline statuses, and per-browser support.
 * @param {string} key
 * @param {number} id
 */
async function audit(key, id) {
  const result = await rpc('tools/call', { name: 'get-compat', arguments: { key } }, id);
  const { __compat: compat } = JSON.parse(result.content[0].text);
  if (!compat) throw new Error(`No compatibility record for ${key}`);
  console.log();
  console.log(
    key,
    compat.mdn_url ? new URL(compat.mdn_url, 'https://developer.mozilla.org').href : ''
  );
  console.log(`  status ${JSON.stringify(compat.status)}`);
  // Snapshot tags (web-features:snapshot:ecmascript-2023) group releases, not Baseline features.
  const features = (compat.tags ?? []).filter(
    (/** @type {string} */ tag) =>
      tag.startsWith('web-features:') && !tag.startsWith('web-features:snapshot:')
  );
  if (!features.length) console.log('  Baseline unknown (no linked Web Feature)');
  for (const tag of features) {
    const feature = tag.slice('web-features:'.length);
    const response = await fetch(
      `https://api.webstatus.dev/v1/features/${encodeURIComponent(feature)}`,
      { signal: AbortSignal.timeout(10000) }
    );
    if (!response.ok) {
      throw new Error(`Web Platform Status ${feature} returned HTTP ${response.status}`);
    }
    const { baseline } = await response.json();
    const since = baseline?.low_date ? ` (newly available ${baseline.low_date})` : '';
    console.log(`  ${feature}: Baseline ${baseline?.status ?? 'unknown'}${since}`);
  }
  for (const browser of browsers) {
    console.log(`  ${browser} ${JSON.stringify(compat.support[browser] ?? null)}`);
  }
}

try {
  if (keys.some((key) => !/^[a-zA-Z0-9._-]+$/.test(key))) {
    throw new Error('Expected MDN BCD keys such as api.fetch');
  }
  await rpc(
    'initialize',
    {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'mars-ts-web-audit', version: '1' }
    },
    1
  );
  await rpc('notifications/initialized', {});
  for (const [index, key] of keys.entries()) await audit(key, index + 2);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
