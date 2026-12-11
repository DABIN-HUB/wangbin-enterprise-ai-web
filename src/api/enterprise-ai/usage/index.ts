import request from '@/config/axios'
import type { AiId } from '../common/types'
import type {
  AiOpsCount,
  AiOpsPage,
  AiOpsPageParam,
  AiOpsTimeQuery,
  AiUsageQuery
} from '../common/operations'

export interface AiUsageSummaryVO {
  requestCount: AiOpsCount
  modelCallCount: AiOpsCount
  runningCount: AiOpsCount
  successCount: AiOpsCount
  failureCount: AiOpsCount
  cancelCount: AiOpsCount
  inputTokens: AiOpsCount | null
  outputTokens: AiOpsCount | null
  totalTokens: AiOpsCount | null
  inputKnownRequests: AiOpsCount
  outputKnownRequests: AiOpsCount
  totalKnownRequests: AiOpsCount
  usageRequestCount: AiOpsCount
}
export interface AiUsageTrendVO extends AiUsageSummaryVO {
  date: string
}
export interface AiUsageModelVO extends AiUsageSummaryVO {
  providerId?: AiId | null
  modelId: AiId
  model: string
  platform: string
}
const BASE = '/enterprise-ai/usage'
export const getUsageSummary = (params: AiUsageQuery, signal?: AbortSignal) =>
  request.get<AiUsageSummaryVO>({
    url: `${BASE}/summary`,
    params,
    signal,
    silent: true,
    silentCancel: true
  })
export const getUsageTrend = (params: AiUsageQuery, signal?: AbortSignal) =>
  request.get<AiUsageTrendVO[]>({
    url: `${BASE}/trend`,
    params,
    signal,
    silent: true,
    silentCancel: true
  })
export const getUsagePage = (params: AiUsageQuery & AiOpsPageParam, signal?: AbortSignal) =>
  request.get<AiOpsPage<AiUsageModelVO>>({
    url: `${BASE}/page`,
    params,
    signal,
    silent: true,
    silentCancel: true
  })
export const getMyUsageSummary = ({ timeRange }: AiOpsTimeQuery, signal?: AbortSignal) =>
  request.get<AiUsageSummaryVO>({
    url: `${BASE}/summary-my`,
    params: { timeRange },
    signal,
    silent: true,
    silentCancel: true
  })
