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
- **Submission**: an immutable snapshot of one solution run, stored server-side
  with its code, per-case result, status, duration, language and metrics.
- **Metrics**: static estimates attached to a submission. Big O is explicitly
  approximate and the UI labels it as estimated.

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

Drizzle defines two tables, `exercises` and `submissions`.

#### Exercises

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

#### Submissions

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | primary key |
| `target_kind` | `text` | `exercise` now, `puzzle` later |
| `target_id` | `text` | exercise id today |
| `language` | `text` | runtime id |
| `code` | `text` | submitted source |
| `status` | `text` | `passed`, `failed` or `error` |
| `kind` | `text` | `RunResult['kind']` |
| `cases` | `jsonb` | `CaseResult[]`, possibly redacted for Challenge |
| `test_count` | `integer` | |
| `passed_count` | `integer` | |
| `duration_ms` | `integer` | measured runner duration, rounded |
| `error` | `text` | nullable |
| `metrics` | `jsonb` | nullable `SubmissionMetrics` |
| `challenge` | `boolean` | default `false` |
| `created_at` | `timestamptz` | |

The target is polymorphic so the same table can serve robot puzzles later.
There is no foreign key from `submissions` to `exercises`; the delete route
removes a custom exercise's submissions in the same transaction. An index on
`(target_kind, target_id, created_at)` serves the history query.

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
- Actions: run tests, submit the solution, reset to starter (confirm), reveal
  reference solution (confirm, disabled when absent), toggle Challenge mode.
- `Ctrl/Cmd + Enter` runs the tests. **Run tests** never persists anything;
  **Submit solution** re-executes the code and stores an immutable submission.
- The editor restores the last draft for that exercise, otherwise the starter.
- The right-hand panel switches between **Results** and **History**; only one is
  open at a time and the choice is persisted locally. Run and Submit open Results.
- Results show status per case, duration, expected/received values when relevant,
  console output and non-OK states (compile error, timeout, sandbox error). A
  submission is converted to the same result shape, so both actions render the
  same panel.
- History lists submissions newest first, 50 per page with **Load more**.
  Selecting one shows its code, cases, language, timestamp, measured duration and
  estimated metrics, plus a line diff against an older submission. **Restore**
  replaces the editor with the stored code after confirmation and creates no
  submission. **Clear history** deletes that exercise's submissions after
  confirmation; the draft, solved state and Challenge flag are untouched.
- Reaching all passing tests through Run or Submit marks the exercise as solved.
  A failed submission does not change solved state. Solved status is sticky until
  progress is cleared.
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

- Exercise content and submission history live in PostgreSQL.
- Drafts, solved state and the per-exercise Challenge flag live in
  `localStorage` under `ts-dojo:progress:v1`, read through
  `useSyncExternalStore`. The flag is browser state, not exercise content, so it
  never goes to PostgreSQL.
- Run never writes. Submit always re-executes and stores the result, including
  failures; there is no run token or cached result in V1.
- Clearing history deletes submissions only; it does not touch the draft or
  solved state.
- Deleting a custom exercise deletes its submissions in the same transaction and
  clears its local draft and solved state. Seed rows stay protected.
- The selected Results/History panel is a local preference stored under
  `ts-dojo:workspace-panel`.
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
| `POST` | `/api/exercises/:id/submissions` | `Submission`, `201`; executes and stores |
| `GET` | `/api/exercises/:id/submissions` | `SubmissionPage`; newest first |
| `DELETE` | `/api/exercises/:id/submissions` | `204`; idempotent |
| `GET` | `/api/submissions/:id` | `Submission` |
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
- `POST /api/exercises/:id/submissions` accepts the same `{ code, challenge? }`
  body. It always executes the code and stores a `Submission`; a Piston failure
  returns `502` and stores nothing. Metrics analysis is best effort: `metrics` is
  `null` when the language has no provider or the provider fails.
- `GET /api/exercises/:id/submissions` accepts `limit` (1–200, default 50) and
  `offset` (default 0) and returns `SubmissionPage`
  `{ items, total, limit, offset }`, ordered by `created_at` descending.
- `DELETE /api/exercises/:id/submissions` deletes only that exercise's
  submissions and returns `204` even when the history is already empty.
- `SubmissionSummary` omits `code` and `cases`; `Submission` adds both plus the
  optional `error`.
- Errors use `{ error: string, details?: string[] }` with appropriate status
  codes (`400`, `403`, `404`, `409`, `502`).
- Elysia request schemas (TypeBox) generate the OpenAPI request bodies. There is
  no generated API client; the web app imports its types from
  `@ts-dojo/shared`.

### 7.7 Submissions and history

- A submission's `status` is `passed` when the run is `ok`, has at least one case
  and every case passed; `failed` when it is `ok` but some case failed; `error`
  for `compile-error`, `timeout` and `worker-error`.
- Submit and Run share the runner and the all-green predicate. Only Submit writes.
- The list is ordered newest first. The detail loads on selection and is cached
  by id because submissions are immutable.
