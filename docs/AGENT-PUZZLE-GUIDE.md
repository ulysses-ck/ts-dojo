# Robot puzzle authoring guide

This is the canonical guide for generating robot puzzle JSON for ts.dojo. A
puzzle is a deterministic, turn-based grid world: the learner writes a
TypeScript `main()` that calls the puzzle's actions and sensors, the server runs
it and replays the resulting action log, and the browser animates the trace on a
Canvas 2D board.

Always create or update a puzzle through the API so the ingestion gate runs.
Never edit PostgreSQL directly. The gate executes the reference solution (it
must pass every check) and the starter (it must fail at least one), so a broken
world or program never reaches the catalog.

## Quick start

| Goal | Request |
| --- | --- |
| List puzzles | `GET /api/puzzles` |
| Read one puzzle | `GET /api/puzzles/:id` |
| Add a puzzle | `POST /api/puzzles` with one puzzle object. |
| Replace a custom puzzle | `PUT /api/puzzles/:id` |
| Delete a custom puzzle | `DELETE /api/puzzles/:id` |
| Read this guide over HTTP | `GET /api/puzzle-guide` (Markdown). |

Use the API base URL configured for your local stack; the paths below are
relative to it. Puzzles created through the API are stored with
`origin: "custom"`. Seed puzzles are read-only through the API (`403` on update
and delete).

## Field reference

```json
{
  "id": "collect-the-key",
  "title": "Collect the key",
  "level": "beginner",
  "language": "typescript",
  "tags": ["loops", "sensors"],
  "summary": "Walk to the key, collect it, then reach the exit.",
  "statement": "Move the robot to the key, collect it, and reach the exit.",
  "starter": "export function main() {\n  // Your program here.\n}\n",
  "solution": "export function main() {\n  for (let step = 0; step < 3; step += 1) move()\n  turnRight()\n  move()\n  collect()\n  turnLeft()\n  for (let step = 0; step < 3; step += 1) move()\n  turnRight()\n  for (let step = 0; step < 3; step += 1) move()\n}\n",
  "hints": ["Turns are actions too: each one consumes a step."],
  "actions": ["move", "turnLeft", "turnRight", "collect"],
  "sensors": ["wallAhead", "objectHere", "atGoal", "position", "direction"],
  "stepLimit": 60,
  "rules": { "failOnCollision": false },
  "world": {
    "width": 7,
    "height": 5,
    "start": { "x": 0, "y": 0, "direction": "east" },
    "goal": { "x": 6, "y": 4 },
    "walls": [],
    "obstacles": [],
    "objects": [{ "id": "key", "label": "key", "x": 3, "y": 1, "required": true }]
  }
}
```

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string | yes | Lowercase letters, digits and dashes; primary key and URL segment. Must be new when creating. |
| `title` | string | yes | Shown in the catalog, sidebar and workspace. |
| `level` | `beginner` \| `intermediate` \| `advanced` | no | Defaults to `beginner`. The catalog groups by this. |
| `language` | string | no | Defaults to `typescript`. Only TypeScript is supported in V1. |
| `tags` | string[] | no | Short free-form labels displayed on cards. Defaults to `[]`. |
| `summary` | string | no | One line under the title. Defaults to `''`. |
| `statement` | string | yes | Markdown. |
| `starter` | string | yes | TypeScript program loaded into the editor. Must fail at least one check. |
| `solution` | string | yes | Reference program used by the ingestion gate. Must pass every check. |
| `hints` | string[] | no | Collapsible hints. Defaults to `[]`. |
| `actions` | string[] | yes | Non-empty, no duplicates. Only these are injected as globals. |
| `sensors` | string[] | yes | Non-empty, no duplicates. Only these are injected as globals. |
| `stepLimit` | integer | yes | 1–500. Every action consumes one step. |
| `rules` | object | no | `{ "failOnCollision"?: boolean }`; defaults to `{}`. |
| `world` | object | yes | Grid, start, goal, walls, obstacles and objects. |
| `order` | number | no | Sort hint; seed imports land after custom rows with no order. |

