import { parseExercise } from '../lib/parse-exercise'
import type { Exercise, Level } from '../lib/types'
import { getDatabase, type StoredExercise } from './database'
import { SEED_FINGERPRINT, seedExercises } from './seed'

const SEED_META_KEY = 'seed-fingerprint'
const LEVEL_WEIGHT: Record<Level, number> = {
  beginner: 0,
  intermediate: 1,
  advanced: 2,
}

let initializing: Promise<void> | null = null

/** Creates the database on first use and applies the seed when needed. */
export function initializeExercises(): Promise<void> {
  initializing ??= seedDatabase().catch((error: unknown) => {
    initializing = null
    throw error
  })
  return initializing
}

async function seedDatabase(): Promise<void> {
  const database = await getDatabase()
  const knownFingerprint = await database.get('meta', SEED_META_KEY)
  if (knownFingerprint === SEED_FINGERPRINT) return

  const transaction = database.transaction(['exercises', 'meta'], 'readwrite')
  const store = transaction.objectStore('exercises')
  const stored = await store.getAll()
  const seedIds = new Set(seedExercises.map((exercise) => exercise.id))

  for (const record of stored) {
    if (record.origin === 'repo' && !seedIds.has(record.id)) {
      await store.delete(record.id)
    }
  }

  for (const exercise of seedExercises) {
    const existing = await store.get(exercise.id)
    if (!existing || existing.origin === 'repo') {
      await store.put({ ...exercise, origin: 'repo' })
    }
  }

  await transaction.objectStore('meta').put(SEED_FINGERPRINT, SEED_META_KEY)
  await transaction.done
}

function compareExercises(a: Exercise, b: Exercise): number {
  const byOrder = (a.order ?? 10_000) - (b.order ?? 10_000)
  if (byOrder !== 0) return byOrder
  return LEVEL_WEIGHT[a.level] - LEVEL_WEIGHT[b.level] || a.title.localeCompare(b.title, 'en')
}

export async function listExercises(): Promise<StoredExercise[]> {
  await initializeExercises()
  const database = await getDatabase()
  const exercises = await database.getAll('exercises')
  return exercises.sort(compareExercises)
}

export async function getExercise(id: string): Promise<StoredExercise | undefined> {
  await initializeExercises()
  const database = await getDatabase()
  return database.get('exercises', id)
}

/**
 * Validates and stores an imported exercise. A local exercise with the same id
 * is replaced; a built-in id is rejected.
 */
export async function saveCustomExercise(input: unknown): Promise<StoredExercise> {
  const exercise = parseExercise(input)
  await initializeExercises()

  const database = await getDatabase()
  const existing = await database.get('exercises', exercise.id)
  if (existing?.origin === 'repo') {
    throw new Error(`An exercise with the id "${exercise.id}" already exists in the catalog.`)
  }

  const record: StoredExercise = { ...exercise, origin: 'local' }
  await database.put('exercises', record)
  return record
}

export async function deleteCustomExercise(id: string): Promise<void> {
  await initializeExercises()
  const database = await getDatabase()
  const existing = await database.get('exercises', id)

  if (!existing) return
  if (existing.origin === 'repo') {
    throw new Error('Built-in exercises cannot be deleted.')
  }

  await database.delete('exercises', id)
}

/** Clears the init cache. Only needed when the underlying database is dropped. */
export function resetRepository(): void {
  initializing = null
}
