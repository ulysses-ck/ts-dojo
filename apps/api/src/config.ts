import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const envFile = fileURLToPath(new URL('../../../.env', import.meta.url))

if (existsSync(envFile)) {
  try {
    process.loadEnvFile(envFile)
  } catch {
    // A missing or unreadable .env is fine: defaults cover local development.
  }
}

export const config = {
  host: process.env.HOST ?? '127.0.0.1',
  port: Number(process.env.PORT ?? 3001),
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgres://dojo_user:dojo_password@127.0.0.1:5432/ts_dojo',
  pistonUrl: process.env.PISTON_URL ?? 'http://127.0.0.1:2000',
  runTimeoutMs: Number(process.env.RUN_TIMEOUT_MS ?? 5000),
  /** Serve the web build from the API when `apps/web/dist` exists. */
  serveStatic: process.env.SERVE_STATIC !== '0',
} as const
