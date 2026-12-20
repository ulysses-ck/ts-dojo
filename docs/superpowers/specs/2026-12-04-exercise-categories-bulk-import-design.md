# Exercise categories, bulk import, and the agent guide — design

## Intent

The catalog is growing past the point where level alone is enough to browse it.
Add a stable topic category to every exercise, let a person or an agent load a
batch of exercises in one operation, and give agents a single canonical guide
for producing valid exercise JSON.

## Goals

- Every exercise has exactly one category from a fixed taxonomy.
- The catalog can filter by category and every card shows its category.
- `POST /api/exercises/bulk` validates a batch and reports per-item results.
- The Add exercise dialog supports both single and bulk import, with progress
  and a result summary.
- `docs/AGENT-EXERCISE-GUIDE.md` is the canonical guide, linked from the
  authoring docs and served by the API.
- Existing rows are backfilled; old payloads without a category still work.

## Non-goals

- Multiple categories per exercise.
- Bulk upsert or editing existing rows.
- A category-management UI; the taxonomy is code.
- Editing exercises from the web UI (still API-only).
- Streaming progress from the server; the UI chunks requests instead.

## Decisions

- One primary category per exercise, plus the existing free-form `tags`.
- The catalog keeps its level sections and adds category filter chips.
- Bulk is partial-success: valid items are created, duplicates are skipped,
  failures are reported and do not roll back the rest.
- The bulk body accepts either `{ "exercises": [...] }` or a bare array.
- The API validates sequentially to keep Piston load predictable. The UI sends
  chunks of 10 so it can show progress and limit each request.
- A missing category falls back to `data-structures` for backward
  compatibility on creation. On `PUT`, an omitted category preserves the
  stored value instead of resetting it. The agent guide requires an explicit
  category.

## Taxonomy

The UI is English-only, so these labels go into `i18n/en.ts`. The Spanish
labels used in the conversation were translations, not product copy.

| Key | UI label | Use it for |
| --- | --- | --- |
| `control-flow` | Control flow | Loops, conditionals, ranges, accumulators. |
| `data-structures` | Data structures | Arrays, objects, sets, maps, stacks, matrices, flattening, grouping. |
| `strings` | Strings | Search, normalization, formatting, encoding, ciphers. |
| `functions` | Functions | Callbacks, composition, memoization, counters, higher-order functions. |
| `algorithms` | Algorithms | Searching, sorting, two pointers, dynamic programming, spiral traversal. |
| `math` | Math | Primes, GCD, factorial, Fibonacci, parity, absolute value, digit math. |
| `async` | Async | Promises, ordering, concurrency, pools. |
| `parsing` | Parsing | Query strings, user input, boolean parsing, error handling. |

`DEFAULT_CATEGORY` is `data-structures`, used only when a payload omits the
field. New content should always set it.

## Data model and migration

`Exercise`, `ExerciseRecord`, `ExerciseSummary`, and `ExerciseDetail` gain:

```ts
category: ExerciseCategory
```

The database gains `category text NOT NULL DEFAULT 'data-structures'`. The
Drizzle migration adds the column and then backfills the known ids with a
`CASE` mapping. Unknown ids keep the default, so a custom exercise added before
the upgrade is not lost.

Fresh installs do not depend on the backfill: the 12 checked-in seed files under
`exercises/` gain an explicit `category`. The migration mapping covers already
populated databases, including the custom rows that exist only in PostgreSQL.
The two sources must agree for the 12 shared ids.

Backfill mapping (all 67 rows present today):

- `control-flow`: `fizzbuzz`, `sum-range`, `range-array`
- `data-structures`: `chunk-array`, `deep-merge`, `flatten-array`, `group-by`,
  `sum-numbers`, `max-value`, `min-value`, `unique-values`, `array-average`,
  `count-occurrences`, `rotate-array`, `intersection`, `difference`,
  `zip-arrays`, `group-by-length`, `frequency-map`, `deep-flatten`, `unique-by`,
  `pluck`, `partition`, `valid-parentheses`
- `strings`: `count-vowels`, `repeat-text`, `slugify-title`, `reverse-text`,
  `is-palindrome`, `capitalize-words`, `truncate-text`, `slugify`, `is-anagram`,
  `longest-common-prefix`, `longest-word`, `caesar-cipher`,
  `run-length-encode`, `run-length-decode`, `count-words`
- `functions`: `memoize`, `once`, `counter`, `compose`, `pipe`
- `algorithms`: `binary-search`, `two-sum`, `linear-search`, `insertion-sort`,
  `merge-sorted`, `sort-by-key`, `matrix-spiral`, `word-break`, `rotate-matrix`,
  `two-sum-indices`
- `math`: `clamp-number`, `factorial`, `fibonacci`, `is-even`,
  `absolute-value`, `sum-digits`, `is-prime`, `greatest-common-divisor`
- `async`: `promise-pool`, `sequential-map`
- `parsing`: `parse-query-string`, `validate-user`, `parse-boolean`

## API

### Single exercise

