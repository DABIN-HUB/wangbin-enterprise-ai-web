import request from '@/config/axios'
import type { AiId } from '../../common/types'

export type AiFeedbackType = 'LIKE' | 'DISLIKE'

export interface AiMessageFeedbackSaveReqVO {
  messageId: AiId
  feedbackType: AiFeedbackType
  comment?: string | null
}

/** 本人对精确回答尝试的当前有效反馈；撤销后读取返回 null。 */
export interface AiMessageFeedbackMyRespVO extends AiMessageFeedbackSaveReqVO {
  updateTime?: string | number | null
}

const BASE_URL = '/enterprise-ai/session/message/feedback'

export const getMyMessageFeedback = (messageId: AiId, signal?: AbortSignal) =>
  request.get<AiMessageFeedbackMyRespVO | null>({
    url: `${BASE_URL}/my`,
    params: { messageId },
    signal,
    silent: true,
    silentCancel: true
  })

export const saveMessageFeedback = ({
  messageId,
  feedbackType,
  comment
}: AiMessageFeedbackSaveReqVO) =>
  request.post<AiMessageFeedbackMyRespVO>({
    url: `${BASE_URL}/save`,
    data: { messageId, feedbackType, comment },
    silent: true
  })

export const deleteMessageFeedback = (messageId: AiId) =>
  request.delete<boolean>({ url: `${BASE_URL}/delete`, params: { messageId }, silent: true })
