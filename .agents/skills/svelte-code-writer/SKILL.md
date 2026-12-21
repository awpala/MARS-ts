---
name: svelte-code-writer
description: Implement Svelte components and SvelteKit routes for the MARS web IDE using the pinned first-party documentation and analyzer workflow.
---

Read the [application engineering conventions](../../../docs/agents/app.md) for this specialty. Use the [root task directory](../../../AGENTS.md) to select additional guidance only when the assignment crosses that boundary; do not preload all agent guides or skill references.

# Svelte implementation workflow

Read [the shared Svelte conventions](../svelte-core-bestpractices/SKILL.md) and the relevant component and engine contracts. Determine installed versions from `package.json` and `package-lock.json` before selecting APIs. If the app is not scaffolded yet, stop: UI work starts after milestone P1 of the [port plan](../../../docs/adrs/0000-port-plan.md#6-milestones).

Use the configured first-party `svelte` MCP to find the relevant documentation and analyze changed Svelte code with its autofixer. Inspect suggested changes before applying them. The documentation service may describe a different SvelteKit major than the one installed: compare its advice with the installed declarations and compiler diagnostics, and report any mismatch instead of introducing another major's APIs. If the server is unavailable, report that and rely on installed diagnostics without inventing its result.

Preserve the local contracts that generic examples often miss: named documented `Props`, Svelte 5 runes, snippet callbacks, typed route resolution, and the engine boundary. Components consume engine sessions only through their public API; they never reach into engine internals or hold engine state in module scope.

Apply the [browser test selector contract](../../../docs/agents/app.md#browser-test-selectors) when adding or changing tested markup. Keep reliable accessible control locators; provide responsibility-named `data-testid` hooks for otherwise unstable containers and subparts, and update their `getByTestId()` consumers together. Preserve meaningful state/style and deliberate order assertions without using presentation or incidental DOM position as identity.

Own interaction state inside the component tree. Keep getters pure, replace whole `$state.raw` values, and return teardown for every engine subscription, execution loop, Worker, timer, and listener. When a feature replaces a Venus UI behavior, read the legacy `_legacy-app/mars/venus/` class and `_legacy-app/help/` page to preserve its information, workflow, and initial desktop presentation, accounting for [ADR 0002](../../../docs/adrs/0002-port-fidelity.md) and subsequent decisions in the [deviation catalog](../../../docs/deviations.md).

Follow the [web standards review](../../../docs/agents/workflow.md#web-standards) for markup, CSS, and browser APIs. Prefer native elements and Baseline Widely available features, check exact support with the `mdn` MCP server or `npm run audit:mdn`, and give newer features a working fallback. Triage `run-checks web` findings against port fidelity rather than applying them blindly.

Apply the [deviation maintenance contract](../../../docs/agents/documentation.md#deviation-catalog-maintenance) to changed workflows, defaults, command availability, and other non-trivial user impacts. Update the UI behavioral or browser/platform subgroup and corresponding ADR against actual `src/`; do not catalog minor styling, pending features, or behavior-preserving component extraction. Preserve the frozen release baseline once 1.0 is cut. Report the required documentation change if it is outside delegated ownership.

Run check, lint, format:check, test, and build from the repository root (`run-checks app`) and the web standards audits (`run-checks web`), then exercise changed behavior only through the impacted browser projects and relevant cases under the [browser validation scope](../../../docs/agents/workflow.md#browser-validation-scope). Local ad hoc feature work does not trigger an unfiltered full suite; configured CI keeps its complete sentinel. Browser snapshots use harness-allocated ports starting at 6278 (6277 is exclusively for the human; ad hoc agent servers use available ports 6279 or higher). User-specified environment limits take precedence: list deferred checks clearly rather than installing forbidden tooling or claiming they passed. Report the versions, first-party tools consulted, commands run, and remaining warnings.
