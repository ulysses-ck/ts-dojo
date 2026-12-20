import { parseExercise } from '@ts-dojo/shared'
import type { Exercise, ExerciseCategory } from '@ts-dojo/shared'

/** Parses an update, keeping the stored category when the payload omits it. */
export function parseExerciseUpdate(
  body: unknown,
  storedCategory: ExerciseCategory,
): Exercise {
  return parseExercise(body, { defaultCategory: storedCategory })
}
