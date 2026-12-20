# Agent exercise guide

This is the canonical guide for generating exercise JSON for ts.dojo. Always
validate an exercise through the API before you call it done, and never edit
PostgreSQL directly: the API runs the ingestion gate (reference solution and
starter) that keeps broken content out of the catalog.

## Quick start

| Goal | Request |
| --- | --- |
| Add one exercise | `POST /api/exercises` with one exercise object. |
| Add a batch | `POST /api/exercises/bulk` with an array or `{ "exercises": [...] }`. |
| Read this guide over HTTP | `GET /api/exercise-guide` (Markdown). |

Use the API base URL configured for your local stack; the paths below are
relative to it. Every exercise is stored with `origin: "custom"` when created
through the API.

## Field reference

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string | yes | Lowercase letters, digits and dashes; primary key and URL segment. Must be new. |
| `title` | string | yes | Shown in the catalog and workspace. |
| `level` | `beginner` \| `intermediate` \| `advanced` | no | Defaults to `beginner`. |
| `category` | string | yes for new content | One of the eight keys below. Legacy payloads that omit it default to `data-structures`. |
| `language` | string | no | Runtime id; defaults to `typescript`. Only TypeScript is supported. |
| `tags` | string[] | no | Short free-form labels, not translated. |
| `summary` | string | no | One line shown under the title. |
| `statement` | string | yes | Markdown. Rendered and sanitized in the workspace. |
| `entry` | string | yes | Exported function name the runner calls; valid JavaScript identifier. |
| `starter` | string | yes | TypeScript source loaded into the editor. Must fail at least one case. |
| `solution` | string | yes | Reference solution used by the ingestion gate. Must pass every case. |
| `hints` | string[] | no | Rendered inside a collapsible section. |
| `examples` | ExerciseExample[] | yes | 1–10 `{ input, output }` pairs rendered as Input/Output cards. Do not repeat them in `statement`. |
| `tests` | TestCase[] | yes | 1–100 cases. |
| `order` | number | no | Sort hint; imports land after the seeds. |

## Category taxonomy

Pick the primary learning objective. Use `tags` for secondary topics.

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

## Authoring rules

- `entry` must match the exported function in both `starter` and `solution`.
- `starter` must be a real starting point that fails at least one case. A common
  pattern is to throw `new Error('Not implemented')`.
- `solution` must pass every case. The ingestion gate rejects the exercise
  otherwise.
- Write normal TypeScript with `export function name(...)`. The runner transpiles
  to CommonJS; no imports are available.
- Tests run on the server. `args` must be JSON-serializable; functions cannot
  cross the API boundary, so use `run` for callbacks and closures.
- `examples` must contain 1–10 pairs with non-empty `input` and `output`. The
  workspace renders them as Input/Output cards; keep them out of `statement`.
- Keep the statement focused: signature and rules. Worked examples live in
  `examples`.

## Test recipes

Call with JSON arguments and compare structurally:

```json
{ "name": "adds two numbers", "args": [2, 3], "expected": 5 }
```

Custom logic (callbacks, closures, counting calls):

```json
{
  "name": "does not repeat calls",
  "run": "let calls = 0\nconst f = memoize((x) => { calls += 1; return x })\nf(1); f(1)\nreturn calls",
  "expected": 1
}
```

Expect a throw; the string must appear in the error message:

```json
{ "name": "rejects an empty name", "args": [""], "throws": "name" }
```

Omit `expected` to accept `undefined`:

```json
{ "name": "returns undefined for a missing key", "args": ["missing"] }
```

`run` is the body of an async function, so top-level `await` works. Both `solve`
and the entry name are in scope.

## Bulk payload

Send 1–100 exercises in one request. Both shapes are accepted:

```json
{ "exercises": [ { "id": "one" }, { "id": "two" } ] }
```

```json
[ { "id": "one" }, { "id": "two" } ]
```

The response is always `200` when the top-level payload is valid, even if some
items fail:

```json
{
  "total": 3,
  "created": [ { "id": "one", "category": "math", "...": "..." } ],
  "skipped": [ { "index": 1, "id": "two", "reason": "exists" } ],
  "failed": [
    {
      "index": 2,
      "id": "three",
      "error": "The exercise is invalid.",
      "details": ["The \"category\" field must be one of: ..."]
    }
  ]
}
```

A malformed top-level body (not an array or `{ exercises }`, empty, or over 100
items) returns `400` and creates nothing.

## Ingestion gate

`POST /api/exercises`, `POST /api/exercises/bulk` and `PUT /api/exercises/:id`
reject an exercise unless:

1. the payload parses and the language is supported;
2. the reference solution passes every test case;
3. the starter fails at least one test case.

Duplicates are skipped, never overwritten. In a bulk request, each item is
validated independently: valid items are created, duplicates are reported as
`skipped`, and failures are reported as `failed` without rolling back the rest.

## Common pitfalls

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Could not find the exported function "x"` | `entry` mismatch or the function is not exported | Export the function with the exact name in `entry`. |
| A `run` case throws `ReferenceError` | Wrong function name or an undefined helper | Use `solve(...)` or the entry name; define helpers inside `run`. |
| `args` case receives unexpected values | Arguments are plain JSON | Keep them plain data; use `run` for callbacks. |
| `category` is rejected | The key is not in the taxonomy | Use one of the eight keys above. |
| Exercise is rejected with "starter already passes" | The starter already returns the right values | Leave a meaningful unimplemented path in the starter. |
| An id is reported as `skipped` | The id already exists | Choose a new id; bulk never upserts. |

## Checklist

- [ ] `id` is a new slug that does not collide with an existing exercise.
- [ ] `category` is one of the eight keys.
- [ ] `entry` matches the exported function in `starter` and `solution`.
- [ ] `starter` fails at least one case; `solution` passes every case.
- [ ] Test names describe behavior, not implementation.
- [ ] Cases cover boundary values (empty input, zero, negatives, duplicates).
- [ ] `examples` has 1–10 pairs with non-empty `input` and `output`, and is not
      duplicated inside `statement`.
- [ ] `statement` explains the signature and the rules.
- [ ] The payload was validated through the API, not by editing PostgreSQL.

## Complete example

```json
{
  "id": "double-number",
  "title": "Double a number",
  "level": "beginner",
  "category": "math",
  "tags": ["numbers"],
  "summary": "Return twice the input.",
  "statement": "Implement `doubleNumber(value)`.\n\n```ts\nexport function doubleNumber(value: number): number\n```",
  "entry": "doubleNumber",
  "starter": "export function doubleNumber(value: number): number {\n  throw new Error('Not implemented')\n}",
  "solution": "export function doubleNumber(value: number): number {\n  return value * 2\n}",
  "hints": ["Multiplication is all you need."],
  "examples": [
    { "input": "doubleNumber(4)", "output": "8" }
  ],
  "tests": [
    { "name": "doubles a positive number", "args": [4], "expected": 8 },
    { "name": "doubles zero", "args": [0], "expected": 0 },
    { "name": "doubles a negative number", "args": [-3], "expected": -6 }
  ]
}
```
