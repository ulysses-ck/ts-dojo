# Spec: Submissions history and metrics — V1

Status: approved
Date: 2026-12-06
Module: `submissions-history`
Capability map: `docs/superpowers/specs/2026-12-06-submissions-and-puzzles-capability-map.md`

## 1. Objective

Make **Run tests** an ephemeral experiment and add **Submit solution** as the
action that records an attempt. A submission is a durable, immutable snapshot of
the learner's code, the test outcome, the measured duration, the language and
the static metrics for that code.

The workspace gets a per-exercise **History** panel. The learner can inspect past
attempts, compare code, restore an old attempt to the editor and clear the
history. The catalog gains no new state: only an all-green run or submission
marks an exercise solved.

This module also defines the generic submission and metrics contracts that the
later `robot-puzzles` module will reuse. It does not implement puzzles.

### User stories

- As the learner, I can submit a failing solution and find it later in history.
- As the learner, I can submit a passing solution, see it marked solved, and
  find the full result in history.
- As the learner, I can see how long each attempt took and how complex the code
  is, without mistaking an estimate for a measurement.
- As the learner, I can compare two attempts and restore one to the editor.
- As the learner, I can clear the history of one exercise without losing my
  draft or its solved state.
- As the learner in Challenge mode, I can use history without it revealing test
  details before I solve the exercise.

### Success

- A failed submission is persisted and visible in history.
- A passing submission is persisted, marks the exercise solved and is visible in
  history.
- History shows code, case results, duration, language and metrics.
- Two submissions can be compared and one can be restored to the editor.
- Clear history removes the history for that exercise only.
- The metrics service and UI are language-agnostic; TypeScript is the first
  provider.
- Run tests writes nothing to PostgreSQL.

## 2. Decisions at a glance

- **Submit always re-executes.** V1 does not add a run token or server-side
  result cache. Submit uses the same runner as Run and then persists the result.
- **Run and Submit both mark solved on all green.** This preserves today's Run
  behaviour and Challenge mode's reveal point. Only Submit persists a
  submission. A failed attempt never changes solved state.
- **Solved state stays local.** Drafts, the solved flag and the Challenge flag
  remain in `localStorage`; submissions are the server-side record. Clear
  history does not clear solved state.
- **History is newest first.** The API paginates at 50 items by default and the
  UI offers **Load more**. There is no retention cap.
- **Diff defaults to the previous submission.** The detail view can select any
  older submission as the baseline.
- **Clear history requires confirmation.** It deletes only submissions for that
  target; it does not touch the draft or solved state.
- **Challenge submissions are redacted at write time.** A failed Challenge
  submission stores only the redacted cases that a Challenge run returns. A
  passing Challenge submission stores the full revealed result.
- **Metrics are best effort.** A metrics failure never blocks persistence. The
  stored metrics are `null` when the language has no provider or the submission
  did not complete successfully.
- **No new runtime dependencies.** The TypeScript provider uses the existing
  `typescript` compiler API; the client diff is a small in-house helper.
- **Deleting a custom exercise deletes its submissions** in the same database
  transaction. Seed exercises remain undeletable.

## 3. Tech stack

Existing stack only:

- TypeScript 5.9, Node 22+
- React 19 + Vite 8 + TanStack Router
- Monaco editor
- Elysia 1.4 on Node
- Drizzle ORM 0.45 + PostgreSQL 17
- Piston for server-side execution
- Vitest 5 for tests

New runtime dependencies: **none**.
New dev dependencies: **none**.

The API already depends on `typescript` for transpilation, so the TypeScript
metrics provider can use `ts.createSourceFile` without adding a parser.

## 4. Commands

```bash
# Install
pnpm install

# Development (API + web)
pnpm dev

# Quality gates
pnpm test
pnpm typecheck
pnpm build

# Database
pnpm db:generate    # generate SQL after a Drizzle schema change
pnpm db:migrate     # apply pending migrations
pnpm seed           # apply migrations and insert missing seed exercises
```

