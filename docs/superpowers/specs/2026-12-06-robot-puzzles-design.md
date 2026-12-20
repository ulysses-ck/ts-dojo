# Spec: Robot puzzles — V1

Status: approved
Date: 2026-12-06
Module: `robot-puzzles`
Capability map: `docs/superpowers/specs/2026-12-06-submissions-and-puzzles-capability-map.md`
Intent: `docs/intent/2026-12-06-robot-puzzles.md`
Depends on: `submissions-history` (completed on `feat/submissions-history`)

## 1. Objective

Add a separate **Puzzles** section to ts.dojo. A puzzle is a deterministic,
turn-based grid world. The learner writes a complete TypeScript program that
calls pre-created actions and sensors; the server simulates the world, returns a
trace, and the browser replays it on a native Canvas 2D board.

Puzzles reuse the generic submission contract from `submissions-history`:
**Run** is ephemeral, **Submit** persists an immutable submission, and the
per-puzzle History panel lists, diffs, restores and clears submissions exactly
like exercises. Puzzle submissions store `metrics: null` in V1.

The exercise catalog, workspace and submission history must keep working
unchanged.

### User stories

- As the learner, I can browse a separate puzzle catalog grouped by difficulty.
- As the learner, I can open a puzzle, read its statement and allowed commands,
  and write a program in Monaco.
- As the learner, I can run the program and watch the robot replay the trace on
  a Canvas 2D board.
- As the learner, I can submit a failing or passing program and find it later in
  the puzzle's history.
- As the learner, I can see which checks passed (goal, required objects,
  collisions, step limit) and how long the run took.
- As the learner, I can restore code from history and clear the puzzle history
  without losing my draft or solved state.
- As the learner, I can see which puzzles are solved in the catalog and sidebar.
- As an agent, I can read the puzzle authoring guide and create a custom puzzle
  through the API; the API rejects a puzzle whose reference solution does not
  solve it or whose starter already does.

### Success

- `pnpm test`, `pnpm typecheck` and `pnpm build` pass.
- Seed content includes valid, solvable puzzles; the seed rejects an unsolvable
  one.
- A failing and a passing Run both animate a trace and write nothing.
- A failing and a passing Submit both persist a puzzle submission; only Submit
  writes.
- All-green Run or Submit marks the puzzle solved locally.
- History is newest first, paginated, diffable, restorable and clearable.
- The board is keyboard-accessible and has a text alternative; color is never
  the only signal.
- No new runtime or dev dependencies.

## 2. Decisions at a glance

- **Execution model: shared engine + API replay.** The world engine is a pure
  TypeScript module imported by the API and transpiled into the sandbox program.
  The sandbox executes the learner's `main()` with action/sensor bindings and
  returns an **action log**. The API replays that log with the same engine to
  produce the authoritative trace and checks.
- **Learner code never runs in the API process or the browser.** It runs in
  Piston for Run/Submit. The seed and tests use a separate child Node process
  for trusted reference content only.
- **Run is ephemeral; Submit persists.** Submit always re-executes. There is no
  run token or cache.
- **Puzzles reuse `submissions`.** The existing `target_kind = 'puzzle'` and the
  generic repository/history are used. There is no puzzle-specific history
  table.
- **The trace is ephemeral in V1.** Run and Submit return it so the board can
  animate the attempt just made. It is not stored in `submissions`; history
  detail shows code, checks and duration but cannot replay an old trace. Adding
  a stored trace is a later schema change, not part of V1.
- **Puzzle progress is local and separate.** A new
  `ts-dojo:puzzle-progress:v1` store keeps drafts and solved flags keyed by
  puzzle id. It does not touch the exercise progress store.
- **The catalog groups by difficulty.** Level sections; tags are displayed but
  there is no category taxonomy or filter for puzzles in V1.
- **No challenge mode and no metrics for puzzles.** Submissions store
  `challenge: false` and `metrics: null`.
- **Custom puzzles are authored through the API.** The web app has no puzzle
  import dialog or visual level editor in V1. The agent guide and seed files are
  the authoring paths.
- **Four seed puzzles** cover movement, turning, wall sensing, object sensing,
  collection, a maze and the collision rule.
- **Canvas 2D only.** No Pixi.js, Phaser, physics or new dependencies.
- **Check names are English result data**, like exercise test names. Static UI
  copy still goes through the typed i18n catalog.

## 3. Tech stack and commands

Existing stack only:

- TypeScript 5.9, Node 22+
- React 19 + Vite 8 + TanStack Router
- Monaco editor
- Elysia 1.4 on Node
- Drizzle ORM 0.45 + PostgreSQL 17
- Piston for server-side execution
- Vitest 5

New runtime dependencies: **none**. New dev dependencies: **none**.

```bash
pnpm test
pnpm typecheck
pnpm build
pnpm db:generate
pnpm db:migrate
pnpm seed          # seeds exercises and puzzles
```

`pnpm seed` must apply migrations and insert missing rows without modifying
existing rows. It validates puzzle reference/starter solutions with the local
child-process runner, so it does not require Piston; `POST /api/puzzles` and the
learner's Run/Submit do use Piston.

## 4. Architecture and execution model

```text
Browser
  PuzzleWorkspace
    ├─ Monaco editor ──────────────┐
    ├─ PuzzleBoard (Canvas 2D)     │  POST /api/puzzles/:id/run
    └─ Results / History           │  POST /api/puzzles/:id/submissions
                                   ▼
API (Elysia)
  routes/puzzles.ts
    ├─ runPuzzle / validatePuzzle
    │    ├─ language.transpile(user code)
    │    ├─ buildPuzzleProgram(runtime, transpiled code)
    │    ├─ Piston: engine + user code
    │    │    └─ runPuzzleProgram -> action log + logs + duration
    │    └─ replayPuzzle(runtime, action log) -> trace + checks
    └─ submissions repository (target_kind = 'puzzle')
```

### 4.1 Shared engine

`apps/api/src/puzzles/engine.ts` is a self-contained TypeScript module with **no
runtime imports** (type-only imports are erased by transpilation). It exports:

