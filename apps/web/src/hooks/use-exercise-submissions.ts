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
