import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearPuzzleProgress,
  countPuzzlesSolved,
  getPuzzleProgress,
  markPuzzleSolved,
  savePuzzleDraft,
} from './puzzle-progress'

const storage = new Map<string, string>()
const fakeStorage = {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
}

beforeEach(() => {
  storage.clear()
  vi.stubGlobal('window', {
    localStorage: fakeStorage,
    dispatchEvent: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('puzzle progress', () => {
  it('saves a draft under the puzzle storage key', () => {
    savePuzzleDraft('demo', 'export function main() {}')
    expect(getPuzzleProgress().demo).toMatchObject({
      code: 'export function main() {}',
      solved: false,
    })
    expect(storage.has('ts-dojo:puzzle-progress:v1')).toBe(true)
    expect(storage.has('ts-dojo:progress:v1')).toBe(false)
  })

  it('marks a puzzle solved and counts only solved puzzles', () => {
    markPuzzleSolved('a', true)
    markPuzzleSolved('b', false)
    expect(countPuzzlesSolved(getPuzzleProgress(), ['a', 'b', 'c'])).toBe(1)
  })

  it('clears one puzzle without touching the others', () => {
    savePuzzleDraft('a', 'a')
    savePuzzleDraft('b', 'b')
    clearPuzzleProgress('a')
    expect(getPuzzleProgress().a).toBeUndefined()
    expect(getPuzzleProgress().b).toBeDefined()
  })
})
