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

Correction (2026-12-22): two more Baseline-limited CSS features were already in use, the source editor's `caret-shape` and the Help views' `overscroll-behavior`. The follow-up audit below records them.

## Follow-up audit

On 2026-12-22 both scans again reported no findings: the source scan across 38 guides and the rendered scan across all seven pages. The scanner looks only for legacy patterns. It cannot see features too new for the Baseline target. This audit therefore also inventoried the CSS the static build ships and the browser APIs the desktop calls, then checked each newer feature with MDN and Web Platform Status:

- `caret-shape: underscore` draws jEdit's underscore overwrite caret. It is Baseline limited, supported only in Chromium-based browsers. Elsewhere the caret stays a bar and overwrite typing still applies, so it is an enhancement. The rule's comment records the fallback.
- `overscroll-behavior` is Baseline limited because Safari ignores it on scroll containers without scrollable overflow. Following Modern Web Guidance, the shared stylesheet now contains overscroll on native modal dialogs and their backdrops. The desktop has a minimum height, so a short or zoomed viewport makes the document scroll, and before this change wheel input over a modal or its backdrop scrolled the desktop beneath. Safari contains only an overflowing dialog's own scrolling, while the modal still traps focus and leaves the desktop inert. The [shell browser scenarios](../../tests/browser/shell/controls.spec.ts) cover this in Chromium.
- `user-select` became Baseline newly available in December 2026, when Safari added the unprefixed property. The build already emits `-webkit-user-select` beside it.
- The other features checked are Baseline widely available: `lh`, `dvh`, `color-mix()`, `forced-colors`, `forced-color-adjust`, `mask-image`, `:modal`, `deflate-raw` decompression streams, `beforeinput`, and the asynchronous clipboard. The clipboard actions already report a denied permission ([deviation catalog](../deviations.md)). `focus({ preventScroll })` is a hint that Android browsers ignore.

Both Baseline-limited CSS features joined the MDN lookup's defaults. Modal scroll containment changes no workflow or default, and the overwrite caret's shape is presentation, so neither has a deviation entry.

### Keyboard, viewport, and display preferences

The next review found no scanner warnings. Exercising the desktop with keyboard input, a narrow viewport, and Chromium's emulated display preferences exposed issues outside those rules.

- Escape from a menu item left focus on the document body. The menu bar now focuses the summary before collapsing a menu containing focus. The [shell controls scenarios](../../tests/browser/shell/controls.spec.ts) also exercise the existing outside-click handler without `details[name]`. Web Platform Status lists exclusive disclosure groups as Baseline newly available. Mouse and keyboard activation of another summary still close the previous menu without that feature.
- The toolbar and execution status had labels on generic containers. A named group preserves each toolbar control's native Tab stop, and a native `output` exposes the execution status. The [transfer dialog](../../src/lib/venus/components/dialogs/TransferStatusDialog.svelte) relies on native modal focus without the prohibited `tabindex` attribute.
- At narrow widths the desktop clipped menu commands, switches, and register contents. The menu bar and toolbar can wrap, dropdowns scroll within the viewport, and the workspace can scroll horizontally while preserving pane sizes.
- Forced colors erased background-painted icons, switch thumbs, and state highlights. The [theme scenarios](../../tests/browser/shell/theme.spec.ts) check system-colored masks and visible borders and outlines. Only the masks and spinner opt out of automatic color replacement in these controls, using the user's system palette. Apple platforms report forced colors inactive.
- With reduced motion enabled, the register sidebar and ordinary switches change immediately. The loading indicator keeps rotating slowly while its status remains visible. The [explicit theme-switch exception](../../IMPLEMENTATION.md#theme-and-repository-controls) remains in force.

These corrections preserve the desktop's commands, defaults, and simulation behavior. The MDN lookup now includes disclosure grouping, `output`, the two media features, forced color adjustment, and system colors.

## Consequences

- Browser-facing changes gain a documented review step and two CI scans. CI installs Chromium for the Verify job, adding provisioning time.
- The scanner's rules cover only part of the guidance corpus and selected states. A clean scan does not establish accessibility, keyboard behavior, or cross-browser support, which still need browser exercise.
- MDN's hosted server is experimental and remote. When it is unavailable, MDN Web Docs and Web Platform Status are consulted directly, and any support left unverified is reported as such.
- Upgrading `modern-web-guidance` can add rules and new findings. Review those like any other dependency change.
