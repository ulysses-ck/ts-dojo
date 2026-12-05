import type { ExerciseCategory, ExerciseSummary } from '@ts-dojo/shared'

export function filterExercises(
  exercises: ExerciseSummary[],
  category: ExerciseCategory | 'all',
): ExerciseSummary[] {
  if (category === 'all') return exercises
  return exercises.filter((exercise) => exercise.category === category)
}
