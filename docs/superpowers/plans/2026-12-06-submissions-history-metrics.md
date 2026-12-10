# Submissions History and Metrics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep Run tests ephemeral and add Submit solution as the action that persists a generic submission. Give each exercise a History panel with code, cases, duration, metrics, diff, restore and clear. Ship a language-agnostic metrics contract with a TypeScript cognitive-complexity and estimated-Big-O provider.

**Architecture:** A shared `submissions` contract feeds a polymorphic PostgreSQL table, a thin Elysia route and the web history panel. The API orchestrates the existing runner, Challenge redaction and a metrics provider, then stores an immutable record. The web app fetches summaries for the list, details on selection, and computes line diffs locally. Run stays write-free; Submit writes one row.

**Tech Stack:** TypeScript, React 19, TanStack Router, Elysia, Drizzle ORM, PostgreSQL, Vitest, CSS Modules, Monaco, Piston.

**Spec:** `docs/superpowers/specs/2026-12-06-submissions-history-metrics-design.md`

## Global Constraints

- English-only UI, comments and typed i18n keys.
- No new runtime or dev dependencies.
- Run tests never writes to PostgreSQL; only Submit persists.
- Both Run and Submit mark solved on all green; failed attempts do not.
- Solved, draft and Challenge state stay in `localStorage`; history is server-side.
- History is newest first, 50 per page with **Load more**, no retention cap.
- Failed Challenge submissions are redacted before storage; passing ones store the full result.
- Metrics are best effort and never block persistence; `null` when unavailable.
- Big O is static and estimated, never empirical. Duration is the only real measurement.
- The submission table is polymorphic (`exercise` now, `puzzle` later); deletion is enforced in the repository.
- Seed exercises remain undeletable; custom exercise deletion cascades its submissions.
- Keep `pnpm test`, `pnpm typecheck` and `pnpm build` green.
- Update `docs/SPEC.md`, `README.md` and `apps/api/src/docs.test.ts`.

## Review Focus

- A failed Submit is stored and visible; a passing Submit is stored and marks solved.
- Run tests leaves the submission count unchanged.
- A failed Challenge submission cannot leak names, expected values or received values through history.
- A compile error, timeout or worker error stores an `error` row with its kind and error text, and `metrics: null`.
- Clear history removes only that exercise's submissions and leaves draft/solved alone.
- Deleting a custom exercise removes its submissions in the same transaction.
- A history list with more than 50 rows paginates without losing the selection.
- The metrics provider is selected by language; an unsupported language yields `metrics: null`.

---

## Task 0: Branch and commit the approved documents

**Description:** Start from the current `main`, create the feature branch and commit the already-approved intent, capability map and spec before code changes.

**Acceptance criteria:**
- [ ] `feat/submissions-history` exists and is based on `main`.
- [ ] The three approved documents are tracked in one documentation commit.
- [ ] `git status --short` shows no untracked docs before implementation starts.

**Verification:**
- [ ] `git status --short` is clean after the commit.
- [ ] `git log --oneline -1` shows the documentation commit.

**Dependencies:** None

**Files likely touched:**
- `docs/intent/2026-12-06-submissions-history-metrics.md`
- `docs/intent/2026-12-06-robot-puzzles.md`
- `docs/superpowers/specs/2026-12-06-submissions-and-puzzles-capability-map.md`
- `docs/superpowers/specs/2026-12-06-submissions-history-metrics-design.md`
- This plan

**Estimated scope:** Small

```bash
git switch -c feat/submissions-history
git add docs/intent docs/superpowers/specs docs/superpowers/plans/2026-12-06-submissions-history-metrics.md
git commit -m "docs: approve submissions history and puzzle plans"
```

---

## Phase 1: Contract, persistence and API

### Task 1: Shared submission contract and status mapping

**Description:** Add the shared types every layer uses and the pure status mapping that decides `passed`, `failed` or `error`.

**Acceptance criteria:**
- [ ] `packages/shared/src/submissions.ts` exports `SubmissionTargetKind`, `SubmissionStatus`, `MetricLevel`, `ComplexityClass`, `SubmissionMetrics`, `SubmissionSummary`, `Submission`, `SubmissionPage` and `CreateSubmissionRequest`.
- [ ] `packages/shared/src/index.ts` exports the new module.
- [ ] `submissionStatus` returns `error` for every non-`ok` runner kind.
- [ ] `submissionStatus` returns `failed` for an `ok` result with zero cases.
- [ ] `submissionStatus` returns `failed` when any case is not `pass`.
- [ ] `submissionStatus` returns `passed` only when there is at least one case and every case passes.
- [ ] Tests cover pass, fail, compile error, timeout, worker error and zero cases.

**Verification:**
- [ ] `pnpm vitest run apps/api/src/services/submissions.test.ts`
- [ ] `pnpm typecheck`

**Dependencies:** None

**Files likely touched:**
- Create: `packages/shared/src/submissions.ts`
- Modify: `packages/shared/src/index.ts`
- Create: `apps/api/src/services/submissions.ts`
- Create: `apps/api/src/services/submissions.test.ts`

**Estimated scope:** Small

**Interfaces:**

```ts
// packages/shared/src/submissions.ts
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
  provider: string
  version: number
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

```ts
// apps/api/src/services/submissions.ts
import type { RunResult, SubmissionStatus } from '@ts-dojo/shared'

export function submissionStatus(
  result: Pick<RunResult, 'kind' | 'cases'>,
): SubmissionStatus {
  if (result.kind !== 'ok') return 'error'

  const allPassed =
    result.cases.length > 0 && result.cases.every((test) => test.status === 'pass')

  return allPassed ? 'passed' : 'failed'
}
```

- [ ] **Step 1: Write the failing status tests**

Use a helper like:

```ts
function ok(cases: CaseResult[]): RunResult {
  return { kind: 'ok', cases, logs: [], durationMs: 1 }
}
```

Assert `passed` for one passing case, `failed` for a failing case and for
`ok([])`, and `error` for each non-`ok` kind.

- [ ] **Step 2: Add the shared types and export them**

Keep `submissions.ts` type-only. Import `CaseResult` and `RunResult` from
`./types` with `import type`.

- [ ] **Step 3: Implement `submissionStatus` and make the tests pass**

- [ ] **Step 4: Run the focused test and the workspace typecheck**

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/submissions.ts packages/shared/src/index.ts \
  apps/api/src/services/submissions.ts apps/api/src/services/submissions.test.ts
git commit -m "feat: add the shared submission contract"
```

