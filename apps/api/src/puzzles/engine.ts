import type {
  CaseResult,
  Direction,
  PuzzleAction,
  PuzzleRuntime,
  PuzzleTraceStep,
} from '@ts-dojo/shared'

/**
 * The deterministic puzzle engine. It is imported by the API for replay and is
 * also read, transpiled and embedded in the sandbox program by `program.ts`.
 * Keep it free of runtime imports: the sandbox cannot resolve `@ts-dojo/shared`
 * or Node modules.
 */

/** Prefix that separates the engine result from learner console output. */
export const PUZZLE_RESULT_MARKER = '__TS_DOJO_PUZZLE_RESULT__'

const MAX_LOG_LINES = 200
const KNOWN_ACTIONS: readonly PuzzleAction[] = [
  'move',
  'turnLeft',
  'turnRight',
  'collect',
  'wait',
]
const KNOWN_STOPS = ['completed', 'step-limit', 'runtime-error'] as const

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

interface EngineState {
  x: number
  y: number
  direction: Direction
  collected: Set<string>
  collisions: number
  steps: number
}

type PuzzleStop = PuzzleProgramResult['stop']
type ActionBinding = () => unknown
type Bindings = Record<PuzzleAction | string, ActionBinding>

const DIRECTION_DELTA: Record<Direction, { x: number; y: number }> = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
}

const TURN_LEFT: Record<Direction, Direction> = {
  north: 'west',
  west: 'south',
  south: 'east',
  east: 'north',
}

const TURN_RIGHT: Record<Direction, Direction> = {
  north: 'east',
  east: 'south',
  south: 'west',
  west: 'north',
}

class StepLimitError extends Error {
  constructor() {
    super('The program tried to act after the step limit.')
    this.name = 'StepLimitError'
  }
}

/** Applies one action to the state and returns its post-action trace step. */
function applyAction(
  runtime: PuzzleRuntime,
  state: EngineState,
  action: PuzzleAction,
): PuzzleTraceStep {
  const index = state.steps
  state.steps += 1
  let blocked = false
  let collected: string | undefined

  switch (action) {
    case 'move': {
      const delta = DIRECTION_DELTA[state.direction]
      const targetX = state.x + delta.x
      const targetY = state.y + delta.y
      if (isBlocked(runtime, targetX, targetY)) {
        state.collisions += 1
        blocked = true
      } else {
        state.x = targetX
        state.y = targetY
      }
      break
    }
    case 'turnLeft':
      state.direction = TURN_LEFT[state.direction]
      break
    case 'turnRight':
      state.direction = TURN_RIGHT[state.direction]
      break
    case 'collect': {
      const object = firstObjectAt(runtime, state, state.x, state.y)
      if (object) {
        state.collected.add(object.id)
        collected = object.id
      }
      break
    }
    case 'wait':
      break
  }

  return {
    index,
    action,
    x: state.x,
    y: state.y,
    direction: state.direction,
    ...(blocked ? { blocked: true } : {}),
    ...(collected === undefined ? {} : { collected }),
  }
}

function isBlocked(runtime: PuzzleRuntime, x: number, y: number): boolean {
  const { world } = runtime
  if (x < 0 || y < 0 || x >= world.width || y >= world.height) return true
  return (
    world.walls.some((wall) => wall.x === x && wall.y === y) ||
    world.obstacles.some((obstacle) => obstacle.x === x && obstacle.y === y)
  )
}

function firstObjectAt(
  runtime: PuzzleRuntime,
  state: EngineState,
  x: number,
  y: number,
) {
  return runtime.world.objects.find(
    (object) => object.x === x && object.y === y && !state.collected.has(object.id),
  )
}

function createState(runtime: PuzzleRuntime): EngineState {
  return {
    x: runtime.world.start.x,
    y: runtime.world.start.y,
    direction: runtime.world.start.direction,
    collected: new Set<string>(),
    collisions: 0,
    steps: 0,
  }
}

function now(): number {
  const performance = globalThis.performance
  if (performance && typeof performance.now === 'function') return performance.now()
  return Date.now()
}

