import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'drizzle-kit'

const envFile = fileURLToPath(new URL('../../.env', import.meta.url))
if (existsSync(envFile)) {
  try {
    process.loadEnvFile(envFile)
  } catch {
    // Defaults below still work for the docker-compose stack.
  }
}

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      'postgres://dojo_user:dojo_password@127.0.0.1:5432/ts_dojo',
  },
})
