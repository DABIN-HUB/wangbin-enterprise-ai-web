import request from '@/config/axios'
import type { AiId, AiStageStatus, AiStreamStage } from '../common/types'
import type {
  AiOpsCount,
  AiOpsPage,
  AiOpsPageParam,
  AiOpsTime,
  AiRequestLogQuery,
  AiRequestStatus
} from '../common/operations'
import type { AiUsageSummaryVO } from '../usage'

export interface AiRequestStageVO {
  stage: AiStreamStage
  status: AiStageStatus
  durationMs?: AiOpsCount | null
  safeCount?: AiOpsCount | null
}
export interface AiRequestLogRespVO {
  id: AiId
  requestId: string
  userId?: AiId | null
  ownerDeptId?: AiId | null
  agentId?: AiId | null
  sessionId?: AiId | null
  providerId?: AiId | null
  modelId: AiId
  model: string
  platform: string
  status: AiRequestStatus
  beginTime: AiOpsTime
  endTime?: AiOpsTime | null
  duration?: AiOpsCount | null
  modelCallCount: AiOpsCount
  inputTokens?: AiOpsCount | null
  outputTokens?: AiOpsCount | null
  totalTokens?: AiOpsCount | null
  cacheReadInputTokens?: AiOpsCount | null
  errorCode?: string | null
  stages?: AiRequestStageVO[] | null
}
const BASE = '/enterprise-ai/request-log'
export const getRequestLogPage = (
  params: AiRequestLogQuery & AiOpsPageParam,
  signal?: AbortSignal
) =>
  request.get<AiOpsPage<AiRequestLogRespVO>>({
    url: `${BASE}/page`,
    params,
    signal,
    silent: true,
    silentCancel: true
  })
export const getRequestLog = (id: AiId, signal?: AbortSignal) =>
  request.get<AiRequestLogRespVO>({
    url: `${BASE}/get`,
    params: { id },
    signal,
    silent: true,
    silentCancel: true
  })
export const getRequestLogStatistics = (params: AiRequestLogQuery, signal?: AbortSignal) =>
  request.get<AiUsageSummaryVO>({
    url: `${BASE}/statistics`,
    params,
    signal,
    silent: true,
    silentCancel: true
  })
