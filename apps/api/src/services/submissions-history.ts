import type { SubmissionPage, SubmissionTargetKind } from '@ts-dojo/shared'
import {
  countSubmissions,
  deleteSubmissionsForTarget,
  listSubmissionSummaries,
} from '../db/submissions'
import { badRequest } from '../errors'

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 200

/** Query parameters arrive as strings; the service parses and range-checks them. */
export interface SubmissionListQuery {
  limit?: string
  offset?: string
}

export function parseSubmissionListQuery(query: SubmissionListQuery): {
  limit: number
  offset: number
} {
  const limit = query.limit === undefined ? DEFAULT_LIMIT : Number(query.limit)
  const offset = query.offset === undefined ? 0 : Number(query.offset)

  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw badRequest(`The "limit" must be between 1 and ${MAX_LIMIT}.`)
  }
  if (!Number.isInteger(offset) || offset < 0) {
    throw badRequest('The "offset" must be 0 or greater.')
  }

  return { limit, offset }
}

export async function readSubmissionPage(
  targetKind: SubmissionTargetKind,
  targetId: string,
  query: SubmissionListQuery,
): Promise<SubmissionPage> {
  const { limit, offset } = parseSubmissionListQuery(query)
  const [items, total] = await Promise.all([
    listSubmissionSummaries(targetKind, targetId, { limit, offset }),
    countSubmissions(targetKind, targetId),
  ])

  return { items, total, limit, offset }
}

export async function clearSubmissionHistory(
  targetKind: SubmissionTargetKind,
  targetId: string,
): Promise<void> {
  await deleteSubmissionsForTarget(targetKind, targetId)
}
