import { describe, expect, it } from 'vitest'
import { createApp } from './app'
import { isAdminWrite, isTunnelRequest } from './tunnel-guard'

const app = createApp()

describe('CORS', () => {
  it('answers preflight requests with CORS headers', async () => {
    const response = await app.handle(
      new Request('http://localhost:5000/api/exercises', {
        method: 'OPTIONS',
        headers: {
          origin: 'https://codojo.vercel.app',
          'access-control-request-method': 'DELETE',
          'access-control-request-headers': 'content-type',
        },
      }),
    )

    expect(response.status).toBe(204)
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
    expect(response.headers.get('access-control-allow-methods')).toContain('DELETE')
    expect(response.headers.get('access-control-allow-headers')).toBe('Content-Type')
  })

  it('adds CORS headers to normal error responses', async () => {
    const response = await app.handle(new Request('http://localhost:5000/api/missing'))

    expect(response.status).toBe(404)
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
  })
})

describe('tunnel admin guard', () => {
  it('blocks authoring writes that arrive through Cloudflare', async () => {
    const response = await app.handle(
      new Request('https://api-codojo.ulydev.top/api/exercises/demo', {
        method: 'DELETE',
        headers: { 'cf-ray': 'test' },
      }),
    )

    expect(response.status).toBe(403)
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
    expect(await response.json()).toEqual({
      error: 'Authoring endpoints are only available from the local machine.',
    })
  })

  it('allows learner run and submission writes through Cloudflare', () => {
    expect(isAdminWrite('POST', '/api/exercises/demo/run')).toBe(false)
    expect(isAdminWrite('POST', '/api/exercises/demo/submissions')).toBe(false)
    expect(isAdminWrite('POST', '/api/puzzles/demo/run')).toBe(false)
    expect(isAdminWrite('POST', '/api/puzzles/demo/submissions')).toBe(false)
  })

  it('marks catalog mutations as authoring writes', () => {
    expect(isAdminWrite('POST', '/api/exercises')).toBe(true)
    expect(isAdminWrite('POST', '/api/exercises/bulk')).toBe(true)
    expect(isAdminWrite('PUT', '/api/exercises/demo')).toBe(true)
    expect(isAdminWrite('DELETE', '/api/exercises/demo')).toBe(true)
    expect(isAdminWrite('DELETE', '/api/exercises/demo/submissions')).toBe(true)
    expect(isAdminWrite('POST', '/api/puzzles')).toBe(true)
    expect(isAdminWrite('PUT', '/api/puzzles/demo')).toBe(true)
    expect(isAdminWrite('DELETE', '/api/puzzles/demo')).toBe(true)
    expect(isAdminWrite('DELETE', '/api/puzzles/demo/submissions')).toBe(true)
  })

  it('allows reads and detects tunnel requests', () => {
    expect(isAdminWrite('GET', '/api/exercises')).toBe(false)
    expect(isAdminWrite('OPTIONS', '/api/exercises')).toBe(false)

    expect(isTunnelRequest(new Request('https://api-codojo.ulydev.top/api/exercises'))).toBe(true)
    expect(isTunnelRequest(new Request('http://localhost:5000/api/exercises'))).toBe(false)
    expect(isTunnelRequest(new Request('http://127.0.0.1:5000/api/exercises'))).toBe(false)
    expect(
      isTunnelRequest(
        new Request('http://127.0.0.1:5000/api/exercises', { headers: { 'cf-ray': 'test' } }),
      ),
    ).toBe(true)
  })
})
