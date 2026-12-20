# Robot Puzzles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a separate deterministic puzzle section: a shared TypeScript grid engine, JSON-seeded content, Piston execution with authoritative API replay, Canvas 2D trace animation, and puzzle submissions through the existing generic submission contract.

**Architecture:** `packages/shared` owns the puzzle types and parser. `apps/api/src/puzzles/engine.ts` is a self-contained TypeScript engine that runs inside the sandbox and also in the API process for replay. The sandbox returns only an action log; the API replays it to produce the trace and checks. Run is ephemeral; Submit re-runs and stores a `target_kind = 'puzzle'` submission. The web app mirrors the exercise workspace with a Canvas board and a puzzle-scoped Results/History panel.

**Tech Stack:** TypeScript 5.9, React 19, TanStack Router, Elysia, Drizzle ORM, PostgreSQL 17, Vitest 5, Monaco, Canvas 2D, Piston.

**Spec:** `docs/superpowers/specs/2026-12-06-robot-puzzles-design.md`

## Global Constraints

- No new runtime or dev dependencies. Canvas 2D only; no Pixi.js, Phaser or physics.
- English-only code, comments, URLs, check names and UI copy; static UI copy goes through `apps/web/src/i18n/en.ts`.
- Learner code runs only on Piston. The API process never evaluates learner code; the seed uses a local child process only for trusted reference content.
- Run never writes to PostgreSQL. Only Submit persists.
- Puzzles reuse `submissions` with `target_kind = 'puzzle'`, `metrics: null`, `challenge: false`.
- The trace is ephemeral in V1. It is returned by Run/Submit and never stored.
- The API validates and replays the sandbox action log before returning a trace.
- The trace is bounded by `stepLimit` (1–500); logs are capped at 200 lines.
- Every puzzle reference solution must pass every check and every starter must fail at least one check.
- Seed rows are inserted once and never updated or deleted through the API.
- `pnpm test`, `pnpm typecheck` and `pnpm build` must stay green.
- Update `docs/SPEC.md`, `README.md`, `docs/AGENT-PUZZLE-GUIDE.md` and `apps/api/src/docs.test.ts`.

## Review Focus

- A learner calls a disallowed action or sensor: the run ends as `stop: 'runtime-error'` with a `Program completed` error case, not a worker crash.
- A learner catches the step-limit error and keeps running: the stop reason is still `step-limit` and the step check fails.
- A blocked move with `failOnCollision: false`: the trace marks `blocked`, the program continues, and no collision check is emitted.
- Piston returns a forged, unknown or over-limit action log: the API returns `worker-error` and no trace.
- Frame indexing: frame `0` is the initial state, frame `i` is `trace[i - 1]`, and a collected object disappears on its own frame.
- A puzzle with required objects and no goal: success depends only on the objects, and no goal check is emitted.
- Deleting a custom puzzle with submissions: submissions cascade in one transaction and the local puzzle progress is cleared.
- History detail for a puzzle: no metrics, no challenge copy, and no old-trace replay.

---

## Task 0: Branch and plan commit

**Files:**
- Modify: `docs/superpowers/plans/2026-12-06-robot-puzzles.md`

**Interfaces:**
- Consumes: the approved spec committed on `feat/robot-puzzles`.
- Produces: the plan tracked on the same branch.

- [ ] **Step 1: Verify the branch and base commit**

Run:
```bash
git branch --show-current
git log --oneline -2
```
Expected: `feat/robot-puzzles`; the top commit is `docs: add robot puzzles design spec` on top of `f1a152c`.

- [ ] **Step 2: Commit the plan**

```bash
git add docs/superpowers/plans/2026-12-06-robot-puzzles.md
git commit -m "docs: add robot puzzles implementation plan"
```

- [ ] **Step 3: Confirm a clean tree**

Run: `git status --short`
Expected: no output.

---

## Task 1: Shared puzzle contracts and parser

**Files:**
- Create: `packages/shared/src/puzzles.ts`
- Create: `packages/shared/src/parse-puzzle.ts`
- Create: `packages/shared/src/parse-puzzle.test.ts`
- Modify: `packages/shared/src/index.ts`

**Interfaces:**
- Consumes: `CaseResult`, `Level`, `RunResult`, `Submission` from `./types`; `SubmissionTargetKind` from `./submissions`.
- Produces: every puzzle type in spec section 5; `parsePuzzle(input: unknown): Puzzle`; `PUZZLE_ACTIONS`, `PUZZLE_SENSORS`, `PUZZLE_DIRECTIONS`; `countPuzzleChecks(puzzle): number`; `countPuzzleObjects(puzzle): number`.

- [ ] **Step 1: Write the failing parser tests**

Create `packages/shared/src/parse-puzzle.test.ts` with these cases:

```ts
import { describe, expect, it } from 'vitest'
import { countPuzzleChecks, countPuzzleObjects, parsePuzzle } from './parse-puzzle'

const minimal = {
  id: 'demo',
  title: 'Demo',
  statement: 'Reach the goal.',
  starter: 'export function main() {}',
  solution: 'export function main() { move() }',
  actions: ['move'],
  sensors: ['atGoal'],
  stepLimit: 10,
  world: {
    width: 3,
    height: 3,
    start: { x: 0, y: 0, direction: 'east' },
    goal: { x: 2, y: 0 },
  },
}

describe('parsePuzzle', () => {
  it('normalizes a minimal puzzle', () => {
    const puzzle = parsePuzzle(minimal)
    expect(puzzle.level).toBe('beginner')
    expect(puzzle.language).toBe('typescript')
    expect(puzzle.tags).toEqual([])
    expect(puzzle.hints).toEqual([])
    expect(puzzle.summary).toBe('')
    expect(puzzle.rules).toEqual({})
    expect(puzzle.world.walls).toEqual([])
    expect(puzzle.world.obstacles).toEqual([])
    expect(puzzle.world.objects).toEqual([])
  })

  it.each([
    ['id', { id: 'Bad Id' }],
    ['title', { title: '' }],
    ['statement', { statement: '' }],
    ['starter', { starter: '' }],
    ['solution', { solution: '' }],
    ['level', { level: 'expert' }],
    ['language', { language: 'Bad Language' }],
    ['actions', { actions: [] }],
    ['actions duplicate', { actions: ['move', 'move'] }],
    ['actions unknown', { actions: ['fly'] }],
    ['sensors', { sensors: [] }],
    ['sensors duplicate', { sensors: ['atGoal', 'atGoal'] }],
    ['sensors unknown', { sensors: ['smell'] }],
    ['stepLimit', { stepLimit: 0 }],
    ['stepLimit high', { stepLimit: 501 }],
    ['failOnCollision', { rules: { failOnCollision: 'yes' } }],
  ])('rejects a bad %s', (_label, patch) => {
    expect(() => parsePuzzle({ ...minimal, ...patch })).toThrow()
  })

  it('rejects a start outside the grid', () => {
    expect(() =>
      parsePuzzle({ ...minimal, world: { ...minimal.world, start: { x: 3, y: 0, direction: 'east' } } }),
    ).toThrow()
  })

  it('rejects a goal on a wall, a duplicate wall and a wall on the start', () => {
    expect(() =>
      parsePuzzle({
        ...minimal,
        world: { ...minimal.world, walls: [{ x: 2, y: 0 }] },
      }),
    ).toThrow()
    expect(() =>
      parsePuzzle({
        ...minimal,
        world: { ...minimal.world, walls: [{ x: 1, y: 1 }, { x: 1, y: 1 }] },
      }),
    ).toThrow()
    expect(() =>
      parsePuzzle({
        ...minimal,
        world: { ...minimal.world, walls: [{ x: 0, y: 0 }] },
      }),
    ).toThrow()
  })

  it('rejects objects on a wall, duplicate ids and two objects on one cell', () => {
    const withObject = (objects: unknown[]) =>
      parsePuzzle({
        ...minimal,
        world: {
          ...minimal.world,
          walls: [{ x: 1, y: 1 }],
          objects,
        },
      })

    expect(() => withObject([{ id: 'a', x: 1, y: 1 }])).toThrow()
    expect(() =>
      withObject([{ id: 'a', x: 1, y: 0 }, { id: 'a', x: 0, y: 1 }]),
    ).toThrow()
    expect(() =>
      withObject([{ id: 'a', x: 1, y: 0 }, { id: 'b', x: 1, y: 0 }]),
    ).toThrow()
  })

  it('rejects a goal equal to the start and a puzzle with no success condition', () => {
    expect(() =>
      parsePuzzle({
        ...minimal,
        world: { ...minimal.world, goal: { x: 0, y: 0 } },
      }),
    ).toThrow()
    expect(() =>
      parsePuzzle({
        ...minimal,
        world: { ...minimal.world, goal: undefined, objects: [] },
      }),
    ).toThrow()
  })

  it('rejects an unknown field', () => {
    expect(() => parsePuzzle({ ...minimal, surprise: true })).toThrow()
  })
})

describe('puzzle counts', () => {
  it('counts the goal and the step limit', () => {
    expect(countPuzzleChecks(parsePuzzle(minimal))).toBe(2)
    expect(countPuzzleObjects(parsePuzzle(minimal))).toBe(0)
  })

  it('counts required objects and the collision rule', () => {
    const puzzle = parsePuzzle({
      ...minimal,
      rules: { failOnCollision: true },
      world: {
        ...minimal.world,
        objects: [
          { id: 'a', x: 1, y: 0, required: true },
          { id: 'b', x: 1, y: 1, required: false },
        ],
      },
    })
    expect(countPuzzleChecks(puzzle)).toBe(4)
    expect(countPuzzleObjects(puzzle)).toBe(2)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run packages/shared/src/parse-puzzle.test.ts`
Expected: FAIL because `./parse-puzzle` does not exist.

- [ ] **Step 3: Add the shared types**

Create `packages/shared/src/puzzles.ts` with the exact interfaces from spec section 5: `Direction`, `PuzzleAction`, `PuzzleSensor`, `PuzzlePoint`, `PuzzleStart`, `PuzzleObject`, `PuzzleWorld`, `PuzzleRules`, `PuzzleRuntime`, `Puzzle`, `PuzzleOrigin`, `PuzzleRecord`, `PuzzleSummary`, `PuzzleDetail`, `PuzzleTraceStep`, `PuzzleRunResult`, `PuzzleSubmitResponse`.

Add to `packages/shared/src/index.ts`:

```ts
export * from './puzzles'
export * from './parse-puzzle'
```

- [ ] **Step 4: Implement the parser**

Create `packages/shared/src/parse-puzzle.ts` exporting:

```ts
export const PUZZLE_ACTIONS = ['move', 'turnLeft', 'turnRight', 'collect', 'wait'] as const
export const PUZZLE_SENSORS = [
  'wallAhead',
  'objectHere',
  'atGoal',
  'position',
  'direction',
  'stepsLeft',
] as const
export const PUZZLE_DIRECTIONS = ['north', 'east', 'south', 'west'] as const

export function parsePuzzle(input: unknown): Puzzle
export function countPuzzleChecks(puzzle: Pick<Puzzle, 'world' | 'rules'>): number
export function countPuzzleObjects(puzzle: Pick<Puzzle, 'world'>): number
```

Implementation rules:

- Reject non-objects, unknown keys at every level, and wrongly typed known fields.
- `id` matches `/^[a-z0-9][a-z0-9-]*$/`; `title`, `statement`, `starter`, `solution` are non-empty strings.
- `level` defaults to `beginner`; `language` defaults to `typescript` and matches the id pattern.
- `tags` and `hints` default to `[]`; `summary` defaults to `''`.
- `actions`/`sensors` are non-empty, unique, known arrays.
- `stepLimit` is an integer 1–500.
- `rules` defaults to `{}`; `failOnCollision` defaults to `false`.
- `world.width`/`height` are integers 2–40; `start`, `goal`, walls, obstacles and objects are in bounds; the cross-field rules in spec section 6.4 throw.
- Arrays default to `[]`; `goal` is optional; `object.required` defaults to `true`.
- `order` is optional and finite when present.
- `countPuzzleChecks` = goal + required objects + `failOnCollision` + 1.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm vitest run packages/shared/src/parse-puzzle.test.ts`
Expected: PASS.

- [ ] **Step 6: Typecheck and commit**

```bash
pnpm typecheck
git add packages/shared/src/puzzles.ts packages/shared/src/parse-puzzle.ts packages/shared/src/parse-puzzle.test.ts packages/shared/src/index.ts
git commit -m "feat(shared): add puzzle contracts and parser"
```

---

## Task 2: Deterministic puzzle engine

**Files:**
- Create: `apps/api/src/puzzles/engine.ts`
- Create: `apps/api/src/puzzles/engine.test.ts`

**Interfaces:**
- Consumes: type-only imports from `@ts-dojo/shared`; no runtime imports.
- Produces:
  - `PUZZLE_RESULT_MARKER = '__TS_DOJO_PUZZLE_RESULT__'`
  - `PuzzleProgramInput { runtime: PuzzleRuntime; code: string }`
  - `PuzzleProgramResult { kind: 'ok' | 'worker-error'; actions: PuzzleAction[]; logs: string[]; durationMs: number; stop: 'completed' | 'step-limit' | 'runtime-error'; error?: string }`
  - `runPuzzleProgram(input): Promise<PuzzleProgramResult>`
  - `runPuzzleSandbox(input): Promise<void>`
  - `replayPuzzle(runtime, actions, stop, runtimeError?): { trace: PuzzleTraceStep[]; checks: CaseResult[] }`

- [ ] **Step 1: Write the failing engine tests**

The sandbox receives transpiled CommonJS, so the test file imports
`transpileTypeScript` from `../runner/transpile` and its `compile(source)` helper
wraps every `code:` value. This mirrors what `runPuzzle` and
`buildPuzzleProgram` do; the engine itself keeps no runtime imports.

Create `apps/api/src/puzzles/engine.test.ts` with a helper and these cases:

```ts
import { describe, expect, it } from 'vitest'
import type { PuzzleRuntime } from '@ts-dojo/shared'
import { replayPuzzle, runPuzzleProgram } from './engine'

