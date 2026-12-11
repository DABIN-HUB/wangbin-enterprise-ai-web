import request from '@/config/axios'
import type { AiId } from '../common/types'
import type { AiOpsCount, AiOpsPage, AiOpsPageParam, AiOpsTime } from '../common/operations'
import type { AiFeedbackType } from '../session/feedback'
import type { AiOpsQuery } from '../common/operations'

export interface AiFeedbackOpsQuery extends Omit<AiOpsQuery, 'modelId'> {
  type?: AiFeedbackType
}
export interface AiFeedbackOpsRespVO {
  id: AiId
  messageId: AiId
  sessionId: AiId
  userId: AiId
  ownerDeptId?: AiId | null
  agentId: AiId
  feedbackType: AiFeedbackType
  comment?: string | null
  commentAccessStatus: 'AVAILABLE' | 'RESTRICTED'
  createTime: AiOpsTime
  updateTime: AiOpsTime
}
export interface AiFeedbackStatisticsVO {
  feedbackCount: AiOpsCount
  likeCount: AiOpsCount
  dislikeCount: AiOpsCount
}
const BASE = '/enterprise-ai/session/message/feedback'
export const getFeedbackPage = (
  params: AiFeedbackOpsQuery & AiOpsPageParam,
  signal?: AbortSignal
) =>
  request.get<AiOpsPage<AiFeedbackOpsRespVO>>({
    url: `${BASE}/page`,
    params,
    signal,
    silent: true,
    silentCancel: true
  })
export const getFeedbackStatistics = (params: AiFeedbackOpsQuery, signal?: AbortSignal) =>
  request.get<AiFeedbackStatisticsVO>({
    url: `${BASE}/statistics`,
    params,
    signal,
    silent: true,
    silentCancel: true
  })
