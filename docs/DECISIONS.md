# Decisions — codojo

Architecture decisions in lightweight ADR form. Each entry states the context,
the choice, its consequences and the alternatives considered. Superseded entries
stay in the file so later decisions keep their history.

## ADR-001 — TanStack Router on a client-side SPA

**Status:** accepted · 2026-11-30 (scope narrowed by ADR-012)

**Context.** The app needs file-based routing, deep links and async data loading.
The UI is still a client-rendered single-page app; the backend only serves data
and, in production, the built files.

**Decision.** Use `@tanstack/react-router` with the Vite plugin (file routes,
`autoCodeSplitting`) in a client-only SPA inside `apps/web`.

**Consequences.**

- Route loaders call the HTTP API and `router.invalidate()` refreshes after
  imports/deletes.
- No server rendering. The API serves `apps/web/dist` with an SPA fallback.
- The router plugin owns `routeTree.gen.ts`; it is never hand-edited.

**Alternatives.** TanStack Start (SSR is unused and would add a second server
runtime); a hand-rolled router (loses loaders, preloading and type-safe links).

## ADR-002 — Exercises live in IndexedDB

**Status:** superseded by ADR-012 · 2026-11-30

**Context.** The first iteration was a browser-only app that had to persist
exercises without a backend.

**Decision.** Store exercises in IndexedDB behind a repository module.

**Consequences.** Data was per browser and per origin, and schema changes needed
an IndexedDB upgrade. The result was replaced once the project became a local
full-stack app with server-side execution.

**Alternatives at the time.** SQLite/WASM, `localStorage`, a server database.

## ADR-003 — Seed content as one JSON file per exercise

**Status:** superseded by ADR-012 · 2026-11-30

**Context.** Humans and agents both need to add exercises with minimal ceremony.

**Decision (historical).** Keep each exercise in `exercises/<id>.json`, discover
them at build time, validate them and seed IndexedDB with a content fingerprint.

**Consequences.** The one-file format survived, but the fingerprint and automatic
re-seeding were removed. Today the same files are a one-time seed and the
database is authoritative.

**Alternatives.** TypeScript modules (no real safety for code strings); a split
Markdown + metadata format; a generated catalog.

## ADR-004 — Bundle Monaco locally

**Status:** accepted · 2026-11-30

**Context.** The editor is central and the app must work offline on a local
machine.

**Decision.** Depend on `monaco-editor` and configure `@monaco-editor/react` with
`loader.config({ monaco })`, registering editor and TypeScript workers through
Vite `?worker` imports.

**Consequences.**

- No CDN dependency and a versioned language service.
- The exercise route chunk is large (~1.1 MB gzipped for Monaco) but loads only
  on exercise pages.
- Monaco 0.58 exposes TypeScript defaults through
  `monaco-editor/languages/features/typescript/register`; that import path is
  deliberate.

**Alternatives.** Default CDN loader (network dependency); CodeMirror (lighter
but not the requested editor).

## ADR-005 — Disposable Web Worker sandbox with TypeScript transpile

**Status:** superseded by ADR-013 · 2026-11-30

**Context.** The first iteration needed to run user code without freezing the
tab.

**Decision (historical).** Transpile TypeScript in the browser and evaluate it
in a fresh Web Worker with a timeout.

**Consequences.** It kept the tab responsive but could not isolate untrusted code
and made tests visible to the browser. Execution moved to Piston once the local
API existed.

**Alternatives at the time.** Sandboxed iframe, server-side execution, QuickJS.

## ADR-006 — Declarative test cases with a `run` escape hatch

**Status:** accepted · 2026-11-30 (now executed server-side)

**Context.** Most katas are pure input/output, which JSON represents well. Some
behaviors (memoization call counts, async ordering) need their own logic.

**Decision.** A case is either `{ args, expected }`, `{ throws }`, or `{ run }`,
where `run` is the body of an async function that receives `solve` and has the
exported function name in scope.

**Consequences.**

