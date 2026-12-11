import request from '@/config/axios'
import type { AiCommonStatus, AiId } from '../common/types'

const BASE_URL = '/enterprise-ai/ragflow/config'

export const RAGFLOW_API_VERSION = 'v1.1.0' as const
export type RagflowApiVersion = typeof RAGFLOW_API_VERSION
export type RagflowKeyAction = 'KEEP' | 'REPLACE' | 'CLEAR'
export type RagflowRevision = number | string

/** 本企业唯一配置的管理投影；未配置时 id/revision 为 null，不返回实际密钥。 */
export interface RagflowConfigVO {
  id: AiId | null
  configured: boolean
  name: string
  baseUrl: string
  apiVersion: RagflowApiVersion
  workspaceLabel: string | null
  connectTimeoutMs: number
  readTimeoutMs: number
  status: AiCommonStatus
  revision: RagflowRevision | null
  hasKey: boolean
  maskedKey: string | null
  connectionLocked: boolean
  canReplaceKey: boolean
  canClearKey: boolean
  updateTime?: string | number | null
}

interface RagflowConfigSaveFields {
  name: string
  baseUrl: string
  apiVersion: RagflowApiVersion
  workspaceLabel: string
  connectTimeoutMs: number
  readTimeoutMs: number
  status: AiCommonStatus
  revision: RagflowRevision | null
}

/** KEEP/CLEAR 不携带密钥；CLEAR 必须停用配置。 */
export type RagflowConfigSaveReq = RagflowConfigSaveFields &
  (
    | { keyAction: 'KEEP'; apiKey?: never }
    | { keyAction: 'REPLACE'; apiKey: string }
    | { keyAction: 'CLEAR'; apiKey?: never; status: 1 }
  )

export interface RagflowParameters {
  pageSizeMax: number
  candidateCountMax: number
  connectTimeoutMinMs: number
  connectTimeoutMaxMs: number
  readTimeoutMinMs: number
  readTimeoutMaxMs: number
}

export interface RagflowFeatures {
  datasetCrud: boolean
  documentCrud: boolean
  documentParsing: boolean
  documentParserConfig: boolean
  chunkCrud: boolean
  chunkAvailability: boolean
  scopedRetrieval: boolean
  componentParserConfig: boolean
  knowledgeCompilation: boolean
  customPipeline: boolean
}

/** 固定版本适配能力，不是远端服务探测结果。 */
export interface RagflowCapabilitiesVO {
  apiVersion: RagflowApiVersion
  supportedParsers: string[]
  parameters: RagflowParameters
  features: RagflowFeatures
}

export const getRagflowConfig = (signal?: AbortSignal) => {
  return request.get<RagflowConfigVO>({
    url: `${BASE_URL}/get`,
    signal,
    silent: true,
    silentCancel: true
  })
}

export const saveRagflowConfig = (data: RagflowConfigSaveReq) => {
  // 由页面提供固定的脱敏反馈，不显示请求或异常详情。
  return request.put<boolean>({ url: `${BASE_URL}/save`, data, silent: true })
}

export const getRagflowCapabilities = (signal?: AbortSignal) => {
  return request.get<RagflowCapabilitiesVO>({
    url: `${BASE_URL}/capabilities`,
    signal,
    silent: true,
    silentCancel: true
  })
}
