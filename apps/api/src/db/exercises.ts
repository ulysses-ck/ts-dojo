import {
  and,
  asc,
  eq,
  sql,
} from 'drizzle-orm'
import type {
  Exercise,
  ExerciseDetail,
  ExerciseOrigin,
  ExerciseRecord,
  ExerciseSummary,
} from '@ts-dojo/shared'
import { conflict } from '../errors'
import { db } from './client'
import {
  exercises,
  submissions,
  type ExerciseRow,
  type NewExerciseRow,
} from './schema'

export async function listExerciseSummaries(): Promise<ExerciseSummary[]> {
  const rows = await db
    .select({
      id: exercises.id,
      title: exercises.title,
      level: exercises.level,
      category: exercises.category,
      language: exercises.language,
      tags: exercises.tags,
      summary: exercises.summary,
      sortOrder: exercises.sortOrder,
      origin: exercises.origin,
      testCount: sql<number>`jsonb_array_length(${exercises.tests})::int`,
    })
    .from(exercises)
    .orderBy(
      sql`${exercises.sortOrder} ASC NULLS LAST`,
      sql`CASE ${exercises.level} WHEN 'beginner' THEN 0 WHEN 'intermediate' THEN 1 ELSE 2 END`,
      asc(exercises.title),
    )

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    level: row.level,
    category: row.category,
    language: row.language,
    tags: row.tags,
    summary: row.summary,
    ...(row.sortOrder === null ? {} : { order: row.sortOrder }),
    origin: row.origin,
    testCount: row.testCount,
  }))
}

export async function getExerciseRecord(id: string): Promise<ExerciseRecord | undefined> {
  const [row] = await db.select().from(exercises).where(eq(exercises.id, id)).limit(1)
  return row ? toRecord(row) : undefined
}

export async function getExerciseDetail(id: string): Promise<ExerciseDetail | undefined> {
  const record = await getExerciseRecord(id)
  return record ? toDetail(record) : undefined
}

export async function countExercises(): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(exercises)
  return row?.count ?? 0
}

/**
 * Imports the repository fixtures. Existing rows are left untouched: the
 * database is authoritative after the first seed, so edits made through the
 * API are never overwritten by a re-run.
 */
export async function insertSeedExercises(
  seed: Exercise[],
): Promise<{ inserted: number; skipped: number }> {
  if (seed.length === 0) return { inserted: 0, skipped: 0 }

  const inserted = await db
    .insert(exercises)
    .values(seed.map((exercise) => toInsert({ ...exercise, origin: 'seed' })))
    .onConflictDoNothing()
    .returning({ id: exercises.id })

  return { inserted: inserted.length, skipped: seed.length - inserted.length }
}

export async function createExercise(record: ExerciseRecord): Promise<ExerciseRecord> {
  const [row] = await db
    .insert(exercises)
    .values(toInsert(record))
    .onConflictDoNothing()
    .returning()

  if (!row) {
    throw conflict(`An exercise with the id "${record.id}" already exists.`)
  }
  return toRecord(row)
}

export async function updateExercise(record: ExerciseRecord): Promise<ExerciseRecord> {
  const [row] = await db
    .update(exercises)
    .set({
      title: record.title,
      level: record.level,
      category: record.category,
      language: record.language,
      tags: record.tags,
      summary: record.summary,
      statement: record.statement,
      entry: record.entry,
      starter: record.starter,
      solution: record.solution ?? '',
      hints: record.hints,
      examples: record.examples,
      tests: record.tests,
      sortOrder: record.order ?? null,
      updatedAt: new Date(),
    })
    .where(eq(exercises.id, record.id))
    .returning()

  if (!row) throw conflict(`The exercise "${record.id}" could not be updated.`)
  return toRecord(row)
}

export async function deleteExercise(id: string): Promise<ExerciseOrigin | undefined> {
  return db.transaction(async (tx) => {
    await tx
      .delete(submissions)
      .where(
        and(
          eq(submissions.targetKind, 'exercise'),
          eq(submissions.targetId, id),
        ),
      )

    const [row] = await tx
      .delete(exercises)
      .where(eq(exercises.id, id))
      .returning({ origin: exercises.origin })

    return row?.origin
  })
}

function toInsert(record: ExerciseRecord): NewExerciseRow {
  return {
    id: record.id,
    title: record.title,
    level: record.level,
    category: record.category,
    language: record.language,
    tags: record.tags,
    summary: record.summary,
    statement: record.statement,
    entry: record.entry,
    starter: record.starter,
    solution: record.solution ?? '',
    hints: record.hints,
    examples: record.examples,
    tests: record.tests,
    sortOrder: record.order ?? null,
    origin: record.origin,
  }
}

function toRecord(row: ExerciseRow): ExerciseRecord {
  return {
    id: row.id,
    title: row.title,
    level: row.level,
    category: row.category,
    language: row.language,
    tags: row.tags,
    summary: row.summary,
    statement: row.statement,
    entry: row.entry,
    starter: row.starter,
    ...(row.solution ? { solution: row.solution } : {}),
    hints: row.hints,
    examples: row.examples ?? [],
    tests: row.tests,
    ...(row.sortOrder === null ? {} : { order: row.sortOrder }),
    origin: row.origin,
  }
}

function toDetail(record: ExerciseRecord): ExerciseDetail {
  return {
    id: record.id,
    title: record.title,
    level: record.level,
    category: record.category,
    language: record.language,
    tags: record.tags,
    summary: record.summary,
    ...(record.order === undefined ? {} : { order: record.order }),
    origin: record.origin,
    testCount: record.tests.length,
    statement: record.statement,
    entry: record.entry,
    starter: record.starter,
    ...(record.solution === undefined ? {} : { solution: record.solution }),
    hints: record.hints,
    examples: record.examples,
  }
}