```ts
export const PUZZLE_RESULT_MARKER = '__TS_DOJO_PUZZLE_RESULT__'

export interface PuzzleProgramInput {
  runtime: PuzzleRuntime
  code: string
}

export interface PuzzleProgramResult {
  kind: 'ok' | 'worker-error'
  actions: PuzzleAction[]
  logs: string[]
  durationMs: number
  stop: 'completed' | 'step-limit' | 'runtime-error'
  error?: string
}

export function runPuzzleProgram(input: PuzzleProgramInput): Promise<PuzzleProgramResult>
export function runPuzzleSandbox(input: PuzzleProgramInput): Promise<void>
export function replayPuzzle(
  runtime: PuzzleRuntime,
  actions: PuzzleAction[],
  stop: PuzzleProgramResult['stop'],
  runtimeError?: string,
): { trace: PuzzleTraceStep[]; checks: CaseResult[] }
```

- The API imports `replayPuzzle`, `runPuzzleProgram` and the marker for tests.
- `program.ts` reads `engine.ts`, transpiles it with the existing
  `transpileTypeScript`, and embeds it in the Piston/Node program. The engine is
  never imported at runtime by the sandbox; it is concatenated as source.
- The engine must not import values from `@ts-dojo/shared` or Node modules. It
  may use `process.stdout` only inside `runPuzzleSandbox`.

### 4.2 Sandbox program

`apps/api/src/puzzles/program.ts` builds a single CommonJS file:

```js
'use strict'
const __TS_DOJO_PUZZLE_INPUT__ = { /* runtime + transpiled user code */ }
const __TS_DOJO_PUZZLE_ENGINE__ = { exports: {} }
;(function (exports, module) {
  /* transpiled engine.ts */
})(__TS_DOJO_PUZZLE_ENGINE__.exports, __TS_DOJO_PUZZLE_ENGINE__)
__TS_DOJO_PUZZLE_ENGINE__.exports.runPuzzleSandbox(__TS_DOJO_PUZZLE_INPUT__)
```

`runPuzzleProgram` evaluates the learner code with `new Function` and injects
only the puzzle's allowed actions and sensors as bare function parameters:

```ts
const factory = new Function(
  'exports',
  'module',
  'console',
  ...allowedNames,
  input.code,
)
factory(module.exports, module, captureConsole, ...bindings)
const main = module.exports.main
if (typeof main !== 'function') throw new Error('Could not find the exported function "main".')
await main()
```

Consequences:

- The learner writes `export function main() { ... }` and calls `move()`,
  `wallAhead()`, etc. directly.
- A disallowed action or sensor is not injected; calling it is a runtime error
  that the engine reports as `stop: 'runtime-error'`.
- The engine catches learner errors, the step limit and the missing `main`
  export. It returns `kind: 'ok'` with the partial action log and a stop reason.
  Only an unexpected engine failure returns `kind: 'worker-error'`.
- The sandbox measures `durationMs` around the module evaluation and `main()`.
- Console output is captured and capped at 200 lines, matching the exercise
  harness.

### 4.3 API replay

`runPuzzle` in `apps/api/src/puzzles/run-puzzle.ts`:

1. Transpiles the learner code with the language runner. A syntax error returns
   `kind: 'compile-error'` with no trace.
2. Builds the program and executes it on Piston with the existing
   `executeInPiston`.
3. Parses the marker and validates the action log, logs, duration and stop
   reason.
4. Replays the action log with `replayPuzzle` to build the trace and checks.
5. Returns `PuzzleRunResult` (`RunResult` plus `trace`).

If Piston times out, returns no marker or the engine reports `worker-error`, the
result is `kind: 'timeout'` or `kind: 'worker-error'` with no trace. A replay
failure (an action not allowed by the puzzle, more actions than the step limit,
an invalid stop reason) is a `worker-error`: the sandbox is our code, so this
indicates tampering or a bug.

The API replay is authoritative for the trace and checks. The sandbox cannot
store or fake the trace because it only returns an action list.

### 4.4 Local runner

`apps/api/src/puzzles/run-local.ts` builds the same program and executes it with
`child_process.execFileSync(process.execPath, ['-e', program])`, then parses and
replays it with the same code as Piston. It is used only by:

- `pnpm seed` to validate seed puzzle reference/starter solutions;
- `pnpm test` to validate seed content and engine integration.

It is never exposed over HTTP and never runs learner code. The learner path is
always Piston.

## 5. Shared contracts

Add `packages/shared/src/puzzles.ts` and export it from `index.ts`.

```ts
import type { CaseResult, Level, RunResult, Submission } from './types'
import type { SubmissionTargetKind } from './submissions'

export type Direction = 'north' | 'east' | 'south' | 'west'
export type PuzzleAction = 'move' | 'turnLeft' | 'turnRight' | 'collect' | 'wait'
export type PuzzleSensor =
  | 'wallAhead'
  | 'objectHere'
  | 'atGoal'
  | 'position'
  | 'direction'
  | 'stepsLeft'

export interface PuzzlePoint {
  x: number
  y: number
}

export interface PuzzleStart extends PuzzlePoint {
  direction: Direction
}

export interface PuzzleObject extends PuzzlePoint {
  id: string
  /** Display label; defaults to the id. */
  label?: string
  /** Required objects must be collected; defaults to true. */
  required?: boolean
}

export interface PuzzleWorld {
  width: number
  height: number
  start: PuzzleStart
  goal?: PuzzlePoint
  walls: PuzzlePoint[]
  obstacles: PuzzlePoint[]
  objects: PuzzleObject[]
}

export interface PuzzleRules {
  /** A blocked move fails the "Avoid obstacles" check. Defaults to false. */
  failOnCollision?: boolean
}

/** The subset the engine needs at run time. */
export interface PuzzleRuntime {
  world: PuzzleWorld
  actions: PuzzleAction[]
  sensors: PuzzleSensor[]
  stepLimit: number
  rules: PuzzleRules
}

export interface Puzzle extends PuzzleRuntime {
  id: string
  title: string
  level: Level
  language: string
  tags: string[]
  summary: string
  statement: string
  starter: string
  solution: string
  hints: string[]
  order?: number
}

export type PuzzleOrigin = 'seed' | 'custom'

export interface PuzzleRecord extends Puzzle {
  origin: PuzzleOrigin
}

export interface PuzzleSummary {
  id: string
  title: string
  level: Level
  language: string
  tags: string[]
  summary: string
  stepLimit: number
  checkCount: number
  objectCount: number
  order?: number
  origin: PuzzleOrigin
}

export interface PuzzleDetail extends PuzzleSummary {
  statement: string
  starter: string
  solution?: string
  hints: string[]
  actions: PuzzleAction[]
  sensors: PuzzleSensor[]
  rules: PuzzleRules
  world: PuzzleWorld
}

export interface PuzzleTraceStep {
  /** 0-based action index. */
  index: number
  action: PuzzleAction
  x: number
  y: number
  direction: Direction
  /** A move that hit a wall, an obstacle or the grid edge. */
  blocked?: boolean
  /** The object id collected by this action, if any. */
  collected?: string
}

export interface PuzzleRunResult extends RunResult {
  trace: PuzzleTraceStep[]
}

export interface PuzzleSubmitResponse {
  submission: Submission
  trace: PuzzleTraceStep[]
}
```

