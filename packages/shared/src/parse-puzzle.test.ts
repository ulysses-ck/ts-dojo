import { describe, expect, it } from 'vitest'
import { countPuzzleChecks, countPuzzleObjects, parsePuzzle } from './parse-puzzle'

const minimal = {
  id: 'demo',
  title: 'Demo',
  statement: 'Reach the goal.',
  starter: 'export function main() {}',
  solution: 'export function main() { move() }',
  actions: ['move'],
  sensors: ['atGoal'],
  stepLimit: 10,
  world: {
    width: 3,
    height: 3,
    start: { x: 0, y: 0, direction: 'east' },
    goal: { x: 2, y: 0 },
  },
}

describe('parsePuzzle', () => {
  it('normalizes a minimal puzzle', () => {
    const puzzle = parsePuzzle(minimal)
    expect(puzzle.level).toBe('beginner')
    expect(puzzle.language).toBe('typescript')
    expect(puzzle.tags).toEqual([])
    expect(puzzle.hints).toEqual([])
    expect(puzzle.summary).toBe('')
    expect(puzzle.rules).toEqual({})
    expect(puzzle.world.walls).toEqual([])
    expect(puzzle.world.obstacles).toEqual([])
    expect(puzzle.world.objects).toEqual([])
  })

  it.each([
    ['id', { id: 'Bad Id' }],
    ['title', { title: '' }],
    ['statement', { statement: '' }],
    ['starter', { starter: '' }],
    ['solution', { solution: '' }],
    ['level', { level: 'expert' }],
    ['language', { language: 'Bad Language' }],
    ['actions', { actions: [] }],
    ['actions duplicate', { actions: ['move', 'move'] }],
    ['actions unknown', { actions: ['fly'] }],
    ['sensors', { sensors: [] }],
    ['sensors duplicate', { sensors: ['atGoal', 'atGoal'] }],
    ['sensors unknown', { sensors: ['smell'] }],
    ['stepLimit', { stepLimit: 0 }],
    ['stepLimit high', { stepLimit: 501 }],
    ['failOnCollision', { rules: { failOnCollision: 'yes' } }],
  ])('rejects a bad %s', (_label, patch) => {
    expect(() => parsePuzzle({ ...minimal, ...patch })).toThrow()
  })

  it('rejects a start outside the grid', () => {
    expect(() =>
      parsePuzzle({ ...minimal, world: { ...minimal.world, start: { x: 3, y: 0, direction: 'east' } } }),
    ).toThrow()
  })

  it('rejects a goal on a wall, a duplicate wall and a wall on the start', () => {
    expect(() =>
      parsePuzzle({
        ...minimal,
        world: { ...minimal.world, walls: [{ x: 2, y: 0 }] },
      }),
    ).toThrow()
    expect(() =>
      parsePuzzle({
        ...minimal,
        world: { ...minimal.world, walls: [{ x: 1, y: 1 }, { x: 1, y: 1 }] },
      }),
    ).toThrow()
    expect(() =>
      parsePuzzle({
        ...minimal,
        world: { ...minimal.world, walls: [{ x: 0, y: 0 }] },
      }),
    ).toThrow()
  })

  it('rejects objects on a wall, duplicate ids and two objects on one cell', () => {
    const withObject = (objects: unknown[]) =>
      parsePuzzle({
        ...minimal,
        world: {
          ...minimal.world,
          walls: [{ x: 1, y: 1 }],
          objects,
        },
      })

    expect(() => withObject([{ id: 'a', x: 1, y: 1 }])).toThrow()
    expect(() =>
      withObject([{ id: 'a', x: 1, y: 0 }, { id: 'a', x: 0, y: 1 }]),
    ).toThrow()
    expect(() =>
      withObject([{ id: 'a', x: 1, y: 0 }, { id: 'b', x: 1, y: 0 }]),
    ).toThrow()
  })

  it('rejects a goal equal to the start and a puzzle with no success condition', () => {
    expect(() =>
      parsePuzzle({
        ...minimal,
        world: { ...minimal.world, goal: { x: 0, y: 0 } },
      }),
    ).toThrow()
    expect(() =>
      parsePuzzle({
        ...minimal,
        world: { ...minimal.world, goal: undefined, objects: [] },
      }),
    ).toThrow()
  })

  it('rejects an unknown field', () => {
    expect(() => parsePuzzle({ ...minimal, surprise: true })).toThrow()
  })
})

describe('puzzle counts', () => {
  it('counts the goal and the step limit', () => {
    expect(countPuzzleChecks(parsePuzzle(minimal))).toBe(2)
    expect(countPuzzleObjects(parsePuzzle(minimal))).toBe(0)
  })

  it('counts required objects and the collision rule', () => {
    const puzzle = parsePuzzle({
      ...minimal,
      rules: { failOnCollision: true },
      world: {
        ...minimal.world,
        objects: [
          { id: 'a', x: 1, y: 0, required: true },
          { id: 'b', x: 1, y: 1, required: false },
        ],
      },
    })
    expect(countPuzzleChecks(puzzle)).toBe(4)
    expect(countPuzzleObjects(puzzle)).toBe(2)
  })
})
