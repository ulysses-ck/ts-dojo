# Spec — ts.dojo

## 1. Purpose

Give a learner a single local place to practise TypeScript: read a short
exercise, write a solution in a real editor, and run the exercise's tests on a
self-hosted execution service. Exercises must be easy to author and ingest by
both humans and agents.

## 2. Goals

1. A catalog of exercises persisted in PostgreSQL and exposed by an HTTP API.
2. A workspace with statement, editor and per-case results without reloads.
3. Server-side execution: submitted code never runs in the browser.
4. A deterministic test runner with compile errors, timeouts, throws, async
   cases, structural equality and console capture.
5. A single-file exercise format that can seed the database or be imported at
   runtime through the same validation gate.
6. English UI, identifiers, URLs and content, behind a typed i18n layer.
7. Typed contracts shared by the web app and the API, plus generated OpenAPI
   documentation.
8. Dependencies isolated per app in a pnpm workspace.

## 3. Non-goals

- Accounts, permissions, cloud sync or leaderboards.
- Exposing the stack to a network.
- Multi-file submissions, npm dependencies or imports inside solutions.
- A language picker in the UI (the runner contract is language-agnostic; only
  TypeScript ships today).
- Localized exercise content.
- A full test framework (Jest/Vitest) for exercise authors.

## 4. Architecture

```text
apps/web (React + Monaco)
        │  /api (same origin; Vite proxy in dev)
        ▼
apps/api (Elysia on Node)
        ├── Drizzle ORM ──▶ PostgreSQL 17
        └── transpile TS ──▶ Piston (Node 20.11.1)
packages/shared: domain types + exercise parser
```

- Web and API are separate pnpm packages. They share only `@ts-dojo/shared`.
- In development, Vite serves the SPA and proxies `/api` and `/openapi` to the
  API port from the root `.env`.
- In production, the API serves `apps/web/dist` with an SPA fallback.
- PostgreSQL is the source of truth for exercise content. The API is stateless
  apart from its database connection.

## 5. Glossary

- **Exercise**: statement plus starter code, optional solution, hints, language
  and test cases.
- **Seed exercise**: exercise imported from `exercises/*.json` with
  `origin: "seed"`. Seed rows cannot be edited or deleted through the API.
- **Custom exercise**: exercise created through the API with `origin: "custom"`.
- **Case**: one assertion of an exercise.
- **Runner**: the API code that transpiles, builds the sandbox program, calls
  Piston and parses results.
- **Harness**: the small runtime embedded in the sandbox program that executes
  cases and prints a result marker.

## 6. Data model

### 6.1 Exercise

```ts
type ExerciseCategory =
  | 'control-flow'
  | 'data-structures'
  | 'strings'
  | 'functions'
  | 'algorithms'
  | 'math'
  | 'async'
  | 'parsing'

interface Exercise {
  id: string            // /^[a-z0-9][a-z0-9-]*$/, primary key and URL segment
  title: string
  level: 'beginner' | 'intermediate' | 'advanced'
  category: ExerciseCategory // primary topic; defaults to "data-structures"
  language: string      // runtime id; defaults to "typescript"
  tags: string[]
  summary: string
  statement: string     // Markdown
  entry: string         // exported function the runner calls
  starter: string       // TypeScript source
  solution?: string     // reference solution, required by the ingestion gate
  hints: string[]
  tests: TestCase[]     // 1–100
  order?: number
}

interface TestCase {
  name: string
  args?: unknown[]      // JSON arguments
  run?: string          // async body receiving `solve` and the entry name
  expected?: unknown
  throws?: true | string
}
```

### 6.2 PostgreSQL

Drizzle defines one table, `exercises`:

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `text` | primary key |
| `title` | `text` | |
| `level` | `text` | `Level` |
| `category` | `text` | `ExerciseCategory`; default `data-structures` |
| `language` | `text` | runtime id |
| `tags` | `jsonb` | `string[]` |
| `summary` | `text` | default `''` |
| `statement` | `text` | Markdown |
| `entry` | `text` | |
| `starter` | `text` | |
| `solution` | `text` | default `''` |
| `hints` | `jsonb` | `string[]` |
| `tests` | `jsonb` | `TestCase[]` |
| `sort_order` | `integer` | nullable |
| `origin` | `text` | `seed` or `custom` |
| `created_at` / `updated_at` | `timestamptz` | |

Schema changes are committed as generated SQL migrations in
`apps/api/drizzle/` and applied on API startup.

## 7. Functional requirements

### 7.1 Catalog

- `/` redirects to `/exercises`.
- `/exercises` lists all exercises grouped by level (`beginner`,
  `intermediate`, `advanced`), ordered by `sort_order`, then level, then title.