`PuzzleSummary`/`PuzzleDetail` never contain the reference solution in the
catalog list. `PuzzleDetail` includes it because the workspace offers a
confirmed **Solution** action, matching exercises. Puzzles have no hidden tests,
so there is no Challenge mode.

## 6. Puzzle JSON schema

Puzzles are JSON files under `puzzles/` at the repository root, seeded once into
PostgreSQL with the same idempotent pattern as exercises. The database is
authoritative after seeding.

### 6.1 Shape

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

### 6.2 Field reference

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string | yes | Lowercase letters, digits and dashes; primary key and URL segment. |
| `title` | string | yes | Shown in catalog, sidebar and workspace. |
| `level` | `beginner` \| `intermediate` \| `advanced` | no | Defaults to `beginner`. Catalog groups by this. |
| `language` | string | no | Defaults to `typescript`. Only TypeScript is supported in V1. |
| `tags` | string[] | no | Free-form labels, displayed on cards. Defaults to `[]`. |
| `summary` | string | no | One line under the title. Defaults to `''`. |
| `statement` | string | yes | Markdown. |
| `starter` | string | yes | TypeScript program loaded into the editor. Must fail at least one check. |
| `solution` | string | yes | Reference program used by the ingestion gate. Must pass every check. |
| `hints` | string[] | no | Collapsible hints. Defaults to `[]`. |
| `actions` | PuzzleAction[] | yes | At least one; no duplicates. Only these are injected as globals. |
| `sensors` | PuzzleSensor[] | yes | At least one; no duplicates. Only these are injected as globals. |
| `stepLimit` | integer | yes | 1–500. Every action consumes one step. |
| `rules` | object | no | `{ failOnCollision?: boolean }`; defaults to `{}`. |
| `world` | object | yes | Grid, start, goal, walls, obstacles and objects. |
| `order` | number | no | Sort hint; seed imports land after custom rows with no order. |

### 6.3 Coordinates and directions

- `x` is the column, `0` on the left.
- `y` is the row, `0` on the top.
- `north` is `y - 1`, `east` is `x + 1`, `south` is `y + 1`, `west` is `x - 1`.
- `world.width` and `world.height` are integers from 2 to 40 inclusive.
- Every wall, obstacle, object, start and goal must be inside the grid.
- The outer boundary is not implicitly walled; `wallAhead()` treats out-of-bounds
  as blocked, and the robot can never leave the grid.

### 6.4 World validation

The shared parser `parsePuzzle(input)` normalizes defaults and rejects:

- a missing or malformed `id`, `title`, `statement`, `starter` or `solution`;
- an unsupported `language` (the API also checks `SUPPORTED_LANGUAGES`);
- `width`/`height` outside 2–40, or non-integers;
- a start outside the grid, or on a wall or obstacle;
- a goal outside the grid, or on a wall or obstacle;
- a wall/obstacle outside the grid, duplicated, or on the start/goal;
- an object outside the grid, on a wall/obstacle/goal, with a duplicate id, with
  an invalid id, or sharing a cell with another object;
- an unknown, duplicated or empty `actions`/`sensors` list;
- a `stepLimit` outside 1–500;
- a non-boolean `failOnCollision`;
- a puzzle with no goal and no required object (no success condition);
- a goal equal to the start;
- extra or wrongly typed fields where the parser is strict.

Objects may share the start cell; the robot can collect them immediately.

### 6.5 Derived values

The parser and repository compute:

```ts
checkCount =
  (world.goal ? 1 : 0) +
  world.objects.filter((object) => object.required !== false).length +
  (rules.failOnCollision ? 1 : 0) +
  1 // step limit
objectCount = world.objects.length
```

`checkCount` is the base number of checks for a completed program. A runtime
error adds one `Program completed` error case at run time.

## 7. Actions, sensors and rules

### 7.1 Actions

Every action consumes exactly one step. If the step limit is already reached,
the call throws a step-limit error; the action is not applied or logged.

| Action | Signature | Semantics |
| --- | --- | --- |
| `move` | `move(): boolean` | Moves one cell forward. Returns `false` and records a blocked step if the target is a wall, an obstacle or outside the grid; the robot stays in place. Returns `true` otherwise. |
| `turnLeft` | `turnLeft(): void` | Rotates 90° counter-clockwise: north → west → south → east → north. |
| `turnRight` | `turnRight(): void` | Rotates 90° clockwise: north → east → south → west → north. |
| `collect` | `collect(): string \| null` | Collects the object on the current cell and returns its id, or returns `null` when there is nothing to collect. |
| `wait` | `wait(): void` | Consumes a step without changing position, direction or objects. |

A blocked move increments the collision count. When
`rules.failOnCollision` is true, any collision fails the `Avoid obstacles`
check. A blocked move does not stop the program by itself.

### 7.2 Sensors

Sensors are free: they do not consume steps and never appear in the trace.

| Sensor | Signature | Semantics |
| --- | --- | --- |
| `wallAhead` | `wallAhead(): boolean` | True when the cell in front is outside the grid, a wall or an obstacle. |
| `objectHere` | `objectHere(): string \| null` | Id of the object on the current cell, or `null`. |
| `atGoal` | `atGoal(): boolean` | True when the puzzle has a goal and the robot is on it. |
| `position` | `position(): { x: number; y: number }` | A copy of the current position. |
| `direction` | `direction(): Direction` | The current direction. |
| `stepsLeft` | `stepsLeft(): number` | `stepLimit - actionsApplied`, never below 0. |

