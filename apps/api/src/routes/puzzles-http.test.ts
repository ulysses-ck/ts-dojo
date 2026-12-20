import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PuzzleDetail, PuzzleRecord, PuzzleRunResult, PuzzleSummary } from '@ts-dojo/shared'
import { PistonError } from '../runner/piston'

const mocks = vi.hoisted(() => ({
  listPuzzleSummaries: vi.fn(),
  getPuzzleRecord: vi.fn(),
  getPuzzleDetail: vi.fn(),
  createPuzzle: vi.fn(),
  updatePuzzle: vi.fn(),
  deletePuzzle: vi.fn(),
  runPuzzle: vi.fn(),
  validatePuzzle: vi.fn(),
  readPuzzleGuide: vi.fn(),
  createSubmission: vi.fn(),
  listSubmissionSummaries: vi.fn(),
  countSubmissions: vi.fn(),
  deleteSubmissionsForTarget: vi.fn(),
}))

vi.mock('../db/puzzles', () => ({
  listPuzzleSummaries: mocks.listPuzzleSummaries,
  getPuzzleRecord: mocks.getPuzzleRecord,
  getPuzzleDetail: mocks.getPuzzleDetail,
  createPuzzle: mocks.createPuzzle,
  updatePuzzle: mocks.updatePuzzle,
  deletePuzzle: mocks.deletePuzzle,
}))
vi.mock('../db/submissions', () => ({
  createSubmission: mocks.createSubmission,
  listSubmissionSummaries: mocks.listSubmissionSummaries,
  countSubmissions: mocks.countSubmissions,
  deleteSubmissionsForTarget: mocks.deleteSubmissionsForTarget,
}))
vi.mock('../puzzles/run-puzzle', () => ({ runPuzzle: mocks.runPuzzle }))
vi.mock('../puzzles/validate-puzzle', () => ({ validatePuzzle: mocks.validatePuzzle }))
vi.mock('../services/puzzle-guide', () => ({ readPuzzleGuide: mocks.readPuzzleGuide }))

import { createApp } from '../app'

const app = createApp()

const world = {
  width: 3,
  height: 3,
  start: { x: 0, y: 0, direction: 'east' as const },
  goal: { x: 2, y: 0 },
  walls: [],
  obstacles: [],
  objects: [],
}

const summary: PuzzleSummary = {
  id: 'demo',
  title: 'Demo',
  level: 'beginner',
  language: 'typescript',
  tags: [],
  summary: '',
  stepLimit: 10,
  checkCount: 2,
  objectCount: 0,
  origin: 'seed',
}

const record: PuzzleRecord = {
  ...summary,
  statement: 'Reach the goal.',
  starter: 'export function main() {}',
  solution: 'export function main() { move(); move() }',
  hints: [],
  actions: ['move'],
  sensors: ['atGoal'],
  rules: {},
  world,
}

const detail: PuzzleDetail = {
  ...summary,
  statement: record.statement,
  starter: record.starter,
  solution: record.solution,
  hints: [],
  actions: record.actions,
  sensors: record.sensors,
  rules: record.rules,
  world,
}

const runResult: PuzzleRunResult = {
  kind: 'ok',
  cases: [{ name: 'Reach the goal', status: 'pass', durationMs: 0 }],
  logs: [],
  durationMs: 5,
  trace: [{ index: 0, action: 'move', x: 1, y: 0, direction: 'east' }],
}

function request(path: string, init?: RequestInit) {
  return app.handle(new Request(`http://127.0.0.1${path}`, init))
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('puzzle catalog routes', () => {
  it('lists puzzles', async () => {
    mocks.listPuzzleSummaries.mockResolvedValue([summary])
    const response = await request('/api/puzzles')
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual([summary])
  })

  it('returns a detail and 404 for an unknown id', async () => {
    mocks.getPuzzleDetail.mockResolvedValueOnce(detail)
    const found = await request('/api/puzzles/demo')
    expect(found.status).toBe(200)
    await expect(found.json()).resolves.toEqual(detail)

    mocks.getPuzzleDetail.mockResolvedValueOnce(undefined)
    const missing = await request('/api/puzzles/nope')
    expect(missing.status).toBe(404)
  })

  it('serves the guide as Markdown and 404 when it is missing', async () => {
    mocks.readPuzzleGuide.mockResolvedValueOnce('# Guide')
    const ok = await request('/api/puzzle-guide')
    expect(ok.status).toBe(200)
    expect(ok.headers.get('content-type')).toContain('text/markdown')

    mocks.readPuzzleGuide.mockRejectedValueOnce(new Error('missing'))
    const missing = await request('/api/puzzle-guide')
    expect(missing.status).toBe(404)
  })
})

describe('POST /api/puzzles/:id/run', () => {
  it('returns the trace from a valid run', async () => {
    mocks.getPuzzleRecord.mockResolvedValue(record)
    mocks.runPuzzle.mockResolvedValue(runResult)
    const response = await request('/api/puzzles/demo/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'export function main() {}' }),
    })
    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual(runResult)
  })

  it('returns 404 for an unknown puzzle', async () => {
    mocks.getPuzzleRecord.mockResolvedValue(undefined)
    const response = await request('/api/puzzles/nope/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'x' }),
    })
    expect(response.status).toBe(404)
  })

  it('returns 502 when Piston is unavailable', async () => {
    mocks.getPuzzleRecord.mockResolvedValue(record)
    mocks.runPuzzle.mockRejectedValueOnce(new PistonError('down'))
    const response = await request('/api/puzzles/demo/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'export function main() {}' }),
    })
    expect(response.status).toBe(502)
  })
})

