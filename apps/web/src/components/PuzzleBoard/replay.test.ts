import { describe, expect, it } from 'vitest'
import type { PuzzleRuntime, PuzzleTraceStep } from '@ts-dojo/shared'
import { buildFrames, frameAt } from './replay'

const runtime: PuzzleRuntime = {
  world: {
    width: 4,
    height: 4,
    start: { x: 0, y: 0, direction: 'east' },
    goal: { x: 3, y: 0 },
    walls: [],
    obstacles: [],
    objects: [
      { id: 'a', x: 1, y: 0, required: true },
      { id: 'b', x: 2, y: 0, required: true },
    ],
  },
  actions: ['move', 'collect'],
  sensors: ['objectHere'],
  stepLimit: 10,
  rules: {},
}

const trace: PuzzleTraceStep[] = [
  { index: 0, action: 'move', x: 1, y: 0, direction: 'east' },
  { index: 1, action: 'collect', x: 1, y: 0, direction: 'east', collected: 'a' },
  { index: 2, action: 'move', x: 2, y: 0, direction: 'east', blocked: true },
]

describe('puzzle replay frames', () => {
  it('starts at the world start and removes collected objects by frame', () => {
    const frames = buildFrames(runtime, trace)
    expect(frames[0]).toMatchObject({ index: 0, x: 0, y: 0, collected: [] })
    expect(frames[1]).toMatchObject({ index: 1, x: 1, y: 0, collected: [] })
    expect(frames[2]).toMatchObject({ index: 2, x: 1, y: 0, collected: ['a'] })
    expect(frames[3]).toMatchObject({ index: 3, x: 2, y: 0, blocked: true, collected: ['a'] })
  })

  it('returns the initial frame for an empty trace and clamps the frame', () => {
    expect(buildFrames(runtime, [])).toHaveLength(1)
    expect(frameAt(runtime, trace, 0)).toMatchObject({ x: 0, y: 0 })
    expect(frameAt(runtime, trace, 99)).toMatchObject({ x: 2, y: 0 })
  })
})
