# Decisions — ts.dojo

Architecture decisions in lightweight ADR form. Each entry states the context, the choice, its consequences and the alternatives that were considered.

## ADR-001 — TanStack Router on a static SPA instead of TanStack Start

**Status:** accepted · 2026-11-30

**Context.** The app needs file-based routing, deep links and async data loading. All data is local (IndexedDB) and test execution happens in the browser, so there is nothing to render on a server.

**Decision.** Use `@tanstack/react-router` with the Vite plugin (file routes, `autoCodeSplitting`) in a client-only SPA.

**Consequences.**

- Static hosting with SPA fallback is enough; no runtime environment to operate.
- Route loaders read IndexedDB; `router.invalidate()` refreshes after imports/deletes.
- No server functions. If collaboration or remote catalogs are added, they need an explicit backend decision.

**Alternatives.** TanStack Start (SSR/server functions are unused and would complicate deployment); a hand-rolled router (loses TanStack Router's loaders, preloading and type-safe links).

## ADR-002 — Exercises live in IndexedDB

**Status:** accepted · 2026-11-30

**Context.** Exercises must be ingested into a database and survive reloads, but the project must stay deployable as static files with no backend.

**Decision.** Store exercises in IndexedDB (`ts-dojo`, version 1) with object stores `exercises` and `meta`, accessed through a repository module (`src/db/exercise-repository.ts`). Components never touch the database directly.

**Consequences.**

- Data is per browser and per origin; private mode or blocked storage degrades to an error page.
- Repository logic is testable in Node with `fake-indexeddb`.
- Schema changes must bump `DATABASE_VERSION` and add an `upgrade` branch.
- A remote database can replace the repository implementation later without touching the UI.

**Alternatives.** SQLite compiled to WASM (large, more moving parts, OPFS persistence differences); `localStorage` (not a database, synchronous, ~5 MB limit); a server database (requires hosting, auth and raises the scope of a small practice app).

## ADR-003 — Seed content as one JSON file per exercise

**Status:** accepted · 2026-11-30

**Context.** Humans and agents both need to add exercises with minimal ceremony. Exercise code is stored as strings, so a TypeScript module would not type-check it anyway.

**Decision.** Keep each exercise in `exercises/<id>.json`; discover them with `import.meta.glob`, validate with `parseExercise`, and seed the database with a content fingerprint stored in `meta`.

**Consequences.**

- Adding an exercise is one new file and a reload; no index to edit.
- The fingerprint makes seed updates automatic and removes exercises withdrawn from the repo.
- Statements and code inside JSON use escaped newlines, which is acceptable for machine-written files and handled by the import dialog's template.
- Invalid files are skipped at runtime and fail `pnpm test`, so mistakes do not silently disappear.

**Alternatives.** TypeScript modules (needs an index update and offers no real safety for strings); Markdown + metadata split across files (more files per exercise); a build-time generated catalog (extra step before dev server works).

## ADR-004 — Bundle Monaco locally

**Status:** accepted · 2026-11-30

**Context.** The editor is central to the experience and must work offline and in a local-only demo.

**Decision.** Depend on `monaco-editor` and configure `@monaco-editor/react` with `loader.config({ monaco })`, registering editor and TypeScript workers through Vite's `?worker` imports.

**Consequences.**

- No CDN dependency and a versioned language service.
- The exercise route chunk is large (~1.1 MB gzipped for Monaco); it is loaded only on exercise pages.
- Monaco 0.58 exposed the TypeScript defaults through `monaco-editor/languages/features/typescript/register`, not `monaco.languages.typescript` (deprecated stub), so the import path is deliberate.
- Worker URLs follow the package's `exports` map (`monaco-editor/editor/editor.worker?worker`).

**Alternatives.** Default CDN loader (network dependency); CodeMirror (lighter but not the requested editor).

## ADR-005 — Disposable Web Worker sandbox with TypeScript transpile

**Status:** accepted · 2026-11-30

**Context.** User code may loop forever, throw, or log noise. The UI must stay responsive and results must be deterministic.

**Decision.** For every run, create a fresh module Worker, transpile the solution with `typescript.transpileModule` (ES2022, CommonJS), evaluate it with `new Function('exports', 'module', 'console', code)`, run the cases, then terminate the worker. The main thread kills the worker after 4 seconds.

**Consequences.**

- Infinite loops cannot freeze the tab; a timeout result names the case that was running.
- No module resolution, network, DOM or storage inside the sandbox; `console` is captured.
- This is a robustness boundary, not a security boundary: the user runs their own code.
- First run pays the worker + compiler startup cost (~a few hundred milliseconds).

**Alternatives.** A sandboxed iframe (heavier message plumbing), server-side execution (out of scope), QuickJS/WebAssembly (another runtime to maintain).

## ADR-006 — Declarative test cases with a `run` escape hatch

**Status:** accepted · 2026-11-30

**Context.** Most katas are pure input/output, which JSON represents well. Some behaviors (memoization call counts, async ordering) need their own logic. Functions cannot be passed through `postMessage`.

**Decision.** A case is either `{ args, expected }`, `{ throws }`, or `{ run }`, where `run` is the body of an async function that receives `solve` and has the exported function name in scope.

**Consequences.**

- Exercise content stays JSON-serializable and validation stays simple.
- `run` snippets are powerful but run in the same sandbox and share the timeout.
- Test authors write JavaScript in `run`, not TypeScript.

**Alternatives.** Only `args`/`expected` (cannot express the interesting cases); embedding a full test framework (unnecessary weight and API surface); serializing functions as source (fragile).

## ADR-007 — Typed message catalogs instead of an i18n library

**Status:** accepted · 2026-11-30

**Context.** Only English is needed now, but Spanish (and possibly more) is expected. The catalog must be hard to bypass.

**Decision.** Keep one nested object per locale (`src/i18n/en.ts`, `Messages = typeof en`), provide it through React context (`useI18n().t`), and allow functions for interpolation/plurals. Locale detection uses `localStorage` then `navigator.language`.

**Consequences.**

- Missing keys are compile-time errors when a new locale is added.
- Function-valued messages cannot be serialized; that is irrelevant to UI copy.
- A new language is a new file plus a registry entry; a picker only needs `setLocale`.

**Alternatives.** i18next/react-intl (dependencies and runtime configuration for little gain at this size); flat string keys (typos become runtime lookups instead of type errors).

## ADR-008 — Drafts and solved state in `localStorage`

**Status:** accepted · 2026-11-30

**Context.** Progress is per-browser UI state and is read synchronously while rendering. Exercises, by contrast, are structured content that belongs in the database.

**Decision.** Store drafts/solved flags under `ts-dojo:progress:v1` and expose them through `useSyncExternalStore` plus a custom event. Deleting a local exercise also clears its entry.

**Consequences.**

- No async loading state for the editor.
- Progress does not sync across devices and is lost when storage is cleared.
- Keeping two persistence mechanisms is deliberate: content in IndexedDB, ephemeral UX state in `localStorage`.

**Alternatives.** Progress in IndexedDB (async hydration and a second migration surface); server persistence (out of scope).

## ADR-009 — Sanitize imported Markdown

**Status:** accepted · 2026-11-30

**Context.** Statements come from repository JSON and from runtime imports, so they are not automatically trustworthy.

**Decision.** Render Markdown with `marked`, then sanitize with DOMPurify using the HTML profile; links are forced to `target="_blank"` with `rel="noreferrer noopener"`.

**Consequences.** Imported statements cannot execute scripts or navigate the current tab through injected links. Prose styling stays simple.

**Alternatives.** Trusting input (XSS risk); restricting to a custom Markdown subset (loses tables, code fences, etc.).

## ADR-010 — Custom structural equality

**Status:** accepted · 2026-11-30

**Context.** Exercise outputs are plain data, but `JSON.stringify` comparison breaks on key order and sparse/undefined values, and Node's `isDeepStrictEqual` is not available in the browser.

**Decision.** Implement `deepEqual` with explicit rules: `NaN` equals `NaN`, `0` equals `-0`, arrays by length/items, objects by own enumerable keys, dates by timestamp, `Map`/`Set` by content, cycles compared by shape.

**Consequences.** Behavior is documented in the spec and covered by tests; symbols, getters and prototypes are ignored.

**Alternatives.** Serialization comparison (order-sensitive); shipping a deep-equal dependency (small but unnecessary for the documented rules).

## ADR-011 — English identifiers, URLs and content

**Status:** accepted · 2026-11-30

**Context.** The product language is English even though the author and some users speak Spanish. Mixing languages in code and routes makes the repo harder to share.

**Decision.** All code, comments, component names, route segments, UI copy and exercise content are English. Spanish lives only in translation catalogs when they are added.

**Consequences.** Translation work is limited to `src/i18n/*.ts`; exercise content must be re-authored per locale if localized content is ever required (tracked as a separate feature).
