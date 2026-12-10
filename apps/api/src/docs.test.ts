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

  it('documents submission history and estimated metrics', async () => {
    const [spec, readme] = await Promise.all([
      readFile(`${ROOT}docs/SPEC.md`, 'utf8'),
      readFile(`${ROOT}README.md`, 'utf8'),
    ])

    for (const doc of [spec, readme]) {
      expect(doc).toContain('| `POST` | `/api/exercises/:id/submissions` |')
      expect(doc).toContain('| `GET` | `/api/exercises/:id/submissions` |')
      expect(doc).toContain('| `DELETE` | `/api/exercises/:id/submissions` |')
      expect(doc).toContain('| `GET` | `/api/submissions/:id` |')
      expect(doc).toContain('estimated')
    }

    expect(spec).toContain('`submissions`')
    expect(spec).toContain('cognitive complexity')
    expect(spec).toContain('Estimated')
    expect(readme).toContain('Submit solution')
  })

  it('keeps environment-specific API ports out of the agent guide', async () => {
    const guide = await readFile(`${ROOT}docs/AGENT-EXERCISE-GUIDE.md`, 'utf8')

    expect(guide).not.toContain('127.0.0.1:5000')
  })

  it('documents robot puzzles and their API', async () => {
    const [spec, readme, guide] = await Promise.all([
      readFile(`${ROOT}docs/SPEC.md`, 'utf8'),
      readFile(`${ROOT}README.md`, 'utf8'),
      readFile(`${ROOT}docs/AGENT-PUZZLE-GUIDE.md`, 'utf8'),
    ])

    for (const doc of [spec, readme]) {
      expect(doc).toContain('| `GET` | `/api/puzzles` |')
      expect(doc).toContain('| `POST` | `/api/puzzles/:id/run` |')
      expect(doc).toContain('| `POST` | `/api/puzzles/:id/submissions` |')
      expect(doc).toContain('| `GET` | `/api/puzzle-guide` |')
    }

    expect(spec).toContain("target_kind = 'puzzle'")
    expect(spec).toContain('Canvas 2D')
    expect(readme).toContain('Robot puzzles')
    expect(guide).toContain('# Robot puzzle authoring guide')
    expect(guide).toContain('failOnCollision')
    expect(guide).not.toContain('127.0.0.1:5000')
  })
})