function formatError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`
  return `Thrown ${formatValue(error)}`
}

function formatLogArgument(value: unknown): string {
  if (typeof value === 'string') return value
  return formatValue(value)
}

function formatValue(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value)
  if (typeof value === 'number') return Object.is(value, -0) ? '-0' : String(value)
  if (typeof value === 'bigint') return `${value}n`
  if (typeof value === 'boolean' || typeof value === 'undefined') return String(value)
  if (typeof value === 'symbol') return value.toString()
  if (typeof value === 'function') return `[Function ${value.name || 'anonymous'}]`
  if (value === null) return 'null'

  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

function createConsole(logs: string[]) {
  const capture = (...args: unknown[]) => {
    logs.push(args.map(formatLogArgument).join(' '))
    if (logs.length > MAX_LOG_LINES) logs.shift()
  }
  return { log: capture, info: capture, warn: capture, error: capture, debug: capture }
}

function createBindings(
  runtime: PuzzleRuntime,
  state: EngineState,
  commit: (action: PuzzleAction) => PuzzleTraceStep,
): Bindings {
  const sensors: Bindings = {
    wallAhead: () => {
      const delta = DIRECTION_DELTA[state.direction]
      return isBlocked(runtime, state.x + delta.x, state.y + delta.y)
    },
    objectHere: () => firstObjectAt(runtime, state, state.x, state.y)?.id ?? null,
    atGoal: () => {
      const goal = runtime.world.goal
      return goal !== undefined && state.x === goal.x && state.y === goal.y
    },
    position: () => ({ x: state.x, y: state.y }),
    direction: () => state.direction,
    stepsLeft: () => Math.max(0, runtime.stepLimit - state.steps),
  }

  const actions: Bindings = {
    move: () => commit('move').blocked !== true,
    turnLeft: () => {
      commit('turnLeft')
    },
    turnRight: () => {
      commit('turnRight')
    },
    collect: () => commit('collect').collected ?? null,
    wait: () => {
      commit('wait')
    },
  }

  return { ...actions, ...sensors }
}

/**
 * Runs one learner program in memory and returns its action log. Learner errors
 * are reported as `stop: 'runtime-error'`; the step limit is reported as
 * `stop: 'step-limit'` even when the learner catches the error.
 */
export async function runPuzzleProgram(
  input: PuzzleProgramInput,
): Promise<PuzzleProgramResult> {
  const runtime = input.runtime
  const state = createState(runtime)
  const actions: PuzzleAction[] = []
  const logs: string[] = []
  let stepLimitHit = false
  let stop: PuzzleStop = 'completed'
  let error: string | undefined
  const startedAt = now()

  const commit = (action: PuzzleAction): PuzzleTraceStep => {
    if (state.steps >= runtime.stepLimit) {
      stepLimitHit = true
      throw new StepLimitError()
    }

    const step = applyAction(runtime, state, action)
    actions.push(action)
    return step
  }

  try {
    const bindings = createBindings(runtime, state, commit)
    const names = [...runtime.actions, ...runtime.sensors]
    const values = names.map((name) => bindings[name])
    const module = { exports: {} as Record<string, unknown> }
    const factory = new Function(
      'exports',
      'module',
      'console',
      ...names,
      input.code,
    )
    factory(module.exports, module, createConsole(logs), ...values)

    const main = module.exports.main
    if (typeof main !== 'function') {
      throw new Error('Could not find the exported function "main".')
    }
    await (main as () => unknown)()
  } catch (caught) {
    stop = stepLimitHit ? 'step-limit' : 'runtime-error'
    error = formatError(caught)
  }

  if (stepLimitHit) {
    stop = 'step-limit'
    error ??= 'The program tried to act after the step limit.'
  }

  return {
    kind: 'ok',
    actions,
    logs,
    durationMs: now() - startedAt,
    stop,
    ...(error === undefined ? {} : { error }),
  }
}

/** Entry point embedded in the sandbox program. Writes one JSON line. */
export async function runPuzzleSandbox(input: PuzzleProgramInput): Promise<void> {
  let result: PuzzleProgramResult
  try {
    result = await runPuzzleProgram(input)
  } catch (error) {
    result = {
      kind: 'worker-error',
      actions: [],
      logs: [],
      durationMs: 0,
      stop: 'runtime-error',
      error: formatError(error),
    }
  }

  process.stdout.write(`\n${PUZZLE_RESULT_MARKER}${JSON.stringify(result)}\n`)
}

/**
 * Rebuilds the authoritative trace and checks from an action log. Throws when
 * the log is unknown, disallowed, over the step limit or paired with an invalid
 * stop reason; callers translate that into a worker error.
 */
export function replayPuzzle(
  runtime: PuzzleRuntime,
  actions: PuzzleAction[],
  stop: PuzzleProgramResult['stop'],
  runtimeError?: string,
): { trace: PuzzleTraceStep[]; checks: CaseResult[] } {
  if (!(KNOWN_STOPS as readonly string[]).includes(stop)) {
    throw new Error(`Unknown puzzle stop reason "${String(stop)}".`)
  }
  if (actions.length > runtime.stepLimit) {
    throw new Error('The action log exceeds the puzzle step limit.')
  }
  if (stop === 'step-limit' && actions.length !== runtime.stepLimit) {
    throw new Error('A step-limit result must contain exactly the step limit actions.')
  }

  const allowed = new Set(runtime.actions)
  for (const action of actions) {
    if (!KNOWN_ACTIONS.includes(action) || !allowed.has(action)) {
      throw new Error(`The action "${String(action)}" is not allowed by this puzzle.`)
    }
  }

  const state = createState(runtime)
  const trace = actions.map((action) => applyAction(runtime, state, action))
  const checks: CaseResult[] = []

  const goal = runtime.world.goal
  if (goal) {
    const reached = state.x === goal.x && state.y === goal.y
    checks.push({
      name: 'Reach the goal',
      status: reached ? 'pass' : 'fail',
      durationMs: 0,
      ...(reached ? {} : { message: 'The robot did not reach the goal.' }),
    })
  }

  for (const object of runtime.world.objects) {
    if (object.required === false) continue
    const collected = state.collected.has(object.id)
    checks.push({
      name: `Collect ${object.label ?? object.id}`,
      status: collected ? 'pass' : 'fail',
      durationMs: 0,
      ...(collected ? {} : { message: `The object "${object.id}" was not collected.` }),
    })
  }

  if (runtime.rules.failOnCollision) {
    const passed = state.collisions === 0
    checks.push({
      name: 'Avoid obstacles',
      status: passed ? 'pass' : 'fail',
      durationMs: 0,
      ...(passed ? {} : { message: `The robot hit an obstacle ${state.collisions} times.` }),
    })
  }

  const withinLimit = stop !== 'step-limit'
  checks.push({
    name: `Finish within ${runtime.stepLimit} steps`,
    status: withinLimit ? 'pass' : 'fail',
    durationMs: 0,
    ...(withinLimit ? {} : { message: 'The program tried to act after the step limit.' }),
  })

  if (stop === 'runtime-error') {
    checks.push({
      name: 'Program completed',
      status: 'error',
      durationMs: 0,
      message: runtimeError ?? 'The program stopped with an error.',
    })
  }

  return { trace, checks }
}