- The catalog shows total progress (`solved / total`), solved badges, test counts,
  a category badge and a `Custom` marker for custom exercises.
- Category chips filter the catalog; `All` restores the full list. Chips only
  appear for categories present in the catalog.
- Custom exercises can be deleted after confirmation; seed exercises cannot.
- An empty catalog shows guidance to run `pnpm seed` or add an exercise.

### 7.2 Exercise workspace

- `/exercises/:exerciseId` loads the exercise from the API; an unknown id renders
  the not-found page.
- Layout: exercise navigation, collapsible statement with hints, editor and
  results panel.
- Actions: run tests, reset to starter (confirm), reveal reference solution
  (confirm, disabled when absent), toggle Challenge mode.
- `Ctrl/Cmd + Enter` runs the tests.
- The editor restores the last draft for that exercise, otherwise the starter.
- Results show status per case, duration, expected/received values when relevant,
  console output and non-OK states (compile error, timeout, sandbox error).
- Reaching all passing tests marks the exercise as solved. Solved status is
  sticky until progress is cleared.
- Challenge mode is a per-exercise blind solve: while it is on and the exercise
  is unsolved, the API omits the reference solution and the run response omits
  test names, expected/received values and value-mismatch messages. Statement
  and hints stay visible. Passing every case reveals the details and the
  solution permanently. See `docs/CHALLENGE-MODE.md`.

### 7.3 Ingestion

Two paths produce the same validated exercise:

1. **Seed**: `pnpm seed` reads `exercises/*.json`, parses them, applies
   migrations and inserts rows whose id is missing. Existing rows are not
   modified. The repository files remain the fixtures used by tests.
2. **Runtime import**: the **Add exercise** dialog (`POST /api/exercises` for one
   exercise or `POST /api/exercises/bulk` for a batch) or a direct API call. The
   exercise is stored with `origin: "custom"`.

The ingestion gate runs for `POST`, `PUT` and every item in a bulk request:

1. `parseExercise` validates and normalizes the payload. A missing `category`
   defaults to `data-structures`.
2. The language must be supported.
3. The reference solution is executed against every case; all must pass.
4. The starter is executed; it must fail at least one case.

Rejections return `400` with details. Duplicate ids return `409` for a single
create. Seed rows return `403` for `PUT` and `DELETE`.

#### Bulk import

`POST /api/exercises/bulk` accepts 1–100 exercises as a bare array or as
`{ "exercises": [...] }`. It uses partial success:

- valid items are created;
- duplicate ids are reported under `skipped` with `reason: "exists"` and are not
  validated or overwritten;
- invalid items are reported under `failed` with `index`, optional `id`, `error`
  and `details`, without rolling back the rest.

The response is `200` when the top-level payload is valid, even if some items
fail. A malformed, empty or oversized top-level payload returns `400` and creates
nothing.

`PUT /api/exercises/:id` preserves the stored category when the payload omits
it, so older clients cannot reset it accidentally.

### 7.4 Runner

- The API transpiles TypeScript to ES2022/CommonJS with
  `typescript.transpileModule`; syntax errors abort with line/column
  diagnostics.
- The compiled module and the harness are combined into one file.
- Piston executes it with the Node runtime. The default request timeout is
  `RUN_TIMEOUT_MS` (5000 ms), and the Piston container's `PISTON_RUN_TIMEOUT`
  must be at least as large.
- The harness reads `module.exports[entry]`; it must be a function.
- `console.log/info/warn/error/debug` output is captured (last 200 lines) and
  returned separately.
- The harness prints a marker followed by a JSON result. The API parses and
  sanitizes it before responding.
- Supported result kinds: `ok`, `compile-error`, `timeout`, `worker-error`.
- Tests are always loaded from PostgreSQL. The run endpoint accepts `code` and
  an optional `challenge` flag; the flag only controls what is returned.

#### Test-case semantics

- `args`: the function is called with the provided JSON arguments; promises are
  awaited.
- `run`: the provided async body runs with `solve` (the function) and the entry
  name in scope; its return value is compared with `expected`.
- `throws`: the case passes only if the call throws; when a string is provided,
  the error message must include it. `expected` is ignored.
- Structural equality rules: primitives use `===` plus `NaN`, arrays by length
  and items, objects by own enumerable keys (order-insensitive), dates by
  timestamp, `Map`/`Set` by content, circular structures by shape. `0` equals
  `-0`.
- Omitted `expected` means `undefined`.

### 7.5 Persistence

