import { Elysia } from 'elysia'

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'access-control-allow-headers': 'Content-Type',
  'access-control-max-age': '86400',
} as const

export const corsPlugin = new Elysia({ name: 'cors' }).onRequest(({ request, set }) => {
  Object.assign(set.headers, CORS_HEADERS)

  if (request.method === 'OPTIONS') {
    set.status = 204
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }
})
