import { parseExercise } from '../lib/parse-exercise'
import type { Exercise } from '../lib/types'

/**
 * Exercises shipped with the app. They are the seed for the browser database:
 * drop a JSON file in `exercises/`, reload, and it is upserted on startup.
 */
const files = import.meta.glob<unknown>('../../exercises/*.json', {
  eager: true,
  import: 'default',
})

export const seedExercises: Exercise[] = Object.values(files)
  .map((value) => {
    try {
      return parseExercise(value)
    } catch (error) {
      console.error('Invalid seed exercise:', error)
      return null
    }
  })
  .filter((exercise): exercise is Exercise => exercise !== null)

/**
 * Fingerprint of the current seed. When it changes, the repository upserts the
 * built-in exercises and removes ones that are no longer shipped.
 */
export const SEED_FINGERPRINT = fingerprint(JSON.stringify(seedExercises))

function fingerprint(input: string): string {
  let hash = 5381
  for (let index = 0; index < input.length; index += 1) {
    hash = ((hash << 5) + hash + input.charCodeAt(index)) | 0
  }
  return (hash >>> 0).toString(36)
}