function runtime(overrides: Partial<PuzzleRuntime> = {}): PuzzleRuntime {
  return {
    world: {
      width: 5,
      height: 5,
      start: { x: 0, y: 0, direction: 'east' },
      goal: { x: 4, y: 4 },
      walls: [{ x: 2, y: 2 }],
      obstacles: [{ x: 1, y: 1 }],
      objects: [{ id: 'key', x: 1, y: 0, required: true }],
    },
    actions: ['move', 'turnLeft', 'turnRight', 'collect', 'wait'],
    sensors: ['wallAhead', 'objectHere', 'atGoal', 'position', 'direction', 'stepsLeft'],
    stepLimit: 20,
    rules: {},
    ...overrides,
  }
}

describe('runPuzzleProgram', () => {
  it('runs actions and records one log entry per action', async () => {
    const result = await runPuzzleProgram({
      runtime: runtime(),
      code: `export function main() { move(); collect(); turnRight(); wait() }`,
    })
    expect(result.kind).toBe('ok')
    expect(result.actions).toEqual(['move', 'collect', 'turnRight', 'wait'])
    expect(result.stop).toBe('completed')
  })

  it('returns sensors without consuming steps', async () => {
    const result = await runPuzzleProgram({
      runtime: runtime(),
      code: `export function main() {
        const before = stepsLeft()
        const here = objectHere()
        const dir = direction()
        const pos = position()
        if (before !== 20 || here !== null || dir !== 'east' || pos.x !== 0) throw new Error('bad sensors')
      }`,
    })
    expect(result.kind).toBe('ok')
    expect(result.actions).toEqual([])
  })

  it('marks a blocked move at an obstacle, a wall and the grid edge', async () => {
    const input = runtime({
      world: {
        ...runtime().world,
        walls: [{ x: 3, y: 0 }],
      },
    })
    const result = await runPuzzleProgram({
      runtime: input,
      code: `export function main() {
        move()
        turnRight()
        move()
        turnLeft()
        move()
        move()
        turnLeft()
        move()
      }`,
    })
    expect(result.actions).toHaveLength(8)
    const { trace } = replayPuzzle(input, result.actions, result.stop)
    expect(trace[0]).toMatchObject({ x: 1, y: 0 })
    expect(trace[2]).toMatchObject({ x: 1, y: 0, blocked: true })
    expect(trace[5]).toMatchObject({ x: 2, y: 0, blocked: true })
    expect(trace[7]).toMatchObject({ x: 2, y: 0, blocked: true })
  })

  it('stops at the step limit and records step-limit even when caught', async () => {
    const result = await runPuzzleProgram({
      runtime: runtime({ stepLimit: 2 }),
      code: `export function main() {
        move()
        move()
        try { move() } catch {}
        move()
      }`,
    })
    expect(result.actions).toHaveLength(2)
    expect(result.stop).toBe('step-limit')
  })

  it('reports a missing main, a thrown error and a disallowed call as runtime errors', async () => {
    const missing = await runPuzzleProgram({ runtime: runtime(), code: `export const nope = 1` })
    expect(missing.stop).toBe('runtime-error')
    expect(missing.error).toContain('main')

    const thrown = await runPuzzleProgram({
      runtime: runtime(),
      code: `export function main() { throw new Error('boom') }`,
    })
    expect(thrown.stop).toBe('runtime-error')
    expect(thrown.error).toContain('boom')

    const disallowed = await runPuzzleProgram({
      runtime: runtime({ actions: ['wait'] }),
      code: `export function main() { move() }`,
    })
    expect(disallowed.stop).toBe('runtime-error')
    expect(disallowed.error).toContain('move')
  })

  it('captures console output and caps it at 200 lines', async () => {
    const result = await runPuzzleProgram({
      runtime: runtime(),
      code: `export function main() { for (let i = 0; i < 205; i += 1) console.log(i) }`,
    })
    expect(result.logs).toHaveLength(200)
    expect(result.logs[0]).toBe('5')
  })
})

