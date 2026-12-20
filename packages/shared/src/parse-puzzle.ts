import type { Level } from './types'
import type {
  Direction,
  Puzzle,
  PuzzleObject,
  PuzzlePoint,
  PuzzleRules,
  PuzzleStart,
  PuzzleWorld,
} from './puzzles'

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

const LEVELS: readonly Level[] = ['beginner', 'intermediate', 'advanced']
const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/
const LANGUAGE_PATTERN = /^[a-z0-9][a-z0-9-]*$/

const PUZZLE_KEYS = new Set([
  'id',
  'title',
  'level',
  'language',
  'tags',
  'summary',
  'statement',
  'starter',
  'solution',
  'hints',
  'actions',
  'sensors',
  'stepLimit',
  'rules',
  'world',
  'order',
])
const WORLD_KEYS = new Set(['width', 'height', 'start', 'goal', 'walls', 'obstacles', 'objects'])
const START_KEYS = new Set(['x', 'y', 'direction'])
const POINT_KEYS = new Set(['x', 'y'])
const OBJECT_KEYS = new Set(['id', 'label', 'x', 'y', 'required'])
const RULE_KEYS = new Set(['failOnCollision'])

/**
 * Validates a raw puzzle (for example, the JSON a person or an agent submits)
 * and returns a normalized copy. Throws an `Error` that points at the offending
 * field. This is the single source of truth for puzzle defaults and cross-field
 * rules.
 */
export function parsePuzzle(input: unknown): Puzzle {
  if (!isRecord(input)) {
    throw new Error('A puzzle must be a JSON object.')
  }
  assertKnownKeys(input, PUZZLE_KEYS, 'the puzzle')

  const id = readNonEmptyString(input, 'id', 'the puzzle')
  if (!ID_PATTERN.test(id)) {
    throw new Error('The "id" field only accepts lowercase letters, numbers and dashes.')
  }

  const level = readLevel(input)
  const language = readLanguage(input)
  const tags = readStringArray(input, 'tags')
  const hints = readStringArray(input, 'hints')

  const actions = readChoices(input, 'actions', PUZZLE_ACTIONS)
  const sensors = readChoices(input, 'sensors', PUZZLE_SENSORS)
  const stepLimit = readIntegerInRange(input, 'stepLimit', 1, 500)

  const order = input.order
  if (order !== undefined && (typeof order !== 'number' || !Number.isFinite(order))) {
    throw new Error('The "order" field must be a finite number.')
  }

  return {
    id,
    title: readNonEmptyString(input, 'title', 'the puzzle'),
    level,
    language,
    tags,
    summary: readString(input, 'summary', ''),
    statement: readNonEmptyString(input, 'statement', 'the puzzle'),
    starter: readNonEmptyString(input, 'starter', 'the puzzle'),
    solution: readNonEmptyString(input, 'solution', 'the puzzle'),
    hints,
    actions,
    sensors,
    stepLimit,
    rules: parseRules(input.rules),
    world: parseWorld(input.world),
    ...(order === undefined ? {} : { order }),
  }
}

export function countPuzzleChecks(puzzle: Pick<Puzzle, 'world' | 'rules'>): number {
  const goal = puzzle.world.goal ? 1 : 0
  const requiredObjects = puzzle.world.objects.filter((object) => object.required !== false).length
  const collisionRule = puzzle.rules.failOnCollision ? 1 : 0
  return goal + requiredObjects + collisionRule + 1
}

export function countPuzzleObjects(puzzle: Pick<Puzzle, 'world'>): number {
  return puzzle.world.objects.length
}