The implementation must leave `pnpm test`, `pnpm typecheck` and `pnpm build`
green. The migration must apply cleanly with `pnpm db:migrate` and `pnpm seed`.

## 5. Project structure

New files:

```text
packages/shared/src/submissions.ts          Shared submission and metrics types
apps/api/src/db/submissions.ts              Submission repository
apps/api/src/metrics/types.ts               MetricsProvider contract
apps/api/src/metrics/registry.ts            Language → provider registry
apps/api/src/metrics/typescript.ts          TypeScript provider
apps/api/src/metrics/typescript.test.ts     Provider fixtures
apps/api/src/services/submissions.ts        Pure record building and status mapping
apps/api/src/services/submissions.test.ts   Service fixtures
apps/api/src/routes/submissions.ts          Submission HTTP routes
apps/api/src/schemas/submission.ts          Request and query schemas
apps/web/src/hooks/use-exercise-submissions.ts  History loading and clearing
apps/web/src/hooks/use-workspace-panel.ts   Results/History panel state
apps/web/src/lib/diff.ts                    Line diff helper
apps/web/src/lib/diff.test.ts               Diff fixtures
apps/web/src/components/SubmissionHistory/  History panel and CSS module
```

Existing files to touch:

```text
packages/shared/src/index.ts                Export the new types
apps/api/src/db/schema.ts                   Add the submissions table
apps/api/src/db/exercises.ts                Cascade submission deletion
apps/api/src/app.ts                         Register the new routes
apps/api/src/docs.test.ts                   Assert the new documented endpoints
apps/api/drizzle/0002_*.sql                 Generated migration
apps/web/src/lib/api.ts                     Submission API client functions
apps/web/src/hooks/use-exercise-runner.ts   Add Submit and shared busy state
apps/web/src/components/ExerciseWorkspace/ExerciseWorkspace.tsx
apps/web/src/components/ExerciseWorkspace/EditorToolbar.tsx
apps/web/src/components/ExerciseWorkspace/ExerciseWorkspace.module.css
apps/web/src/i18n/en.ts                     All new copy
docs/SPEC.md                                Data model, API, persistence and UI
README.md                                   API table and feature summary
```

`use-results-panel.ts` is replaced by `use-workspace-panel.ts`, or kept as a
thin wrapper if that produces a smaller diff. Only one right-hand panel is open
at a time.

## 6. Data model and contracts

### 6.1 Shared types

Add `packages/shared/src/submissions.ts` and export it from `index.ts`:

```ts
import type { CaseResult, RunResult } from './types'

export type SubmissionTargetKind = 'exercise' | 'puzzle'
export type SubmissionStatus = 'passed' | 'failed' | 'error'
export type MetricLevel = 'low' | 'medium' | 'high'

export type ComplexityClass =
  | 'O(1)'
  | 'O(log n)'
  | 'O(n)'
  | 'O(n log n)'
  | 'O(n^2)'
  | 'O(n^3)'
  | 'O(2^n)'
  | 'O(n!)'
  | 'unknown'

export interface SubmissionMetrics {
  /** Provider id, for example "typescript". */
  provider: string
  /** Provider algorithm version. Bump when the heuristic changes. */
  version: number
  /** Maximum function score, with top-level code counted as a scope. */
  cognitiveComplexity: number
  cognitiveLevel: MetricLevel
  estimatedTime: ComplexityClass
  estimatedSpace: ComplexityClass
}

export interface SubmissionSummary {
  id: string
  targetKind: SubmissionTargetKind
  targetId: string
  language: string
  status: SubmissionStatus
  kind: RunResult['kind']
  durationMs: number
  testCount: number
  passedCount: number
  challenge: boolean
  metrics: SubmissionMetrics | null
  createdAt: string
}

export interface Submission extends SubmissionSummary {
  code: string
  cases: CaseResult[]
  error?: string
}

export interface SubmissionPage {
  items: SubmissionSummary[]
  total: number
  limit: number
  offset: number
}

export interface CreateSubmissionRequest {
  code: string
  challenge?: boolean
}
```

