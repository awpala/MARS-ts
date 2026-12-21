# Web standards audits

This directory owns the repository's web standards audit scripts. They check the web platform features MARS-ts authors, serves, and renders: HTML, CSS, DOM, and JavaScript APIs. They do not check simulator behavior, which the engine, session, oracle, and browser suites cover. The [web standards workflow](../../docs/agents/workflow.md#web-standards) says when to run them and how to review findings; [ADR 0018](../../docs/adrs/0018-web-standards-auditing.md) records the decision.

| Command | Script | What it checks |
| --- | --- | --- |
| `npm run audit:web` | `modern-web-guidance legacy-scan src` | Authored `.svelte`, `.ts`, `.html`, and `.css` under `src/` for legacy web platform patterns, skipping docs and tests. Append `-- --json` for structured output. |
| `npm run audit:rendered` | [rendered.mjs](rendered.mjs) | The HTML the built app serves and renders, scanned with the same rules |
| `npm run audit:mdn` | [mdn.mjs](mdn.mjs) | Live MDN compatibility data and Web Platform Status Baseline for named features (online) |

## Rendered audit

The source scan reads components as text. Markup that only exists after Svelte compiles and hydrates, and states reached through interaction, need a rendered scan. `audit:rendered` copies `src`, `schemas`, `static`, and the build configuration into a private snapshot under `__build/web-audit/run-*/app`. It builds the static site there with `MARS_VALIDATION=1` and serves it with `vite preview` on the first available port from 6279. It never starts, stops, or contacts the human's port 6277. Chromium then captures seven pages under `pages/`:

| Capture | State |
| --- | --- |
| `shell`, `fallback-shell` | Prerendered `index.html` and the static `404.html` fallback, before any script runs |
| `desktop-edit` | Hydrated desktop with a new source open in Edit |
| `settings-dialog` | Settings › Memory Configuration modal dialog |
| `desktop-execute` | Execute view after assembly |
| `help-dialog` | Help dialog |
| `not-found` | Hydrated route error page for an unknown URL |

Captures put a line break between adjacent tags because the scanner skips compact HTML with very long lines. Line numbers in findings therefore refer to the captured copies, not the source. The scanner's JSON report is saved as `report.json` beside the captures. The command fails when the build, the server, a capture, or the scan fails, when the page reports an uncaught error, or when the scanner reads fewer than all seven pages. Findings alone never fail it; trace each one back to its authored component, route, or stylesheet. When a change adds a significant view or dialog, add a representative capture and update the expected count.

## MDN lookup

`audit:mdn` reads the MDN endpoint and its analytics opt-out header from the `mdn` server in [.mcp.json](../../.mcp.json). It calls MDN's `get-compat` tool for each Browser Compatibility Data (BCD) key, then fetches each linked Web Feature's Baseline status from `api.webstatus.dev`. With no arguments it checks the features the desktop depends on, listed in `defaultKeys`. Keep that list in step with what the app ships. Pass other public keys with `npm run audit:mdn -- html.elements.dialog api.fetch`. It sends only public BCD keys and feature IDs, never source code. An unknown Baseline, or a service that cannot be reached, needs follow-up and must not be reported as verified support.

## Scope and limits

The scans cover a curated set of deterministic rules, roughly a fifth of Modern Web Guidance, at selected initial states. They do not prove accessibility, keyboard operation, or browser support. Check those as the workflow describes. `audit:web` and `audit:rendered` run in the `web` tier of `run-checks` and in the Verify workflow. `audit:mdn` depends on hosted services and stays a manual, online check.