The parser is strict: an unknown field at any level is rejected.

### World fields

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `width` | integer | yes | Columns, 2–40. |
| `height` | integer | yes | Rows, 2–40. |
| `start` | object | yes | `{ x, y, direction }`. |
| `goal` | object | no | `{ x, y }`. Optional when a required object exists. |
| `walls` | point[] | no | Impassable cells. Defaults to `[]`. |
| `obstacles` | point[] | no | Impassable cells drawn as obstacles. Defaults to `[]`. |
| `objects` | object[] | no | Collectible objects. Defaults to `[]`. |

An object is `{ id, label?, x, y, required? }`. `label` defaults to the id and
is used in check names. `required` defaults to `true`; only required objects add
a check. Optional objects can be collected but do not affect success.

## Complete example: collect the key

This is the full seed file for `collect-the-key`. The robot starts at `(0, 0)`
facing east and must collect the key at `(3, 1)` before reaching the exit at
`(6, 4)`.

```json
{
  "id": "collect-the-key",
  "title": "Collect the key",
  "level": "intermediate",
  "language": "typescript",
  "tags": ["objects", "loops"],
  "summary": "Walk to the key, collect it, then reach the exit.",
  "statement": "The exit is locked. Move to the key, collect it, and then reach the exit to finish the puzzle.",
  "starter": "export function main() {\n  // Your program here.\n}\n",
  "solution": "export function main() {\n  for (let step = 0; step < 3; step += 1) move()\n  turnRight()\n  move()\n  collect()\n  turnLeft()\n  for (let step = 0; step < 3; step += 1) move()\n  turnRight()\n  for (let step = 0; step < 3; step += 1) move()\n}\n",
  "hints": [
    "Turns are actions too: each one consumes a step.",
    "Reach the key before collecting it."
  ],
  "actions": ["move", "turnLeft", "turnRight", "collect"],
  "sensors": ["wallAhead", "objectHere", "atGoal", "position", "direction"],
  "stepLimit": 60,
  "rules": {},
  "world": {
    "width": 7,
    "height": 5,
    "start": { "x": 0, "y": 0, "direction": "east" },
    "goal": { "x": 6, "y": 4 },
    "walls": [],
    "obstacles": [],
    "objects": [{ "id": "key", "label": "key", "x": 3, "y": 1, "required": true }]
  }
}
```

## Coordinates and directions

- `x` is the column, `0` on the left.
- `y` is the row, `0` on the top.
- `north` is `y - 1`, `east` is `x + 1`, `south` is `y + 1`, `west` is `x - 1`.
- `width` and `height` are integers from 2 to 40 inclusive.
- Every wall, obstacle, object, start and goal must be inside the grid.
- The outer boundary is not an implicit wall. `wallAhead()` treats a cell
  outside the grid as blocked, and the robot can never leave the grid.

## Validation rules

`parsePuzzle` is the single source of truth for defaults and cross-field rules.
The API applies it to seed files and to every `POST`/`PUT` payload. It rejects:

- a missing or malformed `id`, `title`, `statement`, `starter` or `solution`;
- an unsupported `language` (the API also checks its supported-language list);
- `width`/`height` outside 2–40, or non-integers;
- a start outside the grid, or on a wall or obstacle;
- a goal outside the grid, or on a wall or obstacle;
- a wall or obstacle outside the grid, duplicated, or sharing a cell with
  another wall or obstacle;
- a wall or obstacle on the start or goal;
- an object outside the grid, on a wall, obstacle or goal, with a duplicate id,
  with an invalid id, or sharing a cell with another object (objects may share
  the start cell);
- an unknown, duplicated or empty `actions`/`sensors` list;
- a `stepLimit` outside 1–500;
- a non-boolean `failOnCollision`;
- a puzzle with no goal and no required object (no success condition);
- a goal equal to the start cell;
- extra fields or wrongly typed fields.