`createdAt` is an ISO-8601 string at the API boundary. The database stores a
`timestamptz`.

### 6.2 PostgreSQL

Add one table, `submissions`:

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `uuid` | primary key, `defaultRandom()` |
| `target_kind` | `text` | `exercise` or `puzzle` |
| `target_id` | `text` | exercise/puzzle id; no foreign key because the target is polymorphic |
| `language` | `text` | runtime id at submission time |
| `code` | `text` | exact submitted source |
| `status` | `text` | `passed`, `failed` or `error` |
| `kind` | `text` | runner kind: `ok`, `compile-error`, `timeout`, `worker-error` |
| `cases` | `jsonb` | `CaseResult[]`, possibly redacted for Challenge |
| `test_count` | `integer` | tests the exercise had at submission time |
| `passed_count` | `integer` | cases with status `pass` |
| `duration_ms` | `integer` | measured runner duration |
| `error` | `text` | nullable; compile/timeout/worker detail |
| `metrics` | `jsonb` | nullable `SubmissionMetrics` |
| `challenge` | `boolean` | whether the submission was made in Challenge mode |
| `created_at` | `timestamptz` | default `now()` |

Add an index on `(target_kind, target_id, created_at)` for the history query.
`test_count` and `passed_count` are denormalized so the list endpoint can return
summaries without loading every `cases` payload.

There is no foreign key on `target_id`: the same table serves exercises and,
later, puzzles. Deletion is enforced in the repository:

- `deleteExercise(id)` runs in a transaction and deletes
  `submissions` where `target_kind = 'exercise'` and `target_id = id` before
  deleting the exercise.
- A future puzzle delete uses the same generic helper.
- Seed exercises are still rejected by the route before any delete.

The generated migration is committed under `apps/api/drizzle/`. Do not hand-edit
the generated SQL unless Drizzle cannot express the change.

### 6.3 Status mapping

Status is derived once at write time and stored:

```ts
export function submissionStatus(
  result: Pick<RunResult, 'kind' | 'cases'>,
): SubmissionStatus {
  if (result.kind !== 'ok') return 'error'
  const allPassed =
    result.cases.length > 0 && result.cases.every((test) => test.status === 'pass')
  return allPassed ? 'passed' : 'failed'
}
```

Consequences:

- `compile-error`, `timeout` and `worker-error` are `error`.
- An `ok` result with zero cases is `failed`, matching Challenge mode's reveal
  rule.
- A failed test case is `failed`, not `error`.
- `passedCount` is the number of `pass` cases; `testCount` is copied from the
  exercise.

### 6.4 Metrics provider contract

The API owns metrics; the browser never computes them.

```ts
export interface MetricsProvider {
  readonly id: string
  readonly version: number
  analyze(code: string): SubmissionMetrics | null
}
```

`apps/api/src/metrics/registry.ts` selects a provider by `exercise.language`.
`apps/api/src/services/submissions.ts` calls the provider and catches failures:

- no provider → `metrics: null`
- provider throws → log the error and store `metrics: null`
- `result.kind !== 'ok'` → `metrics: null`
- otherwise → store the provider result

A metrics failure must never fail the submission.

The UI consumes only `SubmissionMetrics`. It must not import the TypeScript
provider or assume a particular language. Adding a language later means adding
a provider and registering it; the schema, API and UI do not change.

## 7. Behaviour

### 7.1 Run tests

