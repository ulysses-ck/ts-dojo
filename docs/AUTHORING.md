# Authoring exercises

An exercise is a single JSON file. The same format works for both ingestion paths:

- **Repository content**: drop the file in `exercises/` and reload. The app seeds IndexedDB on startup; no index or config file to edit.
- **Runtime import**: use **Import exercise** on the catalog page and paste the JSON (or pick the file). It is validated and stored in that browser only.

Start from [`examples/exercise.example.json`](../examples/exercise.example.json) — the dialog's **Load template** button uses exactly that file.

## Shape

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string | yes | Lowercase letters, digits and dashes; also the URL segment (`/exercises/<id>`). |
| `title` | string | yes | Shown in the catalog and workspace. |
| `level` | `beginner` \| `intermediate` \| `advanced` | no | Defaults to `beginner`. |
| `tags` | string[] | no | Short labels, not translated. |
| `summary` | string | no | One line shown under the title. |
| `statement` | string | yes | Markdown. Rendered and sanitized in the workspace. |
| `entry` | string | yes | Exported function name the runner calls; valid JS identifier. |
| `starter` | string | yes | TypeScript source loaded into the editor. |
| `solution` | string | no | Enables the **Solution** button and lets `pnpm test` verify the exercise. |
| `hints` | string[] | no | Rendered inside a collapsible section. |
| `tests` | TestCase[] | yes | 1–100 cases. |
| `order` | number | no | Sort hint; built-in exercises use 1…N, imports land after. |

### Test cases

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

- The solution is transpiled to CommonJS; write normal TypeScript (`export function name(...)`), no imports.
- `args` must be JSON-serializable; functions cannot cross the worker boundary — use `run` instead.
- `run` is the body of an async function, so top-level `await` works. Both `solve` and the `entry` name are available. Its return value is compared with `expected`.
- Omit `expected` to accept `undefined`; JSON cannot express `undefined`, so a case with no `expected` expects `undefined`.
- Every run has a 4 second budget. Infinite loops produce a timeout, not a frozen page.
- `console.*` output is captured and displayed; it does not affect pass/fail.

## Workflow: add a repository exercise

```bash
# 1. Create the file (copy the example and edit)
cp examples/exercise.example.json exercises/my-kata.json

# 2. Validate content and runner behavior
pnpm test

# 3. Check types and the app build
pnpm typecheck
pnpm build

# 4. Reload the app: the seed fingerprint changed, so the exercise is upserted
pnpm dev
```

The test suite asserts, for every seed file, that:

- the JSON parses into a valid exercise;
- the reference solution passes all cases;
- the starter fails at least one case (so the exercise is not already solved).

If any of those fail, fix the content before committing.

## Workflow: import at runtime

1. Open `/exercises` and click **Import exercise**.
2. Paste JSON or choose a file (max 256 KB).
3. Click **Import**. The exercise is validated, stored in IndexedDB with `origin: "local"`, and opened.

Re-importing the same `id` replaces the previous local copy; ids that collide with repository exercises are rejected. Delete an imported exercise with the `×` button on its catalog card.

## Checklist for agents

- [ ] `id` is a new slug that does not collide with `exercises/*.json` or a previous import.
- [ ] `entry` matches the exported function in `starter` and `solution`.
- [ ] `starter` fails at least one case; `solution` passes every case.
- [ ] Test names are short and describe the behavior, not the implementation.
- [ ] Cases cover boundary values (empty input, zero, negatives, duplicates).
- [ ] `statement` explains the signature, the rules and one example.
- [ ] `pnpm test` and `pnpm typecheck` pass.
- [ ] No machine-specific paths, secrets or environment details are committed.

## Common pitfalls

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Could not find the exported function "x"` | `entry` mismatch, or the function is not exported | Export the function with the exact name in `entry`. |
| Case fails with a `ReferenceError` in `run` | Wrong function name or helper not defined | Use `solve(...)` or the `entry` name; define helpers inside `run`. |
| `args` case receives unexpected values | Arguments are structured-cloned JSON | Keep them plain data; use `run` for callbacks. |
| Exercise never appears | Invalid JSON or a validation error | Check the browser console and run `pnpm test`. |
| Seed changes do not apply | Fingerprint unchanged (identical content) or storage blocked | Edit content, reload; check storage permissions. |