### 7.3 Success checks

For a program that stops normally or hits the step limit, the engine emits:

1. **Reach the goal** — only when the world has a goal.
2. **Collect `<label>`** — one per required object (`required !== false`), in
   world order.
3. **Avoid obstacles** — only when `failOnCollision` is true.
4. **Finish within `<N>` steps** — always; fails only when the program tried to
   act beyond the limit.

A runtime error (missing `main`, a thrown error, a disallowed call) appends:

5. **Program completed** — status `error` with the error message.

The success checks are still evaluated on the partial state, so the learner sees
how far the program got. A compile error, timeout or worker error has no checks.

Check names are English result data, like exercise test names. The UI copy around
them is translated.

### 7.4 Step limit

- A program that applies exactly `stepLimit` actions and returns is a normal
  completion. The step-limit check passes.
- An action attempted after the limit throws; the engine records
  `stop: 'step-limit'` even if the learner catches the error. The action log
  contains exactly `stepLimit` actions and the step-limit check fails.
- A program that loops without calling actions is stopped by the Piston wall
  clock and returns `kind: 'timeout'` with no trace.

## 8. Trace and result

### 8.1 Trace

`PuzzleTraceStep` is the state **after** each action:

```ts
{ index: 0, action: 'move', x: 1, y: 0, direction: 'east' }
{ index: 1, action: 'move', x: 2, y: 0, direction: 'east', blocked: true }
{ index: 2, action: 'collect', x: 2, y: 0, direction: 'east', collected: 'key' }
{ index: 3, action: 'turnRight', x: 2, y: 0, direction: 'south' }
```

- The initial board is the world's `start`; it is not a trace step.
- Frame `0` is the initial state. Frame `i` (`1..trace.length`) is
  `trace[i - 1]`.
- The client removes objects collected in `trace[0..frame)`.
- The trace is bounded by `stepLimit` (max 500), so the response stays small.

### 8.2 Result shapes

- `POST /api/puzzles/:id/run` returns `PuzzleRunResult`:
  `{ kind, cases, logs, durationMs, error?, trace }`.
- `POST /api/puzzles/:id/submissions` returns `PuzzleSubmitResponse`:
  `{ submission, trace }`.
- A submission's `cases` are the checks; `testCount` is the number of checks,
  `passedCount` the number that passed, `metrics` is `null`, `challenge` is
  `false`, and `targetKind` is `'puzzle'`.
- `status` follows the existing rule: `passed` only when `kind === 'ok'` and
  every case passed; `failed` for an `ok` run with a failing case; `error` for
  `compile-error`, `timeout` and `worker-error`.
- Per-check `durationMs` is `0`; the puzzle UI hides per-check durations and
  shows the measured run duration separately.

### 8.3 All-green predicate

Run and Submit mark the puzzle solved when:

```ts
result.kind === 'ok' &&
result.cases.length > 0 &&
result.cases.every((check) => check.status === 'pass')
```

A failed attempt never changes solved state. There is no "attempted" state.

## 9. Database

Add one table, `puzzles`, to `apps/api/src/db/schema.ts`:

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `text` | primary key |
| `title` | `text` | |
| `level` | `text` | `Level` |
| `language` | `text` | runtime id |
| `tags` | `jsonb` | `string[]`, default `[]` |
| `summary` | `text` | default `''` |
| `statement` | `text` | Markdown |
| `starter` | `text` | |
| `solution` | `text` | reference program |
| `hints` | `jsonb` | `string[]`, default `[]` |
| `actions` | `jsonb` | `PuzzleAction[]` |
| `sensors` | `jsonb` | `PuzzleSensor[]` |
| `step_limit` | `integer` | |
| `rules` | `jsonb` | `PuzzleRules`, default `{}` |
| `world` | `jsonb` | `PuzzleWorld` |
| `sort_order` | `integer` | nullable |
| `origin` | `text` | `seed` or `custom` |
| `created_at` / `updated_at` | `timestamptz` | default `now()` |

No extra index is needed: the catalog sorts by `sort_order`, level and title,
and the table is small.

`submissions` is unchanged. Puzzle submissions use the existing polymorphic
columns with `target_kind = 'puzzle'` and `target_id = puzzle.id`.

### 9.1 Repository

`apps/api/src/db/puzzles.ts`:

- `listPuzzleSummaries()` selects the catalog fields plus `world`, `rules` and
  `stepLimit` to compute `checkCount`/`objectCount`; it does not return the
  world or solution.
- `getPuzzleRecord(id)` returns the full record.
- `getPuzzleDetail(id)` maps to `PuzzleDetail` (includes solution and world).
- `insertSeedPuzzles(puzzles)` uses `onConflictDoNothing` and returns
  `{ inserted, skipped }`.
- `createPuzzle(record)`, `updatePuzzle(record)`, `deletePuzzle(id)`.
- `deletePuzzle` runs in one transaction: delete `submissions` where
  `target_kind = 'puzzle'` and `target_id = id`, then delete the puzzle. Seed
  rows are rejected by the route before this function.

The generated migration is committed under `apps/api/drizzle/`. `db:generate`
must report no further changes after it.

### 9.2 Seed and custom rows

- Seed puzzles are inserted once and never updated by a re-seed. The database is
  authoritative; editing a seed JSON requires a manual reset or a new id.
- Custom puzzles can be created, updated and deleted through the API.
- Deleting a custom puzzle cascades its submissions and clears its local draft
  and solved state in the web app.
- Seed puzzles return `403` for update and delete.

## 10. API

