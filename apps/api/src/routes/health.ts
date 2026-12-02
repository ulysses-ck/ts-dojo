import { Elysia } from 'elysia'
import type { HealthResponse } from '@ts-dojo/shared'
import { config } from '../config'
import { pingDatabase } from '../db/client'

export const healthRoutes = new Elysia({ prefix: '/api' }).get(
  '/health',
  async (): Promise<HealthResponse> => {
    const [database, piston] = await Promise.all([pingDatabase(), pingPiston()])
    return {
      status: database && piston ? 'ok' : 'degraded',
      database: database ? 'ok' : 'unavailable',
      piston: piston ? 'ok' : 'unavailable',
    }
  },
  {
    detail: {
      tags: ['system'],
      summary: 'Health check',
      description: 'Reports whether PostgreSQL and the Piston execution service are reachable.',
    },
  },
)

async function pingPiston(): Promise<boolean> {
  try {
    const response = await fetch(new URL('/api/v2/runtimes', config.pistonUrl), {
      signal: AbortSignal.timeout(2000),
    })
    return response.ok
  } catch {
    return false
  }
}
