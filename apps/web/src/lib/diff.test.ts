import { describe, expect, it } from 'vitest'
import { diffLines } from './diff'

describe('diffLines', () => {
  it('returns no lines for two empty files', () => {
    expect(diffLines('', '')).toEqual([])
  })

  it('marks an added line', () => {
    expect(diffLines('a\nc', 'a\nb\nc')).toEqual([
      { type: 'same', text: 'a' },
      { type: 'added', text: 'b' },
      { type: 'same', text: 'c' },
    ])
  })

  it('marks a removed line', () => {
    expect(diffLines('a\nb\nc', 'a\nc')).toEqual([
      { type: 'same', text: 'a' },
      { type: 'removed', text: 'b' },
      { type: 'same', text: 'c' },
    ])
  })

  it('marks a changed line as removed then added', () => {
    expect(diffLines('a\nb', 'a\nc')).toEqual([
      { type: 'same', text: 'a' },
      { type: 'removed', text: 'b' },
      { type: 'added', text: 'c' },
    ])
  })

  it('keeps unchanged lines', () => {
    expect(diffLines('a\nb\nc', 'a\nb\nc')).toEqual([
      { type: 'same', text: 'a' },
      { type: 'same', text: 'b' },
      { type: 'same', text: 'c' },
    ])
  })

  it('handles an empty base as additions only', () => {
    expect(diffLines('', 'a\nb')).toEqual([
      { type: 'added', text: 'a' },
      { type: 'added', text: 'b' },
    ])
  })

  it('handles an empty target as removals only', () => {
    expect(diffLines('a\nb', '')).toEqual([
      { type: 'removed', text: 'a' },
      { type: 'removed', text: 'b' },
    ])
  })

  it('does not invent a line when both files miss the trailing newline', () => {
    expect(diffLines('a\nb', 'a\nb')).toEqual([
      { type: 'same', text: 'a' },
      { type: 'same', text: 'b' },
    ])
  })

  it('reports a trailing newline as an added empty line', () => {
    expect(diffLines('a', 'a\n')).toEqual([
      { type: 'same', text: 'a' },
      { type: 'added', text: '' },
    ])
  })
})