- Exercise content stays JSON-serializable and validation stays simple.
- `run` snippets share the run timeout and execute in the same sandbox.
- Test authors write JavaScript in `run`, not TypeScript.
- The same format works for seeding and runtime imports.

**Alternatives.** Only `args`/`expected` (cannot express the interesting cases);
a full test framework (unnecessary weight); serialized functions (fragile).

## ADR-007 — Typed message catalogs instead of an i18n library

**Status:** accepted · 2026-11-30

**Context.** Only English is needed now, but a second locale is expected. The
catalog must be hard to bypass.

**Decision.** Keep one nested object per locale
(`apps/web/src/i18n/en.ts`, `Messages = typeof en`), provide it through React
context (`useI18n().t`), and allow functions for interpolation/plurals.

**Consequences.**

- Missing keys are compile-time errors when a new locale is added.
- Function-valued messages cannot be serialized; irrelevant for UI copy.
- A new language is a new file plus a registry entry; a picker only needs
  `setLocale`.

**Alternatives.** i18next/react-intl (dependencies and runtime configuration for
little gain at this size); flat string keys (typos become runtime lookups).

## ADR-008 — Drafts and solved state in `localStorage`

**Status:** accepted · 2026-11-30 (content moved to PostgreSQL)

**Context.** Progress is per-browser UI state and is read synchronously while
rendering. Exercise content, by contrast, is shared structured data.

**Decision.** Store drafts/solved flags under `ts-dojo:progress:v1` and expose
them through `useSyncExternalStore` plus a custom event. Deleting a custom
exercise also clears its entry.

**Consequences.**

- No async loading state for the editor.
- Progress does not sync across devices and is lost when storage is cleared.
- Content lives in PostgreSQL; only ephemeral UX state stays local.

**Alternatives.** Progress in PostgreSQL (async hydration and a second migration
surface); server accounts (out of scope).

## ADR-009 — Sanitize imported Markdown

**Status:** accepted · 2026-11-30

**Context.** Statements come from seed files and runtime imports, so they are not
automatically trustworthy.

**Decision.** Render Markdown with `marked`, then sanitize with DOMPurify using
the HTML profile; links are forced to `target="_blank"` with
`rel="noreferrer noopener"`.

**Consequences.** Imported statements cannot execute scripts or navigate the
current tab through injected links. Prose styling stays simple.

**Alternatives.** Trusting input (XSS risk); a custom Markdown subset (loses
tables and fenced code).

## ADR-010 — Custom structural equality

**Status:** accepted · 2026-11-30 (now in the server harness)

**Context.** Exercise outputs are plain data, but `JSON.stringify` comparison
breaks on key order and sparse/undefined values.

**Decision.** Implement `deepEqual` with explicit rules: `NaN` equals `NaN`, `0`
equals `-0`, arrays by length/items, objects by own enumerable keys, dates by
timestamp, `Map`/`Set` by content, cycles compared by shape.

**Consequences.** Behavior is documented in the spec and covered by tests;
symbols, getters and prototypes are ignored. The implementation lives in
`apps/api/src/harness/sandbox.js` and runs inside Piston.

**Alternatives.** Serialization comparison (order-sensitive); a server-only
deep-equal dependency (the harness must stay self-contained inside the sandbox).

## ADR-011 — English identifiers, URLs and content

**Status:** accepted · 2026-11-30

**Context.** The product language is English even though the author and some
users speak Spanish. Mixing languages makes the repo harder to share.

**Decision.** All code, comments, component names, route segments, UI copy and
exercise content are English. Spanish lives only in translation catalogs when
they are added.

**Consequences.** Translation work is limited to `apps/web/src/i18n/*.ts`;
exercise content must be re-authored per locale if localized content is ever
required.

## ADR-012 — PostgreSQL is the source of truth

**Status:** accepted · 2026-12-01 (supersedes ADR-002 and ADR-003)

**Context.** Server-side execution needs the tests to live where the browser
cannot read them. A real database also makes content queryable and lets the API
be stateless.

