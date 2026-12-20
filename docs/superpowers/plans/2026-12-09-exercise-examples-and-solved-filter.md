# Exercise Examples and Solved Catalog Filter — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a validated `examples` array to the exercise contract and render it as an Input/Output block; dim solved exercise cards and add an All/Unsolved/Solved catalog filter.

**Architecture:** `@ts-dojo/shared` owns the example type and parser. PostgreSQL stores examples in a new `jsonb` column; the API maps it through the existing repository and returns it on the detail payload. The web app renders it inside `StatementPanel` and adds a pure `filterExercises` status option plus a small filter component.

**Tech Stack:** TypeScript, Elysia, Drizzle ORM/PostgreSQL, React 19, CSS Modules, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-exercise-examples-and-solved-filter-design.md`

## Global Constraints

- English only in code, comments and UI copy; UI strings go through `apps/web/src/i18n/en.ts`.
- No new dependencies.
- Tests stay on the server; never return `tests` to the browser.
- Database changes need a generated migration.
- `pnpm test`, `pnpm typecheck`, `pnpm build` and `pnpm seed` must pass.
- Existing rows stay readable: examples default to `[]` and the UI hides an empty block.

## Review Focus

- A payload with `examples: []` or an example missing `output` must be rejected with a field-specific message.
- Existing rows without the column value must deserialize to `[]`, never `undefined`.
- Long example inputs must wrap inside the statement panel instead of overflowing.
- Solved cards must remain keyboard-focusable and clickable while dimmed.
- Category and status filters compose; an empty intersection gets its own message.

---

### Task 1: Shared examples contract

**Files:**
- Modify: `packages/shared/src/types.ts`
- Modify: `packages/shared/src/parse-exercise.ts`
- Test: `packages/shared/src/parse-exercise.test.ts`

**Interfaces:**
- Produces: `export interface ExerciseExample { input: string; output: string }`
- Produces: `Exercise.examples: ExerciseExample[]`, `ExerciseDetail.examples: ExerciseExample[]`.
- Produces: `parseExercise` accepts `examples` (1–10 entries, non-empty input/output).

- [ ] **Step 1: Write failing parser tests**

Add to `parse-exercise.test.ts`:

```ts
const examples = [{ input: 'sample(1)', output: '2' }]

it('requires at least one example', () => {
  expect(() => parseExercise(baseExercise({ examples: [] }))).toThrow(/examples/)
  expect(() => parseExercise(baseExercise())).toThrow(/examples/)
})

it('requires input and output in every example', () => {
  expect(() => parseExercise(baseExercise({ examples: [{ input: 'x()' }] }))).toThrow(/output/)
  expect(() => parseExercise(baseExercise({ examples: [{ output: '1' }] }))).toThrow(/input/)
  expect(() => parseExercise(baseExercise({ examples: [{ input: ' ', output: '1' }] }))).toThrow(/input/)
})

