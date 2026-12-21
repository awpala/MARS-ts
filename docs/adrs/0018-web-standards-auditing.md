# ADR 0018: Web standards auditing

- **Status**: Accepted
- **Date**: 2026-12-21

## Context

MARS-ts is a browser application. Its correctness against MARS is pinned by the Java oracle, and its workflows are pinned by browser scenarios. Neither checks whether the markup, CSS, and scripts use the web platform well: native elements over custom workarounds, current APIs over legacy idioms, and features whose browser support is actually established. Those judgments came from memory, and memory of browser support goes stale quickly.

The repository owner asked for the web standards auditing practiced in a sibling project to be adopted here as part of the standard workflow rather than as a one-off review. That project combines Google Chrome's Modern Web Guidance scanner over sources and rendered HTML with Mozilla's MDN MCP server for compatibility data.

## Decision

**Baseline target.** Essential behavior targets [Baseline Widely available](https://web.dev/baseline). Newer or limited features are allowed only as progressive enhancements with a working fallback, documented in the change. The [web standards workflow](../agents/workflow.md#web-standards) owns the review procedure.

**Tooling.** Both tools come from web platform authors, consistent with the [first-party tooling policy](../agents/tooling.md#authoritative-implementation-policy):

- `modern-web-guidance` (Google Chrome) is an exact-pinned devDependency. It provides searchable guidance and the `legacy-scan` static analyzer. Telemetry is disabled on every invocation.
- Mozilla's hosted MDN MCP server is declared for Claude Code and Codex with Mozilla's analytics opt-out header. It provides MDN documentation and Browser Compatibility Data.

**Audits.** The [audit scripts](../../tests/web-audit/README.md) provide three commands:

- `audit:web` scans authored sources.
- `audit:rendered` builds a private static snapshot, serves it on an available port from 6279, and scans the prerendered shells plus the hydrated DOM in representative desktop states captured by Chromium.
- `audit:mdn` is an online lookup of MDN compatibility and linked Web Platform Status Baseline.

The two scans form a new `web` tier of `run-checks`, which also runs in the Verify workflow. Findings are advisory. The tier fails only when a scan, build, or capture cannot complete, or when a rendered page goes unscanned. The MDN lookup depends on hosted services, so it stays a manual check.

**Scope.** Audit findings are reviewed against [port fidelity](0002-port-fidelity.md) and the [deviation catalog](../deviations.md). A recommendation that would change an observable workflow or default, such as following the system color scheme instead of the Venus light default, is a product decision. It is not an audit correction and needs its own ADR. Behavior-preserving modernizations are applied directly.

## Initial audit

The first source scan reported four findings, all applied without behavior change:

- `Array.prototype.toSorted` replaced a copy-then-sort in the simulator.
- `toReversed` replaced a copy-then-reverse in the Run menu groups.
- `Promise.withResolvers` replaced an externally resolved executor for syscall dialogs.
- A `<meta name="color-scheme">` hint now follows the saved theme, from the pre-paint script and the theme toggle, so the browser canvas and native controls match before the stylesheet applies.

The guide's broader advice for that finding, a system-preference default with a three-state model, was not adopted: ADR 0002 keeps light as the default. MDN and Web Platform Status report every API above as Baseline Widely available. The rendered scan of seven captured pages reported no findings.

The MDN lookup also confirms that the two Baseline-limited features in use are enhancements. `meta name="text-scale"` is ignored outside Chromium. `showSaveFilePicker` falls back to a download link ([ADR 0003](0003-browser-file-workflows.md)).

## Consequences

- Browser-facing changes gain a documented review step and two CI scans. CI installs Chromium for the Verify job, adding provisioning time.
- The scanner's rules cover only part of the guidance corpus and selected states. A clean scan does not establish accessibility, keyboard behavior, or cross-browser support, which still need browser exercise.
- MDN's hosted server is experimental and remote. When it is unavailable, MDN Web Docs and Web Platform Status are consulted directly, and any support left unverified is reported as such.
- Upgrading `modern-web-guidance` can add rules and new findings. Review those like any other dependency change.
