import { createApp } from './app'
import { config } from './config'
import { closeDatabase } from './db/client'
import { runMigrations } from './db/migrate'

const app = createApp()

try {
  await runMigrations()
} catch (error) {
  console.error(
    'PostgreSQL is not reachable or the migrations failed. Start it with "docker compose up -d".',
  )
  console.error(error)
  await closeDatabase()
  process.exit(1)
}

/** The Node adapter does not expose the server on `app.server`, so keep a stop handle. */
let stopServer: (() => void) | undefined

app.listen({ port: config.port, hostname: config.host }, (listening) => {
  stopServer = () => listening.stop()
})

console.log(`ts.dojo API listening on http://${config.host}:${config.port}`)
console.log(`OpenAPI documentation: http://${config.host}:${config.port}/openapi`)

let shuttingDown = false
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return
  shuttingDown = true
  console.log(`Received ${signal}; shutting down.`)

  try {
    await app.stop()
  } catch {
    // The Node adapter reports "isn't running" for its own handle; close it directly.
    stopServer?.()
  }

  await closeDatabase()
  process.exit(0)
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
