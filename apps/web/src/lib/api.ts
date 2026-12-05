import type {
  ApiError,
  BulkExerciseResult,
  ExerciseDetail,
  ExerciseSummary,
  RunResult,
} from '@ts-dojo/shared'

/** Error thrown by the API client, carrying the server's structured details. */
export class ApiRequestError extends Error {
  readonly status: number
  readonly details: string[]

  constructor(message: string, status: number, details: string[] = []) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.details = details
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...init?.headers,
      },
    })
  } catch (error) {
    throw new ApiRequestError(
      'The local API is not reachable. Start it with "pnpm dev:api".',
      0,
      [error instanceof Error ? error.message : String(error)],
    )
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => null as ApiError | null)
    throw new ApiRequestError(
      payload?.error ?? `The API returned status ${response.status}.`,
      response.status,
      payload?.details ?? [],
    )
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export function listExercises(): Promise<ExerciseSummary[]> {
  return request<ExerciseSummary[]>('/api/exercises')
}

export function getExercise(id: string, challenge = false): Promise<ExerciseDetail> {
  const query = challenge ? '?challenge=true' : ''
  return request<ExerciseDetail>(`/api/exercises/${encodeURIComponent(id)}${query}`)
}

export function createExercise(input: unknown): Promise<ExerciseDetail> {
  return request<ExerciseDetail>('/api/exercises', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function bulkCreateExercises(input: unknown): Promise<BulkExerciseResult> {
  return request<BulkExerciseResult>('/api/exercises/bulk', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export const exerciseGuideUrl = '/api/exercise-guide'

export function deleteExercise(id: string): Promise<void> {
  return request<void>(`/api/exercises/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function runExerciseCode(
  id: string,
  code: string,
  challenge = false,
): Promise<RunResult> {
  return request<RunResult>(`/api/exercises/${encodeURIComponent(id)}/run`, {
    method: 'POST',
    body: JSON.stringify({ code, ...(challenge ? { challenge: true } : {}) }),
  })
}
