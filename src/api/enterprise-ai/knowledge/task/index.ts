import request from '@/config/axios'
import type { AiId, AiPageParam, AiPageResult, AiTaskStatus } from '../../common/types'

const BASE_URL = '/enterprise-ai/knowledge/task'

export type AiKnowledgeTaskOperation =
  | 'CREATE_DATASET'
  | 'UPDATE_DATASET'
  | 'DELETE_DATASET'
  | 'UPLOAD_DOCUMENT'
  | 'REPLACE_DOCUMENT'
  | 'CLEANUP_REPLACED_DOCUMENT'
  | 'UPDATE_DOCUMENT'
  | 'DELETE_DOCUMENT'
  | 'START_PARSE'
  | 'STOP_PARSE'
  | 'REPARSE_DOCUMENT'
  | 'CREATE_CHUNK'
  | 'UPDATE_CHUNK'
  | 'DELETE_CHUNK'
  | 'UPDATE_CHUNK_STATUS'

export type AiKnowledgeTaskRetryMode = 'WRITE' | 'RECONCILE' | 'OBSERVE'

export interface AiKnowledgeTaskPageReq extends AiPageParam {
  knowledgeId: AiId
  documentId?: AiId
  status?: AiTaskStatus
}

/** 当前管理权限内的任务投影，不包含远端映射、租约或凭据。 */
export interface AiKnowledgeTaskVO {
  id: AiId
  knowledgeId: AiId
  documentId: AiId | null
  operation: AiKnowledgeTaskOperation
  status: AiTaskStatus
  retryCount: number
  createTime: string | number
  nextRunTime?: string | number | null
  finishTime?: string | number | null
  errorCode?: string | null
  errorMessage?: string | null
  canRetry: boolean
  retryMode?: AiKnowledgeTaskRetryMode | null
}

export interface AiKnowledgeTaskRetryReq {
  id: AiId
}

export const getKnowledgeTaskPage = (params: AiKnowledgeTaskPageReq, signal?: AbortSignal) => {
  return request.get<AiPageResult<AiKnowledgeTaskVO>>({
    url: `${BASE_URL}/page`,
    params,
    signal,
    silent: true,
    silentCancel: true
  })
}

/** true 仅表示服务端接受本次重试或核对，不表示远端操作已完成。 */
export const retryKnowledgeTask = (data: AiKnowledgeTaskRetryReq) => {
  return request.post<boolean>({ url: `${BASE_URL}/retry`, data, silent: true })
}
