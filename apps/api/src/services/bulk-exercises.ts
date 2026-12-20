import { parseExercise } from '@ts-dojo/shared'
import type { BulkExerciseResult, Exercise, ExerciseSummary } from '@ts-dojo/shared'
import { ApiError, badRequest } from '../errors'
import { SUPPORTED_LANGUAGES } from '../runner/languages'

const MAX_BULK_ITEMS = 100

export interface BulkImportDependencies {
  hasExercise(id: string): Promise<boolean>
  validate(exercise: Exercise): Promise<void>
  create(exercise: Exercise): Promise<ExerciseSummary>
}

export function normalizeBulkBody(body: unknown): unknown[] {
  const items = Array.isArray(body)
    ? body
    : isRecord(body) && Array.isArray(body.exercises)
      ? body.exercises
      : null

  if (!items) {
    throw badRequest('The bulk payload must be an array or an object with an "exercises" array.')
  }
  if (items.length === 0) {
    throw badRequest('The bulk payload must contain at least one exercise.')
  }
  if (items.length > MAX_BULK_ITEMS) {
    throw badRequest(`The bulk payload accepts at most ${MAX_BULK_ITEMS} exercises.`)
  }
  return items
}

export async function importExercises(
  body: unknown,
  deps: BulkImportDependencies,
): Promise<BulkExerciseResult> {
  const items = normalizeBulkBody(body)
  const result: BulkExerciseResult = {
    total: items.length,
    created: [],
    skipped: [],
    failed: [],
  }

  for (const [index, item] of items.entries()) {
    let exercise: Exercise
    try {
      exercise = parseExercise(item)
    } catch (error) {
      result.failed.push({
        index,
        error: 'The exercise is invalid.',
        details: [error instanceof Error ? error.message : String(error)],
      })
      continue
    }

    if (!SUPPORTED_LANGUAGES.includes(exercise.language)) {
      result.failed.push({
        index,
        id: exercise.id,
        error: `The language "${exercise.language}" is not supported.`,
        details: [`Available languages: ${SUPPORTED_LANGUAGES.join(', ')}.`],
      })
      continue
    }

    try {
      if (await deps.hasExercise(exercise.id)) {
        result.skipped.push({ index, id: exercise.id, reason: 'exists' })
        continue
      }

      await deps.validate(exercise)
      result.created.push(await deps.create(exercise))
    } catch (error) {
      if (error instanceof ApiError) {
        result.failed.push({
          index,
          id: exercise.id,
          error: error.message,
          details: error.details ?? [],
        })
      } else {
        result.failed.push({
          index,
          id: exercise.id,
          error: 'The exercise could not be created.',
          details: [error instanceof Error ? error.message : String(error)],
        })
      }
    }
  }

  return result
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
