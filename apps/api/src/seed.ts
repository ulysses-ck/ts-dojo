import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseExercise } from '@ts-dojo/shared'
import type { Exercise } from '@ts-dojo/shared'
import { closeDatabase } from './db/client'
import { insertSeedExercises } from './db/exercises'
import { runMigrations } from './db/migrate'

const EXERCISES_DIRECTORY = fileURLToPath(new URL('../../../exercises/', import.meta.url))

async function main(): Promise<void> {
  const files = (await readdir(EXERCISES_DIRECTORY))
    .filter((file) => file.endsWith('.json'))
    .sort()

  const exercises: Exercise[] = []
  for (const file of files) {
    const raw = await readFile(`${EXERCISES_DIRECTORY}${file}`, 'utf8')
    try {
      exercises.push(parseExercise(JSON.parse(raw)))
    } catch (error) {
      throw new Error(
        `Invalid seed file "${file}": ${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }

  await runMigrations()
  const { inserted, skipped } = await insertSeedExercises(exercises)

  console.log(
    `Seed complete: ${inserted} inserted, ${skipped} already present (${exercises.length} files).`,
  )

  if (skipped > 0) {
    console.log('Existing rows were not modified: the database is the source of truth.')
  }
}

try {
  await main()
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
} finally {
  await closeDatabase()
}
