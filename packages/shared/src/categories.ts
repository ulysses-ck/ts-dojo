export type ExerciseCategory =
  | 'control-flow'
  | 'data-structures'
  | 'strings'
  | 'functions'
  | 'algorithms'
  | 'math'
  | 'async'
  | 'parsing'

export const EXERCISE_CATEGORIES = [
  'control-flow',
  'data-structures',
  'strings',
  'functions',
  'algorithms',
  'math',
  'async',
  'parsing',
] as const satisfies readonly ExerciseCategory[]

export const DEFAULT_CATEGORY: ExerciseCategory = 'data-structures'
