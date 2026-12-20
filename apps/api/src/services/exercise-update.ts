import { parseExercise } from '@codojo/shared'
import type { Exercise, ExerciseCategory } from '@codojo/shared'

/** Parses an update, keeping the stored category when the payload omits it. */
export function parseExerciseUpdate(
  body: unknown,
  storedCategory: ExerciseCategory,
): Exercise {
  return parseExercise(body, { defaultCategory: storedCategory })
}