function parseWorld(input: unknown): PuzzleWorld {
  if (!isRecord(input)) {
    throw new Error('The "world" field must be an object.')
  }
  assertKnownKeys(input, WORLD_KEYS, 'the world')

  const width = readIntegerInRange(input, 'width', 2, 40)
  const height = readIntegerInRange(input, 'height', 2, 40)
  const start = parseStart(input.start, width, height)
  const goal =
    input.goal === undefined ? undefined : parsePoint(input.goal, 'the goal', width, height)
  const walls = parsePointList(input, 'walls', width, height)
  const obstacles = parsePointList(input, 'obstacles', width, height)
  const objects = parseObjectList(input, width, height)

  const solid = new Set<string>()
  for (const point of [...walls, ...obstacles]) {
    const key = cellKey(point)
    if (solid.has(key)) {
      throw new Error('A wall or obstacle is duplicated.')
    }
    solid.add(key)
  }

  const startKey = cellKey(start)
  const goalKey = goal === undefined ? undefined : cellKey(goal)

  if (solid.has(startKey)) {
    throw new Error('The start cannot be on a wall or obstacle.')
  }
  if (goalKey !== undefined && solid.has(goalKey)) {
    throw new Error('The goal cannot be on a wall or obstacle.')
  }
  if (goalKey !== undefined && goalKey === startKey) {
    throw new Error('The goal cannot be the start cell.')
  }

  const objectIds = new Set<string>()
  const occupied = new Set<string>()
  for (const object of objects) {
    if (objectIds.has(object.id)) {
      throw new Error(`The object id "${object.id}" is duplicated.`)
    }
    objectIds.add(object.id)

    const key = cellKey(object)
    if (solid.has(key)) {
      throw new Error(`The object "${object.id}" cannot be on a wall or obstacle.`)
    }
    if (goalKey !== undefined && key === goalKey) {
      throw new Error(`The object "${object.id}" cannot be on the goal.`)
    }

    // Objects may share the start cell so the robot can collect them at once.
    if (key !== startKey) {
      if (occupied.has(key)) {
        throw new Error('Two objects cannot share a cell.')
      }
      occupied.add(key)
    }
  }

  if (goal === undefined && !objects.some((object) => object.required !== false)) {
    throw new Error('A puzzle needs a goal or at least one required object.')
  }

  return {
    width,
    height,
    start,
    ...(goal === undefined ? {} : { goal }),
    walls,
    obstacles,
    objects,
  }
}

function parseStart(input: unknown, width: number, height: number): PuzzleStart {
  if (!isRecord(input)) {
    throw new Error('The "start" field must be an object.')
  }
  assertKnownKeys(input, START_KEYS, 'the start')

  const x = readCoordinate(input, 'x', 'the start', width)
  const y = readCoordinate(input, 'y', 'the start', height)
  const direction = input.direction
  if (
    typeof direction !== 'string' ||
    !(PUZZLE_DIRECTIONS as readonly string[]).includes(direction)
  ) {
    throw new Error(`The "direction" field must be one of: ${PUZZLE_DIRECTIONS.join(', ')}.`)
  }

  return { x, y, direction: direction as Direction }
}

function parsePoint(
  input: unknown,
  label: string,
  width: number,
  height: number,
): PuzzlePoint {
  if (!isRecord(input)) {
    throw new Error(`${capitalize(label)} must be an object.`)
  }
  assertKnownKeys(input, POINT_KEYS, label)

  return {
    x: readCoordinate(input, 'x', label, width),
    y: readCoordinate(input, 'y', label, height),
  }
}

function parsePointList(
  record: Record<string, unknown>,
  key: string,
  width: number,
  height: number,
): PuzzlePoint[] {
  const value = record[key]
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    throw new Error(`The "${key}" field must be an array.`)
  }
  return value.map((item, index) =>
    parsePoint(item, `the "${key}" entry #${index + 1}`, width, height),
  )
}

function parseObjectList(
  record: Record<string, unknown>,
  width: number,
  height: number,
): PuzzleObject[] {
  const value = record.objects
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    throw new Error('The "objects" field must be an array.')
  }
  return value.map((item, index) => parseObject(item, index, width, height))
}

