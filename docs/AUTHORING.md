# Authoring exercises

An exercise is a single JSON document. The same format works for both ingestion
paths:

- **Seed content**: put the file in `exercises/` and run `pnpm seed`. Missing ids
  are inserted; existing rows are never overwritten.
- **Runtime import**: use **Add exercise** on the catalog page, or call
  `POST /api/exercises`. The API validates it by execution and stores it in
  PostgreSQL with `origin: "custom"`.

Start from [`examples/exercise.example.json`](../examples/exercise.example.json)
— the dialog's **Load template** button uses exactly that file.

## Shape

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string | yes | Lowercase letters, digits and dashes; primary key and URL segment. |
| `title` | string | yes | Shown in the catalog and workspace. |
| `level` | `beginner` \| `intermediate` \| `advanced` | no | Defaults to `beginner`. |
| `language` | string | no | Runtime id; defaults to `typescript`. Only TypeScript is supported. |
| `tags` | string[] | no | Short labels, not translated. |
| `summary` | string | no | One line shown under the title. |
| `statement` | string | yes | Markdown. Rendered and sanitized in the workspace. |
| `entry` | string | yes | Exported function name the runner calls; valid JS identifier. |
| `starter` | string | yes | TypeScript source loaded into the editor. Must fail at least one case. |
| `solution` | string | yes | Reference solution used by the ingestion gate. Must pass every case. |
| `hints` | string[] | no | Rendered inside a collapsible section. |
| `tests` | TestCase[] | yes | 1–100 cases. |
| `order` | number | no | Sort hint; seed exercises use 1…N, imports land last. |

The seed parser applies defaults, so `language` becomes `typescript`, `level`
becomes `beginner`, and `tags`/`hints`/`summary` become empty values when omitted.

## Test cases

```jsonc
// 1. Call with JSON arguments and compare structurally.
{ "name": "n = 5", "args": [5], "expected": ["1", "2", "Fizz", "4", "Buzz"] }

// 2. Expect a throw; the string must appear in the message.
{ "name": "rejects empty input", "args": [""], "throws": "name" }

// 3. Custom logic: async body with `solve` and the entry name in scope.
{
  "name": "does not repeat calls",
  "run": "let n = 0\nconst f = memoize((x) => { n += 1; return x })\nf(1); f(1)\nreturn n",
  "expected": 1
}
```

Rules enforced by the runner:

- The solution is transpiled to CommonJS; write normal TypeScript
  (`export function name(...)`), no imports.
- `args` must be JSON-serializable; functions cannot cross the API boundary — use
  `run` instead.
- `run` is the body of an async function, so top-level `await` works. Both
  `solve` and the entry name are available. Its return value is compared with
  `expected`.
- Omit `expected` to accept `undefined`; JSON cannot express `undefined`.
- Each run has a budget of `RUN_TIMEOUT_MS` (5000 ms by default). Keep
  `PISTON_RUN_TIMEOUT` at least as large.
- `console.*` output is captured (last 200 lines) and shown separately. It does
  not affect pass/fail.
- Tests execute on Piston, not in the browser.

`name` is shown in normal mode and is the main clue a learner gets after a run,
so write it as a short behaviour description. In Challenge mode the API replaces
it with a generic `Test N` label and hides `expected`/`received` until every
case passes; see `docs/CHALLENGE-MODE.md`.

## Ingestion gate

`POST /api/exercises` and `PUT /api/exercises/:id` reject the exercise unless:

1. the payload is a valid exercise (parser and language check);
2. the reference solution passes every test case;
3. the starter fails at least one test case.

Rejections return `400` with one detail line per failing case. A duplicate id
returns `409`; seed rows return `403` for edits and deletes.

## Workflow: add a seed exercise

```bash
# 1. Create the file (copy the example and edit)
cp examples/exercise.example.json exercises/my-kata.json

# 2. Validate content and runner behavior
pnpm test

# 3. Check types and the web build
pnpm typecheck
pnpm build

# 4. Import missing rows
pnpm seed
```

`pnpm seed` applies migrations and inserts only ids that are not already in the
database. Once a seed row exists, the database is authoritative: editing the JSON
does not update that row. To replace it locally, either create a custom exercise
through the API, or reset the volumes and seed again:

```bash
docker compose down -v
docker compose up -d
pnpm seed
```

The `-v` flag destroys the local database. Use it only while developing content.

## Workflow: import at runtime

1. Open `/exercises` and click **Add exercise**.
2. Paste JSON or choose a file (max 256 KB).
3. Click **Validate and add**. The API runs the gate, stores the exercise with
   `origin: "custom"`, and opens it.

Custom exercises can be updated with `PUT /api/exercises/:id` (same gate) and
deleted with `DELETE /api/exercises/:id`. The current UI supports creating and
deleting; editing is available through the API and can be added to the dialog
later.

## Checklist for agents

- [ ] `id` is a new slug that does not collide with `exercises/*.json` or an
      existing custom exercise.
- [ ] `entry` matches the exported function in `starter` and `solution`.
- [ ] `starter` fails at least one case; `solution` passes every case.
- [ ] Test names are short and describe the behavior, not the implementation.
- [ ] Cases cover boundary values (empty input, zero, negatives, duplicates).
- [ ] `statement` explains the signature, the rules and one example.
- [ ] `pnpm test`, `pnpm typecheck`, `pnpm build` and `pnpm seed` pass.
- [ ] No machine-specific paths, secrets or environment details are committed.

## Common pitfalls

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Could not find the exported function "x"` | `entry` mismatch, or the function is not exported | Export the function with the exact name in `entry`. |
| Case fails with a `ReferenceError` in `run` | Wrong function name or helper not defined | Use `solve(...)` or the entry name; define helpers inside `run`. |
| `args` case receives unexpected values | Arguments are plain JSON | Keep them plain data; use `run` for callbacks. |
| Exercise never appears after `pnpm seed` | A row with that id already exists | Seed inserts missing ids only; use a new id or reset the local volumes. |
| `run_timeout cannot exceed the configured limit` | `RUN_TIMEOUT_MS` is larger than `PISTON_RUN_TIMEOUT` | Raise `PISTON_RUN_TIMEOUT` and recreate the Piston container. |
| The sandbox result could not be read | The program exceeded the output limit | Raise `PISTON_OUTPUT_MAX_SIZE`, or reduce console noise. |
| Exercise is rejected with "starter already passes" | The starter returns the right values | Leave a meaningful unimplemented path in the starter. |
