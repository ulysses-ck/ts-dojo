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

  it('returns everything for the all status', () => {
    const solvedIds = new Set(['a', 'c'])
    expect(filterExercises(exercises, 'all', 'all', solvedIds)).toHaveLength(3)
  })

  it('excludes solved exercises for unsolved', () => {
    const solvedIds = new Set(['a', 'c'])
    expect(filterExercises(exercises, 'all', 'unsolved', solvedIds).map((item) => item.id)).toEqual([
      'b',
    ])
  })

  it('keeps only solved exercises for solved', () => {
    const solvedIds = new Set(['a', 'c'])
    expect(filterExercises(exercises, 'all', 'solved', solvedIds).map((item) => item.id)).toEqual([
      'a',
      'c',
    ])
  })

  it('composes category and status filters', () => {
    const solvedIds = new Set(['a'])
    expect(filterExercises(exercises, 'math', 'solved', solvedIds).map((item) => item.id)).toEqual([
      'a',
    ])
    expect(
      filterExercises(exercises, 'math', 'unsolved', solvedIds).map((item) => item.id),
    ).toEqual(['c'])
  })
})
