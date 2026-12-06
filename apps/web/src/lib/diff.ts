export type DiffLineType = 'same' | 'added' | 'removed'

export interface DiffLine {
  type: DiffLineType
  text: string
}

/**
 * Splits a file into lines. An empty file has no lines; a trailing newline
 * produces a real empty last line, which is what a line diff should show.
 */
function splitLines(text: string): string[] {
  return text === '' ? [] : text.split('\n')
}

/**
 * Line diff based on the longest common subsequence. It is deliberately
 * small and dependency-free: the history panel compares two submissions of
 * the same exercise, so the inputs are short.
 */
export function diffLines(base: string, target: string): DiffLine[] {
  const before = splitLines(base)
  const after = splitLines(target)
  const rows = before.length
  const columns = after.length

  const lcs: number[][] = Array.from({ length: rows + 1 }, () =>
    new Array<number>(columns + 1).fill(0),
  )

  for (let i = rows - 1; i >= 0; i -= 1) {
    for (let j = columns - 1; j >= 0; j -= 1) {
      lcs[i][j] =
        before[i] === after[j]
          ? lcs[i + 1][j + 1] + 1
          : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }

  const result: DiffLine[] = []
  let i = 0
  let j = 0

  while (i < rows && j < columns) {
    if (before[i] === after[j]) {
      result.push({ type: 'same', text: before[i] })
      i += 1
      j += 1
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      result.push({ type: 'removed', text: before[i] })
      i += 1
    } else {
      result.push({ type: 'added', text: after[j] })
      j += 1
    }
  }

  while (i < rows) {
    result.push({ type: 'removed', text: before[i] })
    i += 1
  }

  while (j < columns) {
    result.push({ type: 'added', text: after[j] })
    j += 1
  }

  return result
}
