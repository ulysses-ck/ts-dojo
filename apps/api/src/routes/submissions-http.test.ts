import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  ExerciseRecord,
  RunResult,
  Submission,
  SubmissionSummary,
} from '@ts-dojo/shared'
import { PistonError } from '../runner/piston'

const mocks = vi.hoisted(() => ({
  getExerciseRecord: vi.fn(),
  createSubmission: vi.fn(),
  listSubmissionSummaries: vi.fn(),
  countSubmissions: vi.fn(),
  getSubmission: vi.fn(),
  deleteSubmissionsForTarget: vi.fn(),
  runExercise: vi.fn(),
}))

vi.mock('../db/exercises', () => ({
  getExerciseRecord: mocks.getExerciseRecord,
}))

vi.mock('../db/submissions', () => ({
  createSubmission: mocks.createSubmission,
  listSubmissionSummaries: mocks.listSubmissionSummaries,
  countSubmissions: mocks.countSubmissions,
  getSubmission: mocks.getSubmission,
  deleteSubmissionsForTarget: mocks.deleteSubmissionsForTarget,
}))

vi.mock('../runner/run-exercise', () => ({
  runExercise: mocks.runExercise,
}))

import { createApp } from '../app'

const app = createApp()

const exercise: ExerciseRecord = {
  id: 'fizzbuzz',
  title: 'FizzBuzz',
  level: 'beginner',
  category: 'control-flow',
  language: 'typescript',
  tags: [],
  summary: 'A summary.',
  statement: 'A statement.',
  entry: 'fizzbuzz',
  starter: 'starter',
  hints: [],
  examples: [{ input: 'fizzbuzz(1)', output: '["1"]' }],
  tests: [{ name: 'one', args: [1], expected: '1' }],
  origin: 'seed',
}

const passedResult: RunResult = {
  kind: 'ok',
  cases: [{ name: 'one', status: 'pass', durationMs: 1 }],
  logs: [],
  durationMs: 10,
}

const submission: Submission = {
  id: 'sub-1',
  targetKind: 'exercise',
  targetId: 'fizzbuzz',
  language: 'typescript',
  status: 'passed',
  kind: 'ok',
  durationMs: 10,
  testCount: 1,
  passedCount: 1,
  challenge: false,
  metrics: null,
  createdAt: '2026-12-06T00:00:00.000Z',
  code: 'export function f() {}',
  cases: [{ name: 'one', status: 'pass', durationMs: 1 }],
}

const summary: SubmissionSummary = {
  id: submission.id,
  targetKind: submission.targetKind,
  targetId: submission.targetId,
  language: submission.language,
  status: submission.status,
  kind: submission.kind,
  durationMs: submission.durationMs,
  testCount: submission.testCount,
  passedCount: submission.passedCount,
  challenge: submission.challenge,
  metrics: submission.metrics,
  createdAt: submission.createdAt,
}

function request(path: string, init?: RequestInit): Promise<Response> {
  return app.handle(new Request(`http://127.0.0.1${path}`, init))
}

function submit(body: unknown): Promise<Response> {
  return request('/api/exercises/fizzbuzz/submissions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('POST /api/exercises/:id/submissions', () => {
  it('stores a passing submission and returns 201', async () => {
    mocks.getExerciseRecord.mockResolvedValue(exercise)
    mocks.runExercise.mockResolvedValue(passedResult)
    mocks.createSubmission.mockResolvedValue(submission)

    const response = await submit({ code: 'export function f() {}' })

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toMatchObject({
      id: 'sub-1',
      status: 'passed',
    })
    expect(mocks.createSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        targetKind: 'exercise',
        targetId: 'fizzbuzz',
        status: 'passed',
        testCount: 1,
        passedCount: 1,
        challenge: false,
      }),
    )
  })

  it('returns 404 for an unknown exercise', async () => {
    mocks.getExerciseRecord.mockResolvedValue(undefined)

    const response = await submit({ code: 'x' })

    expect(response.status).toBe(404)
    expect(mocks.runExercise).not.toHaveBeenCalled()
    expect(mocks.createSubmission).not.toHaveBeenCalled()
  })

  it('returns 400 for an invalid body', async () => {
    const response = await submit({ code: '' })

    expect(response.status).toBe(400)
    expect(mocks.runExercise).not.toHaveBeenCalled()
  })

  it('returns 502 and stores nothing when Piston fails', async () => {
    mocks.getExerciseRecord.mockResolvedValue(exercise)
    mocks.runExercise.mockRejectedValue(new PistonError('Piston is down.'))

    const response = await submit({ code: 'x' })

    expect(response.status).toBe(502)
    expect(mocks.createSubmission).not.toHaveBeenCalled()
  })

  it('redacts a failed challenge submission before storing it', async () => {
    mocks.getExerciseRecord.mockResolvedValue(exercise)
    mocks.runExercise.mockResolvedValue({
      kind: 'ok',
      cases: [
        {
          name: 'one',
          status: 'fail',
          durationMs: 1,
          expected: '1',
          received: '2',
        },
      ],
      logs: [],
      durationMs: 10,
    })
    mocks.createSubmission.mockResolvedValue(submission)

    const response = await submit({ code: 'x', challenge: true })

    expect(response.status).toBe(201)
    const stored = mocks.createSubmission.mock.calls[0]?.[0]
    expect(stored.challenge).toBe(true)
    expect(stored.cases[0]).toMatchObject({ status: 'fail' })
    expect(stored.cases[0].name).toBeUndefined()
    expect(stored.cases[0].expected).toBeUndefined()
    expect(stored.cases[0].received).toBeUndefined()
  })
})

