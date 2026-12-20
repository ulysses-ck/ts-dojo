import type {
  ApiError,
  BulkExerciseResult,
  ExerciseDetail,
  ExerciseSummary,
  PuzzleDetail,
  PuzzleRunResult,
  PuzzleSubmitResponse,
  PuzzleSummary,
  RunResult,
  Submission,
  SubmissionPage,
  SubmissionTargetKind,
} from '@codojo/shared'

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')

function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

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
    response = await fetch(apiUrl(path), {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...init?.headers,
      },
    })
  } catch (error) {
    throw new ApiRequestError(
      'The API is not reachable. Start it locally with "pnpm dev:api" or check your connection.',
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

export const exerciseGuideUrl = apiUrl('/api/exercise-guide')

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

export function createExerciseSubmission(
  id: string,
  code: string,
  challenge = false,
): Promise<Submission> {
  return request<Submission>(
    `/api/exercises/${encodeURIComponent(id)}/submissions`,
    {
      method: 'POST',
      body: JSON.stringify({ code, ...(challenge ? { challenge: true } : {}) }),
    },
  )
}

export function listExerciseSubmissions(
  id: string,
  options: { limit?: number; offset?: number } = {},
): Promise<SubmissionPage> {
  return listSubmissions('exercise', id, options)
}

export function getSubmission(id: string): Promise<Submission> {
  return request<Submission>(`/api/submissions/${encodeURIComponent(id)}`)
}

export function clearExerciseSubmissions(id: string): Promise<void> {
  return clearSubmissions('exercise', id)
}

function submissionsPath(targetKind: SubmissionTargetKind, id: string): string {
  const segment = targetKind === 'puzzle' ? 'puzzles' : 'exercises'
  return `/api/${segment}/${encodeURIComponent(id)}/submissions`
}

export function listSubmissions(
  targetKind: SubmissionTargetKind,
  targetId: string,
  options: { limit?: number; offset?: number } = {},
): Promise<SubmissionPage> {
  const params = new URLSearchParams()
  if (options.limit !== undefined) params.set('limit', String(options.limit))
  if (options.offset !== undefined) params.set('offset', String(options.offset))

  const query = params.toString()
  return request<SubmissionPage>(
    `${submissionsPath(targetKind, targetId)}${query ? `?${query}` : ''}`,
  )
}

export function clearSubmissions(
  targetKind: SubmissionTargetKind,
  targetId: string,
): Promise<void> {
  return request<void>(submissionsPath(targetKind, targetId), { method: 'DELETE' })
}

export function listPuzzles(): Promise<PuzzleSummary[]> {
  return request<PuzzleSummary[]>('/api/puzzles')
}

export function getPuzzle(id: string): Promise<PuzzleDetail> {
  return request<PuzzleDetail>(`/api/puzzles/${encodeURIComponent(id)}`)
}

export function createPuzzle(input: unknown): Promise<PuzzleDetail> {
  return request<PuzzleDetail>('/api/puzzles', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updatePuzzle(id: string, input: unknown): Promise<PuzzleDetail> {
  return request<PuzzleDetail>(`/api/puzzles/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export function deletePuzzle(id: string): Promise<void> {
  return request<void>(`/api/puzzles/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export const puzzleGuideUrl = apiUrl('/api/puzzle-guide')

export function runPuzzleCode(id: string, code: string): Promise<PuzzleRunResult> {
  return request<PuzzleRunResult>(`/api/puzzles/${encodeURIComponent(id)}/run`, {
    method: 'POST',
    body: JSON.stringify({ code }),
  })
}

export function createPuzzleSubmission(
  id: string,
  code: string,
): Promise<PuzzleSubmitResponse> {
  return request<PuzzleSubmitResponse>(
    `/api/puzzles/${encodeURIComponent(id)}/submissions`,
    { method: 'POST', body: JSON.stringify({ code }) },
  )
}
