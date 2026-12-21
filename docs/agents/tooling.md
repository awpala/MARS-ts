# Versioned authority and first-party tooling

Determine exact language, runtime, framework, and dependency versions from manifests, lockfiles, toolchain files, and build configuration before selecting APIs. Public prose names major versions; executable configuration owns exact pins.

## Current authorities

| Toolchain | Authority |
| --- | --- |
| Node, global TypeScript, JDK, CLIs | Feature pins in [devcontainer.json](../../.devcontainer/devcontainer.json) and digests in [devcontainer-lock.json](../../.devcontainer/devcontainer-lock.json) |
| Svelte, SvelteKit, Vite, Tailwind, Vitest, project TypeScript | [package.json](../../package.json) and [package-lock.json](../../package-lock.json), created by the P1 scaffold |
| Legacy behavior | The Java sources and the oracle ([legacy guide](legacy.md)), not the MARS website or third-party forks |
| Web platform support and guidance | Live MDN Browser Compatibility Data and Web Platform Status Baseline, through the `mdn` MCP server or `npm run audit:mdn`; the exact-pinned `modern-web-guidance` devDependency for guidance and legacy-pattern scans ([web standards](workflow.md#web-standards)) |
| CI runtimes | [verify.yml](../../.github/workflows/verify.yml), which must match the container's Node and JDK majors |

The installed stack is Node 26 LTS, Svelte 5, SvelteKit 3, Vite 8, Tailwind 4, Vitest 5, and TypeScript 6. Keep both project and global TypeScript on major 6 until the existing SvelteKit 3 / Svelte 5 toolchain, including svelte-check and typescript-eslint, supports TypeScript 7; the app's TypeScript devDependency and lockfile remain authoritative for its gates.

## Authoritative implementation policy

1. Query the first-party Svelte MCP before introducing or materially changing Svelte or SvelteKit APIs, and analyze changed components with its autofixer. Inspect suggestions before applying them.
2. Prefer exact-version official documentation, then installed compiler and analyzer diagnostics, repository contracts, and official examples. A registry tag or community example cannot override them.
3. Documentation services may describe a different major than the one installed. Compare against the installed declarations and report the mismatch; do not introduce another major's APIs because an example uses them.
4. Treat documentation tools as read-only. They do not authorize remote or Git mutations.
5. Run the affected gates. Do not claim completion while a required gate fails.
6. Report the detected versions, the documentation and analyzers consulted, the commands run, and unresolved warnings. If a tool is unavailable, say so and rely on installed diagnostics instead of inventing its result.

## MCP servers

[.mcp.json](../../.mcp.json) (Claude Code) and [.codex/config.toml](../../.codex/config.toml) (Codex) declare the same first-party `svelte` server. Both configurations launch `/workspace/node_modules/.bin/svelte-mcp`, provided by the exact-pinned `@sveltejs/mcp` devDependency. Restart an existing MCP connection to select the local server; tools already connected to the hosted endpoint remain usable during the transition.

Both configurations also declare Mozilla's hosted `mdn` server (Streamable HTTP at `https://mcp.mdn.mozilla.net/`) with Mozilla's analytics opt-out header. For [web standards reviews](workflow.md#web-standards), use its `search` with a public feature name, `get-doc` with the returned path, and `get-compat` with the exact Browser Compatibility Data key. The hosted service is experimental. Keep source code, logs, secrets, and internal URLs out of remote queries. Check discovery with `claude mcp get mdn` and `codex mcp get mdn`; Claude Code can prompt for project server approval. `npm run audit:mdn` reads the same endpoint from `.mcp.json` and works independently of the editor. If the service is unavailable, consult [MDN Web Docs](https://developer.mozilla.org/en-US/docs/Web) and [Web Platform Status](https://webstatus.dev/) directly and report any support left unverified. Modern Web Guidance is Google Chrome's web platform guidance; use its command-line `search`, `retrieve`, and `legacy-scan` with `--telemetry=false`, and do not run its `install` command, which writes agent skills outside the repository's harness.

After upgrading the pinned package, reconnect existing local MCP clients so their server processes load the new code. The [tooling integration checks](../../tests/tooling/README.md) exercise its public analyzer with constructor parameter properties, enums, real compiler diagnostics, and the production desktop state modules. Run these checks when updating the analyzer; do not rewrite valid application TypeScript to accommodate an analyzer crash or suppress its diagnostics.

Agent tooling for a technology comes only from that technology's authors. Do not add community MCP servers, third-party plugins, or third-party skill installers. For the web platform, Mozilla (MDN) and Google Chrome (Modern Web Guidance) are the authors. No first-party agent tooling is configured for Java; the legacy tree is read with ordinary file tools and the Red Hat Java extension in the editor.