describe('puzzle submissions and CRUD', () => {
  it('stores a puzzle submission with metrics null and challenge false', async () => {
    const submission = {
      id: 'sub-1',
      targetKind: 'puzzle' as const,
      targetId: 'demo',
      language: 'typescript',
      status: 'passed' as const,
      kind: 'ok' as const,
      durationMs: 5,
      testCount: 2,
      passedCount: 2,
      challenge: false,
      metrics: null,
      createdAt: '2026-12-06T00:00:00.000Z',
      code: 'export function main() {}',
      cases: runResult.cases,
    }
    mocks.getPuzzleRecord.mockResolvedValue(record)
    mocks.runPuzzle.mockResolvedValue(runResult)
    mocks.createSubmission.mockResolvedValue(submission)

    const response = await request('/api/puzzles/demo/submissions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'export function main() {}' }),
    })

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toEqual({ submission, trace: runResult.trace })
    expect(mocks.createSubmission).toHaveBeenCalledWith(
      expect.objectContaining({
        targetKind: 'puzzle',
        targetId: 'demo',
        metrics: null,
        challenge: false,
        testCount: 2,
      }),
    )
  })

  it('lists and clears puzzle history', async () => {
    mocks.getPuzzleRecord.mockResolvedValue(record)
    mocks.listSubmissionSummaries.mockResolvedValue([])
    mocks.countSubmissions.mockResolvedValue(0)

    const listed = await request('/api/puzzles/demo/submissions?limit=10&offset=0')
    expect(listed.status).toBe(200)
    await expect(listed.json()).resolves.toEqual({ items: [], total: 0, limit: 10, offset: 0 })

    mocks.deleteSubmissionsForTarget.mockResolvedValue(0)
    const cleared = await request('/api/puzzles/demo/submissions', { method: 'DELETE' })
    expect(cleared.status).toBe(204)
  })

  it('creates, updates and deletes a custom puzzle', async () => {
    mocks.validatePuzzle.mockResolvedValue(undefined)
    mocks.getPuzzleRecord.mockResolvedValue({ ...record, origin: 'custom' })
    mocks.createPuzzle.mockResolvedValue({ ...record, origin: 'custom' })
    mocks.getPuzzleDetail.mockResolvedValue({ ...detail, origin: 'custom' })
    mocks.updatePuzzle.mockResolvedValue({ ...record, origin: 'custom' })

    const body = {
      id: 'demo',
      title: 'Demo',
      statement: 'Reach the goal.',
      starter: record.starter,
      solution: record.solution,
      actions: ['move'],
      sensors: ['atGoal'],
      stepLimit: 10,
      world,
    }

    const created = await request('/api/puzzles', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    expect(created.status).toBe(201)

    const updated = await request('/api/puzzles/demo', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...body, title: 'Demo 2' }),
    })
    expect(updated.status).toBe(200)

    mocks.deletePuzzle.mockResolvedValue('custom')
    const deleted = await request('/api/puzzles/demo', { method: 'DELETE' })
    expect(deleted.status).toBe(204)
  })

  it('rejects seed update and delete with 403', async () => {
    mocks.getPuzzleRecord.mockResolvedValue(record)
    const update = await request('/api/puzzles/demo', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...record }),
    })
    expect(update.status).toBe(403)
    const remove = await request('/api/puzzles/demo', { method: 'DELETE' })
    expect(remove.status).toBe(403)
  })
})