**Decision.** Store exercises in PostgreSQL, accessed through Drizzle ORM. The
JSON files in `exercises/` are imported once by `pnpm seed`; re-running the seed
inserts only missing ids and never overwrites existing rows. After the first
import the database is authoritative.

**Consequences.**

- Tests never need to be sent to the browser.
- Seed files remain useful as fixtures: `pnpm test` validates them.
- Editing a seed row requires an API update (custom rows only) or a deliberate
  local reset of the volumes.
- Schema changes are generated SQL migrations, applied on API startup.
- A single-user local app does not need repository abstractions for multiple
  backends.

**Alternatives.** IndexedDB (tests visible, no server execution); SQLite on the
API (viable, but PostgreSQL is already available in Docker and matches the
intended production shape); seeding on every startup with upserts (would let
repository JSON overwrite user edits).

## ADR-013 — Execute submissions on Piston

**Status:** accepted · 2026-12-01 (supersedes ADR-005)

**Context.** Running untrusted code in the browser is not isolation, and the
tests must stay hidden. A self-hosted runner keeps the app local and avoids
per-execution costs.

**Decision.** Use a single Piston container. The API transpiles TypeScript to
CommonJS, builds one file containing the submission, the harness and the hidden
tests, and calls `POST /api/v2/execute` on Piston's Node 20.11.1 runtime. The API
parses a result marker from stdout and returns per-case results.

**Consequences.**

- Infinite loops, memory pressure and console noise are handled outside the web
  process.
- Piston requires cgroup v2 and runs privileged; the stack must stay local.
- `PISTON_OUTPUT_MAX_SIZE` and `PISTON_RUN_TIMEOUT` must be raised from Piston's
  defaults for realistic programs.
- Only the Node runtime is installed; the contract is language-agnostic but the
  UI exposes TypeScript only.
- Piston is MIT-licensed and much lighter than Judge0 for this use case.

**Alternatives.** Judge0 (heavier, more services, cgroup v1); a custom
`isolate`/container runner (more maintenance); browser workers (rejected above).

## ADR-014 — pnpm workspace with separate apps and a shared package

**Status:** accepted · 2026-12-01

**Context.** The first version mixed browser and server code in one package. The
API and web app have different runtimes, dependencies and build outputs.

**Decision.** Use a pnpm workspace:

- `apps/web` — React, Vite, Monaco, router, i18n.
- `apps/api` — Elysia, Drizzle, Piston client, harness.
- `packages/shared` — domain types and the exercise parser, imported as
  `@codojo/shared`.

**Consequences.**

- Each app declares only its own dependencies; web code cannot accidentally
  import `pg` or Elysia, and API code cannot import React.
- `pnpm -r` runs scripts per package; the root scripts are thin filters.
- The shared package is consumed as TypeScript source (no build step) by both
  apps and by Vitest.
- Package versions move together at `0.2.0` for now.

**Alternatives.** A single package with path aliases (dependency leakage); Nx or
Turborepo (extra tooling for two apps); publishing the shared package (unnecessary
for a local repo).

## ADR-015 — Elysia on Node with Drizzle and OpenAPI

**Status:** accepted · 2026-12-01

**Context.** The API prototype started on Fastify. The target stack should give
typed request handling, typed database access and generated API documentation
without maintaining schemas twice.

**Decision.** Run Elysia through `@elysiajs/node`, use Drizzle ORM for
PostgreSQL, and use `@elysiajs/openapi` with TypeBox request schemas. Skip a
separate Fastify rewrite and migrate directly to the final stack.

**Consequences.**

- Request bodies are validated by Elysia and documented at `/openapi` and
  `/openapi/json`.
- Drizzle infers row types from the single `exercises` table definition.
- Domain contracts remain in `@codojo/shared`; the web client is typed from
  those interfaces rather than a generated SDK.
- The Node adapter does not expose the listening server on `app.server`, so the
  API keeps the handle from the `listen` callback to shut down cleanly.
- The API runs through `tsx` in development and production; a bundling step can
  be added later if startup time matters.