it('parses examples in order', () => {
  expect(parseExercise(baseExercise({ examples })).examples).toEqual(examples)
})
```

Update `baseExercise` to include `examples`.

- [ ] **Step 2: Run the focused test and verify it fails**

Run: `pnpm vitest run packages/shared/src/parse-exercise.test.ts`
Expected: FAIL because `examples` is not parsed / required.

- [ ] **Step 3: Implement the type and parser**

In `types.ts`:

```ts
export interface ExerciseExample {
  /** Call or setup expression shown to the learner. */
  input: string
  /** Expected result for that input. */
  output: string
}
```

Add `examples: ExerciseExample[]` to `Exercise` and `ExerciseDetail`.

In `parse-exercise.ts`, read `examples` before the return:

```ts
const examplesRaw = input.examples
if (!Array.isArray(examplesRaw) || examplesRaw.length === 0) {
  throw new Error('The "examples" field must be an array with at least one example.')
}
if (examplesRaw.length > 10) {
  throw new Error('The "examples" field accepts at most 10 examples.')
}
const examples = examplesRaw.map((example, index) => parseExample(example, index))
```

`parseExample` requires an object; `input` and `output` must be strings whose
`trim()` is non-empty, otherwise throw mentioning the field and example number.

- [ ] **Step 4: Run the focused test and the shared package typecheck**

Run: `pnpm vitest run packages/shared/src/parse-exercise.test.ts && pnpm --filter @ts-dojo/shared typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/shared/src/types.ts packages/shared/src/parse-exercise.ts packages/shared/src/parse-exercise.test.ts
git commit -m "feat(shared): add structured exercise examples"
```

---

### Task 2: Persist and expose examples through the API

**Files:**
- Modify: `apps/api/src/db/schema.ts`
- Modify: `apps/api/src/db/exercises.ts`
- Modify: `apps/api/src/schemas/exercise.ts`
- Modify: `apps/api/src/routes/exercises.ts`
- Modify test fixtures: `apps/api/src/services/exercise-update.test.ts`, `apps/api/src/services/bulk-exercises.test.ts`, `apps/api/src/routes/submissions-http.test.ts`
- Create: generated migration under `apps/api/drizzle/`

**Interfaces:**
- Consumes: `ExerciseExample` and `Exercise.examples` from Task 1.
- Produces: `exercises.examples` `jsonb` column, default `[]`.
- Produces: `GET /api/exercises/:id` includes `examples`.

- [ ] **Step 1: Add the Drizzle column**

In `schema.ts`:

```ts
examples: jsonb('examples').$type<ExerciseExample[]>().notNull().default(sql`'[]'::jsonb`),
```

Import the type.

- [ ] **Step 2: Generate the migration**

Run: `pnpm db:generate`
Expected: a new SQL migration adding `examples` with default `'[]'::jsonb`.

- [ ] **Step 3: Map examples in the repository**

In `exercises.ts`, include `examples` in `toInsert`, `toRecord`, `toDetail`
and the `updateExercise` set. `toRecord` uses `row.examples ?? []` so a row from
before the migration still normalizes.

- [ ] **Step 4: Update the API request schema**

In `schemas/exercise.ts`, add:

```ts
const exerciseExampleSchema = t.Object({
  input: t.String({ minLength: 1 }),
  output: t.String({ minLength: 1 }),
})
```

and `examples: t.Array(exerciseExampleSchema, { minItems: 1, maxItems: 10 })`.

- [ ] **Step 5: Include examples in the create/update response**

In `routes/exercises.ts` `summarize`, add `examples: record.examples`.

- [ ] **Step 6: Update test fixtures**

Add `examples: [{ input: 'fizzbuzz(1)', output: '["1"]' }]` (or an equivalent
valid pair) to every `ExerciseRecord` / raw exercise fixture that goes through
`parseExercise` or `ExerciseRecord`: `exercise-update.test.ts`,
`bulk-exercises.test.ts`, `submissions-http.test.ts`.

- [ ] **Step 7: Run the API suite and typecheck**

Run: `pnpm vitest run apps/api/src && pnpm --filter @ts-dojo/api typecheck`
Expected: PASS; the migration is present.

- [ ] **Step 8: Commit**

```bash
git add apps/api/src/db apps/api/src/schemas/exercise.ts apps/api/src/routes/exercises.ts apps/api/src/services/*.test.ts apps/api/src/routes/submissions-http.test.ts apps/api/drizzle
git commit -m "feat(api): persist exercise examples"
```

---

### Task 3: Seed content, template and guides

**Files:**
- Modify: `exercises/*.json` (12 files)
- Modify: `examples/exercise.example.json`
- Modify: `docs/AUTHORING.md`
- Modify: `docs/AGENT-EXERCISE-GUIDE.md`
- Modify: `docs/SPEC.md`
- Test: `apps/api/src/puzzles/seed.test.ts` (unchanged) and `apps/api/src/docs.test.ts`

**Interfaces:**
- Consumes: the `examples` contract from Task 1.

- [ ] **Step 1: Add examples to the template**

`examples/exercise.example.json` gets:

```json
"examples": [{ "input": "triple(4)", "output": "12" }],
```

Remove the duplicate `## Example` block from its `statement`.

- [ ] **Step 2: Add examples to all 12 seed files**

Use the values already documented in each statement, for example:

```json
"examples": [
  { "input": "binarySearch([1, 3, 5, 7, 9], 7)", "output": "3" },
  { "input": "binarySearch([1, 3, 5, 7, 9], 4)", "output": "-1" }
]
```

Remove the `## Example(s)` section from each seed `statement`; the structured
block replaces it.

- [ ] **Step 3: Update the authoring docs**

In `AUTHORING.md` and `AGENT-EXERCISE-GUIDE.md`, add `examples` to the field
table and a short section: 1–10 entries, non-empty `input` and `output`, rendered
as Input/Output cards, do not duplicate the example in `statement`.

In `SPEC.md`, add the column to the data model and the workspace behaviour.

- [ ] **Step 4: Run content tests**

Run: `pnpm vitest run apps/api/src/puzzles/seed.test.ts apps/api/src/docs.test.ts packages/shared/src/parse-exercise.test.ts`
Expected: PASS; every seed solution still passes the content gate.

- [ ] **Step 5: Commit**

```bash
git add exercises examples docs/AUTHORING.md docs/AGENT-EXERCISE-GUIDE.md docs/SPEC.md
git commit -m "docs(exercises): document structured examples"
```

---

### Task 4: Render Input/Output in the workspace

**Files:**
- Create: `apps/web/src/components/ExampleList/ExampleList.tsx`
- Create: `apps/web/src/components/ExampleList/ExampleList.module.css`
- Modify: `apps/web/src/components/StatementPanel/StatementPanel.tsx`
- Modify: `apps/web/src/i18n/en.ts`

**Interfaces:**
- Consumes: `ExerciseDetail.examples` and `ExerciseExample` from Task 1.

- [ ] **Step 1: Add i18n keys**

Under `exercise`: `examples: 'Examples'`, `input: 'Input'`, `output: 'Output'`.

- [ ] **Step 2: Create `ExampleList`**

Render a `<section>` labelled by its heading and a list of examples. Each item
shows a label + `<pre><code>` for the input, an arrow, and the output. Use
`example.input` / `example.output` as text, never as HTML.

- [ ] **Step 3: Add the CSS**

Grid `minmax(0, 1fr) auto minmax(0, 1fr)`; bordered surface; small uppercase
labels; input accent blue, output accent green; `overflow-wrap: anywhere`; below
640 px stack the cells and hide the arrow.

- [ ] **Step 4: Integrate into `StatementPanel`**

After the prose and before hints:

```tsx
{exercise.examples.length > 0 && <ExampleList examples={exercise.examples} />}
```

- [ ] **Step 5: Verify the web build**

Run: `pnpm typecheck && pnpm build`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/components/ExampleList apps/web/src/components/StatementPanel/StatementPanel.tsx apps/web/src/i18n/en.ts
git commit -m "feat(web): render exercise input and output examples"
```

---

### Task 5: Dim solved exercises and filter by status

**Files:**
- Modify: `apps/web/src/lib/catalog.ts`
- Test: `apps/web/src/lib/catalog.test.ts`
- Create: `apps/web/src/components/SolvedFilter/SolvedFilter.tsx`
- Create: `apps/web/src/components/SolvedFilter/SolvedFilter.module.css`
- Modify: `apps/web/src/routes/exercises/index.tsx`
- Modify: `apps/web/src/routes/exercises/index.module.css`
- Modify: `apps/web/src/components/ExerciseCard/ExerciseCard.module.css`
- Modify: `apps/web/src/i18n/en.ts`

**Interfaces:**
- Produces: `export type SolvedFilter = 'all' | 'unsolved' | 'solved'`.
- Produces: `filterExercises(exercises, category, status = 'all', solvedIds = new Set())`.
- Produces: `<SolvedFilter exercises={...} solvedIds={...} active={...} onChange={...} />`.

- [ ] **Step 1: Write failing filter tests**

Extend `catalog.test.ts` with solved ids and cases for:
`all` returns everything, `unsolved` excludes solved ids, `solved` keeps only
solved ids, and category + status intersect.

- [ ] **Step 2: Run the test and verify it fails**

Run: `pnpm vitest run apps/web/src/lib/catalog.test.ts`
Expected: FAIL because the status argument is ignored.

- [ ] **Step 3: Implement the filter**

Add the exported type and apply the status predicate after the category
predicate.

- [ ] **Step 4: Add the status filter component**

Render a `role="group"` with three chips and counts, reusing the visual language
of `CategoryFilter`. Labels: `All`, `Unsolved`, `Solved`. Add i18n keys
`statusFilter`, `allStatuses`, `unsolved`, and `emptyStatus`.

- [ ] **Step 5: Integrate into the catalog page**

Keep `activeCategory` and add `activeStatus`. Compose the filters, compute counts
from the full catalog + progress, render both filter components in a flex
wrapper, and show `emptyStatus` when the intersection is empty.

- [ ] **Step 6: Dim solved cards**

In `ExerciseCard.module.css`, target `.isSolved .title`, `.isSolved .summary`
and `.isSolved .footer` with reduced opacity and `filter: saturate(0.6)`;
restore with `.card:hover` and `.card:focus-within`. Keep the card clickable.

- [ ] **Step 7: Run the full web checks**

Run: `pnpm vitest run apps/web/src/lib/catalog.test.ts && pnpm typecheck && pnpm build`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/web/src/lib/catalog.ts apps/web/src/lib/catalog.test.ts apps/web/src/components/SolvedFilter apps/web/src/routes/exercises apps/web/src/components/ExerciseCard/ExerciseCard.module.css apps/web/src/i18n/en.ts
git commit -m "feat(web): filter solved exercises and quiet solved cards"
```

---

### Task 6: Final verification

- [ ] **Step 1: Run the whole suite**

Run: `pnpm test`
Expected: all tests pass.

- [ ] **Step 2: Typecheck, build and migration check**

Run: `pnpm typecheck && pnpm build && pnpm db:generate`
Expected: green; `db:generate` reports no further schema changes.

- [ ] **Step 3: Seed check**

Run: `pnpm seed`
Expected: existing rows untouched; a clean database would insert examples with
the seed rows.

- [ ] **Step 4: Live API check**

Create a temporary custom exercise with two examples through `POST
/api/exercises`, read it back, confirm `examples` round-trips, then delete it.

- [ ] **Step 5: Final commit if verification changed anything**

Commit only if a check required a fix.
