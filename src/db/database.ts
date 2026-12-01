import { openDB, deleteDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Exercise } from '../lib/types'

export interface StoredExercise extends Exercise {
  origin: 'repo' | 'local'
}

export interface DojoDatabase extends DBSchema {
  exercises: {
    key: string
    value: StoredExercise
    indexes: { 'by-origin': string }
  }
  meta: {
    key: string
    value: string
  }
}

const DATABASE_NAME = 'ts-dojo'
const DATABASE_VERSION = 1

let connection: Promise<IDBPDatabase<DojoDatabase>> | null = null

export function getDatabase(): Promise<IDBPDatabase<DojoDatabase>> {
  connection ??= openDB<DojoDatabase>(DATABASE_NAME, DATABASE_VERSION, {
    upgrade(database) {
      const exercises = database.createObjectStore('exercises', { keyPath: 'id' })
      exercises.createIndex('by-origin', 'origin')
      database.createObjectStore('meta')
    },
  }).catch((error: unknown) => {
    connection = null
    throw error
  })

  return connection
}

export async function closeDatabase(): Promise<void> {
  if (!connection) return
  const database = await connection.catch(() => null)
  database?.close()
  connection = null
}

/** Drops the whole database. Intended for tests and local resets. */
export async function deleteDatabase(): Promise<void> {
  await closeDatabase()
  await deleteDB(DATABASE_NAME)
}
