import { readFile } from 'node:fs/promises'

const GUIDE_URL = new URL('../../../../docs/AGENT-EXERCISE-GUIDE.md', import.meta.url)

export async function readExerciseGuide(): Promise<string> {
  return readFile(GUIDE_URL, 'utf8')
}
