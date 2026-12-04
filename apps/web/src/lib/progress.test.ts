import { afterEach, describe, expect, it } from 'vitest'
import { getProgress, saveDraft } from './progress'

afterEach(() => {
  delete (globalThis as { window?: unknown }).window
})

describe('progress storage access', () => {
  it('does not throw when the localStorage getter is blocked', () => {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        get localStorage() {
          throw new Error('blocked')
        },
        dispatchEvent: () => true,
      },
    })

    expect(() => getProgress()).not.toThrow()
    expect(() => saveDraft('blocked-storage', 'code')).not.toThrow()
  })
})