**Alternatives.** Fastify + Drizzle (works, but would need a second migration to
reach the chosen stack); Hono + Zod (also viable, less direct OpenAPI
generation); Prisma (heavier runtime and code generation for one table).

## ADR-016 — Local-only security posture

**Status:** accepted · 2026-12-01 (amended by ADR-018 for remote play)

**Context.** The stack executes arbitrary code and has no accounts. It is a
personal practice tool.

**Decision.** Bind the API to `127.0.0.1`, publish Docker ports on loopback, and
do not add authentication. Treat Piston and PostgreSQL as local services.

**Consequences.**

- The app must not be exposed on a LAN or the public internet.
- The API has no CSRF/session surface because it has no accounts or cookies.
- CORS is unnecessary in production (same origin) and in development (Vite
  proxy).
- If remote access is ever required, it needs a separate security decision:
  authentication, network isolation and a hardened runner.

**Alternatives.** Adding auth now (unused complexity); binding to all interfaces
(invites arbitrary code execution from the network).

## ADR-017 — Challenge mode hides test details on the server

**Status:** accepted · 2026-12-04

**Context.** The workspace is a practice tool, but the normal run response
returns each case's name, expected value and received value, and the detail
endpoint returns the reference solution. A person who wants to solve an exercise
blind can read those values instead of thinking. Hiding them only in the UI
would be cosmetic: the payload is visible in DevTools.

**Decision.** Add a per-exercise Challenge flag stored in `localStorage`. While
the flag is on and the exercise is unsolved, the client asks the API for the
detail with `challenge=true` and sends `challenge: true` when running. The API
then omits `solution` and rebuilds every failed case with only `status` and
`durationMs`. A run that passes every case is the reveal point: it is returned
in full with `revealed: true`, the client marks the exercise solved and refetches
the detail without the flag.

**Consequences.**

- The database and the ingestion gate are unchanged; the flag is browser state.
- The server enforces the hiding for the normal client path, but a determined
  user can still call the API without the flag. This is an honor-system feature,
  not an assessment mechanism.
- `CaseResult.name` becomes optional, so the client must render a generic label
  when the server omits it.
- Sanitization keeps only an allow-list of fields, so new test metadata does not
  leak by default.
- Non-`ok` results (compile error, timeout, sandbox error) are not sanitized:
  they describe the submission, not the tests.

**Alternatives.** UI-only hiding (leaks in the network response); storing the
flag in PostgreSQL (adds a migration and a write path for a local preference);
hiding the statement or hints too (they are part of the problem, not the tests);
a separate hidden-test suite (much larger change, not needed for a single-user
dojo).

## ADR-018 — Remote play through a Cloudflare Tunnel with local-only authoring

**Status:** accepted · 2026-12-20 (amends ADR-016)

**Context.** Friends should be able to use codojo from their browsers while the
backend keeps running on the owner's PC, without cloud hosting costs. The stack
has no accounts and PostgreSQL/Piston must never be exposed directly.

**Decision.** Deploy the web SPA as static files on Vercel and point it at the
public API origin through `VITE_API_URL`. Expose the loopback API only through a
named Cloudflare Tunnel. Allow browser calls with permissive CORS (`*`, no
credentials). Requests that arrive through Cloudflare may read, run and submit,
but authoring writes (exercise/puzzle create, update, delete, bulk import and
history clear) return `403`; loopback requests keep full authoring access. The
API and Docker ports stay bound to loopback.

**Consequences.**

- The web app works remotely while the PC is on; it shows an API-unreachable
  error otherwise.
- The tunnel URL is unauthenticated for reads and code execution. CORS is not
  access control, and anyone with the URL can run code and add submission
  history. The authoring guard only protects the catalog.
- Submissions are global, with no per-user privacy or isolation yet; accounts
  and multiplayer will revisit this.
- The browser build's API base URL is a build-time variable, so local dev keeps
  using the Vite same-origin proxy.

**Alternatives.** Cloudflare Access or a login wall (no account system yet);
public port-forwarding (exposes more services and the home IP); hosting the API
in the cloud now (cost; deferred until budget exists).