function parseObject(
  input: unknown,
  index: number,
  width: number,
  height: number,
): PuzzleObject {
  const label = `the object #${index + 1}`
  if (!isRecord(input)) {
    throw new Error(`${capitalize(label)} must be an object.`)
  }
  assertKnownKeys(input, OBJECT_KEYS, label)

  const id = readNonEmptyString(input, 'id', label)
  if (!ID_PATTERN.test(id)) {
    throw new Error(`The id of ${label} only accepts lowercase letters, numbers and dashes.`)
  }

  const displayLabel = input.label
  if (displayLabel !== undefined && typeof displayLabel !== 'string') {
    throw new Error(`The "label" field of ${label} must be a string.`)
  }

  const required = input.required
  if (required !== undefined && typeof required !== 'boolean') {
    throw new Error(`The "required" field of ${label} must be a boolean.`)
  }

  return {
    id,
    ...(displayLabel === undefined ? {} : { label: displayLabel }),
    x: readCoordinate(input, 'x', label, width),
    y: readCoordinate(input, 'y', label, height),
    ...(required === undefined ? { required: true } : { required }),
  }
}

function parseRules(input: unknown): PuzzleRules {
  if (input === undefined) return {}
  if (!isRecord(input)) {
    throw new Error('The "rules" field must be an object.')
  }
  assertKnownKeys(input, RULE_KEYS, 'the rules')

  const failOnCollision = input.failOnCollision
  if (failOnCollision !== undefined && typeof failOnCollision !== 'boolean') {
    throw new Error('The "failOnCollision" field must be a boolean.')
  }

  return failOnCollision === undefined ? {} : { failOnCollision }
}

function readLevel(record: Record<string, unknown>): Level {
  const value = record.level
  if (value === undefined) return 'beginner'
  if (typeof value !== 'string' || !LEVELS.includes(value as Level)) {
    throw new Error('The "level" field must be "beginner", "intermediate" or "advanced".')
  }
  return value as Level
}

function readLanguage(record: Record<string, unknown>): string {
  const value = record.language
  if (value === undefined) return 'typescript'
  if (typeof value !== 'string' || !LANGUAGE_PATTERN.test(value)) {
    throw new Error('The "language" field only accepts lowercase letters, numbers and dashes.')
  }
  return value
}

function readChoices<T extends string>(
  record: Record<string, unknown>,
  key: string,
  choices: readonly T[],
): T[] {
  const value = record[key]
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`The "${key}" field must be a non-empty array.`)
  }

  const seen = new Set<string>()
  return value.map((item, index) => {
    if (typeof item !== 'string' || !(choices as readonly string[]).includes(item)) {
      throw new Error(`The "${key}" field has an unknown value at index ${index}.`)
    }
    if (seen.has(item)) {
      throw new Error(`The "${key}" field contains a duplicate value "${item}".`)
    }
    seen.add(item)
    return item as T
  })
}

function readStringArray(record: Record<string, unknown>, key: string): string[] {
  const value = record[key]
  if (value === undefined) return []
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`The "${key}" field must be an array of strings.`)
  }
  return value as string[]
}

function readString(
  record: Record<string, unknown>,
  key: string,
  fallback: string,
): string {
  const value = record[key]
  if (value === undefined) return fallback
  if (typeof value !== 'string') {
    throw new Error(`The "${key}" field must be a string.`)
  }
  return value
}

function readNonEmptyString(
  record: Record<string, unknown>,
  key: string,
  label: string,
): string {
  const value = record[key]
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`The "${key}" field of ${label} must be a non-empty string.`)
  }
  return value
}

function readIntegerInRange(
  record: Record<string, unknown>,
  key: string,
  min: number,
  max: number,
): number {
  const value = record[key]
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new Error(`The "${key}" field must be an integer.`)
  }
  if (value < min || value > max) {
    throw new Error(`The "${key}" field must be between ${min} and ${max}.`)
  }
  return value
}

function readCoordinate(
  record: Record<string, unknown>,
  key: string,
  label: string,
  size: number,
): number {
  const value = record[key]
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new Error(`The "${key}" field of ${label} must be an integer.`)
  }
  if (value < 0 || value >= size) {
    throw new Error(`The "${key}" field of ${label} is outside the grid.`)
  }
  return value
}

function assertKnownKeys(
  record: Record<string, unknown>,
  allowed: Set<string>,
  label: string,
): void {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      throw new Error(`Unknown field "${key}" in ${label}.`)
    }
  }
}

function cellKey(point: PuzzlePoint): string {
  return `${point.x},${point.y}`
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