---

### Task 2: Submissions table, repository and cascade deletion

**Description:** Add the polymorphic `submissions` table, the repository that maps rows to shared types, and transactional cleanup when a custom exercise is deleted.

**Acceptance criteria:**
- [ ] The Drizzle schema has a `submissions` table with the columns and index from the spec.
- [ ] A generated migration exists under `apps/api/drizzle/` and applies cleanly.
- [ ] `createSubmission` inserts and returns a mapped `Submission`.
- [ ] `listSubmissionSummaries` returns newest first and respects `limit`/`offset`.
- [ ] `countSubmissions` returns the total for one target.
- [ ] `getSubmission` returns `undefined` for an unknown id.
- [ ] `deleteSubmissionsForTarget` deletes only the requested target.
- [ ] `deleteExercise` deletes the exercise's submissions and the exercise in one transaction.
- [ ] `pnpm seed` still works.

**Verification:**
- [ ] `pnpm db:generate` produces the migration.
- [ ] `pnpm db:migrate`
- [ ] `pnpm seed`
- [ ] `pnpm typecheck`
- [ ] `docker exec ts-dojo-postgres-1 psql -U dojo_admin -d ts_dojo -c '\d submissions'` shows the table and index (or use the project's equivalent psql access).

**Dependencies:** Task 1

**Files likely touched:**
- Modify: `apps/api/src/db/schema.ts`
- Create: `apps/api/src/db/submissions.ts`
- Modify: `apps/api/src/db/exercises.ts`
- Create: `apps/api/drizzle/0002_*.sql` (generated)
- Modify: `apps/api/drizzle/meta/_journal.json` and snapshot (generated)

**Estimated scope:** Medium

**Schema shape:**

```ts
export const submissions = pgTable(
  'submissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    targetKind: text('target_kind').$type<SubmissionTargetKind>().notNull(),
    targetId: text('target_id').notNull(),
    language: text('language').notNull(),
    code: text('code').notNull(),
    status: text('status').$type<SubmissionStatus>().notNull(),
    kind: text('kind').$type<RunResult['kind']>().notNull(),
    cases: jsonb('cases').$type<CaseResult[]>().notNull(),
    testCount: integer('test_count').notNull(),
    passedCount: integer('passed_count').notNull(),
    durationMs: integer('duration_ms').notNull(),
    error: text('error'),
    metrics: jsonb('metrics').$type<SubmissionMetrics | null>(),
    challenge: boolean('challenge').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('submissions_target_created_idx').on(
      table.targetKind,
      table.targetId,
      table.createdAt,
    ),
  ],
)
```

**Repository interfaces:**

```ts
export interface NewSubmission {
  targetKind: SubmissionTargetKind
  targetId: string
  language: string
  code: string
  status: SubmissionStatus
  kind: RunResult['kind']
  cases: CaseResult[]
  testCount: number
  passedCount: number
  durationMs: number
  error?: string
  metrics: SubmissionMetrics | null
  challenge: boolean
}

export async function createSubmission(input: NewSubmission): Promise<Submission>
export async function listSubmissionSummaries(
  targetKind: SubmissionTargetKind,
  targetId: string,
  options: { limit: number; offset: number },
): Promise<SubmissionSummary[]>
export async function countSubmissions(
  targetKind: SubmissionTargetKind,
  targetId: string,
): Promise<number>
export async function getSubmission(id: string): Promise<Submission | undefined>
export async function deleteSubmissionsForTarget(
  targetKind: SubmissionTargetKind,
  targetId: string,
): Promise<number>
```

- [ ] **Step 1: Add the schema and generate the migration**

Run `pnpm db:generate` from the repository root. Inspect the generated SQL for
the table, the `uuid` default and the index. Do not hand-write the migration.

- [ ] **Step 2: Implement the repository**

Use `db.insert(submissions).values(...).returning()`, `db.select()` with
`orderBy(desc(submissions.createdAt), desc(submissions.id))`, and explicit
mappers:

```ts
function toSummary(row: SubmissionRow): SubmissionSummary {
  return {
    id: row.id,
    targetKind: row.targetKind,
    targetId: row.targetId,
    language: row.language,
    status: row.status,
    kind: row.kind,
    durationMs: row.durationMs,
    testCount: row.testCount,
    passedCount: row.passedCount,
    challenge: row.challenge,
    metrics: row.metrics,
    createdAt: row.createdAt.toISOString(),
  }
}

function toSubmission(row: SubmissionRow): Submission {
  return {
    ...toSummary(row),
    code: row.code,
    cases: row.cases,
    ...(row.error ? { error: row.error } : {}),
  }
}
```

- [ ] **Step 3: Make exercise deletion transactional**

In `apps/api/src/db/exercises.ts`, wrap the two deletes in `db.transaction`:

```ts
export async function deleteExercise(id: string): Promise<ExerciseOrigin | undefined> {
  return db.transaction(async (tx) => {
    await tx
      .delete(submissions)
      .where(and(eq(submissions.targetKind, 'exercise'), eq(submissions.targetId, id)))

    const [row] = await tx
      .delete(exercises)
      .where(eq(exercises.id, id))
      .returning({ origin: exercises.origin })

    return row?.origin
  })
}
```

Keep the existing route checks intact: unknown id is `404`, seed is `403`.

- [ ] **Step 4: Apply and inspect the migration**

Run `pnpm db:migrate`, then inspect `\d submissions`. Confirm the primary key,
`uuid` default, nullable `error`/`metrics`, non-null `challenge` default and the
target/created index.

- [ ] **Step 5: Run seed and typecheck**

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/db/schema.ts apps/api/src/db/submissions.ts \
  apps/api/src/db/exercises.ts apps/api/drizzle
git commit -m "feat: add the submissions table and repository"
```

---

### Task 3: Metrics provider contract and cognitive complexity

**Description:** Add the language-agnostic provider interface, the registry and the TypeScript cognitive-complexity implementation. Big O fields stay `unknown` until Task 4.

**Acceptance criteria:**
- [ ] `MetricsProvider` has `id`, `version` and `analyze(code)`.
- [ ] The registry selects a provider by language and returns `undefined` for unknown languages.
- [ ] The TypeScript provider parses with `ts.createSourceFile` and returns `provider: 'typescript'`, `version: 1`.
- [ ] Cognitive complexity counts branches, loops, `catch`, logical sequences, recursion and nesting.
- [ ] Top-level code is scored as a synthetic scope.
- [ ] The reported score is the maximum scope score, not the sum.
- [ ] Levels are `low` 0–5, `medium` 6–15 and `high` 16+.
- [ ] Tests cover a simple `if`, nested loops, `else if`, a logical sequence, direct recursion, multiple functions and threshold boundaries.
- [ ] Estimated time/space are `unknown` placeholders in this task.

**Verification:**
- [ ] `pnpm vitest run apps/api/src/metrics/typescript.test.ts`
- [ ] `pnpm typecheck`

**Dependencies:** Task 1

**Files likely touched:**
- Create: `apps/api/src/metrics/types.ts`
- Create: `apps/api/src/metrics/registry.ts`
- Create: `apps/api/src/metrics/typescript.ts`
- Create: `apps/api/src/metrics/typescript.test.ts`

**Estimated scope:** Medium

**Interfaces:**

```ts
// apps/api/src/metrics/types.ts
import type { SubmissionMetrics } from '@ts-dojo/shared'

export interface MetricsProvider {
  readonly id: string
  readonly version: number
  analyze(code: string): SubmissionMetrics | null
}
```

```ts
// apps/api/src/metrics/registry.ts
export function getMetricsProvider(language: string): MetricsProvider | undefined
```

```ts
// apps/api/src/metrics/typescript.ts
export const typescriptMetricsProvider: MetricsProvider
```

**Algorithm notes:**

- Parse with `ts.createSourceFile('submission.ts', code, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS)`.
- Walk the AST with a function/scope stack. Each function and the top-level file
  get a score.
- Increment `+1` for `if`, `else`, `else if`, conditional expressions, `switch`,
  loops, `catch`, labelled `break` and labelled `continue`.
- Add the current nesting depth for each nested counted structure.
- Count one increment per sequence of `&&`, `||` or `??`, not one per operator.
- Detect direct recursion by comparing a call's callee name with the current
  function name; add `+1` once per recursive function.
- Return the maximum scope score.

- [ ] **Step 1: Write the failing cognitive tests**

Use fixtures with unambiguous scores:

```ts
it('scores a simple branch', () => {
  expect(analyze('function f(x: number) { if (x > 0) return 1; return 0 }')
    .cognitiveComplexity).toBe(1)
})

it('adds nesting for nested structures', () => {
  const code = `
    function f(xs: number[]) {
      for (const x of xs) {
        if (x > 0) {
          while (x > 1) { break }
        }
      }
    }
  `
  expect(analyze(code).cognitiveComplexity).toBe(6)
})

it('counts one logical sequence', () => {
  expect(analyze('function f(a: boolean, b: boolean, c: boolean) { return a && b && c }')
    .cognitiveComplexity).toBe(1)
})

it('adds one for direct recursion', () => {
  expect(analyze('function f(n: number) { return n <= 1 ? 1 : n * f(n - 1) }')
    .cognitiveComplexity).toBe(2)
})

it('reports the maximum scope, not the sum', () => {
  const code = `
    function a(x: number) { if (x) return 1; return 0 }
    function b(x: number, y: number) {
      if (x) { if (y) { return 1 } }
      return 0
    }
  `
  expect(analyze(code).cognitiveComplexity).toBe(3)
})

it('scores top-level code as a scope', () => {
  expect(analyze('if (true) { console.log("x") }').cognitiveComplexity).toBe(1)
})
```

Add boundary tests for `levelFor(5) === 'low'`, `levelFor(6) === 'medium'`,
`levelFor(15) === 'medium'` and `levelFor(16) === 'high'`.

- [ ] **Step 2: Implement the provider**

Keep the AST walker in `typescript.ts` for now. Use `ts.isIfStatement`,
`ts.isForStatement`, `ts.isForOfStatement`, `ts.isForInStatement`,
`ts.isWhileStatement`, `ts.isDoStatement`, `ts.isSwitchStatement`,
`ts.isCatchClause`, `ts.isConditionalExpression` and `ts.isBinaryExpression`.

- [ ] **Step 3: Add the registry**

```ts
const PROVIDERS: readonly MetricsProvider[] = [typescriptMetricsProvider]

export function getMetricsProvider(language: string): MetricsProvider | undefined {
  return PROVIDERS.find((provider) => provider.id === language)
}
```

- [ ] **Step 4: Run the focused tests and typecheck**

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/metrics
git commit -m "feat: add the metrics provider and cognitive complexity"
```

---

### Task 4: TypeScript estimated Big O

**Description:** Replace the `unknown` placeholders with the static time and space heuristics from the spec.

**Acceptance criteria:**
- [ ] Sequential statements keep the current class; nested loops multiply.
- [ ] One loop level is `O(n)`, two `O(n^2)`, three `O(n^3)`; deeper is `unknown`.
- [ ] A halving/doubling loop with a constant body is `O(log n)`.
- [ ] `.sort()` contributes `O(n log n)`.
- [ ] `.map`, `.filter`, `.reduce` and `.forEach` contribute `O(n)`; nesting multiplies.
- [ ] Single self-recursion is at least `O(n)`; two or more self-calls are `O(2^n)`.
- [ ] Recursion combined with loops is `unknown`.
- [ ] Space is `O(1)` for scalars, `O(n)` for input-sized collections or recursion, `O(n^2)` for nested collections/matrices.
- [ ] Unrecognized dynamic constructs and `eval` yield `unknown`.
- [ ] Tests cover each rule and the `unknown` fallback.

**Verification:**
- [ ] `pnpm vitest run apps/api/src/metrics/big-o.test.ts apps/api/src/metrics/typescript.test.ts`
- [ ] `pnpm typecheck`

**Dependencies:** Task 3

**Files likely touched:**
- Create: `apps/api/src/metrics/big-o.ts`
- Create: `apps/api/src/metrics/big-o.test.ts`
- Modify: `apps/api/src/metrics/typescript.ts`

**Estimated scope:** Medium

**Interfaces:**

```ts
export interface BigOEstimate {
  time: ComplexityClass
  space: ComplexityClass
}

export function estimateBigO(sourceFile: ts.SourceFile): BigOEstimate
```

**Algorithm notes:**

- Track loop nesting depth and the current multiplier.
- A loop adds one `n` factor; nested loops multiply.
- Detect `.sort()` on a call expression; use `O(n log n)`.
- Treat known array traversals as one `n` factor and recurse into their callbacks.
- Detect self-recursive functions and count self-calls: one → `O(n)`, two or
  more → `O(2^n)`. If a recursive function also contains a loop, return
  `unknown`.
- Space: a collection literal or `new Map`/`new Set`/array allocation adds one
  `n` factor; nested collection literals add two. Recursion adds `O(n)`.
- If a rule conflicts, the combination falls outside the supported class union
  (for example `sort` inside a nested loop), or the AST uses `eval`, return
  `unknown` for the affected dimension.

- [ ] **Step 1: Write the failing Big O tests**

Cover at least:

```ts
expect(analyze('function f(xs: number[]) { for (const x of xs) {} }').estimatedTime).toBe('O(n)')
expect(analyze('function f(xs: number[]) { for (const x of xs) { for (const y of xs) {} } }').estimatedTime).toBe('O(n^2)')
expect(analyze('function f(xs: number[]) { return xs.sort() }').estimatedTime).toBe('O(n log n)')
expect(analyze('function f(n: number) { return n <= 1 ? 1 : n * f(n - 1) }').estimatedTime).toBe('O(n)')
expect(analyze('function f(n: number) { return n <= 1 ? 1 : f(n - 1) + f(n - 2) }').estimatedTime).toBe('O(2^n)')
expect(analyze('function f() { eval("1") }').estimatedTime).toBe('unknown')
```

Also test space for `O(1)`, `O(n)` and `O(n^2)`.

- [ ] **Step 2: Implement `estimateBigO`**

Keep it pure and source-file based. Do not execute code.

- [ ] **Step 3: Wire it into the TypeScript provider**

Replace the placeholder fields with the estimate.

- [ ] **Step 4: Run the focused tests and typecheck**

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/metrics
git commit -m "feat: estimate TypeScript time and space complexity"
```

---

### Task 5: Submit service and POST endpoint

**Description:** Build the immutable submission record, wire metrics and Challenge redaction, and add `POST /api/exercises/:id/submissions`.

**Acceptance criteria:**
- [ ] `buildSubmissionRecord` computes status, kind, cases, test count, passed count, duration, error, challenge flag and metrics.
- [ ] The service applies `applyChallenge` before building the record when `challenge` is true.
- [ ] A failed Challenge submission stores redacted cases; a passing one stores the full result.
- [ ] A non-`ok` result stores `metrics: null`.
- [ ] A provider failure stores `metrics: null` and does not fail the request.
- [ ] `POST /api/exercises/:id/submissions` returns `201` with a `Submission`.
- [ ] Unknown exercise returns `404`; invalid body returns `400`; Piston failure returns `502` and stores nothing.
- [ ] `POST` accepts the same `code` bounds as the run endpoint.

**Verification:**
- [ ] `pnpm vitest run apps/api/src/services/submissions.test.ts`
- [ ] `pnpm typecheck`
- [ ] Manual curl after Task 6's checkpoint.

**Dependencies:** Tasks 1, 2, 3, 4

**Files likely touched:**
- Modify: `apps/api/src/services/submissions.ts`
- Modify: `apps/api/src/services/submissions.test.ts`
- Create: `apps/api/src/schemas/submission.ts`
- Create: `apps/api/src/routes/submissions.ts`
- Modify: `apps/api/src/app.ts`

**Estimated scope:** Medium

**Service interface:**

```ts
export interface BuildSubmissionInput {
  targetKind: SubmissionTargetKind
  targetId: string
  language: string
  code: string
  challenge: boolean
  testCount: number
  result: RunResult
  metrics: SubmissionMetrics | null
}

export function buildSubmissionRecord(input: BuildSubmissionInput): NewSubmission
```

**Route shape:**

```ts
export const submissionRoutes = new Elysia({ prefix: '/api' })
  .post(
    '/exercises/:id/submissions',
    async ({ params, body, set }) => {
      const exercise = await getExerciseRecord(params.id)
      if (!exercise) throw notFound(`The exercise "${params.id}" does not exist.`)

      const raw = await runExercise(
        { language: exercise.language, entry: exercise.entry, tests: exercise.tests },
        body.code,
      )
      const result = body.challenge ? applyChallenge(raw) : raw
      const metrics =
        result.kind === 'ok' ? analyzeSubmission(exercise.language, body.code) : null

      const saved = await createSubmission(
        buildSubmissionRecord({
          targetKind: 'exercise',
          targetId: exercise.id,
          language: exercise.language,
          code: body.code,
          challenge: Boolean(body.challenge),
          testCount: exercise.tests.length,
          result,
          metrics,
        }),
      )

      set.status = 201
      return saved
    },
    { params: idParamsSchema, body: submissionBodySchema },
  )
```

- [ ] **Step 1: Extend the service tests**

Add cases for pass, fail, compile error, timeout, worker error, zero cases,
Challenge redaction, test/passed counts and metrics null.

- [ ] **Step 2: Implement `buildSubmissionRecord`**

It must not mutate the input. It must strip `revealed` because that is a run
concern, not a stored field.

- [ ] **Step 3: Add `analyzeSubmission`**

```ts
export function analyzeSubmission(
  language: string,
  code: string,
): SubmissionMetrics | null {
  const provider = getMetricsProvider(language)
  if (!provider) return null
  try {
    return provider.analyze(code)
  } catch (error) {
    console.error('Metrics analysis failed', error)
    return null
  }
}
```

- [ ] **Step 4: Add the request schema and route**

Reuse the run body shape (`code` 1–100,000, optional `challenge`) and
`idParamsSchema`. Register `submissionRoutes` in `app.ts` after the exercise
routes.

- [ ] **Step 5: Run the focused tests and typecheck**

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/services/submissions.ts apps/api/src/services/submissions.test.ts \
  apps/api/src/schemas/submission.ts apps/api/src/routes/submissions.ts apps/api/src/app.ts
git commit -m "feat: persist submitted exercise solutions"
```

---

### Task 6: History list, detail and clear endpoints

**Description:** Add the read and clear endpoints used by the history panel.

**Acceptance criteria:**
- [ ] `GET /api/exercises/:id/submissions` returns `SubmissionPage` with newest first.
- [ ] `limit` defaults to 50 and is clamped or rejected outside 1–200; `offset` is at least 0.
- [ ] The list returns `404` for an unknown exercise.
- [ ] `GET /api/submissions/:id` returns a full `Submission` or `404`.
- [ ] `DELETE /api/exercises/:id/submissions` returns `204` and is idempotent.
- [ ] Clear deletes only the requested exercise target.
- [ ] The OpenAPI document includes the new endpoints.

**Verification:**
- [ ] `pnpm typecheck`
- [ ] `pnpm test`
- [ ] Manual curl in the API checkpoint.

**Dependencies:** Task 5

**Files likely touched:**
- Modify: `apps/api/src/routes/submissions.ts`
- Modify: `apps/api/src/schemas/submission.ts`
- Modify: `apps/api/src/db/submissions.ts` if a query helper is needed

**Estimated scope:** Small

**Query schema:**

```ts
export const submissionListQuerySchema = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 200, default: 50 })),
  offset: t.Optional(t.Numeric({ minimum: 0, default: 0 })),
})
```

If Elysia's query coercion does not accept `t.Numeric`, use a validated string
schema and parse with `Number`; keep the same bounds and error shape.

- [ ] **Step 1: Add the list route**

Check the exercise first, then call `listSubmissionSummaries` and
`countSubmissions`. Return `{ items, total, limit, offset }`.

- [ ] **Step 2: Add the detail route**

`GET /api/submissions/:id` uses `getSubmission`; `404` when missing.

- [ ] **Step 3: Add the clear route**

Check the exercise, call `deleteSubmissionsForTarget('exercise', id)`, set
`204`, and return a `Response` with status 204.

- [ ] **Step 4: Run typecheck and tests**

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/routes/submissions.ts apps/api/src/schemas/submission.ts \
  apps/api/src/db/submissions.ts
git commit -m "feat: expose submission history endpoints"
```

---

### Checkpoint: API

- [ ] `pnpm test` passes.
- [ ] `pnpm typecheck` passes.
- [ ] `pnpm db:migrate` and `pnpm seed` apply on the local database.
- [ ] `POST /api/exercises/fizzbuzz/submissions` with a failing code returns
      `201` and stores a `failed` row.
- [ ] The same endpoint with the seed solution returns `201` and stores a
      `passed` row.
- [ ] `POST /api/exercises/fizzbuzz/run` does not change the submission count.
- [ ] `GET /api/exercises/fizzbuzz/submissions` returns newest first and the
      expected `total`.
- [ ] `GET /api/submissions/:id` returns the code and cases.
- [ ] `DELETE /api/exercises/fizzbuzz/submissions` clears the rows and returns
      `204`; a second call is still `204`.
- [ ] Create a temporary custom exercise, submit once, delete it, and confirm
      its submissions are gone.
- [ ] A Challenge failing submission stores no names, expected values or
      received values.
- [ ] Review the API surface with the human before starting the UI.

---

## Phase 2: Web history and submit flow

### Task 7: Web API client and line diff helper

**Description:** Add the typed client functions and the local diff utility the history panel needs.

**Acceptance criteria:**
- [ ] `createExerciseSubmission`, `listExerciseSubmissions`, `getSubmission` and `clearExerciseSubmissions` are added to `lib/api.ts`.
- [ ] All functions use `encodeURIComponent` for ids and the existing `request` helper.
- [ ] `diffLines(base, target)` returns `{ type: 'same' | 'added' | 'removed', text }[]`.
- [ ] Diff tests cover additions, removals, unchanged lines, empty files, identical files and a missing trailing newline.
- [ ] No new dependency is added.

**Verification:**
- [ ] `pnpm vitest run apps/web/src/lib/diff.test.ts`
- [ ] `pnpm typecheck`

**Dependencies:** Tasks 1, 6

**Files likely touched:**
- Modify: `apps/web/src/lib/api.ts`
- Create: `apps/web/src/lib/diff.ts`
- Create: `apps/web/src/lib/diff.test.ts`

**Estimated scope:** Small

**Client signatures:**

```ts
export function createExerciseSubmission(
  id: string,
  code: string,
  challenge = false,
): Promise<Submission>

export function listExerciseSubmissions(
  id: string,
  options: { limit?: number; offset?: number } = {},
): Promise<SubmissionPage>

export function getSubmission(id: string): Promise<Submission>

export function clearExerciseSubmissions(id: string): Promise<void>
```

**Diff signature:**

```ts
export type DiffLineType = 'same' | 'added' | 'removed'

export interface DiffLine {
  type: DiffLineType
  text: string
}

export function diffLines(base: string, target: string): DiffLine[]
```

- [ ] **Step 1: Write the failing diff tests**

Use small line arrays and assert the exact sequence. Include a case where the
last line has no trailing newline.

- [ ] **Step 2: Implement the LCS line diff**

Split on `\n`, keep empty lines, and walk the LCS table to emit `same`,
`removed` and `added` lines. Do not add a dependency.

- [ ] **Step 3: Add the API client functions**

- [ ] **Step 4: Run the focused test and typecheck**

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/api.ts apps/web/src/lib/diff.ts apps/web/src/lib/diff.test.ts
git commit -m "feat: add the submission client and line diff"
```

---

### Task 8: Submit action in the exercise workspace

**Description:** Add the Submit button and hook path. Submit persists, updates the Results panel, marks solved on all green and surfaces errors. History is still not visible; Task 9 adds the panel.

**Acceptance criteria:**
- [ ] The toolbar has a **Submit solution** button next to **Run tests**.
- [ ] Submit uses the primary button variant; Run stays secondary.
- [ ] Run and Submit share one busy state; both are disabled while a request is in flight.
- [ ] Submit calls `createExerciseSubmission` with the current code and Challenge flag.
- [ ] The returned submission is converted to a `RunResult` and shown in Results.
- [ ] A passing submission marks the exercise solved and invalidates the router in Challenge mode.
- [ ] A failed submission does not change solved state.
- [ ] An API error is shown to the user; no history entry is implied.
- [ ] `Ctrl/Cmd + Enter` still runs tests.
- [ ] All new copy is in `i18n/en.ts`.

**Verification:**
- [ ] `pnpm typecheck`
- [ ] `pnpm build`
- [ ] Manual: submit a failing code, see Results and no solved badge; submit a
      passing code, see the solved badge.

**Dependencies:** Task 7

**Files likely touched:**
- Modify: `apps/web/src/hooks/use-exercise-runner.ts`
- Modify: `apps/web/src/components/ExerciseWorkspace/ExerciseWorkspace.tsx`
- Modify: `apps/web/src/components/ExerciseWorkspace/EditorToolbar.tsx`
- Modify: `apps/web/src/components/ExerciseWorkspace/EditorToolbar.module.css` or `ExerciseWorkspace.module.css`
- Modify: `apps/web/src/i18n/en.ts`

**Estimated scope:** Medium

**Hook shape:**

```ts
type RunMode = 'run' | 'submit'

interface UseExerciseRunnerResult {
  result: RunResult | null
  isRunning: boolean
  mode: RunMode | null
  error: string | null
  runTests: () => Promise<void>
  submitSolution: () => Promise<void>
  clearResult: () => void
}
```

**Submission-to-result mapping:**

```ts
function toRunResult(submission: Submission): RunResult {
  return {
    kind: submission.kind,
    cases: submission.cases,
    logs: [],
    durationMs: submission.durationMs,
    ...(submission.error ? { error: submission.error } : {}),
    ...(submission.challenge && submission.status === 'passed'
      ? { revealed: true }
      : {}),
  }
}
```

- [ ] **Step 1: Extend the hook**

Add `submitSolution`, a shared `isRunningRef`, a `mode` state and an `error`
state. Keep `markSolved` and the Challenge `router.invalidate()` on all green.
Use the same all-green predicate as Run.

- [ ] **Step 2: Add the toolbar button**

Add `onSubmit`, `isSubmitting` and `isRunning` props. Use the primary variant for
Submit and the ghost variant for Run. Disable both actions while busy. Show
`Submitting…` on the Submit button and `Running…` on Run.

- [ ] **Step 3: Wire the workspace**

Pass `onSubmit={() => void submitSolution()}` and render the error near the
toolbar or in the Results placeholder. Keep the existing `onRunStart` results
behaviour for both actions.

- [ ] **Step 4: Add i18n copy**

At minimum: `exercise.submit`, `exercise.submitting`, `exercise.submitError`.

- [ ] **Step 5: Run typecheck and build**

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/hooks/use-exercise-runner.ts \
  apps/web/src/components/ExerciseWorkspace apps/web/src/i18n/en.ts
git commit -m "feat: submit exercise solutions from the workspace"
```

---

### Task 9: Workspace panel state and History toggle

**Description:** Replace the results-only panel state with a Results/History choice. The History view is a titled shell until Task 10 adds the list.

**Acceptance criteria:**
- [ ] The toolbar has **Results** and **History** toggles.
- [ ] Only one right-hand panel is open at a time.
- [ ] The selected panel is persisted locally.
- [ ] Run and Submit open Results.
- [ ] History opens a titled panel with an empty state; no submission fetch happens yet.
- [ ] Switching between Results and History preserves the editor and results.
- [ ] All new copy is in `i18n/en.ts`.

**Verification:**
- [ ] `pnpm typecheck`
- [ ] `pnpm build`
- [ ] Manual: toggle Results and History, reload and confirm the selected panel
      is restored.

**Dependencies:** Task 8

**Files likely touched:**
- Create: `apps/web/src/hooks/use-workspace-panel.ts`
- Modify: `apps/web/src/components/ExerciseWorkspace/ExerciseWorkspace.tsx`
- Modify: `apps/web/src/components/ExerciseWorkspace/EditorToolbar.tsx`
- Modify: `apps/web/src/i18n/en.ts`
- Delete or reduce: `apps/web/src/hooks/use-results-panel.ts`

**Estimated scope:** Small

**Hook shape:**

```ts
type WorkspacePanel = 'results' | 'history' | null

export function useWorkspacePanel(): {
  panel: WorkspacePanel
  openResults: () => void
  openHistory: () => void
  toggleResults: () => void
  toggleHistory: () => void
  close: () => void
}
```

- [ ] **Step 1: Add the panel hook**

Persist the value under a new key such as `ts-dojo:workspace-panel`, with
`results` and `history` as the accepted values. Treat a missing value as
`results` only if the old `ts-dojo:results-open` key was `1`; otherwise start
closed.

- [ ] **Step 2: Wire the workspace and toolbar**

Replace `useResultsPanel` with `useWorkspacePanel`. Render `ResultsPanel` when
`panel === 'results'` and a small `History` section with a heading and empty
copy when `panel === 'history'`. Run/Submit call `openResults`.

- [ ] **Step 3: Add i18n copy**

Add the History title, show/hide labels and empty-state copy. The full list copy
arrives in Task 10 and the detail copy in Task 11.

- [ ] **Step 4: Run typecheck and build**

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/hooks/use-workspace-panel.ts \
  apps/web/src/components/ExerciseWorkspace apps/web/src/i18n/en.ts
git commit -m "feat: add the results and history panel switch"
```

---

### Task 10: History list and pagination

**Description:** Add the submissions hook and the history list with status, duration, metrics and **Load more**.

**Acceptance criteria:**
- [ ] History loads the first 50 items and appends older items with **Load more**.
- [ ] The list shows status, error kind, timestamp, duration, passed/test count and compact metrics.
- [ ] Empty, loading and error states are explicit and use i18n copy.
- [ ] The list is newest first.
- [ ] Selecting an item marks it with `aria-current` and keeps the selection when loading more.
- [ ] A stale response cannot overwrite a newer one.
- [ ] Switching to Results and back does not lose the list.

**Verification:**
- [ ] `pnpm typecheck`
- [ ] `pnpm build`
- [ ] Manual: open History, load more than 50 submissions, switch to Results
      and back, confirm the panel and selection survive.

**Dependencies:** Task 9

**Files likely touched:**
- Create: `apps/web/src/hooks/use-exercise-submissions.ts`
- Create: `apps/web/src/components/SubmissionHistory/SubmissionHistory.tsx`
- Create: `apps/web/src/components/SubmissionHistory/SubmissionHistory.module.css`
- Modify: `apps/web/src/components/ExerciseWorkspace/ExerciseWorkspace.tsx`
- Modify: `apps/web/src/i18n/en.ts`

**Estimated scope:** Medium

**Hook shape:**

```ts
export function useExerciseSubmissions(
  exerciseId: string,
  options: { enabled: boolean },
): {
  items: SubmissionSummary[]
  total: number
  isLoading: boolean
  isLoadingMore: boolean
  error: string | null
  hasMore: boolean
  selectedId: string | null
  select: (id: string) => void
  loadMore: () => Promise<void>
  refresh: () => Promise<void>
  clear: () => Promise<void>
}
```

- [ ] **Step 1: Add the submissions hook**

Fetch only when `enabled` is true. Keep a request id ref so a stale response
cannot overwrite a newer one. `loadMore` uses `offset = items.length`. `refresh`
resets to offset 0.

- [ ] **Step 2: Build the list**

Use a `<section aria-label>` with a header and a scrollable `<ul>`. Each row is a
button with the status text, timestamp, duration and metrics. Show a compact
`passed / testCount` line.

- [ ] **Step 3: Wire the component**

Render `SubmissionHistory` when `panel === 'history'` and pass the exercise id.
Keep the Results panel unchanged.

- [ ] **Step 4: Add i18n copy**

Add the list labels, status labels, runner error kinds, metrics labels, empty,
loading, error and **Load more** copy.

- [ ] **Step 5: Run typecheck and build**

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/hooks/use-exercise-submissions.ts \
  apps/web/src/components/SubmissionHistory \
  apps/web/src/components/ExerciseWorkspace/ExerciseWorkspace.tsx \
  apps/web/src/i18n/en.ts
git commit -m "feat: show the submission history list"
```

---

### Task 11: History detail, diff and restore

**Description:** Load one submission, show code/cases/metrics, compare it with an older baseline and restore it to the editor.

**Acceptance criteria:**
- [ ] Selecting a list item fetches `GET /api/submissions/:id`.
- [ ] The detail shows full code, cases, language, timestamp, duration and metrics.
- [ ] A Challenge failed submission shows the hidden-details copy; a passing one shows full cases.
- [ ] The diff defaults to the immediately previous submission and allows any older submission as baseline.
- [ ] The diff renders `-`/`+` lines with text labels, not colour alone.
- [ ] **Restore** asks for confirmation, replaces the editor code, clears results and closes History.
- [ ] Restore does not create a submission.
- [ ] The detail handles loading, 404 and request errors.

**Verification:**
- [ ] `pnpm typecheck`
- [ ] `pnpm build`
- [ ] Manual: select two submissions, switch baseline, restore one and confirm
      the editor content and no new history row.

**Dependencies:** Tasks 7, 10

**Files likely touched:**
- Modify: `apps/web/src/components/SubmissionHistory/SubmissionHistory.tsx`
- Modify: `apps/web/src/components/SubmissionHistory/SubmissionHistory.module.css`
- Modify: `apps/web/src/hooks/use-exercise-submissions.ts`
- Modify: `apps/web/src/components/ExerciseWorkspace/ExerciseWorkspace.tsx`
- Modify: `apps/web/src/i18n/en.ts`

**Estimated scope:** Medium

**Detail state:**

```ts
interface SubmissionDetailState {
  submission: Submission | null
  isLoading: boolean
  error: string | null
}
```

- [ ] **Step 1: Add detail fetching**

Cache details by id in the hook. When the selection changes, load the detail if
it is not cached.

- [ ] **Step 2: Render the detail**

Use `<pre>` for code and the existing case vocabulary. Show metrics with the
**Estimated** label and a `~` prefix for Big O. Show measured duration
separately.

- [ ] **Step 3: Add the baseline selector and diff**

The default baseline is the next older item in the newest-first list. The
selector lists only older submissions. Use `diffLines(baseline.code, selected.code)`.

- [ ] **Step 4: Add Restore**

Use `window.confirm` with i18n copy. Call the workspace's `onRestore(code)`,
clear the current result and close History.

- [ ] **Step 5: Add i18n copy**

Add detail labels, code/cases headings, diff labels, baseline copy, restore
confirmation and no-baseline copy.

- [ ] **Step 6: Run typecheck and build**

- [ ] **Step 7: Commit**

```bash
git add apps/web/src/components/SubmissionHistory \
  apps/web/src/hooks/use-exercise-submissions.ts \
  apps/web/src/components/ExerciseWorkspace/ExerciseWorkspace.tsx \
  apps/web/src/i18n/en.ts
git commit -m "feat: inspect, diff and restore submissions"
```

---

### Task 12: Clear history and deletion cascade

**Description:** Add Clear history and verify the custom-exercise deletion cascade end to end.

**Acceptance criteria:**
- [ ] **Clear history** asks for confirmation and calls `clearExerciseSubmissions`.
- [ ] The list and detail clear on success; the draft, solved state and Challenge flag stay unchanged.
- [ ] A failed clear shows an error and leaves the list intact.
- [ ] Deleting a custom exercise removes its submissions.
- [ ] Seed exercises still return `403` and keep their history.

**Verification:**
- [ ] `pnpm typecheck`
- [ ] `pnpm build`
- [ ] Manual: submit twice, clear history, confirm the list is empty and the
      solved badge remains; delete a custom exercise with history and confirm
      the rows are gone with psql.

**Dependencies:** Tasks 2, 11

**Files likely touched:**
- Modify: `apps/web/src/hooks/use-exercise-submissions.ts`
- Modify: `apps/web/src/components/SubmissionHistory/SubmissionHistory.tsx`
- Modify: `apps/web/src/i18n/en.ts`

**Estimated scope:** Small

- [ ] **Step 1: Add the clear action**

Use the existing confirm pattern. On success, reset `items`, `total`,
`selectedId` and the detail cache.

- [ ] **Step 2: Add the error state**

Keep the list and show the API message. Add a Retry action if the panel already
has one.

- [ ] **Step 3: Verify the cascade**

Create a temporary custom exercise, submit, delete it, then run:

```bash
docker exec ts-dojo-postgres-1 psql -U dojo_admin -d ts_dojo \
  -c "select count(*) from submissions where target_kind = 'exercise' and target_id = '<id>'"
```

Expected: `0`. Attempt to delete a seed exercise and confirm `403`.

- [ ] **Step 4: Run typecheck and build**

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/hooks/use-exercise-submissions.ts \
  apps/web/src/components/SubmissionHistory apps/web/src/i18n/en.ts
git commit -m "feat: clear exercise submission history"
```

---

### Checkpoint: UI

- [ ] `pnpm test`, `pnpm typecheck` and `pnpm build` pass.
- [ ] Submit a failing attempt; it appears at the top of History.
- [ ] Submit a passing attempt; it appears at the top and the exercise is solved.
- [ ] Run tests after a submission; the history count does not change.
- [ ] Load more than 50 submissions and confirm pagination and selection.
- [ ] Open a detail; confirm code, cases, duration and metrics.
- [ ] Diff two submissions and switch the baseline.
- [ ] Restore an old submission; confirm the editor changes and no new row appears.
- [ ] Clear history; confirm the list is empty and solved/draft remain.
- [ ] Challenge: fail a submission, confirm hidden details in history; pass one,
      confirm the full result is revealed.
- [ ] Delete a custom exercise and confirm its submissions are gone.
- [ ] Review the UI with the human before documentation.

---

## Phase 3: Documentation and final verification

### Task 13: Update the system spec, README and docs test

**Description:** Document the new table, endpoints, submit semantics, metrics and history UI, and make the documentation test enforce the key facts.

**Acceptance criteria:**
- [ ] `docs/SPEC.md` documents the `submissions` table, the four endpoints, Submit vs Run, Challenge redaction, history behaviour and metrics.
- [ ] `README.md` lists the new endpoints and the Submit/History feature.
- [ ] `apps/api/src/docs.test.ts` asserts the new endpoints and metrics vocabulary.
- [ ] `pnpm test` passes.

**Verification:**
- [ ] `pnpm test`
- [ ] Read the changed sections for consistency with the implementation.

**Dependencies:** Tasks 1-12

**Files likely touched:**
- Modify: `docs/SPEC.md`
- Modify: `README.md`
- Modify: `apps/api/src/docs.test.ts`

**Estimated scope:** Small

- [ ] **Step 1: Update `docs/SPEC.md`**

Add the submissions table to the data model, the four API rows, the Submit
behaviour, the history panel, the metrics contract and the deletion cascade.
Update the persistence section to say submissions are server-side while drafts
and solved stay local.

- [ ] **Step 2: Update `README.md`**

Add Submit/History to the feature list and the four endpoints to the API table.
Mention that metrics are estimated and TypeScript-only for now.

- [ ] **Step 3: Extend `docs.test.ts`**

Assert `submissions`, `POST /api/exercises/:id/submissions`,
`GET /api/exercises/:id/submissions`, `DELETE /api/exercises/:id/submissions`,
`GET /api/submissions/:id`, `cognitive complexity` and `estimated`.

- [ ] **Step 4: Run tests**

- [ ] **Step 5: Commit**

```bash
git add docs/SPEC.md README.md apps/api/src/docs.test.ts
git commit -m "docs: document submissions history and metrics"
```

---

### Task 14: End-to-end verification

**Description:** Run the full quality gates and the manual acceptance flow from the spec.

**Acceptance criteria:**
- [ ] `pnpm test`, `pnpm typecheck` and `pnpm build` pass.
- [ ] `pnpm db:generate` reports no pending schema change.
- [ ] `pnpm db:migrate` and `pnpm seed` apply on a clean database.
- [ ] Every success criterion in the spec is checked.
- [ ] `git status --short` shows only intended commits and no temporary files.

**Verification:**
- [ ] Full command run below.
- [ ] Manual API and UI checklist.
- [ ] `git log --oneline` shows the task commits.

**Dependencies:** Tasks 1-13

**Files likely touched:** None

**Estimated scope:** Small

- [ ] **Step 1: Run the full checks**

```bash
pnpm test
pnpm typecheck
pnpm build
pnpm db:generate
pnpm db:migrate
pnpm seed
```

Expected: all pass; `db:generate` says no schema changes; the migration and seed
apply cleanly.

- [ ] **Step 2: Verify Run does not write**

Count submissions for an exercise, run tests through the API, count again.
Expected: unchanged.

- [ ] **Step 3: Verify Submit writes both outcomes**

Submit a failing code and a passing code. Expected: two rows, statuses `failed`
and `passed`, with code, cases, duration, language and metrics.

- [ ] **Step 4: Verify metrics**

Confirm the passing row has a cognitive score/level and estimated time/space.
Confirm a compile-error submission has `metrics: null`. Confirm the UI labels
Big O as estimated and shows measured duration separately.

- [ ] **Step 5: Verify Challenge redaction**

Fail a Challenge submission, fetch its history detail and confirm no names,
expected values, received values or value-mismatch messages. Pass one and
confirm the full result is present.

- [ ] **Step 6: Verify history UI**

Open History, load more, select, diff, switch baseline, restore, clear. Confirm
the draft and solved state survive Clear history.

- [ ] **Step 7: Verify deletion**

Delete a custom exercise with submissions and confirm the rows are gone. Confirm
a seed exercise still returns `403`.

- [ ] **Step 8: Confirm the working tree**

```bash
git status --short
git log --oneline -15
```

Expected: clean tree; only the intended task commits.

---

## Checkpoint: Complete

- [ ] All spec success criteria are met.
- [ ] No new dependencies.
- [ ] No Run persistence.
- [ ] No Challenge leakage in failed history.
- [ ] Docs and tests are updated.
- [ ] The human has reviewed the complete flow.

---

## Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Static Big O is wrong for unusual code | Medium | Label it estimated, return `unknown` when unsure, keep the provider version and tests. |
| Cognitive complexity differs from Sonar | Low | Call it Sonar-like, define the increments in the spec and test the fixtures. |
| Challenge details leak through history | High | Redact before insert; store only the `applyChallenge` output; test failed and passing cases. |
| No foreign key allows orphan submissions | Medium | Delete in the same transaction; verify the cascade manually and keep a generic helper for puzzles. |
| Unbounded history grows the database | Low | Keep every submission as required; Clear history is the escape hatch; retention is deferred. |
| Metrics failure blocks a submission | High | Catch provider errors, log them and store `null`; never throw from analysis. |
| Double Submit creates duplicate rows | Medium | Share one busy state and disable both actions while a request is in flight. |
| Pagination loses selection | Low | Keep `selectedId` independent of the list array and cache details by id. |
| Migration fails on an existing database | High | Generate with Drizzle, apply locally, run seed, and keep the migration committed. |
| Route conflicts with `/exercises/:id` | Low | Register `/exercises/:id/submissions` as a distinct path and verify with curl. |

## Open Questions

None. The spec's approval resolved the defaults listed in section 15 of
`docs/superpowers/specs/2026-12-06-submissions-history-metrics-design.md`.
