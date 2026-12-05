import { describe, expect, it } from 'vitest'
import type { ExerciseSummary } from '@ts-dojo/shared'
import { filterExercises } from './catalog'

function summary(id: string, category: ExerciseSummary['category']): ExerciseSummary {
  return {
    id,
    title: id,
    level: 'beginner',
    language: 'typescript',
    tags: [],
    summary: '',
    origin: 'custom',
    testCount: 1,
    category,
  }
}

describe('filterExercises', () => {
  const exercises = [summary('a', 'math'), summary('b', 'strings'), summary('c', 'math')]

  it('returns everything for all', () => {
    expect(filterExercises(exercises, 'all')).toHaveLength(3)
  })

  it('returns only the selected category', () => {
    expect(filterExercises(exercises, 'math').map((item) => item.id)).toEqual(['a', 'c'])
  })

  it('returns an empty list when nothing matches', () => {
    expect(filterExercises(exercises, 'async')).toEqual([])
  })
})
