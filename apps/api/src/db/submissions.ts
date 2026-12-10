import { and, desc, eq, sql } from 'drizzle-orm'
import type {
  CaseResult,
  RunResult,
  Submission,
  SubmissionMetrics,
  SubmissionStatus,
  SubmissionSummary,
  SubmissionTargetKind,
} from '@ts-dojo/shared'
import { db } from './client'
import { submissions, type SubmissionRow } from './schema'

export interface NewSubmission {
  targetKind: SubmissionTargetKind
  targetId: string
  language: string
  code: string
  status: SubmissionStatus
  kind: RunResult['kind']
  cases: CaseResult[]
  testCount: number
  passedCount: number
  durationMs: number
  error?: string
  metrics: SubmissionMetrics | null
  challenge: boolean
}

export async function createSubmission(input: NewSubmission): Promise<Submission> {
  const [row] = await db
    .insert(submissions)
    .values({
      targetKind: input.targetKind,
      targetId: input.targetId,
      language: input.language,
      code: input.code,
      status: input.status,
      kind: input.kind,
      cases: input.cases,
      testCount: input.testCount,
      passedCount: input.passedCount,
      durationMs: input.durationMs,
      error: input.error ?? null,
      metrics: input.metrics,
      challenge: input.challenge,
    })
    .returning()

  return toSubmission(row)
}

export async function listSubmissionSummaries(
  targetKind: SubmissionTargetKind,
  targetId: string,
  options: { limit: number; offset: number },
): Promise<SubmissionSummary[]> {
  const rows = await db
    .select()
    .from(submissions)
    .where(
      and(
        eq(submissions.targetKind, targetKind),
        eq(submissions.targetId, targetId),
      ),
    )
    .orderBy(desc(submissions.createdAt), desc(submissions.id))
    .limit(options.limit)
    .offset(options.offset)

  return rows.map(toSummary)
}

export async function countSubmissions(
  targetKind: SubmissionTargetKind,
  targetId: string,
): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(submissions)
    .where(
      and(
        eq(submissions.targetKind, targetKind),
        eq(submissions.targetId, targetId),
      ),
    )

  return row?.count ?? 0
}

export async function getSubmission(id: string): Promise<Submission | undefined> {
  const [row] = await db
    .select()
    .from(submissions)
    .where(eq(submissions.id, id))
    .limit(1)

  return row ? toSubmission(row) : undefined
}

export async function deleteSubmissionsForTarget(
  targetKind: SubmissionTargetKind,
  targetId: string,
): Promise<number> {
  const rows = await db
    .delete(submissions)
    .where(
      and(
        eq(submissions.targetKind, targetKind),
        eq(submissions.targetId, targetId),
      ),
    )
    .returning({ id: submissions.id })

  return rows.length
}

function toSummary(row: SubmissionRow): SubmissionSummary {
  return {
    id: row.id,
    targetKind: row.targetKind,
    targetId: row.targetId,
    language: row.language,
    status: row.status,
    kind: row.kind,
    durationMs: row.durationMs,
    testCount: row.testCount,
    passedCount: row.passedCount,
    challenge: row.challenge,
    metrics: row.metrics,
    createdAt: row.createdAt.toISOString(),
  }
}

function toSubmission(row: SubmissionRow): Submission {
  return {
    ...toSummary(row),
    code: row.code,
    cases: row.cases,
    ...(row.error ? { error: row.error } : {}),
  }
}
