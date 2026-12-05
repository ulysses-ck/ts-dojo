import { sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core'
import type { ExerciseCategory, ExerciseOrigin, Level, TestCase } from '@ts-dojo/shared'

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
  tests: jsonb('tests').$type<TestCase[]>().notNull(),
  sortOrder: integer('sort_order'),
  origin: text('origin').$type<ExerciseOrigin>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

export type ExerciseRow = typeof exercises.$inferSelect
export type NewExerciseRow = typeof exercises.$inferInsert
