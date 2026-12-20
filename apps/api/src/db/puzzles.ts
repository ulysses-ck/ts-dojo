import { and, asc, eq, sql } from 'drizzle-orm'
import type {
  Puzzle,
  PuzzleDetail,
  PuzzleOrigin,
  PuzzleRecord,
  PuzzleSummary,
} from '@ts-dojo/shared'
import { countPuzzleChecks, countPuzzleObjects } from '@ts-dojo/shared'
import { conflict } from '../errors'
import { db } from './client'
import {
  puzzles,
  submissions,
  type NewPuzzleRow,
  type PuzzleRow,
} from './schema'

export async function listPuzzleSummaries(): Promise<PuzzleSummary[]> {
  const rows = await db
    .select({
      id: puzzles.id,
      title: puzzles.title,
      level: puzzles.level,
      language: puzzles.language,
      tags: puzzles.tags,
      summary: puzzles.summary,
      stepLimit: puzzles.stepLimit,
      sortOrder: puzzles.sortOrder,
      origin: puzzles.origin,
      world: puzzles.world,
      rules: puzzles.rules,
    })
    .from(puzzles)
    .orderBy(
      sql`${puzzles.sortOrder} ASC NULLS LAST`,
      sql`CASE ${puzzles.level} WHEN 'beginner' THEN 0 WHEN 'intermediate' THEN 1 ELSE 2 END`,
      asc(puzzles.title),
    )

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    level: row.level,
    language: row.language,
    tags: row.tags,
    summary: row.summary,
    stepLimit: row.stepLimit,
    checkCount: countPuzzleChecks({ world: row.world, rules: row.rules }),
    objectCount: countPuzzleObjects({ world: row.world }),
    ...(row.sortOrder === null ? {} : { order: row.sortOrder }),
    origin: row.origin,
  }))
}

export async function getPuzzleRecord(id: string): Promise<PuzzleRecord | undefined> {
  const [row] = await db.select().from(puzzles).where(eq(puzzles.id, id)).limit(1)
  return row ? toRecord(row) : undefined
}

export async function getPuzzleDetail(id: string): Promise<PuzzleDetail | undefined> {
  const record = await getPuzzleRecord(id)
  return record ? toDetail(record) : undefined
}

/**
 * Inserts the repository fixtures. Existing rows are left untouched: the
 * database is authoritative after the first seed, so edits made through the
 * API are never overwritten by a re-run.
 */
export async function insertSeedPuzzles(
  seed: Puzzle[],
): Promise<{ inserted: number; skipped: number }> {
  if (seed.length === 0) return { inserted: 0, skipped: 0 }

  const inserted = await db
    .insert(puzzles)
    .values(seed.map((record) => toInsert({ ...record, origin: 'seed' })))
    .onConflictDoNothing()
    .returning({ id: puzzles.id })

  return { inserted: inserted.length, skipped: seed.length - inserted.length }
}

export async function createPuzzle(record: PuzzleRecord): Promise<PuzzleRecord> {
  const [row] = await db
    .insert(puzzles)
    .values(toInsert(record))
    .onConflictDoNothing()
    .returning()

  if (!row) {
    throw conflict(`A puzzle with the id "${record.id}" already exists.`)
  }
  return toRecord(row)
}

export async function updatePuzzle(record: PuzzleRecord): Promise<PuzzleRecord> {
  const [row] = await db
    .update(puzzles)
    .set({
      title: record.title,
      level: record.level,
      language: record.language,
      tags: record.tags,
      summary: record.summary,
      statement: record.statement,
      starter: record.starter,
      solution: record.solution,
      hints: record.hints,
      actions: record.actions,
      sensors: record.sensors,
      stepLimit: record.stepLimit,
      rules: record.rules,
      world: record.world,
      sortOrder: record.order ?? null,
      updatedAt: new Date(),
    })
    .where(eq(puzzles.id, record.id))
    .returning()

  if (!row) throw conflict(`The puzzle "${record.id}" could not be updated.`)
  return toRecord(row)
}

export async function deletePuzzle(id: string): Promise<PuzzleOrigin | undefined> {
  return db.transaction(async (tx) => {
    await tx
      .delete(submissions)
      .where(and(eq(submissions.targetKind, 'puzzle'), eq(submissions.targetId, id)))

    const [row] = await tx
      .delete(puzzles)
      .where(eq(puzzles.id, id))
      .returning({ origin: puzzles.origin })

    return row?.origin
  })
}

function toInsert(record: PuzzleRecord): NewPuzzleRow {
  return {
    id: record.id,
    title: record.title,
    level: record.level,
    language: record.language,
    tags: record.tags,
    summary: record.summary,
    statement: record.statement,
    starter: record.starter,
    solution: record.solution,
    hints: record.hints,
    actions: record.actions,
    sensors: record.sensors,
    stepLimit: record.stepLimit,
    rules: record.rules,
    world: record.world,
    sortOrder: record.order ?? null,
    origin: record.origin,
  }
}

function toRecord(row: PuzzleRow): PuzzleRecord {
  return {
    id: row.id,
    title: row.title,
    level: row.level,
    language: row.language,
    tags: row.tags,
    summary: row.summary,
    statement: row.statement,
    starter: row.starter,
    solution: row.solution,
    hints: row.hints,
    actions: row.actions,
    sensors: row.sensors,
    stepLimit: row.stepLimit,
    rules: row.rules,
    world: row.world,
    ...(row.sortOrder === null ? {} : { order: row.sortOrder }),
    origin: row.origin,
  }
}

function toDetail(record: PuzzleRecord): PuzzleDetail {
  return {
    id: record.id,
    title: record.title,
    level: record.level,
    language: record.language,
    tags: record.tags,
    summary: record.summary,
    stepLimit: record.stepLimit,
    checkCount: countPuzzleChecks(record),
    objectCount: countPuzzleObjects(record),
    ...(record.order === undefined ? {} : { order: record.order }),
    origin: record.origin,
    statement: record.statement,
    starter: record.starter,
    solution: record.solution,
    hints: record.hints,
    actions: record.actions,
    sensors: record.sensors,
    rules: record.rules,
    world: record.world,
  }
}