describe('GET /api/exercises/:id/submissions', () => {
  it('returns a page newest first', async () => {
    mocks.getExerciseRecord.mockResolvedValue(exercise)
    mocks.listSubmissionSummaries.mockResolvedValue([summary])
    mocks.countSubmissions.mockResolvedValue(1)

    const response = await request(
      '/api/exercises/fizzbuzz/submissions?limit=10&offset=5',
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      items: [summary],
      total: 1,
      limit: 10,
      offset: 5,
    })
    expect(mocks.listSubmissionSummaries).toHaveBeenCalledWith(
      'exercise',
      'fizzbuzz',
      { limit: 10, offset: 5 },
    )
    expect(mocks.countSubmissions).toHaveBeenCalledWith('exercise', 'fizzbuzz')
  })

  it('defaults to limit 50 and offset 0', async () => {
    mocks.getExerciseRecord.mockResolvedValue(exercise)
    mocks.listSubmissionSummaries.mockResolvedValue([])
    mocks.countSubmissions.mockResolvedValue(0)

    const response = await request('/api/exercises/fizzbuzz/submissions')

    expect(response.status).toBe(200)
    expect(mocks.listSubmissionSummaries).toHaveBeenCalledWith(
      'exercise',
      'fizzbuzz',
      { limit: 50, offset: 0 },
    )
  })

  it.each(['limit=0', 'limit=201', 'offset=-1'])(
    'rejects %s with 400',
    async (query) => {
      mocks.getExerciseRecord.mockResolvedValue(exercise)

      const response = await request(
        `/api/exercises/fizzbuzz/submissions?${query}`,
      )

      expect(response.status).toBe(400)
    },
  )

  it('returns 404 for an unknown exercise', async () => {
    mocks.getExerciseRecord.mockResolvedValue(undefined)

    const response = await request('/api/exercises/nope/submissions')

    expect(response.status).toBe(404)
  })
})

describe('GET /api/submissions/:id', () => {
  it('returns the full submission', async () => {
    mocks.getSubmission.mockResolvedValue(submission)

    const response = await request('/api/submissions/sub-1')

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      id: 'sub-1',
      code: 'export function f() {}',
    })
  })

  it('returns 404 for an unknown submission', async () => {
    mocks.getSubmission.mockResolvedValue(undefined)

    const response = await request('/api/submissions/missing')

    expect(response.status).toBe(404)
  })
})

describe('DELETE /api/exercises/:id/submissions', () => {
  it('clears the history and is idempotent', async () => {
    mocks.getExerciseRecord.mockResolvedValue(exercise)
    mocks.deleteSubmissionsForTarget.mockResolvedValue(2)

    const first = await request('/api/exercises/fizzbuzz/submissions', {
      method: 'DELETE',
    })
    const second = await request('/api/exercises/fizzbuzz/submissions', {
      method: 'DELETE',
    })

    expect(first.status).toBe(204)
    expect(second.status).toBe(204)
    expect(mocks.deleteSubmissionsForTarget).toHaveBeenCalledTimes(2)
    expect(mocks.deleteSubmissionsForTarget).toHaveBeenCalledWith(
      'exercise',
      'fizzbuzz',
    )
  })

  it('returns 404 for an unknown exercise and deletes nothing', async () => {
    mocks.getExerciseRecord.mockResolvedValue(undefined)

    const response = await request('/api/exercises/nope/submissions', {
      method: 'DELETE',
    })

    expect(response.status).toBe(404)
    expect(mocks.deleteSubmissionsForTarget).not.toHaveBeenCalled()
  })
})