- A line diff compares a submission with an older one. The default baseline is
  the immediately previous submission; the selector offers the older submissions
  already loaded. Diff lines carry explicit `-`/`+` markers, not colour alone.
- Restore copies stored code into the editor after confirmation, clears the
  current result and closes History. It creates no submission.
- Clear history is confirmed and idempotent. It leaves the draft, solved state
  and Challenge flag untouched.

#### Challenge redaction

- Redaction happens before the row is built. A failed Challenge submission stores
  only `status` and `durationMs`, plus the submitted code's own `error` message
  when the case errored. Names, expected values, received values and
  value-mismatch messages are never stored.
- A passing Challenge submission stores the full result because
  `applyChallenge` returns it with `revealed: true`. The UI uses the existing
  hidden-details copy when a stored submission has `challenge: true` and
  `status !== 'passed'`.
- Non-`ok` results are stored unchanged because they describe the submission
  itself.

#### Deletion cascade

- Deleting a custom exercise removes its submissions in the same transaction.
  Seed exercises still return `403` and keep their history.
- Old submissions remain immutable if the exercise's tests are edited later.

### 7.8 Metrics

Metrics are best effort and never block a submission. The provider reports a
Sonar-like cognitive complexity score and a static estimated Big O. The UI shows
them only for `ok` submissions; the measured `durationMs` is always shown
separately.

#### Cognitive complexity

The TypeScript provider parses the source with `ts.createSourceFile` and
implements a Sonar-like model:

- Count branching and loops: `if`, `else`, `else if`, ternary, `switch`, `for`,
  `for-in`, `for-of`, `while`, `do-while`, `catch`, labelled `break` and labelled
  `continue`.
- Add a nesting increment for each counted structure nested inside another.
- Count each sequence of `&&`, `||` or `??` once.
- Add one for direct recursion.
- Score each function separately and count top-level code as a synthetic scope.
- Report the maximum scope score as `cognitiveComplexity`.

| Score | Level |
| --- | --- |
| 0–5 | `low` |
| 6–15 | `medium` |
| 16+ | `high` |

This is Sonar-like, not a byte-for-byte reimplementation. The provider version
records the heuristic version.

#### Estimated Big O

The estimate is static and approximate: no input generation, curve fitting or
runtime sampling. Time classes are `O(1)`, `O(log n)`, `O(n)`, `O(n log n)`,
`O(n^2)`, `O(n^3)`, `O(2^n)`, `O(n!)` and `unknown`.

- Sequential statements do not multiply; nested loops multiply.
- One loop level is `O(n)`, two `O(n^2)`, three `O(n^3)`; deeper is `unknown`.
- A loop that halves or doubles its counter with a constant body is `O(log n)`.
- `.sort()` contributes `O(n log n)`.
- `.map`, `.filter`, `.reduce`, `.forEach`, `Array.from` and similar traversals
  contribute `O(n)` each; nesting multiplies.
- Direct recursion with one self-call is at least `O(n)`; two or more self-calls
  are `O(2^n)`. Recursion combined with loops is `unknown`.

The UI labels these as **Estimated** and prefixes Big O with `~`.

#### Provider contract

`SubmissionMetrics` is language-agnostic:
`{ provider, version, cognitiveComplexity, cognitiveLevel, estimatedTime,
estimatedSpace }`. The service and the shared contract never import the
TypeScript compiler; only the TypeScript provider does. A language without a
provider stores `metrics: null`. Robot puzzles store `metrics: null` in V1.

### 7.9 Internationalization and accessibility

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
- the documented example exercise is valid and solvable;
- submission status mapping, record building, Challenge redaction and
  best-effort metrics;
- the TypeScript cognitive-complexity and estimated Big O fixtures;
- the submission HTTP routes with mocked repositories and runner (list, detail,
  clear and pagination bounds);
- the line diff helper.

`pnpm typecheck`, `pnpm build` and `pnpm seed` must pass. The manual flow must
show a healthy `/api/health`, a seeded catalog, a successful run, a failing run,
a Submit that persists, history pagination/detail/diff/restore/clear, a
custom-exercise cascade, create/update/delete of a custom exercise, and a valid
`/openapi/json`.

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
- [ ] Run never writes history; Submit stores failed and passing attempts.
- [ ] History paginates newest first, opens a detail, diffs against an older
      submission and restores code without creating a submission.
- [ ] Clear history empties the list without changing the draft, solved state or
      Challenge flag.
- [ ] A failed Challenge submission in history exposes no test names,
      expected/received values or value-mismatch messages.
- [ ] Metrics show a cognitive score/level and estimated Big O, labelled as
      estimated; measured duration is shown separately.
- [ ] Deleting a custom exercise cascades its submissions; seed rows still return
      `403`.
- [ ] `/openapi` renders documentation and `/openapi/json` returns valid JSON.
- [ ] `pnpm build && pnpm start` serves the SPA from the API with deep links.
- [ ] No UI string bypasses the i18n catalog.
- [ ] No environment-specific details are committed.
