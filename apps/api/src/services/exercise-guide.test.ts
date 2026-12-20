import { describe, expect, it } from 'vitest'
import { readExerciseGuide } from './exercise-guide'

describe('readExerciseGuide', () => {
  it('reads the canonical guide', async () => {
    const guide = await readExerciseGuide()
    expect(guide).toContain('# Agent exercise guide')
    expect(guide).toContain('POST /api/exercises/bulk')
    expect(guide).toContain('category')
  })
})
