import request from '@/config/axios'
import type { AiCommonStatus, AiId, AiPageParam, AiPageResult } from '../common/types'

const BASE_URL = '/enterprise-ai/tool'

export interface AiToolSimpleVO {
  id: AiId
  code: string
  name: string
  description?: string | null
  status: AiCommonStatus
}

export interface AiToolVO extends AiToolSimpleVO {
  definitionDescription: string
  requiredPermission: string
  timeoutMs: number
  maxTimeoutMs: number
  revision: AiId
  canUpdate: boolean
  canGrant: boolean
  createTime: string | number
  updateTime: string | number
}

export interface AiToolPageReq extends AiPageParam {
  name?: string
  status?: AiCommonStatus
}

export interface AiToolUpdateReq {
  id: AiId
  status: AiCommonStatus
  description: string | null
  timeoutMs: number
  revision: AiId
}

export const getToolPage = (params: AiToolPageReq) =>
  request.get<AiPageResult<AiToolVO>>({ url: `${BASE_URL}/page`, params })
export const getTool = (id: AiId) =>
  request.get<AiToolVO>({ url: `${BASE_URL}/get`, params: { id } })
export const getToolSimpleList = () =>
  request.get<AiToolSimpleVO[]>({ url: `${BASE_URL}/simple-list` })
export const syncTools = () => request.post<boolean>({ url: `${BASE_URL}/sync` })
export const updateTool = (data: AiToolUpdateReq) =>
  request.put<boolean>({ url: `${BASE_URL}/update`, data })
