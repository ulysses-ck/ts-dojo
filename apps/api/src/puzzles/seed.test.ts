import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parsePuzzle } from '@ts-dojo/shared'
import { runPuzzleLocally } from './run-local'

const DIRECTORY = fileURLToPath(new URL('../../../../puzzles/', import.meta.url))

async function loadPuzzles() {
  const files = (await readdir(DIRECTORY)).filter((file) => file.endsWith('.json')).sort()
  return Promise.all(
    files.map(async (file) => ({
      file,
      puzzle: parsePuzzle(JSON.parse(await readFile(`${DIRECTORY}${file}`, 'utf8'))),
    })),
  )
}

describe('seed puzzles', () => {
  it('has at least four puzzles with unique ids', async () => {
    const items = await loadPuzzles()
    expect(items.length).toBeGreaterThanOrEqual(4)
    expect(new Set(items.map((item) => item.puzzle.id)).size).toBe(items.length)
  })

  it('has a reference solution that passes every check', async () => {
    for (const { file, puzzle } of await loadPuzzles()) {
      const result = runPuzzleLocally(puzzle, puzzle.solution)
      expect(result.kind, file).toBe('ok')
      expect(result.cases.every((check) => check.status === 'pass'), file).toBe(true)
    }
  })

  it('has a starter that fails at least one check', async () => {
    for (const { file, puzzle } of await loadPuzzles()) {
      const result = runPuzzleLocally(puzzle, puzzle.starter)
      const allPassed =
        result.kind === 'ok' &&
        result.cases.length > 0 &&
        result.cases.every((check) => check.status === 'pass')
      expect(allPassed, file).toBe(false)
    }
  })

  it('exercises the collision rule', async () => {
    const items = await loadPuzzles()
    expect(items.some((item) => item.puzzle.rules.failOnCollision === true)).toBe(true)
  })
})