| Method | Path | Response |
| --- | --- | --- |
| `GET` | `/api/puzzles` | `PuzzleSummary[]` |
| `GET` | `/api/puzzle-guide` | Markdown, `text/markdown` |
| `GET` | `/api/puzzles/:id` | `PuzzleDetail`; 404 if missing |
| `POST` | `/api/puzzles` | `PuzzleDetail`, `201`; validates and stores `origin: "custom"` |
| `PUT` | `/api/puzzles/:id` | `PuzzleDetail`; re-validates; seed `403`; id cannot change |
| `DELETE` | `/api/puzzles/:id` | `204`; seed `403`; cascades submissions |
| `POST` | `/api/puzzles/:id/run` | `PuzzleRunResult`; ephemeral |
| `POST` | `/api/puzzles/:id/submissions` | `PuzzleSubmitResponse`, `201`; persists |
| `GET` | `/api/puzzles/:id/submissions` | `SubmissionPage`; newest first |
| `DELETE` | `/api/puzzles/:id/submissions` | `204`; idempotent |
| `GET` | `/api/submissions/:id` | `Submission` (already exists; works for puzzles) |

### 10.1 Request rules

- `POST /run` and `POST /submissions` accept `{ code: string }`, 1–100,000
  characters. No `challenge` field.
- `limit` defaults to 50, min 1, max 200; `offset` is at least 0. The existing
  `submissionListQuerySchema` is reused.
- `POST /api/puzzles` and `PUT` use an Elysia schema that documents the nested
  world. The shared parser remains the source of truth for normalization and
  cross-field rules.
- `POST`/`PUT` validate the reference solution and the starter with
  `validatePuzzle` (Piston). A reference that does not pass every check, or a
  starter that already passes every check, returns `400` with details.
- A Piston failure returns `502` and stores nothing.
- Metrics are not computed; submissions store `metrics: null`.
- `GET /api/puzzles/:id/submissions` and `DELETE` return `404` when the puzzle
  does not exist. `DELETE` is idempotent for an empty history.
- `GET /api/submissions/:id` is target-agnostic and needs no change.

### 10.2 Shared submission routes

The exercise submission routes and the puzzle submission routes use the same
repository and response shapes. Extract the small shared pieces:

- `readSubmissionPage(targetKind, targetId, query)` — list + count + pagination.
- `clearSubmissionHistory(targetKind, targetId)` — delete.

The exercise route keeps its current paths and behaviour. The puzzle route
passes `targetKind: 'puzzle'`. This avoids two copies of the pagination and
not-found rules without changing the generic contract.

### 10.3 Guide endpoint

`apps/api/src/services/puzzle-guide.ts` reads
`docs/AGENT-PUZZLE-GUIDE.md`; the route returns it as Markdown and `404` if the
file is missing. The guide is the canonical authoring reference and is linked
from the puzzle catalog.

## 11. Seed and validation

### 11.1 Seed files

Four puzzles live in `puzzles/`:

1. `reach-the-exit` — beginner; straight movement, a `for` loop, goal only.
2. `turn-the-corner` — beginner; `turnLeft`/`turnRight`, wall sensing, goal.
3. `collect-the-key` — intermediate; `objectHere`, `collect`, required object,
   goal.
4. `coin-maze` — intermediate; several required objects, a small maze, loops and
   conditionals; `failOnCollision: true` to exercise the collision check.

Every file has a `starter` that fails at least one check and a `solution` that
passes every check within the step limit. The exact coordinates and solutions are
finalized in the plan and verified by the seed-content test.

### 11.2 Seed command

`apps/api/src/seed.ts`:

1. Reads and parses every `exercises/*.json` and `puzzles/*.json`.
2. Validates every puzzle reference/starter with the local child-process runner
   (`runPuzzleLocally`), so a bad puzzle stops the seed before any insert.
3. Runs migrations.
4. Inserts missing exercises and missing puzzles with `onConflictDoNothing`.
5. Reports both counts and repeats that existing rows are not modified.

The seed does not need Piston. `POST /api/puzzles` and learner Run/Submit do.

### 11.3 Ingestion gate

`apps/api/src/puzzles/validate-puzzle.ts`:

- Runs the reference solution. It must be `kind: 'ok'` and every check must pass.
  Otherwise the puzzle is rejected with the failing checks.
- Runs the starter. If it is `kind: 'ok'` and every check passes, the puzzle is
  rejected because it is already solved.
- A compile error, timeout or worker error from the starter is accepted as a
  failing starter, matching the exercise gate.

## 12. Web UI

### 12.1 Routes and navigation

- `apps/web/src/routes/puzzles/index.tsx` — catalog, loader `listPuzzles()`.
- `apps/web/src/routes/puzzles/$puzzleId.tsx` — workspace, loader
  `getPuzzle(id)` + `listPuzzles()`, 404 for an unknown id.
- `AppHeader` adds a **Puzzles** link next to **Exercises**.
- The Vite router plugin regenerates `routeTree.gen.ts`; the generated file is
  committed.
- The global error and not-found copy is generalized so puzzle routes do not say
  "exercise".

### 12.2 Catalog

- Hero: eyebrow, title, subtitle, `X of Y solved`, and a **Puzzle guide** link to
  `/api/puzzle-guide`.
- No import button and no category filter in V1.
- Level sections (beginner, intermediate, advanced), each with puzzle cards.
- `PuzzleCard`: level badge, title, summary, step limit, check count, tags,
  solved badge, custom badge and a delete button for custom puzzles.
- Deleting a custom puzzle confirms, calls `deletePuzzle`, clears
  `clearPuzzleProgress(id)`, and invalidates the router.
- Empty state explains how to seed content.

### 12.3 Workspace layout

Desktop:

```text
┌──────────────┬─────────────────────────────────────────────┐
│ PuzzleSidebar│ Statement (collapsible, hints + commands)   │
│              ├──────────────────────────┬──────────────────┤
│              │ Toolbar + Monaco editor  │ Board (Canvas)   │
│              │                          ├──────────────────┤
│              │                          │ Results/History  │
└──────────────┴──────────────────────────┴──────────────────┘
```

- Sidebar: back to `/puzzles`, collapse toggle, level groups, solved badges,
  active link, custom badge.
- Statement panel: title, level, tags, summary, Markdown statement, hints, and a
  **Commands** reference listing only the allowed actions and sensors with
  signatures and one-line descriptions.
- Toolbar: `robot.ts` label, solved badge, Results, History, Focus, Reset,
  Solution (disabled when absent), Run and Submit. No Challenge. Run/Submit share
  a busy state; `Ctrl/Cmd + Enter` runs.
