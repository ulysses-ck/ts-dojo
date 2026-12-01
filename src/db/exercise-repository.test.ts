import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { deleteDatabase } from './database'
import {
  deleteCustomExercise,
  getExercise,
  listExercises,
  resetRepository,
  saveCustomExercise,
} from './exercise-repository'
import { seedExercises } from './seed'

const customExercise = {
  id: 'my-kata',
  title: 'My kata',
  level: 'beginner',
  tags: ['demo'],
  summary: 'A tiny kata.',
  statement: 'Return 1.',
  entry: 'myKata',
  starter: 'export function myKata() {\n  return 0\n}\n',
  solution: 'export function myKata() {\n  return 1\n}\n',
  tests: [{ name: 'returns 1', args: [], expected: 1 }],
}

beforeEach(async () => {
  await deleteDatabase()
  resetRepository()
})

describe('exercise repository', () => {
  it('seeds the built-in exercises on first use', async () => {
    const exercises = await listExercises()

    expect(exercises).toHaveLength(seedExercises.length)
    expect(exercises.every((exercise) => exercise.origin === 'repo')).toBe(true)
    expect(exercises.map((exercise) => exercise.id).sort()).toEqual(
      seedExercises.map((exercise) => exercise.id).sort(),
    )
  })

  it('returns a single exercise by id', async () => {
    const exercise = await getExercise('two-sum')
    expect(exercise?.title).toBe('Two sum')
    expect(await getExercise('does-not-exist')).toBeUndefined()
  })

  it('imports a local exercise and lists it after the built-in ones', async () => {
    const saved = await saveCustomExercise(customExercise)
    expect(saved.origin).toBe('local')

    const exercises = await listExercises()
    expect(exercises).toHaveLength(seedExercises.length + 1)
    expect(exercises.at(-1)?.id).toBe('my-kata')
    expect((await getExercise('my-kata'))?.origin).toBe('local')
  })

  it('replaces an imported exercise with the same id', async () => {
    await saveCustomExercise(customExercise)
    await saveCustomExercise({ ...customExercise, title: 'Updated kata' })

    const exercises = await listExercises()
    expect(exercises).toHaveLength(seedExercises.length + 1)
    expect((await getExercise('my-kata'))?.title).toBe('Updated kata')
  })

  it('rejects ids that collide with built-in exercises', async () => {
    await expect(
      saveCustomExercise({ ...customExercise, id: 'two-sum' }),
    ).rejects.toThrow(/already exists/)
  })

  it('rejects invalid exercises', async () => {
    await expect(saveCustomExercise({ title: 'Missing fields' })).rejects.toThrow(/id/)
    await expect(
      saveCustomExercise({ ...customExercise, tests: [] }),
    ).rejects.toThrow(/tests/)
  })

  it('deletes local exercises and refuses to delete built-in ones', async () => {
    await saveCustomExercise(customExercise)
    await deleteCustomExercise('my-kata')
    expect(await getExercise('my-kata')).toBeUndefined()

    await expect(deleteCustomExercise('two-sum')).rejects.toThrow(/Built-in/)
  })
})
