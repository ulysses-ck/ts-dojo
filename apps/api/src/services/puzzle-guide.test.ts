import { describe, expect, it } from 'vitest'
import { readPuzzleGuide } from './puzzle-guide'

describe('readPuzzleGuide', () => {
  it('returns the Markdown guide', async () => {
    await expect(readPuzzleGuide()).resolves.toContain('# Robot puzzle authoring guide')
  })
})