`POST /api/exercises` and `PUT /api/exercises/:id` accept the new `category`
field. `parseExercise` validates it against the taxonomy and applies
`DEFAULT_CATEGORY` when absent. `PUT` merges the stored category into the body
before parsing when the field is absent, so an older client cannot silently
reset it. A test covers both the create default and the update preservation.

### Bulk endpoint

`POST /api/exercises/bulk`

Request:

```json
{ "exercises": [ /* exercise objects */ ] }
```

A bare array is also accepted. 1–100 items per request.

Response (HTTP 200 even when some items fail):

```ts
interface BulkExerciseResult {
  total: number
  created: ExerciseSummary[]
  skipped: { index: number; id: string; reason: 'exists' }[]
  failed: { index: number; id?: string; error: string; details: string[] }[]
}
```

Behavior per item:

1. Parse with `parseExercise`; a parse error is a `failed` item.
2. Check whether the id already exists; if so, add to `skipped` without
   spending Piston time.
3. Check the language.
4. Run the ingestion gate (`validateExercise`).
5. Create with `origin: 'custom'`; add the summary to `created`.

Items are processed in order. A failure does not stop the rest. A malformed
top-level body (not an array or `{ exercises }`, empty, or over 100 items)
returns 400.

### Agent guide endpoint

`GET /api/exercise-guide` returns the canonical guide as
`text/markdown; charset=utf-8`. It reads `docs/AGENT-EXERCISE-GUIDE.md` from the
repository; if the file is missing it returns 404 with a clear message. The
route is registered before `/exercises/:id` so the path can never be mistaken
for an exercise id.

## UI

### Catalog

- A `CategoryFilter` row above the level sections: an `All` chip plus one chip
  per category present in the catalog, each with a count and `aria-pressed`.
- The selected category filters the list before it is grouped by level.
- `ExerciseCard` shows a category badge in its top row next to the level badge.
- The filter is session state; it is not persisted.

### Add exercise dialog

- Two tabs: **Individual** and **Bulk**.
- Individual keeps the current behavior: one object, validate, create, open it.
- Bulk accepts a bare array or `{ exercises: [...] }`, splits the items into
  chunks of 10, calls the bulk endpoint per chunk, and updates a progress
  indicator after each chunk.
- When finished, the dialog stays open and shows `Created / Skipped / Failed`
  counts plus the failure details. Closing it invalidates the router so the
  catalog refreshes.
- The file picker limit rises to 2 MB for bulk.
- A **Guide** link opens `/api/exercise-guide` in a new tab.

## Agent guide

`docs/AGENT-EXERCISE-GUIDE.md` covers:

- When to use the guide and the one rule that matters: validate before adding.
- The full field table, including `category` and its taxonomy.
- Starter and solution rules (export the entry, starter throws, solution passes).
- Test recipes: `args`, `run` for callbacks and closures, `throws`, and
  `expected` for `undefined`.
- Bulk payload format and the response shape.
- The ingestion gate and what each rejection means.
- Common pitfalls and a final checklist.
- One complete minimal example.

`docs/AUTHORING.md` links to it and documents the bulk endpoint and category.
`examples/exercise.example.json` gains a `category`.

## Files touched

- `packages/shared/src/types.ts`, `parse-exercise.ts`, and tests.
- `apps/api/src/db/schema.ts` and a new Drizzle migration with the backfill.
- `apps/api/src/db/exercises.ts` for the category column.
- `apps/api/src/schemas/exercise.ts` for the category field.
- `apps/api/src/routes/exercises.ts` for bulk and the guide endpoint.
- A small bulk service/helper with tests.
- `apps/api/src/app.ts` only if route registration requires it.
- `apps/web/src/lib/api.ts` for `bulkCreateExercises` and guide URL.
- `apps/web/src/hooks/use-import-exercise.ts` and the dialog for tabs/bulk.
- `apps/web/src/routes/exercises/index.tsx`, `CategoryFilter`, `ExerciseCard`,
  `Tag` or a new `CategoryBadge`, and i18n.
- `docs/AGENT-EXERCISE-GUIDE.md`, `docs/AUTHORING.md`,
  `examples/exercise.example.json`, and the 12 `exercises/*.json` seed files.

## Verification

- `pnpm typecheck`, `pnpm test`, `pnpm build`.
- Run the migration against the local database and confirm all 67 rows have the
  expected category.
- Verify a fresh seed path: the 12 seed files carry their declared categories,
  so an empty database does not depend on the backfill.
- `PUT` without `category` preserves the stored category.
- API: post a bulk of three items (one valid, one duplicate, one invalid) and
  confirm `created`, `skipped`, and `failed` are reported correctly.
- API: `GET /api/exercise-guide` returns the guide.
- UI: filter by category, see the badge on cards, bulk import a small batch,
  and confirm the result summary and catalog refresh.

## Risks and deferred work

- The backfill mapping is a snapshot of today's catalog; future seed files must
  carry `category` themselves.
- Sequential validation makes a 100-item request slow. The UI chunking keeps
  each request bounded; server-side streaming is deferred.
- A category is inherently subjective for exercises that span topics; the
  taxonomy is the primary learning objective, and tags carry the rest.
