import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { node } from '@elysiajs/node'
import { openapi } from '@elysiajs/openapi'
import { Elysia } from 'elysia'
import { config } from './config'
import { corsPlugin } from './cors'
import { ApiError } from './errors'
import { UnsupportedLanguageError } from './runner/languages'
import { PistonError } from './runner/piston'
import { exerciseRoutes } from './routes/exercises'
import { healthRoutes } from './routes/health'
import { puzzleRoutes } from './routes/puzzles'
import { submissionRoutes } from './routes/submissions'
import { tunnelGuard } from './tunnel-guard'

const DIST_DIRECTORY = fileURLToPath(new URL('../../web/dist', import.meta.url))

const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

export function createApp() {
  const app = new Elysia({ adapter: node() })
    .use(corsPlugin)
    .use(tunnelGuard)
    .use(
      openapi({
        path: '/openapi',
        documentation: {
          info: {
            title: 'codojo API',
            version: '0.2.0',
            description:
              'Exercise catalog, ingestion gate and code runner backed by PostgreSQL and Piston.',
          },
        },
      }),
    )
    .onError(({ code, error, set }) => {
      if (error instanceof ApiError) {
        set.status = error.status
        return {
          error: error.message,
          ...(error.details ? { details: error.details } : {}),
        }
      }

      if (error instanceof PistonError) {
        set.status = 502
        return { error: error.message }
      }

      if (error instanceof UnsupportedLanguageError) {
        set.status = 400
        return { error: error.message }
      }

      if (code === 'VALIDATION') {
        set.status = 400
        return { error: 'The request is invalid.', details: validationDetails(error) }
      }

      if (code === 'PARSE') {
        set.status = 400
        return { error: 'The request body could not be parsed.' }
      }

      if (code === 'NOT_FOUND') {
        set.status = 404
        return { error: 'Not found.' }
      }

      console.error(error)
      set.status = 500
      return { error: 'Internal server error.' }
    })
    .use(healthRoutes)
    .use(exerciseRoutes)
    .use(submissionRoutes)
    .use(puzzleRoutes)

  if (config.serveStatic && existsSync(DIST_DIRECTORY)) {
    app.get('/*', ({ params }) => serveWeb(params as unknown as Record<string, string>))
    app.get('/', () => serveWeb({}))
  }

  return app
}

async function serveWeb(params: Record<string, string>): Promise<Response> {
  const requested = params['*'] ?? ''

  // Unknown API paths must not fall through to the SPA.
  if (requested === 'api' || requested.startsWith('api/')) {
    return new Response(JSON.stringify({ error: 'Not found.' }), {
      status: 404,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    })
  }

  const relative = requested
    .split('/')
    .filter((part) => part !== '' && part !== '.' && part !== '..')
    .join('/')

  const candidate = resolve(DIST_DIRECTORY, relative || 'index.html')
  const rootPrefix = `${DIST_DIRECTORY}/`
  if (candidate !== DIST_DIRECTORY && !candidate.startsWith(rootPrefix)) {
    return new Response('Not found', { status: 404 })
  }

  const file = await readFile(candidate).catch(() => null)
  if (file) {
    return new Response(new Uint8Array(file), {
      headers: {
        'content-type': MIME_TYPES[extname(candidate)] ?? 'application/octet-stream',
      },
    })
  }

  const index = await readFile(resolve(DIST_DIRECTORY, 'index.html')).catch(() => null)
  if (!index) return new Response('Not found', { status: 404 })

  return new Response(new Uint8Array(index), {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  })
}

function validationDetails(error: unknown): string[] {
  const candidate = error as {
    all?: Array<{ path?: string; message?: string }>
    message?: string
  }

  if (Array.isArray(candidate.all)) {
    const details = candidate.all.map((item) =>
      item.path ? `${item.path}: ${item.message ?? 'invalid value'}` : (item.message ?? 'invalid value'),
    )
    if (details.length > 0) return details
  }

  return [candidate.message ?? 'The request does not match the expected schema.']
}