`POST /api/exercises/:id/run` keeps its current contract and writes nothing to
PostgreSQL. It returns a `RunResult`, opens the Results panel, and marks the
exercise solved when every case passes (today's behaviour). Challenge redaction
is unchanged.

### 7.2 Submit solution

`POST /api/exercises/:id/submissions` accepts `{ code, challenge? }`, loads the
exercise from PostgreSQL and:

1. Runs the exercise with the existing `runExercise`.
2. Applies `applyChallenge` when `challenge` is true, so the stored and returned
   cases match what a Challenge run exposes.
3. Computes metrics from the raw code with the language provider, unless the
   result is not `ok`.
4. Builds an immutable submission record: status, kind, cases, test count,
   passed count, duration, language, error, challenge flag and metrics.
5. Persists the record and returns it with `201`.

The client updates the Results panel from the returned submission and refreshes
history. A passing submission marks the exercise solved and, in Challenge mode,
invalidates the router so the solution is revealed. A failed submission never
changes solved state.

If the API call fails, the UI reports the error and keeps the editor content;
no history entry is created. Run and Submit share one busy state, so neither can
be triggered twice while a request is in flight.

### 7.3 Solved state and catalog

- Solved remains `localStorage` progress under `ts-dojo:progress:v1`.
- An all-green Run or Submit marks solved. A failed attempt does not.
- There is no "attempted" catalog state and no history-derived badge.
- Clear history does not clear solved state or the draft.
- Deleting a custom exercise clears its local progress (existing UI behaviour)
  and its submissions (new API behaviour).

### 7.4 History panel

The right-hand panel has two mutually exclusive views: **Results** and
**History**. The toolbar exposes both. Run and Submit open Results; the History
button opens History. On narrow screens the panel stacks below the editor.

History is scoped to one exercise and shows submissions newest first:

- status badge (`passed`, `failed`, `error`)
- kind-specific label for errors (`compile-error`, `timeout`, `worker-error`)
- timestamp and measured duration
- passed/test count
- compact metrics summary
- Challenge marker when the submission was made in Challenge mode

The panel loads 50 items at a time and shows **Load more** while older items
remain. Empty, loading and error states are explicit. Selecting an item loads
its detail:

- full code
- case results, using the existing result vocabulary and Challenge hidden state
- language, timestamp, duration and metrics
- a **Restore** action
- a **Diff** view with a baseline selector

### 7.5 Diff and restore

The diff is line-based and client-side. `diffLines(base, target)` returns
`{ type: 'same' | 'added' | 'removed', text: string }[]`. It uses an LCS-style
line diff, handles an empty file and a missing trailing newline, and adds no
dependency.

The detail view defaults to the immediately previous (older) submission as the
baseline. The learner can choose any older submission. If none exists, the view
shows the full code and explains that there is no earlier attempt.

**Restore** asks for confirmation, replaces the editor content with the selected
submission's code, clears the current results, and closes the History panel. It
does not create a new submission; the normal draft autosave persists the code.

### 7.6 Clear history

**Clear history** asks for confirmation and calls
`DELETE /api/exercises/:id/submissions`. The endpoint is idempotent and returns
`204` even when the history is already empty. The UI clears the list and detail.
It does not change the draft, solved state or Challenge flag.

### 7.7 Challenge mode

The API stores exactly what the Challenge run exposed:

- A failed Challenge submission stores the redacted cases: status and duration,
  plus the submitted code's own error message for `error` cases. Names,
  expected values, received values and value-mismatch messages are not stored.
- A passing Challenge submission stores the full result because
  `applyChallenge` returns it with `revealed: true`.
- Non-`ok` results are stored unchanged, as today.

History therefore cannot leak hidden test details for an unsolved Challenge
submission. The UI uses the existing Challenge hidden copy when a stored
submission has `challenge: true` and `status !== 'passed'`.

### 7.8 Exercise deletion

Deleting a custom exercise removes its submissions in the same transaction. The
route still rejects seed exercises with `403`. The web app's existing delete
flow also clears local progress. If a custom exercise's tests are edited later,
old submissions remain immutable and keep their stored cases, counts, metrics
and code.

### 7.9 Metrics

#### Cognitive complexity

The TypeScript provider parses the submitted source with
`ts.createSourceFile` and implements a Sonar-like model:

- Count branching and loops: `if`, `else`, `else if`, ternary, `switch`,
  `for`, `for-in`, `for-of`, `while`, `do-while`, `catch`, labelled `break` and
  labelled `continue`.
- Add a nesting increment for each of those structures nested inside another
  counted structure.
- Count each sequence of `&&`, `||` or `??` once, not once per operator.
- Add one for direct recursion.
- Score each function separately and count top-level code as a synthetic scope.
- Report the maximum scope score as `cognitiveComplexity`.

Thresholds:

| Score | Level |
| --- | --- |
| 0–5 | `low` |
| 6–15 | `medium` |
| 16+ | `high` |

This is Sonar-like, not a byte-for-byte reimplementation of Sonar's algorithm.
The provider's version field records the heuristic version.

#### Estimated Big O

The estimate is static and explicitly approximate. It is not empirical: no input
generation, no curve fitting and no runtime sampling.

Time classes: `O(1)`, `O(log n)`, `O(n)`, `O(n log n)`, `O(n^2)`, `O(n^3)`,
`O(2^n)`, `O(n!)`, `unknown`.

Heuristic rules:

- Sequential statements do not multiply; nested loops multiply.
- One loop level is `O(n)`, two are `O(n^2)`, three are `O(n^3)`. Deeper nesting
  is `unknown`.
- A loop that halves or doubles its counter and has a constant body is
  `O(log n)`.
- `.sort()` contributes `O(n log n)`.
- `.map`, `.filter`, `.reduce`, `.forEach` and similar array traversals
  contribute `O(n)` each; nesting multiplies.
- Direct recursion with one self-call is at least `O(n)`; two or more self-calls
  are `O(2^n)`. Recursion combined with loops is `unknown` rather than a
  confident guess.
- Unrecognized dynamic constructs, `eval` or code the provider cannot classify
  produce `unknown`.

Space classes: `O(1)`, `O(log n)`, `O(n)`, `O(n^2)`, `unknown`.

Heuristic rules:

- Scalars and fixed-size locals are `O(1)`.
- An array, object, `Map` or `Set` whose size follows the input is `O(n)`.
- Nested collections or a matrix are `O(n^2)`.
- Recursion contributes at least `O(n)` stack space.
- Anything ambiguous is `unknown`.

The UI always labels these as **Estimated** and shows them with a leading `~`.
The measured `durationMs` is shown separately as the real measurement.

## 8. API

| Method | Path | Response |
| --- | --- | --- |
| `POST` | `/api/exercises/:id/submissions` | `Submission`, `201` |
| `GET` | `/api/exercises/:id/submissions?limit=50&offset=0` | `SubmissionPage` |
| `DELETE` | `/api/exercises/:id/submissions` | `204` |
| `GET` | `/api/submissions/:id` | `Submission` |

### Request and query rules

- `POST` body is `{ code: string, challenge?: boolean }`, with the same
  `code` bounds as the run endpoint (1–100,000 characters).
- `limit` defaults to 50, is at least 1 and at most 200.
- `offset` is at least 0.
- `GET /api/exercises/:id/submissions` returns `404` when the exercise does not
  exist.
- `GET /api/submissions/:id` returns `404` when the submission does not exist.
- `DELETE` returns `404` when the exercise does not exist, otherwise `204`.
- A Piston failure returns `502`, matching the run endpoint. No submission is
  stored in that case.
- A metrics failure does not change the status code; the submission is stored
  with `metrics: null`.

### Response shapes

`SubmissionSummary` has no `code` or `cases`. `Submission` adds both plus the
optional `error`. `SubmissionPage` is
`{ items, total, limit, offset }`. The list is ordered by `created_at` descending
and then by `id` descending for a stable order.

The OpenAPI document is generated from the Elysia schemas. `docs/SPEC.md` and
`README.md` gain the endpoints and the data model; `docs.test.ts` asserts that
the documentation mentions the new submission endpoints and metrics.

## 9. UI

### Toolbar

- Add **Submit solution** next to **Run tests**. Submit is the primary action;
  Run remains available as a secondary action.
- Add a **History** toggle next to **Results**.
- Both actions share a busy state. While a request is running, both are
  disabled and the active one shows its progress copy (`Running…` or
  `Submitting…`).
- `Ctrl/Cmd + Enter` keeps running tests. V1 does not add a Submit shortcut.

### History panel

- The panel is a right-hand column, the same slot as Results. Only one is open.
- Header: title, count when known, **Clear history**.
- List: newest first, with status, timestamp, duration, passed/test count and
  compact metrics. The selected item is visibly selected and marked with
  `aria-current`.
- Detail: code block, case results, metadata, metrics, **Diff** toggle,
  baseline selector and **Restore**.
- Diff: `-` lines for the baseline, `+` lines for the selected submission, with
  text labels so colour is not the only signal.
- Empty: "No submissions yet. Use Submit solution to save one."
- Loading: spinner plus text. Error: message plus **Retry**.
- Clear history and Restore use `window.confirm` with i18n copy, matching the
  existing reset/solution/delete confirmations.

### Accessibility and copy

- Every string goes through `apps/web/src/i18n/en.ts`; no hardcoded copy.
- Status is conveyed by text as well as colour.
- The panel has a heading and labelled controls.
- The history list and detail are keyboard reachable.
- The layout stacks cleanly below 980 px, consistent with the workspace.

### i18n additions

Add keys for Submit, History, statuses, runner error kinds, metrics, diff,
restore, clear, empty/loading/error states and confirmations. Keep the typed
`Messages` contract exhaustive.

## 10. Code style

The project uses two spaces, single quotes, no semicolons, named exports and
explicit return types on exported functions. Prefer pure helpers in
`services/` or `lib/` and keep routes/controllers thin.

```ts
import type { RunResult, SubmissionStatus } from '@ts-dojo/shared'

/**
 * A run that did not complete is an error. An `ok` run passes only when it has
 * at least one case and every case passed.
 */
export function submissionStatus(
  result: Pick<RunResult, 'kind' | 'cases'>,
): SubmissionStatus {
  if (result.kind !== 'ok') return 'error'

  const allPassed =
    result.cases.length > 0 && result.cases.every((test) => test.status === 'pass')

  return allPassed ? 'passed' : 'failed'
}
```

Conventions:

- Use `type` imports for type-only imports.
- Model unions as string literal unions in `@ts-dojo/shared`; do not duplicate
  them in the API or web app.
- Store raw JSON in `jsonb` columns with an explicit `$type`.
- Keep immutable history records: no update endpoint and no mutation of old
  rows.
- React components are function components with CSS modules; shared buttons
  come from `components/ui`.
- Comments explain why a rule exists, especially metric heuristics.

## 11. Testing strategy

Framework: Vitest 5, node environment, colocated `*.test.ts` files. The existing
`pnpm test` picks up API, web and shared tests.

### Unit tests

- **Metrics provider**: cognitive complexity fixtures for nesting, `else if`,
  logical sequences, recursion and multiple functions; Big O fixtures for
  sequential versus nested loops, `sort`, array methods, recursion, deep
  nesting and `unknown`.
- **Submission service**: status mapping for pass, fail, compile error, timeout,
  worker error and zero cases; Challenge redaction at write time; test/passed
  counts; metrics `null` on non-ok and on provider failure.
- **Diff helper**: additions, removals, unchanged lines, empty files, missing
  trailing newline and identical files.
- **Shared types**: covered by the workspace typecheck.

### Integration and manual checks

There is no DOM test library and no test database harness. The database,
migration and UI wiring are verified by:

- `pnpm db:generate` and `pnpm db:migrate` on the local PostgreSQL;
- `pnpm seed` on an empty database;
- `pnpm typecheck` and `pnpm build`;
- a manual flow: submit a failing attempt, submit a passing attempt, inspect
  history and metrics, diff two attempts, restore one, clear history, delete a
  custom exercise and confirm its submissions are gone;
- a Challenge flow: fail a Challenge submission, confirm history hides test
  details; pass it, confirm details are revealed and the exercise is solved.

No coverage threshold is added. Critical pure logic gets unit tests; the rest is
covered by typecheck, build and the manual flow.

## 12. Boundaries

### Always

- Run `pnpm test`, `pnpm typecheck` and `pnpm build` before considering the work
  complete.
- Keep tests on the server; never send stored tests to the browser.
- Persist only on Submit; Run must remain write-free.
- Use the shared submission contract for API, database and UI.
- Put all copy in the typed i18n catalog.
- Add a Drizzle migration for the schema change and update `docs/SPEC.md` and
  `README.md`.
- Label Big O as estimated and show measured duration separately.
- Redact failed Challenge submissions before storing them.

### Ask first

- Adding any runtime or dev dependency, including a diff or complexity library.
- Changing the submissions table after its migration has shipped.
- Changing the solved semantics so that Run no longer marks solved.
- Deleting user data beyond Clear history or deleting a custom exercise.
- Adding a retention cap or automatic cleanup.

### Never

- Persist Run tests.
- Store unredacted test details for a failed Challenge submission.
- Compute metrics in the browser or present them as measurements.
- Add authentication, multi-user ownership, cloud sync or leaderboards.
- Add an "attempted" catalog state.
- Edit or delete seed exercises through the API.
- Mutate an existing submission; history is append-only until Clear history.

## 13. Success criteria

1. `pnpm test`, `pnpm typecheck` and `pnpm build` pass.
2. `pnpm db:generate` produces a committed migration; `pnpm db:migrate` and
   `pnpm seed` apply it on a clean database.
3. Run tests performs no insert into `submissions`.
4. A failed Submit persists a `failed` submission with code, cases, duration,
   language, test count, passed count and metrics; solved state is unchanged.
5. A passing Submit persists a `passed` submission and marks the exercise
   solved; in Challenge mode it reveals the full result and solution.
6. A compile error, timeout or worker error persists an `error` submission with
   its `kind` and `error` text, and `metrics: null`.
7. The history endpoint returns newest first, paginates correctly and reports
   the total; the UI loads more without losing the current selection.
8. The history detail shows code, cases, duration, language and metrics; the
   diff shows added/removed lines; Restore replaces the editor content without
   creating a submission.
9. Clear history removes every submission for that exercise and leaves the
   draft, solved state and Challenge flag untouched.
10. A failed Challenge submission stored in history contains no case names,
    expected values, received values or value-mismatch messages. A passing
    Challenge submission contains the full result.
11. The TypeScript provider returns a cognitive complexity with a level and
    estimated time/space classes for a compiled submission. The UI labels the
    Big O as estimated and shows measured duration separately.
12. An unsupported language stores `metrics: null` and the UI shows metrics as
    unavailable without a TypeScript-specific branch.
13. Deleting a custom exercise deletes its submissions in the same transaction;
    seed exercises still return `403`.
14. `docs/SPEC.md`, `README.md` and `docs.test.ts` describe the new endpoints,
    table and metrics behaviour.

## 14. Out of scope (deferred)

- Saving every Run tests execution.
- An "attempted" catalog state or history-derived badges.
- A global analytics dashboard across exercises.
- Complexity metrics for puzzle submissions.
- Empirical Big O measurement through input generation or curve fitting.
- Multi-user ownership, authentication or cloud sync.
- Deleting or editing individual submissions; V1 only clears a whole history.
- Persisting console logs with a submission.
- A server-side run token or result cache to avoid re-execution on Submit.
- Metrics providers for languages other than TypeScript.
- A retention cap or automatic pruning.
- Visual regression tests or a DOM test library.
- Puzzle catalog, simulator, Canvas renderer and puzzle UI (module
  `robot-puzzles`, built after this module).

## 15. Decisions confirmed at approval

The following defaults were approved with the spec:

1. Run tests keeps marking the exercise solved on all green, as today, and
   Submit also marks it solved. Only Submit writes history.
2. Submit always re-executes; there is no run token or cached result in V1.
3. History is newest first, 50 per page with **Load more**, and keeps every
   submission.
4. Diff defaults to the previous submission and allows any older baseline.
5. Cognitive complexity is the maximum function score, with thresholds
   `low` 0–5, `medium` 6–15 and `high` 16+.
6. Metrics are computed for failed-but-compiled submissions and are `null` for
   compile errors, timeouts and worker errors.
