# Challenge mode

Challenge mode is a per-exercise, self-imposed blind solve. While it is on, the
workspace hides the test details and the reference solution so the exercise
cannot be solved by reading the expected values. Passing every case reveals
both, and the reveal is permanent for that browser.

It is not an assessment feature: there are no accounts, no scores and no
anti-cheat. It exists to stop accidental peeking, not to defend against the
person using the dojo.

## Behaviour

| | Normal mode | Challenge mode (unsolved) |
| --- | --- | --- |
| `GET /api/exercises/:id` | includes `solution` | omits `solution` |
| Run case names | real names | generic `Test 1`, `Test 2`, … |
| Run `expected` / `received` | returned | omitted |
| Failure message for a value mismatch | returned | omitted |
| Error message thrown by your own code | returned | returned |
| Statement and hints | visible | visible |
| Solution button | visible | hidden |
| All cases pass | solved | solved, details and solution revealed |

Once an exercise is solved, the reveal wins over the flag: everything is
visible even if challenge mode is still stored as on. The flag is not cleared,
so the preference survives if local progress is cleared later.

## API contract

### Detail

```
GET /api/exercises/:id?challenge=true
```

Returns the usual `ExerciseDetail` with `solution` removed. Tests were already
never included. The flag is a query parameter because the detail endpoint is a
`GET` and the web client is a single-page app.

### Run

```jsonc
POST /api/exercises/:id/run
{ "code": "…", "challenge": true }
```

The body is additive: clients that omit `challenge` keep the current behaviour.

When `challenge` is true and the run is `ok`:

- a case that passed becomes `{ status, durationMs }`;
- a case that failed becomes `{ status, durationMs }` — no `name`, `expected`,
  `received` or value-mismatch `message`;
- a case that errored keeps its `message`, because that text comes from the
  submitted code, not from the test definition;
- if every case passed, the response is returned unsanitized and gains
  `revealed: true`.

`compile-error`, `timeout` and `worker-error` responses are not sanitized: they
describe the submission, not the tests.

The server still loads the tests from PostgreSQL; `challenge` only controls what
is sent back.

## Data model

No database migration. The toggle is browser state, next to the draft and the
solved flag:

```
localStorage["ts-dojo:progress:v1"][exerciseId].challenge = true
```

Shared contract changes:

- `CaseResult.name` becomes optional (absent in a hidden challenge result).
- `RunRequest` gains `challenge?: boolean`.
- `RunResult` gains `revealed?: boolean`.

## Sanitization rules

The API applies one function after the runner parses the sandbox output:

1. If the result is not `ok`, return it unchanged.
2. If every case passed, return it unchanged with `revealed: true`.
3. Otherwise, rebuild each case with only `status`, `durationMs`, and the
   `message` of an `error` case.

Keeping only those fields means new test metadata cannot leak by accident when
`TestCase` grows.

## UI

- The editor toolbar gets a `Challenge` toggle with `aria-pressed`. It is
  disabled once the exercise is solved, with a title explaining the reveal.
- The route loader reads the stored flag and asks for the detail with
  `challenge=true` when the exercise is unsolved. Toggling writes the flag,
  clears the last result and invalidates the route so the detail is fetched
  again with or without the solution.
- The results panel renders `t.results.testNumber(index + 1)` when a case has no
  name, and shows a short note that details stay hidden until every case passes.
- When a challenge run passes, the workspace marks the exercise solved and
  invalidates the route, which fetches the detail again without the flag. The
  solution button reappears and the run result is already revealed.

## Non-goals

- **Optional test names.** Authors might want a test name that acts as a hint,
  or no name at all. That touches `TestCase`, `parseExercise`, the OpenAPI
  schema and the authoring docs; it is a separate change.
- **Sample cases.** There is no `example: true` marker and no pre-run preview of
  inputs. Normal mode already reveals every case after a run.
- **Server-side challenge state.** The flag stays in `localStorage`; there is no
  account or database row to attach it to.
- **Anti-cheat.** A determined user can call the API without the flag. The
  feature prevents accidental peeking.

## Verification

- Unit tests cover the sanitizer: hidden fields are removed, error messages
  survive, an all-pass run is revealed, and non-`ok` results are untouched.
- Manual check: toggle challenge on, run a failing submission and confirm the
  network response has no `expected`/`received`/`solution`; pass every case and
  confirm the details and the solution appear without a reload.
