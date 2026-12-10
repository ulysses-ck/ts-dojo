import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseExercise } from '@ts-dojo/shared'

const EXERCISES_DIRECTORY = fileURLToPath(new URL('../../../exercises/', import.meta.url))

describe('seed exercises', () => {
  it('declares a valid category in every seed file', async () => {
    const files = (await readdir(EXERCISES_DIRECTORY)).filter((file) => file.endsWith('.json'))
    expect(files.length).toBeGreaterThan(0)

    for (const file of files) {
      const raw = JSON.parse(await readFile(`${EXERCISES_DIRECTORY}${file}`, 'utf8')) as Record<
        string,
        unknown
      >
      expect(raw.category, file).toBeTypeOf('string')
      expect(parseExercise(raw).category, file).toBe(raw.category)
    }
  })
})
