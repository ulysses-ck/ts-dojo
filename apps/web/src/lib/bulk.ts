import type { BulkExerciseResult } from '@ts-dojo/shared'

export type BulkPayloadResult =
  | { ok: true; exercises: unknown[] }
  | { ok: false; error: 'invalid-json' | 'invalid-shape' | 'empty' }

export function parseBulkPayload(text: string): BulkPayloadResult {
  let payload: unknown
  try {
    payload = JSON.parse(text)
  } catch {
    return { ok: false, error: 'invalid-json' }
  }

  const exercises = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.exercises)
      ? payload.exercises
      : null

  if (!exercises) return { ok: false, error: 'invalid-shape' }
  if (exercises.length === 0) return { ok: false, error: 'empty' }
  return { ok: true, exercises }
}

export function chunkItems<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size))
  }
  return chunks
}

export interface BulkImportDependencies {
  create(input: { exercises: unknown[] }): Promise<BulkExerciseResult>
  invalidate(): Promise<void>
  onProgress?(done: number, total: number): void
}

export interface BulkImportOutcome {
  result: BulkExerciseResult
  error: unknown | null
}

/**
 * Sends a batch in chunks, keeping every completed chunk. The catalog is
 * revalidated whenever at least one chunk landed, including after a later
 * chunk fails, so a partial import cannot leave the UI stale.
 */
export async function runBulkImport(
  exercises: unknown[],
  deps: BulkImportDependencies,
  chunkSize = 10,
): Promise<BulkImportOutcome> {
  const results: BulkExerciseResult[] = []
  let error: unknown = null

  try {
    for (const chunk of chunkItems(exercises, chunkSize)) {
      results.push(await deps.create({ exercises: chunk }))
      const done = results.reduce((sum, result) => sum + result.total, 0)
      deps.onProgress?.(done, exercises.length)
    }
  } catch (caught) {
    error = caught
  }

  if (results.length > 0) await deps.invalidate()

  return { result: mergeBulkResults(results), error }
}

export function mergeBulkResults(results: BulkExerciseResult[]): BulkExerciseResult {
  const merged: BulkExerciseResult = { total: 0, created: [], skipped: [], failed: [] }
  for (const result of results) {
    const offset = merged.total
    merged.total += result.total
    merged.created.push(...result.created)
    merged.skipped.push(...result.skipped.map((item) => ({ ...item, index: item.index + offset })))
    merged.failed.push(...result.failed.map((item) => ({ ...item, index: item.index + offset })))
  }
  return merged
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
