import request from '@/config/axios'
import type { AiCommonStatus, AiId, AiPageParam, AiPageResult } from '../../common/types'

const BASE_URL = '/enterprise-ai/model-provider'

export const AI_MODEL_PROVIDER_PLATFORM = 'OPENAI_COMPATIBLE' as const
export type AiModelProviderPlatform = typeof AI_MODEL_PROVIDER_PLATFORM
export type AiModelProviderRevision = number | string

/** 仅允许配置非秘密的组织及项目标识，不能覆盖认证请求头。 */
export interface AiModelProviderHeaders {
  'OpenAI-Organization'?: string
  'OpenAI-Project'?: string
}

export interface AiModelProviderSimpleVO {
  id: AiId
  name: string
  platform: AiModelProviderPlatform
}

/** 管理接口响应：不包含实际密钥。 */
export interface AiModelProviderVO extends AiModelProviderSimpleVO {
  url: string
  remark: string | null
  status: AiCommonStatus
  hasKey: boolean
  maskedKey: string | null
  headers: AiModelProviderHeaders | null
  revision: AiModelProviderRevision
  createTime: string | number
}

export interface AiModelProviderPageReq extends AiPageParam {
  name?: string
  status?: AiCommonStatus
}

interface AiModelProviderSaveFields {
  name: string
  platform: AiModelProviderPlatform
  url: string
  remark: string
  status: AiCommonStatus
  headers?: AiModelProviderHeaders
}

export interface AiModelProviderCreateReq extends AiModelProviderSaveFields {
  apiKey: string
}

export interface AiModelProviderUpdateReq extends AiModelProviderSaveFields {
  id: AiId
  revision: AiModelProviderRevision
  /** 不传或留空保留原密钥；变更 API 基础地址时必须提交新密钥。 */
  apiKey?: string
}

export const getModelProviderPage = (params: AiModelProviderPageReq) => {
  return request.get<AiPageResult<AiModelProviderVO>>({ url: `${BASE_URL}/page`, params })
}

export const getModelProvider = (id: AiId) => {
  return request.get<AiModelProviderVO>({ url: `${BASE_URL}/get`, params: { id } })
}

export const getModelProviderSimpleList = () => {
  return request.get<AiModelProviderSimpleVO[]>({ url: `${BASE_URL}/simple-list` })
}

export const createModelProvider = (data: AiModelProviderCreateReq) => {
  return request.post<AiId>({ url: `${BASE_URL}/create`, data })
}

export const updateModelProvider = (data: AiModelProviderUpdateReq) => {
  return request.put<boolean>({ url: `${BASE_URL}/update`, data })
}

export const deleteModelProvider = (id: AiId) => {
  return request.delete<boolean>({ url: `${BASE_URL}/delete`, params: { id } })
}
