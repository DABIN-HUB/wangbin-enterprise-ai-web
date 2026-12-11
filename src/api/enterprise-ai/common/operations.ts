import type { AiId } from './types'

export type AiOpsCount = string | number
export type AiOpsTime = string | number
export type AiRequestStatus = 10 | 20 | 30 | 40
export interface AiOpsTimeQuery {
  timeRange?: [string, string]
}
export interface AiOpsQuery extends AiOpsTimeQuery {
  agentId?: AiId
  userId?: AiId
  ownerDeptId?: AiId
  modelId?: AiId
}
export interface AiUsageQuery extends AiOpsQuery {
  status?: AiRequestStatus
}
export interface AiRequestLogQuery extends AiUsageQuery {
  requestId?: string
  sessionId?: AiId
}
export interface AiOpsPageParam {
  pageNo: number
  pageSize: number
}
export interface AiOpsPage<T> {
  list: T[]
  total: AiOpsCount
}