describe('replayPuzzle', () => {
  it('builds trace state, collected ids and blocked flags', () => {
    const { trace, checks } = replayPuzzle(
      runtime(),
      ['move', 'collect', 'turnLeft', 'move', 'move'],
      'completed',
    )
    expect(trace).toEqual([
      { index: 0, action: 'move', x: 1, y: 0, direction: 'east' },
      { index: 1, action: 'collect', x: 1, y: 0, direction: 'east', collected: 'key' },
      { index: 2, action: 'turnLeft', x: 1, y: 0, direction: 'north' },
      { index: 3, action: 'move', x: 1, y: 0, direction: 'north', blocked: true },
      { index: 4, action: 'move', x: 1, y: 0, direction: 'north', blocked: true },
    ])
    expect(checks.map((check) => check.name)).toEqual([
      'Reach the goal',
      'Collect key',
      'Finish within 20 steps',
    ])
  })

  it('emits the collision check only when failOnCollision is true', () => {
    const withRule = replayPuzzle(
      runtime({ rules: { failOnCollision: true } }),
      ['move', 'move'],
      'completed',
    )
    expect(withRule.checks.map((check) => check.name)).toContain('Avoid obstacles')

    const withoutRule = replayPuzzle(runtime(), ['move', 'move'], 'completed')
    expect(withoutRule.checks.map((check) => check.name)).not.toContain('Avoid obstacles')
  })

  it('evaluates success checks on a partial run and appends the runtime error case', () => {
    const { checks } = replayPuzzle(runtime(), ['move'], 'runtime-error', 'Error: boom')
    expect(checks.map((check) => check.name)).toEqual([
      'Reach the goal',
      'Collect key',
      'Finish within 20 steps',
      'Program completed',
    ])
    expect(checks.at(-1)).toMatchObject({ status: 'error', message: 'Error: boom' })
  })

  it('rejects an unknown action, an over-limit log and an invalid stop', () => {
    expect(() => replayPuzzle(runtime(), ['fly' as never], 'completed')).toThrow()
    expect(() => replayPuzzle(runtime({ stepLimit: 1 }), ['move', 'move'], 'completed')).toThrow()
    expect(() => replayPuzzle(runtime(), [], 'paused' as never)).toThrow()
  })

  it('produces the same final state as execution', async () => {
    const input = runtime()
    const result = await runPuzzleProgram({
      runtime: input,
      code: `export function main() {
        for (let i = 0; i < 3; i += 1) move()
        turnRight()
        move()
        collect()
      }`,
    })
    const { trace } = replayPuzzle(input, result.actions, result.stop)
    const last = trace.at(-1)!
    expect(last).toMatchObject({ x: 3, y: 1, direction: 'south' })
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run apps/api/src/puzzles/engine.test.ts`
Expected: FAIL because `./engine` does not exist.

- [ ] **Step 3: Implement the engine**

Create `apps/api/src/puzzles/engine.ts`. Keep it dependency-free at runtime:

- `import type { ... } from '@ts-dojo/shared'` only.
- Internal state: `{ x, y, direction, collected: Set<string>, collisions, steps }`.
- `directionDelta` maps `north`/`east`/`south`/`west` to `{ x, y }`.
- `isBlocked(runtime, x, y)` is true outside the grid, on a wall or on an obstacle.
- `applyAction(runtime, state, action)` mutates the state and returns a `PuzzleTraceStep`:
  - `move`: target = current + delta; if blocked, `collisions += 1`, keep position, set `blocked: true`; else move.
  - `turnLeft`: `north → west → south → east → north`.
  - `turnRight`: `north → east → south → west → north`.
  - `collect`: first uncollected object on the cell; delete it and set `collected`.
  - `wait`: no state change.
  - Every action increments `steps`; the trace `index` is the action index.
- `runPuzzleProgram`:
  - Create the state, `actions: PuzzleAction[]`, `logs: string[]`, `stepLimitHit = false`.
  - `commit(action)` throws `StepLimitError` when `state.steps >= runtime.stepLimit` (set `stepLimitHit = true` before throwing); otherwise apply the action and push its name.
  - Bind only the names in `runtime.actions` and `runtime.sensors`; `sensors` read the state and never commit.
  - `collect` returns the collected id or `null`.
  - Evaluate with `new Function('exports', 'module', 'console', ...names, input.code)`, then call `await module.exports.main()`.
  - Catch learner errors: `stop = stepLimitHit ? 'step-limit' : 'runtime-error'`; `error = formatError(error)`.
  - A successful `main` with `stepLimitHit` is still `stop: 'step-limit'`.
  - Missing `main` is a runtime error with a message containing `main`.
  - Capture `console.log/info/warn/error/debug`, format values, cap at 200 lines (drop the oldest).
  - `durationMs` uses `performance.now()` when available, otherwise `Date.now()`.
  - Only an unexpected engine failure returns `kind: 'worker-error'`.
- `runPuzzleSandbox(input)` runs `runPuzzleProgram`, catches unexpected errors, writes `\n${PUZZLE_RESULT_MARKER}${JSON.stringify(result)}\n` to `process.stdout`.
- `replayPuzzle`:
  - Throw on an unknown action, `actions.length > stepLimit`, `stop === 'step-limit' && actions.length !== stepLimit`, or an invalid stop.
  - Rebuild the state with `applyAction` and collect the trace.
  - Emit checks in this order: `Reach the goal` (if a goal exists), `Collect <label ?? id>` per required object, `Avoid obstacles` (if `failOnCollision`), `Finish within <N> steps`, then `Program completed` when `stop === 'runtime-error'`.
  - Fail messages: goal `The robot did not reach the goal.`; object `The object "<id>" was not collected.`; collision `The robot hit an obstacle <n> times.`; step limit `The program tried to act after the step limit.`
  - Every check has `durationMs: 0`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run apps/api/src/puzzles/engine.test.ts`
Expected: PASS.

- [ ] **Step 5: Typecheck and commit**

```bash
pnpm typecheck
git add apps/api/src/puzzles/engine.ts apps/api/src/puzzles/engine.test.ts
git commit -m "feat(api): add deterministic puzzle engine and replay"
```

---

## Task 3: Sandbox program builder and local runner

**Files:**
- Create: `apps/api/src/puzzles/program.ts`
- Create: `apps/api/src/puzzles/program.test.ts`
- Create: `apps/api/src/puzzles/run-local.ts`
- Create: `apps/api/src/puzzles/run-local.test.ts`

**Interfaces:**
- Consumes: `transpileTypeScript` from `../runner/transpile`; `PUZZLE_RESULT_MARKER`, `replayPuzzle` from `./engine`.
- Produces:
  - `buildPuzzleProgram(input: { runtime: PuzzleRuntime; code: string }): string`
  - `runPuzzleLocally(runtime: PuzzleRuntime, code: string, options?: { timeoutMs?: number }): PuzzleRunResult`

- [ ] **Step 1: Write the failing program tests**

Create `apps/api/src/puzzles/program.test.ts`:

```ts
import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import type { PuzzleRuntime } from '@ts-dojo/shared'
import { transpileTypeScript } from '../runner/transpile'
import { PUZZLE_RESULT_MARKER } from './engine'
import { buildPuzzleProgram } from './program'

const runtime: PuzzleRuntime = {
  world: {
    width: 4,
    height: 4,
    start: { x: 0, y: 0, direction: 'east' },
    goal: { x: 2, y: 0 },
    walls: [],
    obstacles: [],
    objects: [{ id: 'key', x: 1, y: 0, required: true }],
  },
  actions: ['move', 'collect'],
  sensors: ['objectHere', 'atGoal'],
  stepLimit: 10,
  rules: {},
}

function runProgram(code: string) {
  const transpiled = transpileTypeScript(code)
  if (!transpiled.ok) throw new Error(transpiled.error)
  const program = buildPuzzleProgram({ runtime, code: transpiled.code })
  const stdout = execFileSync(process.execPath, ['-e', program], { encoding: 'utf8' })
  const index = stdout.lastIndexOf(PUZZLE_RESULT_MARKER)
  return JSON.parse(stdout.slice(index + PUZZLE_RESULT_MARKER.length).split('\n')[0])
}

describe('buildPuzzleProgram', () => {
  it('runs a reference solution and returns an action log', () => {
    const result = runProgram(`export function main() {
      move()
      collect()
      move()
    }`)
    expect(result).toMatchObject({
      kind: 'ok',
      actions: ['move', 'collect', 'move'],
      stop: 'completed',
    })
  })

  it('returns a runtime error for a thrown error and a missing main', () => {
    expect(runProgram(`export function main() { throw new Error('boom') }`)).toMatchObject({
      kind: 'ok',
      stop: 'runtime-error',
    })
    expect(runProgram(`export const nope = 1`)).toMatchObject({
      kind: 'ok',
      stop: 'runtime-error',
    })
  })

  it('does not require the shared package at runtime', () => {
    const program = buildPuzzleProgram({ runtime, code: '' })
    expect(program).not.toContain('require("@ts-dojo/shared")')
  })
})
```

- [ ] **Step 2: Run the program tests to verify they fail**

Run: `pnpm vitest run apps/api/src/puzzles/program.test.ts`
Expected: FAIL because `./program` does not exist.

- [ ] **Step 3: Implement the program builder**

Create `apps/api/src/puzzles/program.ts`:

- Read `engine.ts` with `readFileSync(new URL('./engine.ts', import.meta.url), 'utf8')` once at module load.
- Transpile it with `transpileTypeScript`; throw if it fails.
- `buildPuzzleProgram` JSON-stringifies `{ runtime, code }` and returns:

```js
'use strict'
const __TS_DOJO_PUZZLE_INPUT__ = <payload>
const __TS_DOJO_PUZZLE_ENGINE__ = { exports: {} }
;(function (exports, module) {
<transpiled engine>
})(__TS_DOJO_PUZZLE_ENGINE__.exports, __TS_DOJO_PUZZLE_ENGINE__)
__TS_DOJO_PUZZLE_ENGINE__.exports.runPuzzleSandbox(__TS_DOJO_PUZZLE_INPUT__)
```

- The engine source must not contain a runtime `require('@ts-dojo/shared')`; the test above guards it.

- [ ] **Step 4: Run the program tests to verify they pass**

Run: `pnpm vitest run apps/api/src/puzzles/program.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the failing local-runner tests**

Create `apps/api/src/puzzles/run-local.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import type { PuzzleRuntime } from '@ts-dojo/shared'
import { runPuzzleLocally } from './run-local'

const runtime: PuzzleRuntime = {
  world: {
    width: 4,
    height: 4,
    start: { x: 0, y: 0, direction: 'east' },
    goal: { x: 2, y: 0 },
    walls: [],
    obstacles: [],
    objects: [],
  },
  actions: ['move'],
  sensors: ['atGoal'],
  stepLimit: 10,
  rules: {},
}

describe('runPuzzleLocally', () => {
  it('returns a replay with trace and checks', () => {
    const result = runPuzzleLocally(runtime, `export function main() { move(); move() }`)
    expect(result.kind).toBe('ok')
    expect(result.trace).toHaveLength(2)
    expect(result.cases.every((check) => check.status === 'pass')).toBe(true)
  })

  it('maps a timeout to kind "timeout"', () => {
    const result = runPuzzleLocally(runtime, `export function main() { while (true) {} }`, {
      timeoutMs: 100,
    })
    expect(result.kind).toBe('timeout')
    expect(result.trace).toEqual([])
  })

  it('maps a syntax error to kind "compile-error"', () => {
    const result = runPuzzleLocally(runtime, `export function main( {`)
    expect(result.kind).toBe('compile-error')
  })
})
```

- [ ] **Step 6: Run the local-runner tests to verify they fail**

Run: `pnpm vitest run apps/api/src/puzzles/run-local.test.ts`
Expected: FAIL because `./run-local` does not exist.

- [ ] **Step 7: Implement the local runner**

Create `apps/api/src/puzzles/run-local.ts`:

- Transpile with `transpileTypeScript`; a failure returns `{ kind: 'compile-error', cases: [], logs: [], durationMs, trace: [], error }`.
- Build the program and call `execFileSync(process.execPath, ['-e', program], { encoding: 'utf8', timeout: options.timeoutMs ?? 5000, maxBuffer: 5 * 1024 * 1024 })`.
- A timeout (`error.code === 'ETIMEDOUT'` or `signal === 'SIGTERM'`) returns `kind: 'timeout'` with no trace.
- Any other spawn failure returns `kind: 'worker-error'`.
- Parse the last `PUZZLE_RESULT_MARKER` line; a missing or malformed payload returns `kind: 'worker-error'`.
- A `kind: 'worker-error'` payload returns `kind: 'worker-error'` with its error and no trace.
- Otherwise call `replayPuzzle(runtime, actions, stop, error)` and return `{ kind: 'ok', cases: checks, logs, durationMs, trace }`.
- A replay failure returns `kind: 'worker-error'`.

- [ ] **Step 8: Run all puzzle tests, typecheck and commit**

```bash
pnpm vitest run apps/api/src/puzzles
pnpm typecheck
git add apps/api/src/puzzles/program.ts apps/api/src/puzzles/program.test.ts apps/api/src/puzzles/run-local.ts apps/api/src/puzzles/run-local.test.ts
git commit -m "feat(api): build and run puzzle sandbox programs locally"
```

## Task 4: Puzzle table and repository

**Files:**
- Modify: `apps/api/src/db/schema.ts`
- Create: `apps/api/src/db/puzzles.ts`
- Create: `apps/api/drizzle/0003_*.sql` (generated)

**Interfaces:**
- Consumes: `PuzzleAction`, `PuzzleDetail`, `PuzzleOrigin`, `PuzzleRecord`, `PuzzleRules`, `PuzzleSensor`, `PuzzleSummary`, `PuzzleWorld`, `Level` from `@ts-dojo/shared`; `countPuzzleChecks`, `countPuzzleObjects`.
- Produces: `puzzles` Drizzle table; `PuzzleRow`, `NewPuzzleRow`; `listPuzzleSummaries()`, `getPuzzleRecord(id)`, `getPuzzleDetail(id)`, `insertSeedPuzzles(puzzles)`, `createPuzzle(record)`, `updatePuzzle(record)`, `deletePuzzle(id)`.

- [ ] **Step 1: Add the `puzzles` table**

In `apps/api/src/db/schema.ts`, add a `puzzles` table with the columns in spec section 9:

```ts
export const puzzles = pgTable('puzzles', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  level: text('level').$type<Level>().notNull(),
  language: text('language').notNull(),
  tags: jsonb('tags').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  summary: text('summary').notNull().default(''),
  statement: text('statement').notNull(),
  starter: text('starter').notNull(),
  solution: text('solution').notNull(),
  hints: jsonb('hints').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  actions: jsonb('actions').$type<PuzzleAction[]>().notNull(),
  sensors: jsonb('sensors').$type<PuzzleSensor[]>().notNull(),
  stepLimit: integer('step_limit').notNull(),
  rules: jsonb('rules').$type<PuzzleRules>().notNull().default(sql`'{}'::jsonb`),
  world: jsonb('world').$type<PuzzleWorld>().notNull(),
  sortOrder: integer('sort_order'),
  origin: text('origin').$type<PuzzleOrigin>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type PuzzleRow = typeof puzzles.$inferSelect
export type NewPuzzleRow = typeof puzzles.$inferInsert
```

Import the new types from `@ts-dojo/shared`.

- [ ] **Step 2: Generate the migration**

Run: `pnpm db:generate`
Expected: a new `apps/api/drizzle/0003_*.sql` creating `puzzles` and updating the journal. Inspect it: all columns, defaults and the primary key are present; no other table changes.

- [ ] **Step 3: Implement the repository**

Create `apps/api/src/db/puzzles.ts` with the same patterns as `db/exercises.ts`:

- `listPuzzleSummaries()` selects catalog fields plus `world`, `rules` and `stepLimit`; maps to `PuzzleSummary` with `checkCount: countPuzzleChecks(...)`, `objectCount: countPuzzleObjects(...)`, and omits `order` when `sortOrder` is null. Order by `sortOrder ASC NULLS LAST`, level rank, title.
- `getPuzzleRecord(id)` returns `PuzzleRecord | undefined`.
- `getPuzzleDetail(id)` returns `PuzzleDetail | undefined` (includes `solution`, `world`, `actions`, `sensors`, `rules`).
- `insertSeedPuzzles(seed)` inserts with `onConflictDoNothing()` and returns `{ inserted, skipped }`.
- `createPuzzle(record)` inserts and throws `conflict('A puzzle with the id "<id>" already exists.')` when nothing returns.
- `updatePuzzle(record)` updates all mutable fields, sets `updatedAt`, and throws `conflict` when nothing returns.
- `deletePuzzle(id)` runs one transaction: delete `submissions` where `targetKind = 'puzzle'` and `targetId = id`, then delete the puzzle, returning the deleted `origin | undefined`.

- [ ] **Step 4: Verify the migration and typecheck**

Run:
```bash
pnpm db:generate
pnpm typecheck
```
Expected: `db:generate` reports no further changes; typecheck passes.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/db/schema.ts apps/api/src/db/puzzles.ts apps/api/drizzle
git commit -m "feat(api): add puzzles table and repository"
```

---

## Task 5: Seed puzzles and the content gate

**Files:**
- Create: `puzzles/reach-the-exit.json`
- Create: `puzzles/turn-the-corner.json`
- Create: `puzzles/collect-the-key.json`
- Create: `puzzles/coin-maze.json`
- Modify: `apps/api/src/seed.ts`
- Create: `apps/api/src/puzzles/seed.test.ts`

**Interfaces:**
- Consumes: `parsePuzzle`; `runPuzzleLocally`; `insertSeedPuzzles`.
- Produces: four seed files; a seed command that validates puzzles before inserting; a content test in `pnpm test`.

- [ ] **Step 1: Write the failing seed-content test**

Create `apps/api/src/puzzles/seed.test.ts`:

```ts
import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parsePuzzle } from '@ts-dojo/shared'
import { runPuzzleLocally } from './run-local'

const DIRECTORY = fileURLToPath(new URL('../../../../puzzles/', import.meta.url))

async function loadPuzzles() {
  const files = (await readdir(DIRECTORY)).filter((file) => file.endsWith('.json')).sort()
  return Promise.all(
    files.map(async (file) => ({
      file,
      puzzle: parsePuzzle(JSON.parse(await readFile(`${DIRECTORY}${file}`, 'utf8'))),
    })),
  )
}

describe('seed puzzles', () => {
  it('has at least four puzzles with unique ids', async () => {
    const items = await loadPuzzles()
    expect(items.length).toBeGreaterThanOrEqual(4)
    expect(new Set(items.map((item) => item.puzzle.id)).size).toBe(items.length)
  })

  it('has a reference solution that passes every check', async () => {
    for (const { file, puzzle } of await loadPuzzles()) {
      const result = runPuzzleLocally(puzzle, puzzle.solution)
      expect(result.kind, file).toBe('ok')
      expect(result.cases.every((check) => check.status === 'pass'), file).toBe(true)
    }
  })

  it('has a starter that fails at least one check', async () => {
    for (const { file, puzzle } of await loadPuzzles()) {
      const result = runPuzzleLocally(puzzle, puzzle.starter)
      const allPassed =
        result.kind === 'ok' &&
        result.cases.length > 0 &&
        result.cases.every((check) => check.status === 'pass')
      expect(allPassed, file).toBe(false)
    }
  })

  it('exercises the collision rule', async () => {
    const items = await loadPuzzles()
    expect(items.some((item) => item.puzzle.rules.failOnCollision === true)).toBe(true)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run apps/api/src/puzzles/seed.test.ts`
Expected: FAIL because `puzzles/` does not exist.

- [ ] **Step 3: Create the four seed files**

Use this shared starter for all four:

```ts
export function main() {
  // Your program here.
}
```

**`reach-the-exit`**

| Field | Value |
| --- | --- |
| level | `beginner` |
| tags | `["movement", "loops"]` |
| summary | `Walk to the exit in a straight line.` |
| actions | `["move"]` |
| sensors | `["atGoal", "stepsLeft"]` |
| stepLimit | `20` |
| rules | `{}` |
| world | `6x3`; start `(0,1,east)`; goal `(5,1)`; no walls, obstacles or objects |

```ts
export function main() {
  while (!atGoal()) move()
}
```

**`turn-the-corner`**

| Field | Value |
| --- | --- |
| level | `beginner` |
| tags | `["turning", "sensors"]` |
| summary | `Follow the wall, turn the corner and reach the exit.` |
| actions | `["move", "turnLeft", "turnRight"]` |
| sensors | `["wallAhead", "atGoal"]` |
| stepLimit | `25` |
| rules | `{}` |
| world | `6x5`; start `(0,0,east)`; goal `(4,3)`; walls `(5,0)` and `(4,4)` |

```ts
export function main() {
  while (!wallAhead()) move()
  turnRight()
  while (!wallAhead()) move()
}
```

**`collect-the-key`**

| Field | Value |
| --- | --- |
| level | `intermediate` |
| tags | `["objects", "loops"]` |
| summary | `Walk to the key, collect it, then reach the exit.` |
| actions | `["move", "turnLeft", "turnRight", "collect"]` |
| sensors | `["wallAhead", "objectHere", "atGoal", "position", "direction"]` |
| stepLimit | `60` |
| rules | `{}` |
| world | `7x5`; start `(0,0,east)`; goal `(6,4)`; object `key` at `(3,1)` required |

```ts
export function main() {
  for (let step = 0; step < 3; step += 1) move()
  turnRight()
  move()
  collect()
  turnLeft()
  for (let step = 0; step < 3; step += 1) move()
  turnRight()
  for (let step = 0; step < 3; step += 1) move()
}
```

**`coin-maze`**

| Field | Value |
| --- | --- |
| level | `intermediate` |
| tags | `["maze", "objects", "conditions"]` |
| summary | `Collect three coins and reach the exit without hitting a wall.` |
| actions | `["move", "turnLeft", "turnRight", "collect"]` |
| sensors | `["objectHere", "atGoal"]` |
| stepLimit | `80` |
| rules | `{"failOnCollision": true}` |
| world | `7x7`; start `(0,0,east)`; goal `(6,6)`; walls: `(0..5,2)` and `(1..6,4)`; objects `coin-1 (3,0)`, `coin-2 (3,3)`, `coin-3 (3,6)`, all required |

```ts
export function main() {
  for (let step = 0; step < 6; step += 1) {
    move()
    if (objectHere()) collect()
  }
  turnRight()
  for (let step = 0; step < 3; step += 1) move()
  turnRight()
  for (let step = 0; step < 6; step += 1) {
    move()
    if (objectHere()) collect()
  }
  turnLeft()
  for (let step = 0; step < 3; step += 1) move()
  turnLeft()
  for (let step = 0; step < 6; step += 1) {
    move()
    if (objectHere()) collect()
  }
}
```

Encode each table as a JSON object with the fields in spec section 6.1. The `world.walls` arrays are `[{x,y}, ...]`; `coin-maze` walls are the twelve cells `(0,2)…(5,2)` and `(1,4)…(6,4)`.

- [ ] **Step 4: Run the content test to verify it passes**

Run: `pnpm vitest run apps/api/src/puzzles/seed.test.ts`
Expected: PASS. If a solution fails, fix the coordinates or the solution, not the test.

- [ ] **Step 5: Extend the seed command**

Modify `apps/api/src/seed.ts`:

- Read `exercises/*.json` as today.
- Read `puzzles/*.json` with `parsePuzzle`.
- Before migrations, validate each puzzle with `runPuzzleLocally`:
  - solution must be `kind === 'ok'` and every check `pass`;
  - starter must not be `kind === 'ok'` with every check `pass`;
  - throw `Invalid seed puzzle "<file>": <detail>` on failure.
- Run migrations.
- Insert exercises with `insertSeedExercises` and puzzles with `insertSeedPuzzles`.
- Log both counts and keep the "existing rows were not modified" note.

- [ ] **Step 6: Verify the seed end to end**

Run:
```bash
pnpm vitest run apps/api/src/puzzles/seed.test.ts
pnpm typecheck
pnpm seed
```
Expected: 12 exercises and 4 puzzles inserted on a clean database; on a seeded database, `0 inserted` and `4 already present`.

- [ ] **Step 7: Commit**

```bash
git add puzzles apps/api/src/seed.ts apps/api/src/puzzles/seed.test.ts
git commit -m "feat: seed four robot puzzles with a content gate"
```

---

## Task 6: Piston run service and ingestion gate

**Files:**
- Create: `apps/api/src/puzzles/run-puzzle.ts`
- Create: `apps/api/src/puzzles/run-puzzle.test.ts`
- Create: `apps/api/src/puzzles/validate-puzzle.ts`
- Create: `apps/api/src/puzzles/validate-puzzle.test.ts`

**Interfaces:**
- Consumes: `getLanguageRunner`, `executeInPiston`, `PistonExecution`, `PistonError`, `buildPuzzleProgram`, `replayPuzzle`, `PUZZLE_RESULT_MARKER`, `badRequest`.
- Produces:
  - `RunnablePuzzle` (language + runtime fields)
  - `runPuzzle(puzzle: RunnablePuzzle, code: string): Promise<PuzzleRunResult>`
  - `validatePuzzle(puzzle: Puzzle): Promise<void>`

- [ ] **Step 1: Write the failing run-service tests**

Create `apps/api/src/puzzles/run-puzzle.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PuzzleRuntime } from '@ts-dojo/shared'
import { PistonError } from '../runner/piston'
import { PUZZLE_RESULT_MARKER } from './engine'

const mocks = vi.hoisted(() => ({ executeInPiston: vi.fn() }))
vi.mock('../runner/piston', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../runner/piston')>()),
  executeInPiston: mocks.executeInPiston,
}))

import { runPuzzle } from './run-puzzle'

const runtime: PuzzleRuntime & { language: string } = {
  language: 'typescript',
  world: {
    width: 4,
    height: 4,
    start: { x: 0, y: 0, direction: 'east' },
    goal: { x: 2, y: 0 },
    walls: [],
    obstacles: [],
    objects: [],
  },
  actions: ['move'],
  sensors: ['atGoal'],
  stepLimit: 10,
  rules: {},
}

function output(payload: unknown, overrides = {}) {
  return {
    stdout: `\n${PUZZLE_RESULT_MARKER}${JSON.stringify(payload)}\n`,
    stderr: '',
    signal: null,
    message: null,
    wallTimeMs: 5,
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('runPuzzle', () => {
  it('replays a valid action log', async () => {
    mocks.executeInPiston.mockResolvedValue(
      output({
        kind: 'ok',
        actions: ['move', 'move'],
        logs: ['hello'],
        durationMs: 5,
        stop: 'completed',
      }),
    )
    const result = await runPuzzle(runtime, `export function main() { move(); move() }`)
    expect(result.kind).toBe('ok')
    expect(result.trace).toHaveLength(2)
    expect(result.cases.every((check) => check.status === 'pass')).toBe(true)
    expect(result.logs).toEqual(['hello'])
  })

  it('returns a compile error without calling Piston', async () => {
    const result = await runPuzzle(runtime, `export function main( {`)
    expect(result.kind).toBe('compile-error')
    expect(result.trace).toEqual([])
    expect(mocks.executeInPiston).not.toHaveBeenCalled()
  })

  it('maps a killed execution to timeout', async () => {
    mocks.executeInPiston.mockResolvedValue(
      output(null, { stdout: '', signal: 'SIGKILL', wallTimeMs: 5000 }),
    )
    const result = await runPuzzle(runtime, `export function main() { move() }`)
    expect(result.kind).toBe('timeout')
    expect(result.trace).toEqual([])
  })

  it('returns a worker error for a missing marker or a forged action', async () => {
    mocks.executeInPiston.mockResolvedValueOnce(output(null, { stdout: '' }))
    const missing = await runPuzzle(runtime, `export function main() { move() }`)
    expect(missing.kind).toBe('worker-error')

    mocks.executeInPiston.mockResolvedValueOnce(
      output({
        kind: 'ok',
        actions: ['fly'],
        logs: [],
        durationMs: 1,
        stop: 'completed',
      }),
    )
    const forged = await runPuzzle(runtime, `export function main() { move() }`)
    expect(forged.kind).toBe('worker-error')
    expect(forged.trace).toEqual([])
  })

  it('propagates a PistonError so the route returns 502', async () => {
    mocks.executeInPiston.mockRejectedValue(new PistonError('down'))
    await expect(runPuzzle(runtime, `export function main() { move() }`)).rejects.toBeInstanceOf(
      PistonError,
    )
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run apps/api/src/puzzles/run-puzzle.test.ts`
Expected: FAIL because `./run-puzzle` does not exist.

- [ ] **Step 3: Implement `runPuzzle`**

Create `apps/api/src/puzzles/run-puzzle.ts`:

- Transpile with `getLanguageRunner(puzzle.language).transpile(code)`. A failure returns `compile-error` with `trace: []`.
- Build the program with `buildPuzzleProgram({ runtime: puzzle, code: transpiled.code })`.
- Execute on Piston with the runner's `pistonLanguage`, `pistonVersion` and `fileName`.
- `signal === 'SIGKILL'` returns `timeout`; another signal returns `worker-error`.
- Find the last `PUZZLE_RESULT_MARKER`; missing or malformed JSON returns `worker-error`.
- Validate the payload: `kind` is `ok` or `worker-error`; `actions` is an array of known action strings; `logs` is a string array (cap at 200); `durationMs` is a number; `stop` is one of the three values.
- A `worker-error` payload returns `worker-error` with its error and `trace: []`.
- Replay with `replayPuzzle`. A replay throw returns `worker-error`.
- Return `{ kind: 'ok', cases: checks, logs, durationMs, trace }`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run apps/api/src/puzzles/run-puzzle.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the failing validation tests**

Create `apps/api/src/puzzles/validate-puzzle.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Puzzle, PuzzleRunResult } from '@ts-dojo/shared'

const mocks = vi.hoisted(() => ({ runPuzzle: vi.fn() }))
vi.mock('./run-puzzle', () => ({ runPuzzle: mocks.runPuzzle }))

import { validatePuzzle } from './validate-puzzle'

const puzzle = {
  id: 'demo',
  title: 'Demo',
  level: 'beginner',
  language: 'typescript',
  tags: [],
  summary: '',
  statement: 'Reach the goal.',
  starter: 'export function main() {}',
  solution: 'export function main() { move() }',
  hints: [],
  actions: ['move'],
  sensors: ['atGoal'],
  stepLimit: 10,
  rules: {},
  world: {
    width: 3,
    height: 3,
    start: { x: 0, y: 0, direction: 'east' },
    goal: { x: 2, y: 0 },
    walls: [],
    obstacles: [],
    objects: [],
  },
} as Puzzle

function result(overrides: Partial<PuzzleRunResult>): PuzzleRunResult {
  return {
    kind: 'ok',
    cases: [{ name: 'Reach the goal', status: 'pass', durationMs: 0 }],
    logs: [],
    durationMs: 1,
    trace: [],
    ...overrides,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('validatePuzzle', () => {
  it('accepts a passing solution and a failing starter', async () => {
    mocks.runPuzzle
      .mockResolvedValueOnce(result({}))
      .mockResolvedValueOnce(result({ cases: [{ name: 'Reach the goal', status: 'fail', durationMs: 0 }] }))
    await expect(validatePuzzle(puzzle)).resolves.toBeUndefined()
  })

  it('rejects a solution that does not pass every check', async () => {
    mocks.runPuzzle.mockResolvedValueOnce(
      result({ cases: [{ name: 'Reach the goal', status: 'fail', durationMs: 0 }] }),
    )
    await expect(validatePuzzle(puzzle)).rejects.toMatchObject({ status: 400 })
  })

  it('rejects a solution that cannot run', async () => {
    mocks.runPuzzle.mockResolvedValueOnce(result({ kind: 'timeout', cases: [] }))
    await expect(validatePuzzle(puzzle)).rejects.toMatchObject({ status: 400 })
  })

  it('rejects a starter that already passes', async () => {
    mocks.runPuzzle
      .mockResolvedValueOnce(result({}))
      .mockResolvedValueOnce(result({}))
    await expect(validatePuzzle(puzzle)).rejects.toMatchObject({ status: 400 })
  })

  it('accepts a starter that errors or times out', async () => {
    mocks.runPuzzle
      .mockResolvedValueOnce(result({}))
      .mockResolvedValueOnce(result({ kind: 'compile-error', cases: [] }))
    await expect(validatePuzzle(puzzle)).resolves.toBeUndefined()
  })
})
```

- [ ] **Step 6: Run the tests to verify they fail**

Run: `pnpm vitest run apps/api/src/puzzles/validate-puzzle.test.ts`
Expected: FAIL because `./validate-puzzle` does not exist.

- [ ] **Step 7: Implement `validatePuzzle`**

Create `apps/api/src/puzzles/validate-puzzle.ts`:

- Reject a missing or empty `solution` with `badRequest('The "solution" field is required to validate a puzzle.', [...])`.
- Run the solution; if `kind !== 'ok'`, reject with `describeRun`.
- If any check is not `pass`, reject with one detail per failing check.
- Run the starter; if `kind === 'ok'` and every check passes, reject with `The starter code already passes every check.`
- A compile error, timeout or worker error from the starter is accepted.

- [ ] **Step 8: Run the tests, typecheck and commit**

```bash
pnpm vitest run apps/api/src/puzzles
pnpm typecheck
git add apps/api/src/puzzles/run-puzzle.ts apps/api/src/puzzles/run-puzzle.test.ts apps/api/src/puzzles/validate-puzzle.ts apps/api/src/puzzles/validate-puzzle.test.ts
git commit -m "feat(api): run and validate puzzles on Piston"
```

---

## Task 7: Puzzle catalog, detail, guide and run routes

**Files:**
- Create: `apps/api/src/schemas/puzzle.ts`
- Create: `apps/api/src/routes/puzzles.ts`
- Create: `apps/api/src/routes/puzzles-http.test.ts`
- Create: `apps/api/src/services/puzzle-guide.ts`
- Create: `apps/api/src/services/puzzle-guide.test.ts`
- Create: `docs/AGENT-PUZZLE-GUIDE.md` (initial version; completed in Task 13)
- Modify: `apps/api/src/app.ts`

**Interfaces:**
- Consumes: repository, `runPuzzle`, `readPuzzleGuide`, `parsePuzzle`, `SUPPORTED_LANGUAGES`, `idParamsSchema`.
- Produces: `puzzleRoutes` with `GET /api/puzzles`, `GET /api/puzzle-guide`, `GET /api/puzzles/:id`, `POST /api/puzzles/:id/run`; `puzzleBodySchema`, `puzzleRunBodySchema`; `readPuzzleGuide()`.

- [ ] **Step 1: Write the failing route tests**

Create `apps/api/src/routes/puzzles-http.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PuzzleDetail, PuzzleRecord, PuzzleRunResult, PuzzleSummary } from '@ts-dojo/shared'
import { PistonError } from '../runner/piston'

const mocks = vi.hoisted(() => ({
  listPuzzleSummaries: vi.fn(),
  getPuzzleRecord: vi.fn(),
  getPuzzleDetail: vi.fn(),
  createPuzzle: vi.fn(),
  updatePuzzle: vi.fn(),
  deletePuzzle: vi.fn(),
  runPuzzle: vi.fn(),
  validatePuzzle: vi.fn(),
  readPuzzleGuide: vi.fn(),
}))

vi.mock('../db/puzzles', () => ({
  listPuzzleSummaries: mocks.listPuzzleSummaries,
  getPuzzleRecord: mocks.getPuzzleRecord,
  getPuzzleDetail: mocks.getPuzzleDetail,
  createPuzzle: mocks.createPuzzle,
  updatePuzzle: mocks.updatePuzzle,
  deletePuzzle: mocks.deletePuzzle,
}))
vi.mock('../puzzles/run-puzzle', () => ({ runPuzzle: mocks.runPuzzle }))
vi.mock('../puzzles/validate-puzzle', () => ({ validatePuzzle: mocks.validatePuzzle }))
vi.mock('../services/puzzle-guide', () => ({ readPuzzleGuide: mocks.readPuzzleGuide }))

import { createApp } from '../app'

const app = createApp()

const world = {
  width: 3,
  height: 3,
  start: { x: 0, y: 0, direction: 'east' as const },
  goal: { x: 2, y: 0 },
  walls: [],
  obstacles: [],
  objects: [],
}

const summary: PuzzleSummary = {
  id: 'demo',
  title: 'Demo',
  level: 'beginner',
  language: 'typescript',
  tags: [],
  summary: '',
  stepLimit: 10,
  checkCount: 2,
  objectCount: 0,
  origin: 'seed',
}

const record: PuzzleRecord = {
  ...summary,
  statement: 'Reach the goal.',
  starter: 'export function main() {}',
  solution: 'export function main() { move(); move() }',
  hints: [],
  actions: ['move'],
  sensors: ['atGoal'],
  rules: {},
  world,
}

const detail: PuzzleDetail = {
  ...summary,
  statement: record.statement,
  starter: record.starter,
  solution: record.solution,
  hints: [],
  actions: record.actions,
  sensors: record.sensors,
  rules: record.rules,
  world,
}

const runResult: PuzzleRunResult = {
  kind: 'ok',
  cases: [{ name: 'Reach the goal', status: 'pass', durationMs: 0 }],
  logs: [],
  durationMs: 5,
  trace: [{ index: 0, action: 'move', x: 1, y: 0, direction: 'east' }],
}

function request(path: string, init?: RequestInit) {
  return app.handle(new Request(`http://127.0.0.1${path}`, init))
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('puzzle catalog routes', () => {
  it('lists puzzles', async () => {
    mocks.listPuzzleSummaries.mockResolvedValue([summary])
    const response = await request('/api/puzzles')
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual([summary])
  })

  it('returns a detail and 404 for an unknown id', async () => {
    mocks.getPuzzleDetail.mockResolvedValueOnce(detail)
    const found = await request('/api/puzzles/demo')
    expect(found.status).toBe(200)
    await expect(found.json()).resolves.toEqual(detail)

    mocks.getPuzzleDetail.mockResolvedValueOnce(undefined)
    const missing = await request('/api/puzzles/nope')
    expect(missing.status).toBe(404)
  })

  it('serves the guide as Markdown and 404 when it is missing', async () => {
    mocks.readPuzzleGuide.mockResolvedValueOnce('# Guide')
    const ok = await request('/api/puzzle-guide')
    expect(ok.status).toBe(200)
    expect(ok.headers.get('content-type')).toContain('text/markdown')

    mocks.readPuzzleGuide.mockRejectedValueOnce(new Error('missing'))
    const missing = await request('/api/puzzle-guide')
    expect(missing.status).toBe(404)
  })
})

describe('POST /api/puzzles/:id/run', () => {
  it('returns the trace from a valid run', async () => {
    mocks.getPuzzleRecord.mockResolvedValue(record)
    mocks.runPuzzle.mockResolvedValue(runResult)
    const response = await request('/api/puzzles/demo/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'export function main() {}' }),
    })
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual(runResult)
  })

  it('returns 404 for an unknown puzzle', async () => {
    mocks.getPuzzleRecord.mockResolvedValue(undefined)
    const response = await request('/api/puzzles/nope/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'x' }),
    })
    expect(response.status).toBe(404)
  })

  it('returns 502 when Piston is unavailable', async () => {
    mocks.getPuzzleRecord.mockResolvedValue(record)
    mocks.runPuzzle.mockRejectedValueOnce(new PistonError('down'))
    const response = await request('/api/puzzles/demo/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'export function main() {}' }),
    })
    expect(response.status).toBe(502)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run apps/api/src/routes/puzzles-http.test.ts`
Expected: FAIL because the routes and services do not exist.

- [ ] **Step 3: Add the request schema**

Create `apps/api/src/schemas/puzzle.ts` with `puzzleBodySchema` and `puzzleRunBodySchema`:

- `puzzleBodySchema` documents every field in spec section 6.1, including nested `world`, `rules`, `start`, `goal`, points and objects. Use `t.Integer()` for coordinates and `stepLimit`, `t.Union` for level, actions, sensors and directions, and optional arrays for walls/obstacles/objects.
- `puzzleRunBodySchema` is `t.Object({ code: t.String({ minLength: 1, maxLength: 100_000 }) })`.
- The shared parser remains the source of truth for normalization and cross-field rules; the route maps validation errors to `badRequest('The puzzle is invalid.', [message])`.

- [ ] **Step 4: Add the guide service and an initial guide**

Create `apps/api/src/services/puzzle-guide.ts`:

```ts
import { readFile } from 'node:fs/promises'

const GUIDE_URL = new URL('../../../../docs/AGENT-PUZZLE-GUIDE.md', import.meta.url)

export async function readPuzzleGuide(): Promise<string> {
  return readFile(GUIDE_URL, 'utf8')
}
```

Create `docs/AGENT-PUZZLE-GUIDE.md` with the exact title `# Robot puzzle authoring guide`, a one-line description and a link to the spec. Task 13 completes it.

Create `apps/api/src/services/puzzle-guide.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { readPuzzleGuide } from './puzzle-guide'

describe('readPuzzleGuide', () => {
  it('returns the Markdown guide', async () => {
    await expect(readPuzzleGuide()).resolves.toContain('# Robot puzzle authoring guide')
  })
})
```

- [ ] **Step 5: Implement the routes**

Create `apps/api/src/routes/puzzles.ts`:

```ts
export const puzzleRoutes = new Elysia({ prefix: '/api' })
  .get('/puzzles', () => listPuzzleSummaries(), { detail: { tags: ['puzzles'], ... } })
  .get('/puzzle-guide', async () => {
    try {
      return new Response(await readPuzzleGuide(), {
        headers: { 'content-type': 'text/markdown; charset=utf-8' },
      })
    } catch {
      throw notFound('The puzzle guide is not available.')
    }
  })
  .get('/puzzles/:id', async ({ params }) => {
    const puzzle = await getPuzzleDetail(params.id)
    if (!puzzle) throw notFound(`The puzzle "${params.id}" does not exist.`)
    return puzzle
  }, { params: idParamsSchema })
  .post('/puzzles/:id/run', async ({ params, body }) => {
    const puzzle = await getPuzzleRecord(params.id)
    if (!puzzle) throw notFound(`The puzzle "${params.id}" does not exist.`)
    return runPuzzle(puzzle, body.code)
  }, { params: idParamsSchema, body: puzzleRunBodySchema })
```

Add OpenAPI `detail` metadata to each route, matching the exercise routes.

- [ ] **Step 6: Register the routes and run the tests**

In `apps/api/src/app.ts`, import `puzzleRoutes` and add `.use(puzzleRoutes)` after `submissionRoutes`.

Run:
```bash
pnpm vitest run apps/api/src/routes/puzzles-http.test.ts apps/api/src/services/puzzle-guide.test.ts
pnpm typecheck
```
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/schemas/puzzle.ts apps/api/src/routes/puzzles.ts apps/api/src/routes/puzzles-http.test.ts apps/api/src/services/puzzle-guide.ts apps/api/src/services/puzzle-guide.test.ts apps/api/src/app.ts docs/AGENT-PUZZLE-GUIDE.md
git commit -m "feat(api): add puzzle catalog, detail, guide and run routes"
```

---

## Task 8: Puzzle submissions, history, clear and CRUD

**Files:**
- Create: `apps/api/src/services/submissions-history.ts`
- Modify: `apps/api/src/routes/submissions.ts`
- Modify: `apps/api/src/routes/puzzles.ts`
- Modify: `apps/api/src/routes/puzzles-http.test.ts`

**Interfaces:**
- Consumes: `createSubmission`, `buildSubmissionRecord`, `submissionListQuerySchema`, `submissionBodySchema`, `countPuzzleChecks`, `deletePuzzle`, `createPuzzle`, `updatePuzzle`.
- Produces: `parseSubmissionListQuery`, `readSubmissionPage`, `clearSubmissionHistory`; puzzle submit/history/clear/create/update/delete routes.

- [ ] **Step 1: Add the failing submission and CRUD tests**

Append to `apps/api/src/routes/puzzles-http.test.ts`. Extend the hoisted mocks with `createSubmission`, `listSubmissionSummaries`, `countSubmissions`, `deleteSubmissionsForTarget` and mock `../db/submissions` and `../services/submissions` as needed.

```ts
it('stores a puzzle submission with metrics null and challenge false', async () => {
  const submission = {
    id: 'sub-1',
    targetKind: 'puzzle' as const,
    targetId: 'demo',
    language: 'typescript',
    status: 'passed' as const,
    kind: 'ok' as const,
    durationMs: 5,
    testCount: 2,
    passedCount: 2,
    challenge: false,
    metrics: null,
    createdAt: '2026-12-06T00:00:00.000Z',
    code: 'export function main() {}',
    cases: runResult.cases,
  }
  mocks.getPuzzleRecord.mockResolvedValue(record)
  mocks.runPuzzle.mockResolvedValue(runResult)
  mocks.createSubmission.mockResolvedValue(submission)

  const response = await request('/api/puzzles/demo/submissions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: 'export function main() {}' }),
  })

  expect(response.status).toBe(201)
  await expect(response.json()).resolves.toEqual({ submission, trace: runResult.trace })
  expect(mocks.createSubmission).toHaveBeenCalledWith(
    expect.objectContaining({
      targetKind: 'puzzle',
      targetId: 'demo',
      metrics: null,
      challenge: false,
      testCount: 2,
    }),
  )
})

it('lists and clears puzzle history', async () => {
  mocks.getPuzzleRecord.mockResolvedValue(record)
  mocks.listSubmissionSummaries.mockResolvedValue([])
  mocks.countSubmissions.mockResolvedValue(0)

  const listed = await request('/api/puzzles/demo/submissions?limit=10&offset=0')
  expect(listed.status).toBe(200)
  await expect(listed.json()).resolves.toEqual({ items: [], total: 0, limit: 10, offset: 0 })

  mocks.deleteSubmissionsForTarget.mockResolvedValue(0)
  const cleared = await request('/api/puzzles/demo/submissions', { method: 'DELETE' })
  expect(cleared.status).toBe(204)
})

it('creates, updates and deletes a custom puzzle', async () => {
  mocks.validatePuzzle.mockResolvedValue(undefined)
  mocks.getPuzzleRecord
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce({ ...record, origin: 'custom' })
  mocks.createPuzzle.mockResolvedValue({ ...record, origin: 'custom' })
  mocks.getPuzzleDetail
    .mockResolvedValueOnce({ ...detail, origin: 'custom' })
    .mockResolvedValueOnce({ ...detail, origin: 'custom' })
  mocks.updatePuzzle.mockResolvedValue({ ...record, origin: 'custom' })

  const body = {
    id: 'demo',
    title: 'Demo',
    statement: 'Reach the goal.',
    starter: record.starter,
    solution: record.solution,
    actions: ['move'],
    sensors: ['atGoal'],
    stepLimit: 10,
    world,
  }

  const created = await request('/api/puzzles', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  expect(created.status).toBe(201)

  const updated = await request('/api/puzzles/demo', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...body, title: 'Demo 2' }),
  })
  expect(updated.status).toBe(200)

  mocks.deletePuzzle.mockResolvedValue('custom')
  const deleted = await request('/api/puzzles/demo', { method: 'DELETE' })
  expect(deleted.status).toBe(204)
})

it('rejects seed update and delete with 403', async () => {
  mocks.getPuzzleRecord.mockResolvedValue(record)
  const update = await request('/api/puzzles/demo', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...record }),
  })
  expect(update.status).toBe(403)
  const remove = await request('/api/puzzles/demo', { method: 'DELETE' })
  expect(remove.status).toBe(403)
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run apps/api/src/routes/puzzles-http.test.ts`
Expected: FAIL because the routes and helpers do not exist.

- [ ] **Step 3: Extract the shared submission-history helpers**

Create `apps/api/src/services/submissions-history.ts`:

```ts
export interface SubmissionListQuery {
  limit?: string
  offset?: string
}

export function parseSubmissionListQuery(query: SubmissionListQuery): { limit: number; offset: number }
export async function readSubmissionPage(
  targetKind: SubmissionTargetKind,
  targetId: string,
  query: SubmissionListQuery,
): Promise<SubmissionPage>
export async function clearSubmissionHistory(
  targetKind: SubmissionTargetKind,
  targetId: string,
): Promise<void>
```

Move the existing `DEFAULT_LIMIT`, `MAX_LIMIT`, `parseListQuery` and the list/count/delete calls from `routes/submissions.ts` into this service. The exercise routes keep the same paths and responses.

- [ ] **Step 4: Add puzzle submit, history and clear**

In `apps/api/src/routes/puzzles.ts`:

- `POST /puzzles/:id/submissions`:
  - load the record, 404 when missing;
  - `const result = await runPuzzle(puzzle, body.code)`;
  - `createSubmission(buildSubmissionRecord({ targetKind: 'puzzle', targetId, language, code, challenge: false, testCount: countPuzzleChecks(puzzle), result, metrics: null }))`;
  - `set.status = 201`; return `{ submission: saved, trace: result.trace }`.
- `GET /puzzles/:id/submissions`: 404 when missing; return `readSubmissionPage('puzzle', id, query)`.
- `DELETE /puzzles/:id/submissions`: 404 when missing; `clearSubmissionHistory('puzzle', id)`; `204`.

Use `submissionBodySchema` and `submissionListQuerySchema`.

- [ ] **Step 5: Add create, update and delete**

In `apps/api/src/routes/puzzles.ts`:

- `POST /puzzles`: parse the body with `parsePuzzle`, reject an unsupported language with `badRequest`, run `validatePuzzle`, create with `origin: 'custom'`, `201`, return `getPuzzleDetail(record.id)`.
- `PUT /puzzles/:id`: load the record, 404, reject `origin === 'seed'` with 403, reject an id change with 400, parse, validate the language, run `validatePuzzle`, update, return the detail.
- `DELETE /puzzles/:id`: load, 404, reject seed with 403, `deletePuzzle`, `204`.
- Parse errors become `badRequest('The puzzle is invalid.', [message])`.
- A `PistonError` is handled by the app error handler as `502`.

- [ ] **Step 6: Run the tests to verify they pass**

Run:
```bash
pnpm vitest run apps/api/src/routes/puzzles-http.test.ts apps/api/src/routes/submissions-http.test.ts
pnpm typecheck
```
Expected: PASS; the existing submission tests still pass after the helper extraction.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src/services/submissions-history.ts apps/api/src/routes/submissions.ts apps/api/src/routes/puzzles.ts apps/api/src/routes/puzzles-http.test.ts
git commit -m "feat(api): add puzzle submissions, history and CRUD routes"
```

## Task 9: Web API client, puzzle progress and generic submission hook

**Files:**
- Modify: `apps/web/src/lib/api.ts`
- Create: `apps/web/src/lib/puzzle-progress.ts`
- Create: `apps/web/src/lib/puzzle-progress.test.ts`
- Create: `apps/web/src/hooks/use-target-submissions.ts`
- Modify: `apps/web/src/hooks/use-exercise-submissions.ts`

**Interfaces:**
- Consumes: `PuzzleDetail`, `PuzzleRunResult`, `PuzzleSubmitResponse`, `PuzzleSummary`, `Submission`, `SubmissionPage`, `SubmissionTargetKind`.
- Produces:
  - `listPuzzles`, `getPuzzle`, `runPuzzleCode`, `createPuzzleSubmission`, `createPuzzle`, `updatePuzzle`, `deletePuzzle`, `puzzleGuideUrl`.
  - `listSubmissions(targetKind, targetId, options)`, `clearSubmissions(targetKind, targetId)`.
  - `useTargetSubmissions({ targetKind, targetId, enabled })` and `TargetSubmissionsState`.
  - `useExerciseSubmissions` remains a wrapper with the same signature.
  - `getPuzzleProgress`, `savePuzzleDraft`, `markPuzzleSolved`, `clearPuzzleProgress`, `countPuzzlesSolved`, `usePuzzleProgress`, `PuzzleProgress`, `PuzzleProgressMap`.

- [ ] **Step 1: Write the failing progress-store test**

Create `apps/web/src/lib/puzzle-progress.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearPuzzleProgress,
  countPuzzlesSolved,
  getPuzzleProgress,
  markPuzzleSolved,
  savePuzzleDraft,
} from './puzzle-progress'

const storage = new Map<string, string>()
const fakeStorage = {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
}

beforeEach(() => {
  storage.clear()
  vi.stubGlobal('window', {
    localStorage: fakeStorage,
    dispatchEvent: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('puzzle progress', () => {
  it('saves a draft under the puzzle storage key', () => {
    savePuzzleDraft('demo', 'export function main() {}')
    expect(getPuzzleProgress().demo).toMatchObject({
      code: 'export function main() {}',
      solved: false,
    })
    expect(storage.has('ts-dojo:puzzle-progress:v1')).toBe(true)
    expect(storage.has('ts-dojo:progress:v1')).toBe(false)
  })

  it('marks a puzzle solved and counts only solved puzzles', () => {
    markPuzzleSolved('a', true)
    markPuzzleSolved('b', false)
    expect(countPuzzlesSolved(getPuzzleProgress(), ['a', 'b', 'c'])).toBe(1)
  })

  it('clears one puzzle without touching the others', () => {
    savePuzzleDraft('a', 'a')
    savePuzzleDraft('b', 'b')
    clearPuzzleProgress('a')
    expect(getPuzzleProgress().a).toBeUndefined()
    expect(getPuzzleProgress().b).toBeDefined()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run apps/web/src/lib/puzzle-progress.test.ts`
Expected: FAIL because `./puzzle-progress` does not exist.

- [ ] **Step 3: Implement the puzzle progress store**

Create `apps/web/src/lib/puzzle-progress.ts` mirroring `progress.ts` with:

```ts
const STORAGE_KEY = 'ts-dojo:puzzle-progress:v1'
const CHANGE_EVENT = 'ts-dojo:puzzle-progress-change'

export interface PuzzleProgress {
  code: string | null
  solved: boolean
  updatedAt: number
}

export type PuzzleProgressMap = Record<string, PuzzleProgress>
```

Export the functions and `usePuzzleProgress` (same `useSyncExternalStore` pattern). Do not share storage or events with `progress.ts`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm vitest run apps/web/src/lib/puzzle-progress.test.ts`
Expected: PASS.

- [ ] **Step 5: Add the API client functions**

In `apps/web/src/lib/api.ts`:

- Add `listPuzzles(): Promise<PuzzleSummary[]>`, `getPuzzle(id): Promise<PuzzleDetail>`, `createPuzzle(input): Promise<PuzzleDetail>`, `updatePuzzle(id, input): Promise<PuzzleDetail>`, `deletePuzzle(id): Promise<void>`.
- Add `puzzleGuideUrl = '/api/puzzle-guide'`.
- Add `runPuzzleCode(id, code): Promise<PuzzleRunResult>`.
- Add `createPuzzleSubmission(id, code): Promise<PuzzleSubmitResponse>`.
- Add generic `listSubmissions(targetKind, targetId, options)` and `clearSubmissions(targetKind, targetId)`; map `exercise` to `/api/exercises/:id/submissions` and `puzzle` to `/api/puzzles/:id/submissions`.
- Rewrite `listExerciseSubmissions` and `clearExerciseSubmissions` as thin wrappers over the generic functions. Keep their signatures.

- [ ] **Step 6: Generalize the submission hook**

Create `apps/web/src/hooks/use-target-submissions.ts` by moving the body of `use-exercise-submissions.ts` and replacing the hardcoded exercise id with:

```ts
interface UseTargetSubmissionsArgs {
  targetKind: SubmissionTargetKind
  targetId: string
  enabled: boolean
}
```

Use `listSubmissions` and `clearSubmissions`. Keep the request-id guards, detail cache and pagination behavior unchanged. Export `TargetSubmissionsState`.

Replace `apps/web/src/hooks/use-exercise-submissions.ts` with:

```ts
import type { SubmissionTargetKind } from '@ts-dojo/shared'
import { useTargetSubmissions, type TargetSubmissionsState } from './use-target-submissions'

export type ExerciseSubmissionsState = TargetSubmissionsState

export function useExerciseSubmissions(
  exerciseId: string,
  { enabled }: { enabled: boolean },
): ExerciseSubmissionsState {
  return useTargetSubmissions({
    targetKind: 'exercise',
    targetId: exerciseId,
    enabled,
  })
}
```

Remove the now-unused `SubmissionTargetKind` import if it is not needed.

- [ ] **Step 7: Typecheck and commit**

```bash
pnpm vitest run apps/web/src/lib/puzzle-progress.test.ts
pnpm typecheck
git add apps/web/src/lib/api.ts apps/web/src/lib/puzzle-progress.ts apps/web/src/lib/puzzle-progress.test.ts apps/web/src/hooks/use-target-submissions.ts apps/web/src/hooks/use-exercise-submissions.ts
git commit -m "feat(web): add puzzle client, progress and generic submission hook"
```

---

## Task 10: Puzzle-scoped Results and History

**Files:**
- Modify: `apps/web/src/components/ResultsPanel/ResultsPanel.tsx`
- Modify: `apps/web/src/components/SubmissionHistory/SubmissionHistory.tsx`
- Modify: `apps/web/src/i18n/en.ts`

**Interfaces:**
- Consumes: `TargetSubmissionsState` (or the `ExerciseSubmissionsState` alias).
- Produces: `ResultsPanel` and `SubmissionHistory` accept `scope?: 'exercise' | 'puzzle'`; puzzle copy under `t.puzzles.results` and `t.puzzles.history`.

- [ ] **Step 1: Add the puzzle copy**

In `apps/web/src/i18n/en.ts`, add:

```ts
puzzles: {
  results: {
    title: 'Checks',
    idle: 'Run the program to see the checks.',
    running: 'Running the program…',
    passed: (passed: number, total: number) => `${passed} / ${total} checks passed`,
    allPassed: 'Every check passed. The robot made it.',
    someFailed: 'Some checks failed. Inspect the trace and try again.',
  },
  history: {
    empty: 'No puzzle submissions yet. Submit a program to start your history.',
    clearConfirm: 'Delete every submission for this puzzle? This cannot be undone.',
    noMetrics: 'Metrics are not computed for puzzles.',
    tracesNotStored: 'Older traces are not stored. Run the puzzle again to replay it.',
  },
},
```

Keep the rest of the `puzzles` section for Tasks 11 and 12.

- [ ] **Step 2: Add `scope` to `ResultsPanel`**

- Add `scope?: 'exercise' | 'puzzle'` defaulting to `'exercise'`.
- Choose the title, idle, running, passed label and all-passed/some-failed copy from `t.puzzles.results` when `scope === 'puzzle'`.
- Pass `showDuration={scope === 'exercise'}` to `CaseRow` and render the per-case time only when true.
- Force `challenge` to `false` for puzzles.
- Keep compile/timeout/worker error and console copy shared.

- [ ] **Step 3: Add `scope` to `SubmissionHistory`**

- Add `scope?: 'exercise' | 'puzzle'` defaulting to `'exercise'`.
- Use `t.puzzles.history.empty` and `t.puzzles.history.clearConfirm` for puzzles.
- Use `t.puzzles.results.passed(item.passedCount, item.testCount)` for the list row when `scope === 'puzzle'`.
- Pass `scope` through `SubmissionDetail` to `DetailBody`.
- In `DetailBody`, when `scope === 'puzzle'`:
  - replace the metrics section content with `t.puzzles.history.noMetrics` (no metrics values);
  - hide per-case durations;
  - never show Challenge copy;
  - show `t.puzzles.history.tracesNotStored` near the code section.
- Keep diff, restore and clear behavior unchanged.

- [ ] **Step 4: Typecheck**

Run: `pnpm typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/ResultsPanel/ResultsPanel.tsx apps/web/src/components/SubmissionHistory/SubmissionHistory.tsx apps/web/src/i18n/en.ts
git commit -m "feat(web): scope results and history for puzzles"
```

---

## Task 11: Canvas board and replay

**Files:**
- Create: `apps/web/src/components/PuzzleBoard/replay.ts`
- Create: `apps/web/src/components/PuzzleBoard/replay.test.ts`
- Create: `apps/web/src/components/PuzzleBoard/use-puzzle-replay.ts`
- Create: `apps/web/src/components/PuzzleBoard/PuzzleBoard.tsx`
- Create: `apps/web/src/components/PuzzleBoard/PuzzleBoard.module.css`

**Interfaces:**
- Consumes: `PuzzleRuntime`, `PuzzleTraceStep`, `Direction`, `PuzzleAction`.
- Produces:
  - `PuzzleFrame { index: number; x: number; y: number; direction: Direction; collected: string[]; blocked: boolean; action?: PuzzleAction }`
  - `buildFrames(runtime, trace): PuzzleFrame[]`
  - `frameAt(runtime, trace, frame): PuzzleFrame`
  - `usePuzzleReplay(trace, runtime): { frame, total, isPlaying, speed, play, pause, restart, skipToEnd, setSpeed }`
  - `PuzzleBoard({ runtime, trace, title })`.

- [ ] **Step 1: Write the failing replay tests**

Create `apps/web/src/components/PuzzleBoard/replay.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import type { PuzzleRuntime, PuzzleTraceStep } from '@ts-dojo/shared'
import { buildFrames, frameAt } from './replay'

const runtime: PuzzleRuntime = {
  world: {
    width: 4,
    height: 4,
    start: { x: 0, y: 0, direction: 'east' },
    goal: { x: 3, y: 0 },
    walls: [],
    obstacles: [],
    objects: [
      { id: 'a', x: 1, y: 0, required: true },
      { id: 'b', x: 2, y: 0, required: true },
    ],
  },
  actions: ['move', 'collect'],
  sensors: ['objectHere'],
  stepLimit: 10,
  rules: {},
}

const trace: PuzzleTraceStep[] = [
  { index: 0, action: 'move', x: 1, y: 0, direction: 'east' },
  { index: 1, action: 'collect', x: 1, y: 0, direction: 'east', collected: 'a' },
  { index: 2, action: 'move', x: 2, y: 0, direction: 'east', blocked: true },
]

describe('puzzle replay frames', () => {
  it('starts at the world start and removes collected objects by frame', () => {
    const frames = buildFrames(runtime, trace)
    expect(frames[0]).toMatchObject({ index: 0, x: 0, y: 0, collected: [] })
    expect(frames[1]).toMatchObject({ index: 1, x: 1, y: 0, collected: [] })
    expect(frames[2]).toMatchObject({ index: 2, x: 1, y: 0, collected: ['a'] })
    expect(frames[3]).toMatchObject({ index: 3, x: 2, y: 0, blocked: true, collected: ['a'] })
  })

  it('returns the initial frame for an empty trace and clamps the frame', () => {
    expect(buildFrames(runtime, [])).toHaveLength(1)
    expect(frameAt(runtime, trace, 0)).toMatchObject({ x: 0, y: 0 })
    expect(frameAt(runtime, trace, 99)).toMatchObject({ x: 2, y: 0 })
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run apps/web/src/components/PuzzleBoard/replay.test.ts`
Expected: FAIL because `./replay` does not exist.

- [ ] **Step 3: Implement the replay helpers**

Create `apps/web/src/components/PuzzleBoard/replay.ts`:

- `buildFrames` starts with the world start (`collected: []`, `blocked: false`) and appends one frame per trace step.
- Each frame copies the previous collected list and appends `step.collected` when present.
- `blocked` is the step's flag or `false`.
- `frameAt` clamps to `0..frames.length - 1`.

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm vitest run apps/web/src/components/PuzzleBoard/replay.test.ts`
Expected: PASS.

- [ ] **Step 5: Implement the replay hook**

Create `apps/web/src/components/PuzzleBoard/use-puzzle-replay.ts`:

- State: `frame`, `isPlaying`, `speed` (`1 | 2 | 4`).
- On a new `trace` reference: reset to frame 0 and start playing, unless
  `window.matchMedia('(prefers-reduced-motion: reduce)').matches`, in which case jump to the last frame.
- Use `setTimeout`/`setInterval` at `220 / speed` ms per step; stop at the last frame.
- `restart` sets frame 0 and plays; `skipToEnd` stops at the last frame; `play` resumes; `pause` stops.
- Clear the timer on unmount and when the trace changes.

- [ ] **Step 6: Implement the board**

Create `PuzzleBoard.tsx` and its CSS module:

- Props: `runtime: PuzzleRuntime`, `trace: PuzzleTraceStep[]`, `title: string`.
- `usePuzzleReplay` supplies the current frame; `buildFrames` is memoized by trace.
- Draw with Canvas 2D:
  - grid lines, walls (solid blocks), obstacles (crosshatch), goal (ring + flag), uncollected objects (small diamonds with labels), robot (triangle pointing in `direction`), and a short trail of previous positions.
  - `devicePixelRatio` scaling; a `ResizeObserver` fits the container; center the grid and preserve aspect ratio.
  - a blocked move draws a short bump line at the front.
- Controls: Play/Pause, Restart, Skip to end, speed buttons `1x`/`2x`/`4x`, and `Step <i> / <N>`.
- Accessibility:
  - canvas `role="img"` and an `aria-label` with the grid size, robot position/direction and current step;
  - a visually hidden `aria-live="polite"` region announcing the action, blocked moves and collected objects;
  - real `<button>` controls with labels;
  - distinct shapes/labels for walls, obstacles, goal, objects and robot, not color alone.
- Add the board copy to `t.puzzles.board` in `en.ts`: `title`, `play`, `pause`, `restart`, `skipToEnd`, `speed`, `step`, `robot`, `wall`, `obstacle`, `goal`, `object`, `blocked`, `collected`, `empty`.

- [ ] **Step 7: Typecheck and commit**

```bash
pnpm vitest run apps/web/src/components/PuzzleBoard/replay.test.ts
pnpm typecheck
git add apps/web/src/components/PuzzleBoard apps/web/src/i18n/en.ts
git commit -m "feat(web): add canvas puzzle board and replay"
```

## Task 12: Puzzle catalog, navigation and workspace

**Files:**
- Create: `apps/web/src/routes/puzzles/index.tsx`
- Create: `apps/web/src/routes/puzzles/index.module.css`
- Create: `apps/web/src/routes/puzzles/$puzzleId.tsx`
- Create: `apps/web/src/components/PuzzleCard/PuzzleCard.tsx`
- Create: `apps/web/src/components/PuzzleCard/PuzzleCard.module.css`
- Create: `apps/web/src/components/PuzzleSidebar/PuzzleSidebar.tsx`
- Create: `apps/web/src/components/PuzzleSidebar/PuzzleSidebar.module.css`
- Create: `apps/web/src/components/PuzzleStatementPanel/PuzzleStatementPanel.tsx`
- Create: `apps/web/src/components/PuzzleStatementPanel/PuzzleStatementPanel.module.css`
- Create: `apps/web/src/components/PuzzleWorkspace/PuzzleWorkspace.tsx`
- Create: `apps/web/src/components/PuzzleWorkspace/PuzzleWorkspace.module.css`
- Create: `apps/web/src/components/PuzzleWorkspace/PuzzleToolbar.tsx`
- Create: `apps/web/src/components/PuzzleWorkspace/PuzzleToolbar.module.css`
- Create: `apps/web/src/hooks/use-puzzle-runner.ts`
- Create: `apps/web/src/hooks/use-puzzle-draft.ts`
- Create: `apps/web/src/lib/puzzle-declarations.ts`
- Modify: `apps/web/src/components/AppHeader/AppHeader.tsx`
- Modify: `apps/web/src/components/CodeEditor/CodeEditor.tsx`
- Modify: `apps/web/src/i18n/en.ts`
- Regenerate: `apps/web/src/routeTree.gen.ts`

**Interfaces:**
- Consumes: `PuzzleBoard`, `ResultsPanel scope="puzzle"`, `SubmissionHistory scope="puzzle"`, `useTargetSubmissions`, puzzle API functions, `usePuzzleProgress`, `getPuzzleProgress`, `savePuzzleDraft`, `markPuzzleSolved`, `clearPuzzleProgress`, `countPuzzlesSolved`.
- Produces: `/puzzles` and `/puzzles/$puzzleId`; `PuzzleCard`, `PuzzleSidebar`, `PuzzleStatementPanel`, `PuzzleToolbar`, `PuzzleWorkspace`; `usePuzzleRunner`, `usePuzzleDraft`, `puzzleDeclarations`.

- [ ] **Step 1: Complete the puzzle copy**

Add the rest of the `puzzles` section in `apps/web/src/i18n/en.ts`:

```ts
puzzles: {
  // results/history from Task 10 stay here
  eyebrow: 'Robot puzzles',
  title: 'Program a robot through a grid.',
  subtitle:
    'Write a TypeScript program, run it on the local server and watch the trace on the board. Puzzles use the same submission history as exercises.',
  progress: (solved: number, total: number) => `${solved} of ${total} solved`,
  guide: 'Puzzle guide',
  empty: 'No puzzles yet. Run "pnpm seed" or create one through the API.',
  stepLimit: (count: number) => (count === 1 ? '1 step' : `${count} steps`),
  checkCount: (count: number) => (count === 1 ? '1 check' : `${count} checks`),
  objectCount: (count: number) => (count === 1 ? '1 object' : `${count} objects`),
  solved: 'Solved',
  custom: 'Custom',
  deletePuzzle: 'Delete custom puzzle',
  deleteConfirm: (title: string) =>
    `Delete "${title}"? Its submissions in this database and its local progress will be removed.`,
  back: 'All puzzles',
  expandList: 'Expand puzzle list',
  collapseList: 'Collapse puzzle list',
  run: 'Run program',
  running: 'Running…',
  submit: 'Submit solution',
  submitting: 'Submitting…',
  submitError: 'The request failed.',
  reset: 'Reset',
  solution: 'Solution',
  focus: 'Focus',
  exitFocus: 'Exit focus',
  resetConfirm: 'Discard your changes and restore the starter program?',
  solutionConfirm: 'Replace your program with the reference solution?',
  hideStatement: 'Hide statement',
  showStatement: 'Show statement',
  hints: 'Hints',
  editorFile: 'robot.ts',
  editorLoading: 'Loading editor…',
  editorAria: 'Puzzle code editor',
  noSolution: 'No reference solution was provided.',
  runShortcut: 'Ctrl + Enter',
  statement: {
    summary: 'Summary',
    commands: 'Commands',
    actions: 'Actions',
    sensors: 'Sensors',
  },
  commands: {
    move: 'Move one cell forward. Returns false when blocked.',
    turnLeft: 'Turn 90° counter-clockwise.',
    turnRight: 'Turn 90° clockwise.',
    collect: 'Collect the object on this cell and return its id.',
    wait: 'Consume one step without moving.',
    wallAhead: 'True when the cell in front is blocked.',
    objectHere: 'Id of the object on this cell, or null.',
    atGoal: 'True when the robot is on the goal.',
    position: 'Current { x, y } position.',
    direction: 'Current direction.',
    stepsLeft: 'Actions remaining before the step limit.',
  },
  notFound: {
    title: 'Puzzle not found',
    description: 'It may have been deleted, or it never existed.',
    back: 'Back to puzzles',
  },
},
```

Add `puzzles: 'Puzzles'` to `nav`.

- [ ] **Step 2: Add the Monaco declarations helper**

Create `apps/web/src/lib/puzzle-declarations.ts`:

```ts
import type { Puzzle, PuzzleAction, PuzzleSensor } from '@ts-dojo/shared'

const ACTION_SIGNATURES: Record<PuzzleAction, string> = {
  move: 'declare function move(): boolean',
  turnLeft: 'declare function turnLeft(): void',
  turnRight: 'declare function turnRight(): void',
  collect: 'declare function collect(): string | null',
  wait: 'declare function wait(): void',
}

const SENSOR_SIGNATURES: Record<PuzzleSensor, string> = {
  wallAhead: 'declare function wallAhead(): boolean',
  objectHere: 'declare function objectHere(): string | null',
  atGoal: 'declare function atGoal(): boolean',
  position: 'declare function position(): { x: number; y: number }',
  direction: "declare function direction(): 'north' | 'east' | 'south' | 'west'",
  stepsLeft: 'declare function stepsLeft(): number',
}

export function puzzleDeclarations(
  puzzle: Pick<Puzzle, 'actions' | 'sensors'>,
): string {
  return [
    ...puzzle.actions.map((action) => ACTION_SIGNATURES[action]),
    ...puzzle.sensors.map((sensor) => SENSOR_SIGNATURES[sensor]),
    '',
  ].join('\n')
}
```

- [ ] **Step 3: Add the puzzle runner and draft hooks**

Create `apps/web/src/hooks/use-puzzle-draft.ts` mirroring `use-draft.ts` but calling `savePuzzleDraft`.

Create `apps/web/src/hooks/use-puzzle-runner.ts`:

```ts
type PuzzleRunMode = 'run' | 'submit'

interface UsePuzzleRunnerArgs {
  puzzle: PuzzleDetail
  code: string
  onRunStart?: () => void
}
```

- `runProgram` calls `runPuzzleCode(puzzle.id, codeRef.current)`.
- `submitSolution` calls `createPuzzleSubmission(puzzle.id, codeRef.current)` and converts `{ submission, trace }` to a `PuzzleRunResult` with `logs: []`.
- All-green predicate: `kind === 'ok' && cases.length > 0 && every case status === 'pass'`; call `markPuzzleSolved(puzzle.id, true)`.
- Bind `Ctrl/Cmd + Enter` to `runProgram`.
- Return `{ result, isRunning, mode, error, runProgram, submitSolution, clearResult }`.

- [ ] **Step 4: Add the catalog card**

Create `PuzzleCard` with props:

```ts
interface PuzzleCardProps {
  puzzle: PuzzleSummary
  solved: boolean
  onDelete?: (puzzle: PuzzleSummary) => void
}
```

Render a `Link` to `/puzzles/$puzzleId`, `LevelBadge`, `SolvedBadge`, title, summary, `t.puzzles.stepLimit(puzzle.stepLimit)`, `t.puzzles.checkCount(puzzle.checkCount)`, `t.puzzles.objectCount(puzzle.objectCount)`, tags, and a custom badge plus delete button for `origin === 'custom'`. Mirror `ExerciseCard` and its CSS.

- [ ] **Step 5: Add the catalog route**

Create `apps/web/src/routes/puzzles/index.tsx`:

```tsx
export const Route = createFileRoute('/puzzles/')({
  loader: () => listPuzzles(),
  component: PuzzlesPage,
})
```

- Group by `LEVEL_ORDER` (`beginner`, `intermediate`, `advanced`).
- Hero: `t.puzzles.eyebrow`, `t.puzzles.title`, `t.puzzles.subtitle`, `t.puzzles.progress(solved, total)`, and an `<a href={puzzleGuideUrl}>` with `t.puzzles.guide`.
- Solved count uses `countPuzzlesSolved(usePuzzleProgress(), ids)`.
- Empty state uses `t.puzzles.empty`.
- Delete a custom puzzle: confirm with `t.puzzles.deleteConfirm`, call `deletePuzzle`, `clearPuzzleProgress`, then `router.invalidate()`.
- No import button and no category filter.
- Add the page CSS module using the existing catalog spacing and responsive grid.

- [ ] **Step 6: Add the sidebar, statement and toolbar**

`PuzzleSidebar` props:

```ts
interface PuzzleSidebarProps {
  puzzles: PuzzleSummary[]
  activeId: string
  solvedIds: ReadonlySet<string>
  collapsed: boolean
  onToggle: () => void
}
```

Mirror `ExerciseSidebar`: back link to `/puzzles`, collapse toggle, level groups, solved badges, active link, custom badge.

`PuzzleStatementPanel` props:

```ts
interface PuzzleStatementPanelProps {
  puzzle: PuzzleDetail
  isOpen: boolean
  onToggle: () => void
}
```

Render the level, tags, title, summary, Markdown statement (`renderMarkdown`), hints, and a **Commands** section. List only the allowed actions and sensors with their signatures and `t.puzzles.commands[name]` descriptions. Collapse to a compact header like `StatementPanel`.

`PuzzleToolbar` props:

```ts
interface PuzzleToolbarProps {
  isSolved: boolean
  hasSolution: boolean
  isRunning: boolean
  isSubmitting: boolean
  resultsOpen: boolean
  historyOpen: boolean
  focusMode: boolean
  onToggleResults: () => void
  onToggleHistory: () => void
  onToggleFocus: () => void
  onReset: () => void
  onSolution: () => void
  onRun: () => void
  onSubmit: () => void
}
```

Render `robot.ts`, solved badge, Results, History, Focus, Reset, Solution (disabled when absent), Run and Submit. No Challenge button. Disable both Run and Submit while either is in flight.

- [ ] **Step 7: Add the workspace**

Create `PuzzleWorkspace`:

```ts
interface PuzzleWorkspaceProps {
  puzzle: PuzzleDetail
  all: PuzzleSummary[]
}
```

- `code` starts from `getPuzzleProgress()[puzzle.id]?.code ?? puzzle.starter`.
- `usePuzzleDraft(puzzle.id, code)`.
- `usePuzzleProgress()` supplies `solved`.
- `usePuzzleRunner({ puzzle, code, onRunStart: openResults })`.
- `useWorkspacePanel()` and `useSidebarCollapsed()`.
- `useTargetSubmissions({ targetKind: 'puzzle', targetId: puzzle.id, enabled: panel === 'history' })`.
- `solvedIds` from `all` and the puzzle progress map.
- Layout: sidebar, statement, editor pane, right column with `PuzzleBoard` always visible and the Results/History panel below it.
- `PuzzleBoard` receives `runtime={puzzle}`, `trace={result?.trace ?? []}`, `title={puzzle.title}`.
- `ResultsPanel scope="puzzle" totalTests={puzzle.checkCount}`, `SubmissionHistory scope="puzzle"`.
- `handleReset`, `handleSolution`, `handleRestore` mirror the exercise workspace; restore also clears the result/trace and closes the panel.
- `Ctrl/Cmd + Enter` is already bound by `usePuzzleRunner`.
- CSS: two-column workspace; right column `minmax(320px, 420px)`; below 1180px narrow the sidebar; below 980px stack statement, board, editor, panel with the board before the editor. Focus mode hides the sidebar and statement.

- [ ] **Step 8: Add the workspace route and not-found page**

Create `apps/web/src/routes/puzzles/$puzzleId.tsx`:

```tsx
export const Route = createFileRoute('/puzzles/$puzzleId')({
  loader: async ({ params }) => {
    const puzzle = await getPuzzle(params.puzzleId).catch((error: unknown) => {
      if (error instanceof ApiRequestError && error.status === 404) throw notFound()
      throw error
    })
    const all = await listPuzzles()
    return { puzzle, all }
  },
  component: PuzzleRoute,
  notFoundComponent: PuzzleNotFound,
})

function PuzzleRoute() {
  const { puzzle, all } = Route.useLoaderData()
  return <PuzzleWorkspace key={puzzle.id} puzzle={puzzle} all={all} />
}
```

`PuzzleNotFound` uses `StatePage` with `t.puzzles.notFound.title`, description and a `Link` to `/puzzles`.

- [ ] **Step 9: Add the header link**

In `AppHeader`, add a `Link to="/puzzles"` after Exercises with `t.nav.puzzles`.

- [ ] **Step 10: Add optional Monaco declarations**

Extend `CodeEditor`:

```ts
interface CodeEditorProps {
  value: string
  path: string
  onChange: (value: string) => void
  onRun: () => void
  extraLib?: string
  ariaLabel?: string
  loadingLabel?: string
}
```

- Default `ariaLabel` to `t.exercise.editorAria` and `loadingLabel` to `t.exercise.editorLoading`.
- On mount, when `extraLib` is set, call `monaco.languages.typescript.typescriptDefaults.addExtraLib(extraLib, 'puzzle-globals.d.ts')` and store the disposable.
- Dispose it on unmount.
- `PuzzleWorkspace` passes `extraLib={puzzleDeclarations(puzzle)}`, `ariaLabel={t.puzzles.editorAria}` and `loadingLabel={t.puzzles.editorLoading}`.

- [ ] **Step 11: Regenerate the route tree**

Run: `pnpm --filter @ts-dojo/web exec vite build`
Expected: `apps/web/src/routeTree.gen.ts` includes `/puzzles/` and `/puzzles/$puzzleId`.

- [ ] **Step 12: Typecheck and build**

Run:
```bash
pnpm typecheck
pnpm build
```
Expected: PASS. The route tree is already regenerated, so `tsc` sees the new routes.

- [ ] **Step 13: Commit**

```bash
git add apps/web/src/routes/puzzles apps/web/src/components/PuzzleCard apps/web/src/components/PuzzleSidebar apps/web/src/components/PuzzleStatementPanel apps/web/src/components/PuzzleWorkspace apps/web/src/hooks/use-puzzle-runner.ts apps/web/src/hooks/use-puzzle-draft.ts apps/web/src/lib/puzzle-declarations.ts apps/web/src/components/AppHeader/AppHeader.tsx apps/web/src/components/CodeEditor/CodeEditor.tsx apps/web/src/i18n/en.ts apps/web/src/routeTree.gen.ts
git commit -m "feat(web): add puzzle catalog and workspace"
```

## Task 13: Documentation, guide and final verification

**Files:**
- Modify: `docs/AGENT-PUZZLE-GUIDE.md`
- Modify: `docs/SPEC.md`
- Modify: `README.md`
- Modify: `apps/api/src/docs.test.ts`

**Interfaces:**
- Consumes: the completed feature.
- Produces: the canonical puzzle authoring guide, updated repository docs and a docs test that keeps them honest.

- [ ] **Step 1: Complete the authoring guide**

Replace the initial `docs/AGENT-PUZZLE-GUIDE.md` with:

- Title `# Robot puzzle authoring guide`.
- The JSON shape from spec section 6.1, field table and a complete `collect-the-key` example.
- Coordinates, directions, bounds and the validation rules.
- Actions, sensors, signatures and semantics.
- Checks, step limit and the all-green rule.
- The ingestion gate: reference solution must pass every check; starter must fail at least one.
- `failOnCollision` behaviour.
- API endpoints: `POST /api/puzzles`, `PUT /api/puzzles/:id`, `DELETE /api/puzzles/:id`, `GET /api/puzzle-guide`.
- A note that learner code runs only on Piston and that the trace is ephemeral.
- No environment-specific ports, hostnames or paths.

- [ ] **Step 2: Update the repository spec**

In `docs/SPEC.md`:

- Add `### 6.3 Puzzle` under the data model, documenting the `puzzles` table and `target_kind = 'puzzle'`.
- Add `### 7.10 Robot puzzles` covering the catalog, workspace, board, actions/sensors, checks, run/submit, history and progress.
- Add the puzzle endpoints to the API table:
  - `GET /api/puzzles`
  - `GET /api/puzzle-guide`
  - `GET /api/puzzles/:id`
  - `POST /api/puzzles`
  - `PUT /api/puzzles/:id`
  - `DELETE /api/puzzles/:id`
  - `POST /api/puzzles/:id/run`
  - `POST /api/puzzles/:id/submissions`
  - `GET /api/puzzles/:id/submissions`
  - `DELETE /api/puzzles/:id/submissions`
- Add `Canvas 2D`, the ephemeral trace and the puzzle progress store to the quality gates and acceptance criteria.
- State that puzzle submissions store `metrics: null` and `challenge: false`.

- [ ] **Step 3: Update the README**

In `README.md`:

- Add robot puzzles to **What it does** and the project structure (`puzzles/`, `apps/api/src/puzzles/`, `PuzzleBoard`).
- Add the puzzle endpoints to the API table.
- Document `pnpm seed` seeding exercises and puzzles.
- Add a short **Robot puzzles** section: authoring via JSON/API, run/submit, Canvas replay, no new dependencies.
- Keep the existing commands accurate.

- [ ] **Step 4: Extend the docs test**

Add to `apps/api/src/docs.test.ts`:

```ts
it('documents robot puzzles and their API', async () => {
  const [spec, readme, guide] = await Promise.all([
    readFile(`${ROOT}docs/SPEC.md`, 'utf8'),
    readFile(`${ROOT}README.md`, 'utf8'),
    readFile(`${ROOT}docs/AGENT-PUZZLE-GUIDE.md`, 'utf8'),
  ])

  for (const doc of [spec, readme]) {
    expect(doc).toContain('| `GET` | `/api/puzzles` |')
    expect(doc).toContain('| `POST` | `/api/puzzles/:id/run` |')
    expect(doc).toContain('| `POST` | `/api/puzzles/:id/submissions` |')
    expect(doc).toContain('| `GET` | `/api/puzzle-guide` |')
  }

  expect(spec).toContain("target_kind = 'puzzle'")
  expect(spec).toContain('Canvas 2D')
  expect(readme).toContain('Robot puzzles')
  expect(guide).toContain('# Robot puzzle authoring guide')
  expect(guide).toContain('failOnCollision')
  expect(guide).not.toContain('127.0.0.1:5000')
})
```

- [ ] **Step 5: Run the docs test**

Run: `pnpm vitest run apps/api/src/docs.test.ts`
Expected: PASS.

- [ ] **Step 6: Run the full gates**

```bash
pnpm test
pnpm typecheck
pnpm build
pnpm db:generate
```
Expected: all tests pass; typecheck and build pass; `db:generate` reports no schema changes.

- [ ] **Step 7: Verify a clean database**

Use the configured database URL to derive a throwaway database, migrate and seed it:

```bash
VERIFY_DATABASE_URL="${DATABASE_URL:-postgres://dojo_user:dojo_password@127.0.0.1:5432/ts_dojo}"
VERIFY_DATABASE_URL="${VERIFY_DATABASE_URL%/*}/ts_dojo_verify"

docker compose exec -T postgres psql -U dojo_user -d postgres -c 'DROP DATABASE IF EXISTS ts_dojo_verify'
docker compose exec -T postgres psql -U dojo_user -d postgres -c 'CREATE DATABASE ts_dojo_verify'
DATABASE_URL="$VERIFY_DATABASE_URL" pnpm db:migrate
DATABASE_URL="$VERIFY_DATABASE_URL" pnpm seed

docker compose exec -T postgres psql -U dojo_user -d ts_dojo_verify -tAc 'select count(*) from exercises'
docker compose exec -T postgres psql -U dojo_user -d ts_dojo_verify -tAc 'select count(*) from puzzles'
docker compose exec -T postgres psql -U dojo_user -d ts_dojo_verify -tAc 'select count(*) from submissions'

docker compose exec -T postgres psql -U dojo_user -d postgres -c 'DROP DATABASE ts_dojo_verify'
```

Expected: `12`, `4`, `0`. Adjust the user if `.env` overrides `POSTGRES_USER`.

- [ ] **Step 8: Run the API checklist**

With the API and Piston running, use this Node script from the repository root:

```bash
node --input-type=module <<'EOF'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const base = process.env.API_URL ?? 'http://127.0.0.1:3001'
const json = (path, init) =>
  fetch(base + path, init).then(async (response) => ({
    status: response.status,
    body: response.status === 204 ? null : await response.json(),
  }))
const post = (path, body) =>
  json(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

const seed = JSON.parse(await readFile('puzzles/reach-the-exit.json', 'utf8'))

const list = await json('/api/puzzles')
assert.equal(list.status, 200)
assert.ok(list.body.some((puzzle) => puzzle.id === seed.id))

const detail = await json(`/api/puzzles/${seed.id}`)
assert.equal(detail.status, 200)
assert.equal(detail.body.solution, seed.solution)

const guide = await fetch(base + '/api/puzzle-guide')
assert.equal(guide.status, 200)
assert.match(guide.headers.get('content-type'), /text\/markdown/)

const before = await json(`/api/puzzles/${seed.id}/submissions`)
const failedRun = await post(`/api/puzzles/${seed.id}/run`, { code: seed.starter })
assert.equal(failedRun.body.kind, 'ok')
assert.ok(failedRun.body.cases.some((check) => check.status !== 'pass'))
const passedRun = await post(`/api/puzzles/${seed.id}/run`, { code: seed.solution })
assert.equal(passedRun.body.kind, 'ok')
assert.ok(passedRun.body.cases.every((check) => check.status === 'pass'))
const after = await json(`/api/puzzles/${seed.id}/submissions`)
assert.equal(after.body.total, before.body.total)

const failedSubmit = await post(`/api/puzzles/${seed.id}/submissions`, { code: seed.starter })
assert.equal(failedSubmit.status, 201)
assert.equal(failedSubmit.body.submission.targetKind, 'puzzle')
assert.equal(failedSubmit.body.submission.metrics, null)
assert.equal(failedSubmit.body.submission.challenge, false)
assert.ok(Array.isArray(failedSubmit.body.trace))

const passedSubmit = await post(`/api/puzzles/${seed.id}/submissions`, { code: seed.solution })
assert.equal(passedSubmit.body.submission.status, 'passed')

const history = await json(`/api/puzzles/${seed.id}/submissions?limit=2&offset=0`)
assert.equal(history.body.items.length, 2)
assert.ok(history.body.items[0].createdAt >= history.body.items[1].createdAt)
assert.equal(history.body.total, before.body.total + 2)

const custom = { ...seed, id: 'custom-demo', title: 'Custom demo' }
const created = await post('/api/puzzles', custom)
assert.equal(created.status, 201)
assert.equal(created.body.origin, 'custom')
const updated = await json('/api/puzzles/custom-demo', {
  method: 'PUT',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ ...custom, title: 'Custom demo 2' }),
})
assert.equal(updated.status, 200)
assert.equal(updated.body.title, 'Custom demo 2')

const customSubmit = await post('/api/puzzles/custom-demo/submissions', { code: seed.solution })
assert.equal(customSubmit.status, 201)
const removed = await json('/api/puzzles/custom-demo', { method: 'DELETE' })
assert.equal(removed.status, 204)
const gone = await json('/api/puzzles/custom-demo/submissions')
assert.equal(gone.status, 404)

const seedDelete = await json(`/api/puzzles/${seed.id}`, { method: 'DELETE' })
assert.equal(seedDelete.status, 403)

const compileError = await post(`/api/puzzles/${seed.id}/run`, { code: 'export function main( {' })
assert.equal(compileError.body.kind, 'compile-error')
assert.deepEqual(compileError.body.trace, [])

const timeout = await post(`/api/puzzles/${seed.id}/run`, {
  code: 'export function main() { while (true) {} }',
})
assert.equal(timeout.body.kind, 'timeout')
assert.deepEqual(timeout.body.trace, [])

await json(`/api/puzzles/${seed.id}/submissions`, { method: 'DELETE' })
console.log('Puzzle API checklist passed')
EOF
```

Expected: `Puzzle API checklist passed`. This also confirms Run wrote nothing, Submit stored `targetKind: 'puzzle'` with `metrics: null`, custom deletion cascaded, seed deletion is forbidden, and compile/timeout shapes are correct.

- [ ] **Step 9: Manual UI checkpoint**

Ask the human to run `pnpm dev:web` and verify:

1. `/puzzles` shows four puzzles grouped by level and `0 of 4 solved`.
2. Opening `reach-the-exit` shows the statement, commands, starter and initial board.
3. Running the starter fails checks and does not move the robot.
4. Running the solution animates the trace, passes every check and shows the solved badge.
5. Submitting a failing program adds a history entry with no metrics.
6. Submitting the solution adds a passing entry; detail, diff, restore and clear work.
7. Run never adds a history entry.
8. A custom puzzle created through the API appears with a custom badge; deleting it removes its submissions.
9. Exercises still work.
10. Keyboard navigation, the canvas text alternative and reduced-motion behaviour work.

- [ ] **Step 10: Commit**

```bash
git add docs/AGENT-PUZZLE-GUIDE.md docs/SPEC.md README.md apps/api/src/docs.test.ts
git commit -m "docs: document robot puzzles and their API"
```

---

## Checkpoint: Complete

- [ ] `pnpm test`, `pnpm typecheck` and `pnpm build` pass.
- [ ] `pnpm db:generate` reports no changes.
- [ ] A clean database seeds 12 exercises, 4 puzzles and 0 submissions.
- [ ] Run is write-free; Submit persists puzzle submissions with `metrics: null`.
- [ ] The action log is replayed and validated before any trace is returned.
- [ ] The board is accessible, reduced-motion aware and uses Canvas 2D only.
- [ ] Docs and the authoring guide are updated and tested.
- [ ] The human has reviewed the complete flow.

---

## Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| The sandbox action log is forged or oversized | High | Validate every action against the puzzle, bound by `stepLimit`, and return `worker-error` without a trace. |
| The engine and replay drift apart | High | Both call the same `applyAction`; a test asserts execution and replay end in the same state. |
| A seed solution is wrong | High | The seed test runs every reference and starter before insert; the seed command validates before writing. |
| Piston is unavailable during authoring | Medium | The seed and tests use the local child-process runner; only Run/Submit and the API gate need Piston. |
| The step limit is swallowed by `try/catch` | Medium | Track a `stepLimitHit` flag independently of the thrown error. |
| Trace frame indexing is off by one | Medium | Frame 0 is the start; `replay.test.ts` pins collected and blocked frames. |
| A custom puzzle deletion leaves orphan submissions | Medium | Delete submissions and the puzzle in one transaction; verify the cascade in the API checklist. |
| Monaco reports `move` as undefined | Low | Add a generated `.d.ts` extra lib with only the allowed actions and sensors; dispose it on unmount. |
| The board is unusable with a screen reader | Medium | `role="img"`, a descriptive label, a polite live region and real buttons; reduced motion skips to the end. |
| Route tree is stale after adding routes | Low | Regenerate with a Vite build before running `tsc`; commit `routeTree.gen.ts`. |
| History shows a trace that was never stored | Medium | History detail states that old traces are not stored; only the latest Run/Submit trace is shown. |

## Open Questions

None. The approved spec resolved the execution model, trace storage, progress store, catalog grouping, seed content, authoring path, action/sensor names, checks, layout, replay controls and branch.




