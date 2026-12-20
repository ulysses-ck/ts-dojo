import { readFile } from 'node:fs/promises'

const GUIDE_URL = new URL('../../../../docs/AGENT-PUZZLE-GUIDE.md', import.meta.url)

export async function readPuzzleGuide(): Promise<string> {
  return readFile(GUIDE_URL, 'utf8')
}
