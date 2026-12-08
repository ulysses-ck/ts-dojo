import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseExercise, parsePuzzle } from '@ts-dojo/shared'
import type { Exercise, Puzzle } from '@ts-dojo/shared'
import { closeDatabase } from './db/client'
import { insertSeedExercises } from './db/exercises'
import { insertSeedPuzzles } from './db/puzzles'
import { runMigrations } from './db/migrate'
import { runPuzzleLocally } from './puzzles/run-local'

const EXERCISES_DIRECTORY = fileURLToPath(new URL('../../../exercises/', import.meta.url))
const PUZZLES_DIRECTORY = fileURLToPath(new URL('../../../puzzles/', import.meta.url))

interface SeedPuzzle {
  file: string
  puzzle: Puzzle
}

async function readExercises(): Promise<Exercise[]> {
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
  return exercises
}

async function readPuzzles(): Promise<SeedPuzzle[]> {
  const files = (await readdir(PUZZLES_DIRECTORY))
    .filter((file) => file.endsWith('.json'))
    .sort()

  const puzzles: SeedPuzzle[] = []
  for (const file of files) {
    const raw = await readFile(`${PUZZLES_DIRECTORY}${file}`, 'utf8')
    try {
      puzzles.push({ file, puzzle: parsePuzzle(JSON.parse(raw)) })
    } catch (error) {
      throw new Error(
        `Invalid seed puzzle "${file}": ${error instanceof Error ? error.message : String(error)}`,
      )
    }
  }
  return puzzles
}

function passesEveryCheck(result: ReturnType<typeof runPuzzleLocally>): boolean {
  return (
    result.kind === 'ok' &&
    result.cases.length > 0 &&
    result.cases.every((check) => check.status === 'pass')
  )
}

/**
 * The content gate: every seed puzzle must ship a solution that passes every
 * check and a starter that fails at least one, so a broken world or program
 * never reaches the database.
 */
async function validatePuzzles(puzzles: SeedPuzzle[]): Promise<void> {
  for (const { file, puzzle } of puzzles) {
    const solution = runPuzzleLocally(puzzle, puzzle.solution)
    if (!passesEveryCheck(solution)) {
      const detail =
        solution.kind !== 'ok'
          ? `the solution ended with ${solution.kind}${solution.error ? `: ${solution.error}` : ''}`
          : `the solution failed: ${solution.cases
              .filter((check) => check.status !== 'pass')
              .map((check) => check.name)
              .join(', ')}`
      throw new Error(`Invalid seed puzzle "${file}": ${detail}.`)
    }

    const starter = runPuzzleLocally(puzzle, puzzle.starter)
    if (passesEveryCheck(starter)) {
      throw new Error(
        `Invalid seed puzzle "${file}": the starter already passes every check.`,
      )
    }
  }
}

async function main(): Promise<void> {
  const exercises = await readExercises()
  const seedPuzzles = await readPuzzles()
  await validatePuzzles(seedPuzzles)

  await runMigrations()
  const exerciseResult = await insertSeedExercises(exercises)
  const puzzleResult = await insertSeedPuzzles(seedPuzzles.map((item) => item.puzzle))

  console.log(
    `Seed complete: ${exerciseResult.inserted} exercises and ${puzzleResult.inserted} puzzles inserted, ` +
      `${exerciseResult.skipped + puzzleResult.skipped} already present ` +
      `(${exercises.length} exercise files, ${seedPuzzles.length} puzzle files).`,
  )

  if (exerciseResult.skipped > 0 || puzzleResult.skipped > 0) {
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
