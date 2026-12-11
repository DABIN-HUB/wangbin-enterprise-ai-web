import request from '@/config/axios'
import type { AiCommonStatus, AiId, AiPageParam, AiPageResult } from '../common/types'
import { AI_MODEL_PROVIDER_PLATFORM, type AiModelProviderPlatform } from './provider'

const BASE_URL = '/enterprise-ai/model'
export const AI_MODEL_TYPE = 1 as const
export { AI_MODEL_PROVIDER_PLATFORM }
export type AiModelInputModality = 'TEXT' | 'IMAGE'

/** 当前企业有效模型目录，不包含供应商凭据。 */
export interface AiModelSimpleVO {
  id: AiId
  name: string
  providerId: AiId
  providerName: string
  model: string
  platform: AiModelProviderPlatform
  type: typeof AI_MODEL_TYPE
  status: AiCommonStatus
  supportsStreaming: boolean
  supportsTools: boolean
  inputModalities: AiModelInputModality[]
  contextTokenLimit: number | null
  maxTokens: number | null
  isDefault: boolean
}

export interface AiModelVO extends Omit<AiModelSimpleVO, 'providerName'> {
  providerName: string | null
  description: string | null
  temperature: number | null
  sort: number
  providerStatus: AiCommonStatus | null
  createTime: string | number
}

export interface AiModelPageReq extends AiPageParam {
  name?: string
  providerId?: AiId
  status?: AiCommonStatus
}

/** 参数为 null 表示未配置；默认模型通过独立接口修改。 */
export interface AiModelSaveFields {
  providerId: AiId
  name: string
  model: string
  type: typeof AI_MODEL_TYPE
  platform: AiModelProviderPlatform
  description?: string
  temperature: number | null
  maxTokens: number | null
  contextTokenLimit: number | null
  inputModalities: AiModelInputModality[]
  supportsStreaming: boolean
  supportsTools: boolean
  sort: number
  status: AiCommonStatus
}

export const getModelPage = (params: AiModelPageReq) => {
  return request.get<AiPageResult<AiModelVO>>({ url: `${BASE_URL}/page`, params })
}

export const getModel = (id: AiId) => {
  return request.get<AiModelVO>({ url: `${BASE_URL}/get`, params: { id } })
}

export const getModelSimpleList = () => {
  return request.get<AiModelSimpleVO[]>({ url: `${BASE_URL}/simple-list` })
}

export const createModel = (data: AiModelSaveFields) => {
  return request.post<AiId>({ url: `${BASE_URL}/create`, data })
}

export const updateModel = (data: AiModelSaveFields & { id: AiId }) => {
  return request.put<boolean>({ url: `${BASE_URL}/update`, data })
}

export const deleteModel = (id: AiId) => {
  return request.delete<boolean>({ url: `${BASE_URL}/delete`, params: { id } })
}

export const setDefaultModel = (id: AiId) => {
  return request.put<boolean>({ url: `${BASE_URL}/set-default`, data: { id } })
}
