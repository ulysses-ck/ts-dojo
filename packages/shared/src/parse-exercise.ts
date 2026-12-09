import { DEFAULT_CATEGORY, EXERCISE_CATEGORIES, type ExerciseCategory } from './categories'
import type { Exercise, ExerciseExample, Level, TestCase } from './types'

const LEVELS: readonly Level[] = ['beginner', 'intermediate', 'advanced']
const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/
const LANGUAGE_PATTERN = /^[a-z0-9][a-z0-9-]*$/

/** Default runtime for exercises that do not declare one. */
export const DEFAULT_LANGUAGE = 'typescript'

export interface ParseExerciseOptions {
  /** Category used when the payload omits the field. */
  defaultCategory?: ExerciseCategory
}

/**
 * Validates a raw exercise (for example, the JSON a person or an agent pastes)
 * and returns a normalized copy. Throws an `Error` that points at the offending
 * field.
 */
export function parseExercise(input: unknown, options: ParseExerciseOptions = {}): Exercise {
  if (!isRecord(input)) {
    throw new Error('An exercise must be a JSON object.')
  }

  const id = readString(input, 'id', { required: true })
  if (!ID_PATTERN.test(id)) {
    throw new Error('The "id" field only accepts lowercase letters, numbers and dashes.')
  }

  const level = readString(input, 'level', { fallback: 'beginner' })
  if (!LEVELS.includes(level as Level)) {
    throw new Error('The "level" field must be "beginner", "intermediate" or "advanced".')
  }

  const language = readString(input, 'language', { fallback: DEFAULT_LANGUAGE })
  if (!LANGUAGE_PATTERN.test(language)) {
    throw new Error('The "language" field only accepts lowercase letters, numbers and dashes.')
  }

  const testsRaw = input.tests
  if (!Array.isArray(testsRaw) || testsRaw.length === 0) {
    throw new Error('The "tests" field must be an array with at least one case.')
  }
  if (testsRaw.length > 100) {
    throw new Error('The "tests" field accepts at most 100 cases.')
  }

  const tags = readStringArray(input, 'tags')
  const hints = readStringArray(input, 'hints')
  const entry = readString(input, 'entry', { required: true })

  if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(entry)) {
    throw new Error('The "entry" field must be a valid JavaScript identifier.')
  }

  const examplesRaw = input.examples
  if (!Array.isArray(examplesRaw) || examplesRaw.length === 0) {
    throw new Error('The "examples" field must be an array with at least one example.')
  }
  if (examplesRaw.length > 10) {
    throw new Error('The "examples" field accepts at most 10 examples.')
  }
  const examples = examplesRaw.map((example, index) => parseExample(example, index))

  const order = input.order
  if (order !== undefined && (typeof order !== 'number' || !Number.isFinite(order))) {
    throw new Error('The "order" field must be a number.')
  }

  return {
    id,
    title: readString(input, 'title', { required: true }),
    level: level as Level,
    category: readCategory(input, options.defaultCategory ?? DEFAULT_CATEGORY),
    language,
    tags,
    summary: readString(input, 'summary', { fallback: '' }),
    statement: readString(input, 'statement', { required: true }),
    entry,
    starter: readString(input, 'starter', { required: true }),
    solution: readString(input, 'solution', { fallback: '' }),
    hints,
    examples,
    tests: testsRaw.map((test, index) => parseTestCase(test, index)),
    ...(order === undefined ? {} : { order }),
  }
}

function readCategory(
  record: Record<string, unknown>,
  fallback: ExerciseCategory,
): ExerciseCategory {
  const value = record.category
  if (value === undefined) return fallback
  if (typeof value !== 'string' || !EXERCISE_CATEGORIES.includes(value as ExerciseCategory)) {
    throw new Error(`The "category" field must be one of: ${EXERCISE_CATEGORIES.join(', ')}.`)
  }
  return value as ExerciseCategory
}

function parseExample(input: unknown, index: number): ExerciseExample {
  if (!isRecord(input)) {
    throw new Error(`The "examples" field entry #${index + 1} must be an object.`)
  }

  const value = input.input
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`The "examples" field entry #${index + 1} needs a non-empty "input" string.`)
  }

  const output = input.output
  if (typeof output !== 'string' || output.trim() === '') {
    throw new Error(`The "examples" field entry #${index + 1} needs a non-empty "output" string.`)
  }

  return { input: value, output }
}

function parseTestCase(input: unknown, index: number): TestCase {
  if (!isRecord(input)) {
    throw new Error(`Test case #${index + 1} must be an object.`)
  }

  const name = readString(input, 'name', { required: true })
  const run = input.run
  const args = input.args

  if (run !== undefined && typeof run !== 'string') {
    throw new Error(`The "run" field of case "${name}" must be a string.`)
  }

  if (args !== undefined && !Array.isArray(args)) {
    throw new Error(`The "args" field of case "${name}" must be an array.`)
  }

  if (run === undefined && args === undefined) {
    throw new Error(`Case "${name}" needs either "args" or "run".`)
  }

  const throws = input.throws
  if (throws !== undefined && throws !== true && typeof throws !== 'string') {
    throw new Error(`The "throws" field of case "${name}" must be true or a string.`)
  }

  return {
    name,
    ...(args === undefined ? {} : { args }),
    ...(run === undefined ? {} : { run }),
    ...(Object.prototype.hasOwnProperty.call(input, 'expected')
      ? { expected: input.expected }
      : {}),
    ...(throws === undefined ? {} : { throws }),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readString(
  record: Record<string, unknown>,
  key: string,
  options: { required: true; fallback?: never } | { required?: false; fallback: string },
): string {
  const value = record[key]
  if (value === undefined) {
    if (options.required) throw new Error(`Missing required field "${key}".`)
    return options.fallback
  }
  if (typeof value !== 'string') {
    throw new Error(`The "${key}" field must be a string.`)
  }
  return value
}

function readStringArray(record: Record<string, unknown>, key: string): string[] {
  const value = record[key]
  if (value === undefined) return []
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new Error(`The "${key}" field must be an array of strings.`)
  }
  return value as string[]
}
