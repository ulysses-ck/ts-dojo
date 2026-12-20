import { describe, expect, it } from 'vitest'
import { createApp } from '../app'

const app = createApp()

function postBulk(body: string): Promise<Response> {
  return app.handle(
    new Request('http://127.0.0.1/api/exercises/bulk', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
    }),
  )
}

describe('POST /api/exercises/bulk validation', () => {
  it('rejects an empty array with a specific message', async () => {
    const response = await postBulk('[]')

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: 'The bulk payload must contain at least one exercise.',
    })
  })

  it('rejects an empty wrapper with a specific message', async () => {
    const response = await postBulk('{"exercises":[]}')

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: 'The bulk payload must contain at least one exercise.',
    })
  })

  it('rejects more than 100 items with a specific message', async () => {
    const exercises = Array.from({ length: 101 }, (_, index) => ({ id: `item-${index}` }))
    const response = await postBulk(JSON.stringify(exercises))

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: 'The bulk payload accepts at most 100 exercises.',
    })
  })

  it('rejects a wrong shape with a specific message', async () => {
    const response = await postBulk('{"nope":true}')

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: 'The bulk payload must be an array or an object with an "exercises" array.',
    })
  })

  it('rejects malformed JSON with a parse message', async () => {
    const response = await postBulk('{')

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: 'The request body could not be parsed.',
    })
  })
})
