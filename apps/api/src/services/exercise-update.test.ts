import { describe, expect, it } from 'vitest'
import { parseExerciseUpdate } from './exercise-update'

function body(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'sample',
    title: 'Sample',
    statement: 'Do the thing.',
    entry: 'sample',
    starter: 'export function sample(): void {}',
    examples: [{ input: 'sample()', output: 'undefined' }],
    tests: [{ name: 'runs', args: [], expected: undefined }],
    ...overrides,
  }
}

describe('parseExerciseUpdate', () => {
  it('preserves the stored category when the body omits it', () => {
    expect(parseExerciseUpdate(body(), 'functions').category).toBe('functions')
  })

  it('uses an explicit category when the body provides one', () => {
    expect(parseExerciseUpdate(body({ category: 'math' }), 'functions').category).toBe('math')
  })
})
