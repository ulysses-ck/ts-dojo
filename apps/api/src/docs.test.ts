import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('../../../', import.meta.url))

describe('repository documentation', () => {
  it('documents categories, bulk import and the guide endpoint', async () => {
    const [spec, readme] = await Promise.all([
      readFile(`${ROOT}docs/SPEC.md`, 'utf8'),
      readFile(`${ROOT}README.md`, 'utf8'),
    ])

    expect(spec).toContain('category: ExerciseCategory')
    expect(spec).toContain('| `category` | `text` |')
    expect(spec).toContain('| `POST` | `/api/exercises/bulk` |')
    expect(spec).toContain('| `GET` | `/api/exercise-guide` |')
    expect(spec).toContain('partial success')
    expect(readme).toContain('| `POST` | `/api/exercises/bulk` |')
    expect(readme).toContain('| `GET` | `/api/exercise-guide` |')
  })

  it('keeps environment-specific API ports out of the agent guide', async () => {
    const guide = await readFile(`${ROOT}docs/AGENT-EXERCISE-GUIDE.md`, 'utf8')

    expect(guide).not.toContain('127.0.0.1:5000')
  })
})
