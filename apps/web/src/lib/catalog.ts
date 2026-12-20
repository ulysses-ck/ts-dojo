import type { ExerciseCategory, ExerciseSummary } from '@ts-dojo/shared'

export type SolvedFilter = 'all' | 'unsolved' | 'solved'

export function filterExercises(
  exercises: ExerciseSummary[],
  category: ExerciseCategory | 'all',
  status: SolvedFilter = 'all',
  solvedIds: ReadonlySet<string> = new Set(),
): ExerciseSummary[] {
  return exercises.filter((exercise) => {
    if (category !== 'all' && exercise.category !== category) return false
    if (status === 'solved') return solvedIds.has(exercise.id)
    if (status === 'unsolved') return !solvedIds.has(exercise.id)
    return true
  })
}