- Monaco receives a generated `.d.ts` extra lib declaring only the puzzle's
  allowed actions and sensors, so `move()`, `wallAhead()`, etc. type-check
  without imports. The lib is added when the puzzle editor mounts and disposed
  when it unmounts; the exercise editor is unaffected.
- Right column: the board is always visible. The lower panel switches between
  Results and History and can be closed. The panel choice is a local preference.
- At ≤1180px the sidebar narrows and the right column shrinks. At ≤980px the
  layout stacks: statement, board, editor, panel. The board comes before the
  editor so the visual feedback stays near the top.
- Focus mode hides the sidebar and statement, keeping editor + board + panel.

### 12.4 Board and replay

`PuzzleBoard` owns the replay state and renders the canvas plus controls.

- Canvas 2D, no game engine. Draw the grid, walls, obstacles, goal, uncollected
  objects, the robot triangle and a subtle trail.
- `devicePixelRatio`-aware sizing; `ResizeObserver` fits the container; the grid
  is centered and keeps the puzzle aspect ratio.
- Frame `0` is the initial state; frame `i` is `trace[i - 1]`.
- Collected objects disappear at their `collected` frame. A blocked move shows a
  short bump indicator. The goal highlights when the robot is on it.
- Controls: Play/Pause, Restart, Skip to end, speed `1x`/`2x`/`4x`, and a
  `Step i / N` counter. Default speed is 1x at ~220 ms per step.
- On a new trace, auto-play from frame 0. `prefers-reduced-motion: reduce` jumps
  to the final frame instead of animating.
- The canvas has `role="img"` and an `aria-label` describing the grid, robot
  position/direction and step. A visually hidden `aria-live="polite"` region
  announces each action and blocked/collected events. Controls are real buttons
  with labels.
- Walls, obstacles, goal, objects and the robot use distinct shapes/labels, not
  color alone.
- The board always shows the most recent Run/Submit trace. Opening History does
  not change it; the history detail notes that old traces are not stored.

### 12.5 Results and history

- `ResultsPanel` gains `scope: 'exercise' | 'puzzle'`:
  - puzzle title "Checks", idle copy, all-passed/some-failed copy and the
    passed/total label use puzzle copy;
  - per-check durations are hidden for puzzles;
  - Challenge copy is never shown for puzzles;
  - compile/timeout/worker error and console copy are shared.
- `SubmissionHistory` gains the same `scope`:
  - list shows checks passed/total, status and duration; metrics are absent
    because they are `null`;
  - detail shows code, checks, language, timestamp, measured duration, diff and
    restore;
  - metrics section says metrics are not computed for puzzles;
  - clear/empty copy says "puzzle";
  - Challenge copy is not used.
- Restore replaces the editor with the stored code after confirmation, clears
  the current result/trace, and closes History. It creates no submission.
- Clear history confirms, clears the list/detail, and leaves the draft and
  solved state untouched.
- The history hook is generalized to
  `useTargetSubmissions({ targetKind, targetId, enabled })`; the existing
  `useExerciseSubmissions` becomes a thin wrapper so `ExerciseWorkspace` does not
  change behaviour.
- The API client gains generic `listSubmissions`/`clearSubmissions` plus the
  puzzle functions.

### 12.6 Runner and progress

`usePuzzleRunner` mirrors `useExerciseRunner`:

- Run calls `runPuzzleCode`; Submit calls `createPuzzleSubmission` and converts
  the returned submission to a `PuzzleRunResult` with the returned trace and
  empty logs.
- A run or submission that passes every check calls
  `markPuzzleSolved(id, true)`.
- The previous trace stays visible while a request is in flight; a failure shows
  the request error and keeps the editor content.
- `usePuzzleDraft` saves the draft after typing stops, using the puzzle progress
  store.

`apps/web/src/lib/puzzle-progress.ts` mirrors the exercise progress store with:

- storage key `ts-dojo:puzzle-progress:v1`;
- change event `ts-dojo:puzzle-progress-change`;
- `{ code, solved, updatedAt }` per puzzle id;
- `getPuzzleProgress`, `savePuzzleDraft`, `markPuzzleSolved`,
  `clearPuzzleProgress`, `countPuzzlesSolved`, `usePuzzleProgress`.

A small shared `createProgressStore` helper may be extracted so the exercise and
puzzle stores share storage/event logic; the existing exercise public API and
storage key stay unchanged.

## 13. Internationalization and accessibility

- All static copy goes through `apps/web/src/i18n/en.ts`; the `Messages` type
  stays exhaustive.
- Add `nav.puzzles`, a `puzzles` catalog/workspace/board/results/history/notFound
  section, command descriptions for every action/sensor, and puzzle-specific
  confirmations.
- Check names, object labels and error messages are result/content data, not UI
  copy.
- Status is conveyed by text and icon, not color alone.
- The board, controls, list and detail are keyboard reachable.
- The canvas has a text alternative and a polite live region.
- Reduced motion jumps to the final frame.
- The layout stacks cleanly below 980 px.

## 14. Testing strategy

Framework: Vitest 5, node environment, colocated `*.test.ts` files. `pnpm test`
already includes API, web and shared tests.

### 14.1 Shared parser

`packages/shared/src/parse-puzzle.test.ts`:

- valid minimal puzzle and default normalization;
- width/height bounds, start/goal/wall/obstacle/object bounds;
- duplicate walls/obstacles, wall on start/goal, object on wall/obstacle/goal,
  duplicate object ids, invalid object id, two objects on one cell;
- unknown/duplicate/empty actions and sensors;
- step-limit bounds, non-boolean collision rule, missing solution/statement;
- no success condition, goal equal to start;
- `checkCount` and `objectCount` for goal-only, object-only, collision and mixed
  puzzles.

### 14.2 Engine

`apps/api/src/puzzles/engine.test.ts` runs host-side, without Piston:

- move, turn left/right, collect, wait;
- blocked move at a wall, an obstacle and the grid edge; collision count;
- all sensors, including `stepsLeft` before/after actions;
- exact step-limit completion versus an over-limit attempt;
- missing `main`, thrown error, module-load error, disallowed call;
- console capture and the 200-line cap;
- `replayPuzzle`: trace states, collected ids, blocked flags, check order and
  messages; goal-only, object-only, collision and mixed checks; runtime-error
  case; rejection of an unknown action, an over-limit log and an invalid stop;
