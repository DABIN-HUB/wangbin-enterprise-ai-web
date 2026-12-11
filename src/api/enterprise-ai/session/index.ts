import request from '@/config/axios'
import type { AiId, AiPageParam, AiPageResult } from '../common/types'
import type { AiOpsPage, AiOpsPageParam, AiOpsQuery, AiOpsTime } from '../common/operations'

const BASE_URL = '/enterprise-ai/session'

export type AiSessionAccessStatus = 'AVAILABLE' | 'RESTRICTED'

interface AiSessionMyFields {
  id: AiId
  title: string
  createTime: string | number
  updateTime: string | number
  canDelete: boolean
}

/** 本人会话投影：失去助手使用权时，仅返回安全元数据及删除能力。 */
export type AiSessionMyRespVO = AiSessionMyFields &
  (
    | {
        accessStatus: 'AVAILABLE'
        agentId: AiId
        modelId: AiId
        pinned: boolean
        pinnedTime?: string | number | null
        revision: AiId
        canSend: boolean
        canUpdate: boolean
      }
    | {
        accessStatus: 'RESTRICTED'
        agentId?: null
        modelId?: null
        pinned?: null
        pinnedTime?: null
        revision?: null
        canSend: false
        canUpdate: false
      }
  )

export interface AiSessionCreateReq {
  agentId: AiId
}

export interface AiSessionPageReq extends AiPageParam {
  agentId: AiId
}

/** 至少修改标题或置顶状态之一，并携带原读取的修订号。 */
export type AiSessionUpdateReq = { id: AiId; revision: AiId } & (
  { title: string; pinned?: boolean } | { title?: string; pinned: boolean }
)

export const createMySession = ({ agentId }: AiSessionCreateReq) =>
  request.post<AiId>({ url: `${BASE_URL}/create-my`, data: { agentId } })

export const getMySessionList = (params: AiSessionPageReq, signal?: AbortSignal) =>
  request.get<AiPageResult<AiSessionMyRespVO>>({
    url: `${BASE_URL}/my-list`,
    params,
    signal,
    silentCancel: true
  })

export const getMyRecentSessions = (limit = 6, signal?: AbortSignal) =>
  request.get<AiSessionMyRespVO[]>({
    url: `${BASE_URL}/my-recent-list`,
    params: { limit },
    signal,
    silentCancel: true
  })

export const getMySession = (id: AiId, signal?: AbortSignal) =>
  request.get<AiSessionMyRespVO>({
    url: `${BASE_URL}/get-my`,
    params: { id },
    signal,
    silentCancel: true
  })

/** 不可用助手下的本人会话清理目录，不查询其他助手的可见历史。 */
export const getMyUnavailableSessionPage = (params: AiPageParam = {}, signal?: AbortSignal) =>
  request.get<AiPageResult<AiSessionMyRespVO>>({
    url: `${BASE_URL}/my-unavailable-page`,
    params,
    signal,
    silentCancel: true
  })

export const updateMySession = ({ id, revision, title, pinned }: AiSessionUpdateReq) =>
  request.put<boolean>({ url: `${BASE_URL}/update-my`, data: { id, revision, title, pinned } })

export const deleteMySession = (id: AiId) =>
  request.delete<boolean>({ url: `${BASE_URL}/delete-my`, params: { id } })

/** 运营只读元数据，与本人历史接口独立。 */
export interface AiSessionOpsRespVO {
  id: AiId
  agentId: AiId
  userId: AiId
  ownerDeptId?: AiId | null
  modelId?: AiId | null
  createTime: AiOpsTime
  updateTime: AiOpsTime
}
export const getSessionOpsPage = (params: AiOpsQuery & AiOpsPageParam, signal?: AbortSignal) =>
  request.get<AiOpsPage<AiSessionOpsRespVO>>({
    url: `${BASE_URL}/page`,
    params,
    signal,
    silent: true,
    silentCancel: true
  })
export const getSessionOps = (id: AiId, signal?: AbortSignal) =>
  request.get<AiSessionOpsRespVO>({
    url: `${BASE_URL}/ops-get`,
    params: { id },
    signal,
    silent: true,
    silentCancel: true
  })