## Program contract

The learner writes one exported function:

```ts
export function main() {
  // Calls the puzzle's actions and sensors directly; no imports.
}
```

The runner transpiles the code to CommonJS and injects only the allowed actions
and sensors as globals. There are no imports, no npm packages and no access to
the filesystem or network.

- A call to an action or sensor that the puzzle does not list is not defined and
  becomes a runtime error (`Program completed` with an error status).
- A missing `main` export is also a runtime error.
- A thrown error stops the program; the partial state is still checked.
- An infinite loop that never calls an action is stopped by the execution
  timeout and returns no trace.
- Console output is captured and capped at 200 lines, like exercises.

## Actions

Every action consumes exactly one step. If the step limit was already reached,
the call throws a step-limit error and the action is not applied or logged.

| Action | Signature | Semantics |
| --- | --- | --- |
| `move` | `move(): boolean` | Moves one cell forward. Returns `false` and records a blocked step if the target is a wall, an obstacle or outside the grid; the robot stays where it is. Returns `true` otherwise. |
| `turnLeft` | `turnLeft(): void` | Rotates 90° counter-clockwise: north → west → south → east → north. |
| `turnRight` | `turnRight(): void` | Rotates 90° clockwise: north → east → south → west → north. |
| `collect` | `collect(): string \| null` | Collects the object on the current cell and returns its id, or `null` when there is nothing to collect. |
| `wait` | `wait(): void` | Consumes a step without changing position, direction or objects. |

A blocked move increments the collision count. It does not stop the program by
itself.

## Sensors

Sensors are free: they consume no steps and never appear in the trace.

| Sensor | Signature | Semantics |
| --- | --- | --- |
| `wallAhead` | `wallAhead(): boolean` | `true` when the cell in front is outside the grid, a wall or an obstacle. |
| `objectHere` | `objectHere(): string \| null` | Id of the collectible object on the current cell, or `null`. |
| `atGoal` | `atGoal(): boolean` | `true` when the puzzle has a goal and the robot is on it. |
| `position` | `position(): { x: number; y: number }` | A copy of the current position. |
| `direction` | `direction(): Direction` | The current direction. |
| `stepsLeft` | `stepsLeft(): number` | `stepLimit - actionsApplied`, never below 0. |

## Checks and success

For a program that stops normally or hits the step limit, the server emits these
checks, in order:

1. **Reach the goal** — only when the world has a goal.
2. **Collect `<label>`** — one per required object, in world order.
3. **Avoid obstacles** — only when `failOnCollision` is true.
4. **Finish within `<N>` steps** — always; fails only when the program tried to
   act after the step limit.

A runtime error (missing `main`, a thrown error, a disallowed call) appends:

5. **Program completed** — status `error` with the message.

The success checks are evaluated on the partial state, so the learner sees how
far the program got. A compile error, timeout or worker error returns no checks
and no trace.

The base check count is:

```text
checkCount =
  (goal ? 1 : 0) +
  requiredObjects +
  (failOnCollision ? 1 : 0) +
  1
```

Check names are English result data, like exercise test names. Each check has
`durationMs: 0`; the UI shows the measured total run duration separately.

A puzzle is solved only when the result is `kind: 'ok'`, has at least one check
and every check passes. Run and Submit both use this all-green predicate; a
failed attempt never changes solved state.

## Step limit

- Applying exactly `stepLimit` actions and returning is a normal completion. The
  step-limit check passes.
- Attempting an action after the limit throws. The engine records
  `stop: 'step-limit'` even if the learner catches the error, the action log
  holds exactly `stepLimit` actions and the step-limit check fails.
- A program that loops without calling actions is stopped by the wall clock and
  returns a timeout with no trace.

## Ingestion gate

`POST /api/puzzles` and `PUT /api/puzzles/:id` run the same gate before storing
anything:

1. The payload is parsed and normalized; cross-field rules run first.
2. The language must be supported.
3. The reference `solution` runs. It must be `kind: 'ok'` and every check must
   pass, otherwise the request fails with `400` and the failing checks.
4. The `starter` runs. If it passes every check, the request fails with `400`
   because the puzzle is already solved. A compile error, timeout or worker
   error from the starter counts as a failing starter.

If the execution service is unavailable, the request returns `502` and stores
nothing. `pnpm seed` applies the same content gate to every seed file with a
local runner, so seeding does not need the execution service; the API still
does.

## Collision rule

A move is blocked when the target cell is outside the grid, a wall or an
obstacle. The robot stays in place, the step is consumed and the trace frame
carries `blocked: true`. Every blocked move increments the collision count.

- With `rules.failOnCollision` absent or `false`, collisions are allowed; the
  program can still pass every check.
- With `rules.failOnCollision: true`, the **Avoid obstacles** check fails if the
  collision count is not zero.

Use `failOnCollision` for mazes and precision puzzles; leave it off when bumping
into a wall is a valid way to sense the world.

## Execution, trace and persistence

- Learner code is transpiled by the API and executed **only in Piston**. It
  never runs in the API process or the browser.
- The sandbox returns an action log. The API validates that log (known actions,
  allowed actions, within the step limit) and replays it with the same engine to
  produce the authoritative trace and checks. A forged or oversized log is
  rejected without a trace.
- The trace is the state after each action: `{ index, action, x, y, direction,
  blocked?, collected? }`. The initial board is the world's `start` and is not a
  trace step. The client removes collected objects as it replays.
- **The trace is ephemeral in V1.** Run and Submit return it so the board can
  animate the attempt just made, but it is not stored in history. History detail
  shows the code, checks and duration and notes that old traces cannot be
  replayed.
- `POST /api/puzzles/:id/run` never writes. `POST
  /api/puzzles/:id/submissions` re-executes and stores an immutable submission,
  including failed attempts, with `metrics: null` and `challenge: false`.
- An all-green Run or Submit marks the puzzle solved in the browser's local
  progress store; history and solved state are independent.

## API reference

| Method | Path | Response |
| --- | --- | --- |
| `GET` | `/api/puzzles` | `PuzzleSummary[]`; no worlds, solutions or programs. |
| `GET` | `/api/puzzles/:id` | `PuzzleDetail` including statement, starter, world and solution; `404` if missing. |
| `POST` | `/api/puzzles` | `PuzzleDetail`, `201`; validates with the ingestion gate and stores `origin: "custom"`. |
| `PUT` | `/api/puzzles/:id` | `PuzzleDetail`; re-validates; `403` for seed rows; the `id` cannot change. |
| `DELETE` | `/api/puzzles/:id` | `204`; `403` for seed rows; deletes the puzzle and its submissions in one transaction. |
| `POST` | `/api/puzzles/:id/run` | `PuzzleRunResult` (`{ kind, cases, logs, durationMs, error?, trace }`); ephemeral. |
| `POST` | `/api/puzzles/:id/submissions` | `PuzzleSubmitResponse` (`{ submission, trace }`), `201`; persists. |
| `GET` | `/api/puzzles/:id/submissions` | `SubmissionPage`; newest first; `limit` 1–200 (default 50), `offset` ≥ 0. |
| `DELETE` | `/api/puzzles/:id/submissions` | `204`; idempotent; `404` when the puzzle does not exist. |
| `GET` | `/api/puzzle-guide` | This guide as `text/markdown`; `404` when missing. |

Run and Submit accept `{ "code": string }` with 1–100,000 characters and no
`challenge` field. Errors use `{ error, details? }` with `400`, `403`, `404` or
`502` as appropriate. Submission history for a custom puzzle cascades when the
puzzle is deleted; seed puzzles are protected.

The web app has no visual level editor and no puzzle import dialog in V1. Author
puzzles as JSON files under the repository's `puzzles/` directory for seeds, or
send the same JSON to the API for custom puzzles.