- replaying a recorded action log produces the same final state as execution.

### 14.3 Program and local runner

`apps/api/src/puzzles/program.test.ts`:

- build the program, run it with
  `execFileSync(process.execPath, ['-e', program])`, parse the marker, and assert
  the action log/logs/duration/stop;
- a reference solution and a starter from the fixtures;
- a runtime error and a missing `main`;
- the engine source transpiles without runtime imports.

`apps/api/src/puzzles/run-local.test.ts` covers the local execution wrapper and
its timeout/error mapping.

### 14.4 Seed content

`apps/api/src/puzzles/seed.test.ts` reads every `puzzles/*.json`:

- every file parses;
- every reference solution returns `kind: 'ok'` and every check passes;
- every starter does not pass every check;
- at least one seed uses `failOnCollision: true`;
- at least four seed puzzles exist.

This is the content gate in `pnpm test`; it does not need PostgreSQL or Piston.

### 14.5 API routes

`apps/api/src/routes/puzzles-http.test.ts` mocks the repository and `runPuzzle`
with `vi.mock`, following `submissions-http.test.ts`:

- catalog list and detail; 404;
- create: valid, invalid body, duplicate id, unsupported language, reference
  failure, starter already passing;
- update: valid, id change, seed 403;
- delete: custom 204 with cascade, seed 403;
- run: `PuzzleRunResult` with trace, compile error, timeout/worker error, Piston
  502, 404;
- submit: persists `targetKind: 'puzzle'`, `metrics: null`, `challenge: false`,
  correct counts and `{ submission, trace }`, 201;
- history: pagination, newest first, 404, clear idempotent;
- guide: Markdown content type and 404 when missing.

`apps/api/src/puzzles/validate-puzzle.test.ts` covers the reference/starter gate
with a mocked runner: reference fails, starter passes, starter errors, valid
puzzle.

### 14.6 Web

- `apps/web/src/lib/puzzle-progress.test.ts`: draft save, solved toggle, clear,
  count, storage key isolation from exercises.
- `apps/web/src/components/PuzzleBoard/replay.test.ts`: frame-to-state helper,
  collected ids, blocked flag, initial/final frames, empty trace.
- The diff helper and submission history are already covered by the exercise
  tests; the scope prop is a rendering change verified manually.

### 14.7 Manual flow

With `pnpm dev` and the seeded stack:

1. Open `/puzzles`; confirm four puzzles, level groups and zero solved.
2. Open `reach-the-exit`; confirm the initial board, statement, commands and
   starter.
3. Run the starter; confirm failing checks and no board movement.
4. Paste the solution; Run; confirm the trace animates and every check passes;
   confirm the solved badge appears.
5. Submit a failing program; confirm it appears in History with a failed status
   and no metrics.
6. Submit the solution; confirm the passing entry, detail, diff, restore and
   clear.
7. Confirm Run never adds a history entry.
8. Create a custom puzzle via the API; confirm it appears with a custom badge;
   run/submit it; delete it; confirm its submissions are gone and the seed
   puzzle delete returns 403.
9. Confirm the exercise catalog and workspace still work.
10. Confirm keyboard navigation, the canvas text alternative and reduced-motion
    behaviour.

## 15. Verification gates

1. `pnpm test` — all unit, parser, engine, program, seed-content, route and web
   tests.
2. `pnpm typecheck`.
3. `pnpm build`.
4. `pnpm db:generate` reports no changes after the committed migration.
5. Clean-database check on a temporary `ts_dojo_verify` database with
   `DATABASE_URL` overridden: migrate, seed, then assert 12 exercises, 4 puzzles
   and 0 submissions; drop the database.
6. API checklist with `curl`/a Node script:
   - list/detail/guide;
   - Run starter fails, Run solution passes, Run writes nothing;
   - Submit failing/passing persists `targetKind: 'puzzle'`, `metrics: null`,
     checks and duration; history newest first; detail; clear;
   - custom create/update/delete and submission cascade; seed delete 403;
   - compile error and timeout shapes.
7. Manual UI checkpoint by the user via `pnpm dev:web`, because no browser is
   installed in the agent environment.

## 16. Boundaries

### Always

- Reuse the generic submission contract; never create a puzzle-specific history
  model.
- Run must remain write-free; only Submit persists.
- Learner code runs only in Piston; the API never evaluates it.
- Validate the reference solution and the starter before storing a puzzle.
- Replay and validate the sandbox action log before returning a trace.
- Bound the trace by the step limit and the logs by 200 lines.
- Put static UI copy in the typed i18n catalog.
- Add a Drizzle migration and update `docs/SPEC.md`, `README.md`, the agent guide
  and the docs test.
- Keep the board accessible and reduced-motion aware.
- Use Canvas 2D only; no game engine or new dependencies.

### Ask first

- Storing traces in `submissions` or adding history replay.
- Adding a web puzzle import dialog or visual level editor.
- Changing the generic submission table or contract.
- Adding metrics or Challenge mode for puzzles.
- Adding a second language runtime.
- Adding any runtime or dev dependency.
- Changing the seed to overwrite existing rows.

### Never

- Run learner code in the API process or the browser.
- Persist Run.
- Store an unsolvable seed puzzle or a starter that already passes.
- Trust an unvalidated action log or return an unbounded trace.
- Add physics, multiplayer, authentication, cloud sync or leaderboards.
- Add Pixi.js, Phaser or another game engine.
- Make color the only signal or leave the canvas without a text alternative.
- Delete or edit seed puzzles through the API.

## 17. Out of scope (deferred)

- Storing traces for replay from history.
- A web import dialog or visual level editor.
- Puzzle complexity metrics.
- Multiple language runtimes.
- Multi-level campaigns, continuous worlds or physics.
- Multiplayer, cloud sync, authentication or leaderboards.
- Custom puzzle categories; V1 groups by level only.
- An "attempted" catalog state or history-derived badges.
- A global puzzle analytics dashboard.
- Browser automation or visual regression tests.
- Thumbnails or mini-board previews in the catalog.

## 18. Decisions proposed for approval

1. **Execution model:** shared TypeScript engine + API replay; the sandbox
   returns an action log; the API owns the trace and checks.
