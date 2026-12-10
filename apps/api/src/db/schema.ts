import { sql } from 'drizzle-orm'
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import type {
  CaseResult,
  ExerciseCategory,
  ExerciseExample,
  ExerciseOrigin,
  Level,
  PuzzleAction,
  PuzzleOrigin,
  PuzzleRules,
  PuzzleSensor,
  PuzzleWorld,
  RunResult,
  SubmissionMetrics,
  SubmissionStatus,
  SubmissionTargetKind,
  TestCase,
} from '@ts-dojo/shared'

/**
 * Content lives in PostgreSQL. The JSON files under `exercises/` are only a
 * one-time seed; after that the database is authoritative.
 */
export const exercises = pgTable('exercises', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  level: text('level').$type<Level>().notNull(),
  category: text('category').$type<ExerciseCategory>().notNull().default('data-structures'),
  language: text('language').notNull(),
  tags: jsonb('tags').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  summary: text('summary').notNull().default(''),
  statement: text('statement').notNull(),
  entry: text('entry').notNull(),
  starter: text('starter').notNull(),
  solution: text('solution').notNull().default(''),
  hints: jsonb('hints').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  examples: jsonb('examples').$type<ExerciseExample[]>().notNull().default(sql`'[]'::jsonb`),
  tests: jsonb('tests').$type<TestCase[]>().notNull(),
  sortOrder: integer('sort_order'),
  origin: text('origin').$type<ExerciseOrigin>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type ExerciseRow = typeof exercises.$inferSelect
export type NewExerciseRow = typeof exercises.$inferInsert

/**
 * Immutable submission snapshots. The target is polymorphic so the same table
 * can serve exercises now and robot puzzles later; there is no foreign key, so
 * deletion is handled in the repository transaction.
 */
export const submissions = pgTable(
  'submissions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    targetKind: text('target_kind').$type<SubmissionTargetKind>().notNull(),
    targetId: text('target_id').notNull(),
    language: text('language').notNull(),
    code: text('code').notNull(),
    status: text('status').$type<SubmissionStatus>().notNull(),
    kind: text('kind').$type<RunResult['kind']>().notNull(),
    cases: jsonb('cases').$type<CaseResult[]>().notNull(),
    testCount: integer('test_count').notNull(),
    passedCount: integer('passed_count').notNull(),
    durationMs: integer('duration_ms').notNull(),
    error: text('error'),
    metrics: jsonb('metrics').$type<SubmissionMetrics | null>(),
    challenge: boolean('challenge').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('submissions_target_created_idx').on(
      table.targetKind,
      table.targetId,
      table.createdAt,
    ),
  ],
)

export type SubmissionRow = typeof submissions.$inferSelect
export type NewSubmissionRow = typeof submissions.$inferInsert

/**
 * Robot puzzles share the polymorphic submissions table with exercises
 * (`target_kind = 'puzzle'`). The world and rules live as JSON, so the same
 * engine consumes them without a relational mapping.
 */
export const puzzles = pgTable('puzzles', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  level: text('level').$type<Level>().notNull(),
  language: text('language').notNull(),
  tags: jsonb('tags').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  summary: text('summary').notNull().default(''),
  statement: text('statement').notNull(),
  starter: text('starter').notNull(),
  solution: text('solution').notNull(),
  hints: jsonb('hints').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  actions: jsonb('actions').$type<PuzzleAction[]>().notNull(),
  sensors: jsonb('sensors').$type<PuzzleSensor[]>().notNull(),
  stepLimit: integer('step_limit').notNull(),
  rules: jsonb('rules').$type<PuzzleRules>().notNull().default(sql`'{}'::jsonb`),
  world: jsonb('world').$type<PuzzleWorld>().notNull(),
  sortOrder: integer('sort_order'),
  origin: text('origin').$type<PuzzleOrigin>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type PuzzleRow = typeof puzzles.$inferSelect
export type NewPuzzleRow = typeof puzzles.$inferInsert