- Exercise content lives only in PostgreSQL.
- Drafts, solved state and the per-exercise Challenge flag live in
  `localStorage` under `ts-dojo:progress:v1`, read through
  `useSyncExternalStore`. The flag is browser state, not exercise content, so it
  never goes to PostgreSQL.
- Deleting a custom exercise clears its local draft and solved state.
- The selected locale, if a second locale is added, follows the same local
  preference pattern.

### 7.6 API and OpenAPI

| Method | Path | Response |
| --- | --- | --- |
| `GET` | `/api/health` | `{ status, database, piston }` |
| `GET` | `/api/exercises` | `ExerciseSummary[]` |
| `GET` | `/api/exercises/:id` | `ExerciseDetail` (no tests); `?challenge=true` also omits `solution` |
| `POST` | `/api/exercises` | `ExerciseDetail`, `201` |
| `POST` | `/api/exercises/bulk` | `BulkExerciseResult`, `200`; per-item partial success |
| `GET` | `/api/exercise-guide` | Markdown authoring guide, `text/markdown` |
| `PUT` | `/api/exercises/:id` | `ExerciseDetail`; omitted `category` is preserved |
| `DELETE` | `/api/exercises/:id` | `204` |
| `POST` | `/api/exercises/:id/run` | `RunResult` |
| `GET` | `/openapi` | Scalar documentation UI |
| `GET` | `/openapi/json` | OpenAPI 3.1 document |

- `ExerciseSummary` contains catalog fields (including `category`), `origin` and
  `testCount`.
- `BulkExerciseResult` is `{ total, created, skipped, failed }`; `created` holds
  summaries, `skipped` holds `{ index, id, reason }` and `failed` holds
  `{ index, id?, error, details }`.
- `ExerciseDetail` adds `statement`, `entry`, `starter`, optional `solution` and
  `hints`. It never contains `tests`. `solution` is absent when the request uses
  `challenge=true`.
- `POST /api/exercises/:id/run` accepts `{ code, challenge? }`. A challenge run
  returns cases with only `status` and `durationMs` (plus the submitted code's
  own `message` for `error` cases). A run that passes every case is returned in
  full with `revealed: true`.
- Errors use `{ error: string, details?: string[] }` with appropriate status
  codes (`400`, `403`, `404`, `409`, `502`).
- Elysia request schemas (TypeBox) generate the OpenAPI request bodies. There is
  no generated API client; the web app imports its types from
  `@ts-dojo/shared`.

### 7.7 Internationalization and accessibility

- Every UI string comes from a typed catalog
  (`apps/web/src/i18n/en.ts`); no copy is hardcoded in components.
- Adding a locale must not require touching components.
- Interactive controls are native buttons/links with visible focus.
- The import dialog is modal, labelled, closes on Escape and focuses its
  textarea.
- Results use an `aria-live` region; status is conveyed by text, not only color.
- Layout stacks cleanly below 980 px.

## 8. Operational constraints

- The API binds to `HOST` (`127.0.0.1` by default). Docker publishes PostgreSQL
  and Piston on loopback too.
- There is no authentication because the stack is single-user and local.
- Piston runs privileged and is required for cgroup v2; do not expose it.
- `.env` is untracked. Commit only `.env.example` with placeholder defaults.

## 9. Quality gates

`pnpm test` must prove:

- the parser rejects malformed input and applies defaults;
- the harness implements structural equality, `throws`, async cases, console
  capture and compile-error reporting;
- every seed exercise's solution passes all cases and its starter fails at least
  one;
- the documented example exercise is valid and solvable.

`pnpm typecheck`, `pnpm build` and `pnpm seed` must pass. The manual flow must
show a healthy `/api/health`, a seeded catalog, a successful run, a failing run,
create/update/delete of a custom exercise, and a valid `/openapi/json`.

## 10. Acceptance criteria

- [ ] `docker compose up -d` starts PostgreSQL and Piston on loopback.
- [ ] `pnpm seed` creates the schema and imports the repository exercises once.
- [ ] `pnpm dev` serves the catalog and proxies API calls.
- [ ] A solution that passes every case is reported as solved; a wrong solution
      reports per-case failures.
- [ ] A compile error and an infinite loop produce distinct, readable results.
- [ ] Tests are never present in a browser response.
- [ ] Adding an exercise with a passing starter or a failing solution is
      rejected.
- [ ] A custom exercise can be created, updated and deleted; seed rows cannot.
- [ ] `/openapi` renders documentation and `/openapi/json` returns valid JSON.
- [ ] `pnpm build && pnpm start` serves the SPA from the API with deep links.
- [ ] No UI string bypasses the i18n catalog.
- [ ] No environment-specific details are committed.