2. **Trace:** ephemeral in V1, returned by Run and Submit but not stored.
3. **Progress:** separate `ts-dojo:puzzle-progress:v1` store keyed by puzzle id.
4. **Catalog:** level groups; tags displayed; no category filter.
5. **Seed content:** four puzzles covering movement, turning, collection, a maze
   and `failOnCollision`.
6. **Authoring:** API create/update/delete + seed files + agent guide; no web
   import dialog or level editor in V1.
7. **Actions/sensors:** the names and semantics in section 7.
8. **Checks:** goal, required objects, optional collision, step limit, optional
   runtime-error case; English names as result data.
9. **UI:** board always visible, Results/History panel below it, per-check
   durations hidden, measured duration shown.
10. **Replay:** auto-play at 1x with play/pause, restart, skip to end and
    1x/2x/4x; reduced motion jumps to the end.
11. **Branch:** build on `feat/submissions-history` in a new
    `feat/robot-puzzles` branch; the plan starts with that branch.

## 19. File map

New files:

```text
packages/shared/src/puzzles.ts
packages/shared/src/parse-puzzle.ts
packages/shared/src/parse-puzzle.test.ts

apps/api/src/puzzles/engine.ts
apps/api/src/puzzles/engine.test.ts
apps/api/src/puzzles/program.ts
apps/api/src/puzzles/program.test.ts
apps/api/src/puzzles/run-puzzle.ts
apps/api/src/puzzles/run-local.ts
apps/api/src/puzzles/run-local.test.ts
apps/api/src/puzzles/validate-puzzle.ts
apps/api/src/puzzles/validate-puzzle.test.ts
apps/api/src/puzzles/seed.test.ts

apps/api/src/db/puzzles.ts
apps/api/src/routes/puzzles.ts
apps/api/src/routes/puzzles-http.test.ts
apps/api/src/schemas/puzzle.ts
apps/api/src/services/puzzle-guide.ts
apps/api/src/services/puzzle-guide.test.ts
apps/api/src/services/submissions-history.ts        Shared page/clear helpers
apps/api/drizzle/0003_*.sql                          Generated migration

puzzles/reach-the-exit.json
puzzles/turn-the-corner.json
puzzles/collect-the-key.json
puzzles/coin-maze.json

docs/AGENT-PUZZLE-GUIDE.md
docs/superpowers/specs/2026-12-06-robot-puzzles-design.md

apps/web/src/routes/puzzles/index.tsx
apps/web/src/routes/puzzles/index.module.css
apps/web/src/routes/puzzles/$puzzleId.tsx
apps/web/src/components/PuzzleCard/PuzzleCard.tsx
apps/web/src/components/PuzzleCard/PuzzleCard.module.css
apps/web/src/components/PuzzleSidebar/PuzzleSidebar.tsx
apps/web/src/components/PuzzleSidebar/PuzzleSidebar.module.css
apps/web/src/components/PuzzleWorkspace/PuzzleWorkspace.tsx
apps/web/src/components/PuzzleWorkspace/PuzzleWorkspace.module.css
apps/web/src/components/PuzzleWorkspace/PuzzleToolbar.tsx
apps/web/src/components/PuzzleWorkspace/PuzzleToolbar.module.css
apps/web/src/components/PuzzleStatementPanel/PuzzleStatementPanel.tsx
apps/web/src/components/PuzzleStatementPanel/PuzzleStatementPanel.module.css
apps/web/src/components/PuzzleBoard/PuzzleBoard.tsx
apps/web/src/components/PuzzleBoard/PuzzleBoard.module.css
apps/web/src/components/PuzzleBoard/use-puzzle-replay.ts
apps/web/src/components/PuzzleBoard/replay.ts
apps/web/src/components/PuzzleBoard/replay.test.ts
apps/web/src/hooks/use-puzzle-runner.ts
apps/web/src/hooks/use-puzzle-draft.ts
apps/web/src/lib/puzzle-progress.ts
apps/web/src/lib/puzzle-progress.test.ts
```

Modified files:

```text
packages/shared/src/index.ts                         Export puzzle contracts/parser
apps/api/src/db/schema.ts                            Add the puzzles table
apps/api/src/seed.ts                                 Seed and validate puzzles
apps/api/src/app.ts                                  Register puzzle routes
apps/api/src/routes/submissions.ts                   Use the shared page/clear helpers
apps/api/src/docs.test.ts                            Assert puzzle docs/endpoints
apps/web/src/components/AppHeader/AppHeader.tsx      Add Puzzles nav
apps/web/src/components/CodeEditor/CodeEditor.tsx    Optional puzzle globals extra lib
apps/web/src/components/ResultsPanel/ResultsPanel.tsx  Add scope prop
apps/web/src/components/SubmissionHistory/SubmissionHistory.tsx  Add scope prop
apps/web/src/hooks/use-exercise-submissions.ts       Thin wrapper over the generic hook
apps/web/src/lib/api.ts                              Puzzle client functions
apps/web/src/lib/progress.ts                         Optional shared store helper
apps/web/src/i18n/en.ts                              Puzzle copy
apps/web/src/routeTree.gen.ts                        Regenerated by the router plugin
docs/SPEC.md                                         Data model, API, behaviour, tests
README.md                                            Features, structure, endpoints
```

## 20. Plan outline

The implementation plan will be written with `writing-plans` after this spec is
approved. It will follow vertical slices so each task leaves a testable path:

1. Branch + shared puzzle contracts/parser.
2. Deterministic engine (world, actions, sensors, step limit) with tests.
3. Replay/check generation and program builder/local runner with tests.
4. `puzzles` table, repository, cascade and migration.
5. Seed puzzles + local validation + seed-content test (first end-to-end
   content path).
6. Piston run service + validation service.
7. Puzzle HTTP routes: catalog/detail/run (first API path).
8. Puzzle HTTP routes: submit/history/clear/create/update/delete/guide (second
   API path).
9. Web API client, puzzle progress and generic submission hook.
10. Puzzle catalog + header navigation.
11. Puzzle workspace shell, toolbar, statement/commands and sidebar.
12. Canvas board + replay + accessibility.
13. Results/history integration, docs/guide, docs test and final verification.

