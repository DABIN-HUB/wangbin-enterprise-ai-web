import request from '@/config/axios'
import type {
  AiCommonStatus,
  AiId,
  AiPageParam,
  AiPageResult,
  AiResourceCapabilities,
  AiSyncStatus,
  RetrievalConfig
} from '../common/types'

const BASE_URL = '/enterprise-ai/knowledge'

export interface AiKnowledgePageReq extends AiPageParam {
  name?: string
  category?: string
  ownerDeptId?: AiId
  status?: AiCommonStatus
  syncStatus?: AiSyncStatus
}

/** 固定版本已确认的 GeneralChunker 参数。 */
export interface AiKnowledgeGeneralParserConfig {
  chunk_token_size?: number
  delimiters?: string[]
  parent_child?: {
    use_parent_child: boolean
    children_delimiter?: string
  }
}
export interface AiKnowledgeParserConfig {
  'GeneralChunker:SixApplesFall'?: AiKnowledgeGeneralParserConfig
}

export interface AiKnowledgeSaveFields {
  name: string
  description?: string | null
  avatar?: string | null
  ownerDeptId?: AiId | null
  category?: string | null
  tags: string[]
  embeddingModel: string
  parserType: string
  parserConfig: AiKnowledgeParserConfig
  retrievalConfig: RetrievalConfig
  status: AiCommonStatus
}
export type AiKnowledgeUpdateReq = AiKnowledgeSaveFields & { id: AiId; revision: AiId }
export interface AiKnowledgeStatusReq {
  id: AiId
  revision: AiId
  status: AiCommonStatus
}
export interface AiKnowledgeSimpleVO extends AiResourceCapabilities {
  id: AiId
  name: string
  status: AiCommonStatus
  syncStatus: AiSyncStatus
}
/** 文档用途的最小目录，不包含知识库管理配置。 */
export type AiKnowledgeDocumentAction = 'DOC_MANAGE' | 'READ_SOURCE' | 'DOWNLOAD'
export interface AiKnowledgeDocumentAccessVO {
  id: AiId
  name: string
  status: AiCommonStatus
  syncStatus: AiSyncStatus
  capabilities: AiKnowledgeDocumentAction[]
}
export interface AiKnowledgeVO extends AiKnowledgeSimpleVO, AiKnowledgeSaveFields {
  userId: AiId
  userName?: string | null
  ownerDeptName?: string | null
  revision: AiId
  syncError?: string | null
  documentCount: number | null
  chunkCount: number | null
  configAvailable: boolean
  createTime: string | number
  updateTime?: string | number | null
}
export interface AiKnowledgeCreateOptions {
  apiVersion: string
  supportedParsers: string[]
  defaultRetrievalConfig: RetrievalConfig
  configAvailable: boolean
  defaultOwnerDeptId?: AiId | null
}

export interface AiKnowledgeParserOptions {
  apiVersion: string
  supportedParsers: string[]
  defaultRetrievalConfig: RetrievalConfig
  parserFields: {
    general: {
      componentKey: 'GeneralChunker:SixApplesFall'
      chunkTokenSize: { min: number; max: number }
      delimiters: { maxItems: number; maxLength: number }
      parentChild: { supported: boolean; maxDelimiterLength: number }
    }
  }
  limits: {
    topKMin: number
    topKMax: number
    candidateCountMax: number
    maxEvidenceCharsMax: number
    rerankModelMaxLength: number
  }
  embeddingFormat: 'model@factory'
  rerankMode: 'CONFIGURED_ID'
}
export interface AiKnowledgeSearchConfigReq {
  id: AiId
  revision: AiId
  retrievalConfig: RetrievalConfig
}

export const getKnowledgePage = (params: AiKnowledgePageReq) =>
  request.get<AiPageResult<AiKnowledgeVO>>({ url: `${BASE_URL}/page`, params })
export const getMyKnowledgePage = (params: AiKnowledgePageReq) =>
  request.get<AiPageResult<AiKnowledgeVO>>({ url: `${BASE_URL}/my-page`, params })
export const getKnowledge = (id: AiId) =>
  request.get<AiKnowledgeVO>({ url: `${BASE_URL}/get`, params: { id } })
export const getKnowledgeSimpleList = () =>
  request.get<AiKnowledgeSimpleVO[]>({ url: `${BASE_URL}/simple-list` })
export const getKnowledgeDocumentSimpleList = () =>
  request.get<AiKnowledgeDocumentAccessVO[]>({ url: `${BASE_URL}/document-simple-list` })
export const getKnowledgeCreateOptions = () =>
  request.get<AiKnowledgeCreateOptions>({ url: `${BASE_URL}/create-options` })
export const getKnowledgeParserOptions = () =>
  request.get<AiKnowledgeParserOptions>({ url: `${BASE_URL}/parser-options` })
/** 返回已建立的本地记录 ID，远端结果另见同步状态及任务。 */
export const createMyKnowledge = (data: AiKnowledgeSaveFields) =>
  request.post<AiId>({ url: `${BASE_URL}/create-my`, data })
export const updateMyKnowledge = (data: AiKnowledgeUpdateReq) =>
  request.put<boolean>({ url: `${BASE_URL}/update-my`, data })
export const updateKnowledgeStatus = (data: AiKnowledgeStatusReq) =>
  request.put<boolean>({ url: `${BASE_URL}/update-status`, data })
export const updateKnowledgeSearchConfig = (data: AiKnowledgeSearchConfigReq) =>
  request.put<boolean>({ url: `${BASE_URL}/update-search-config`, data })

/** 仅返回当前调用者有权查看的关联助手。 */
export interface AiKnowledgeAgentVO {
  id: AiId
  name: string
  avatar?: string | null
  status: AiCommonStatus
  bindingStatus: AiCommonStatus
}
export interface AiKnowledgeAgentsVO {
  list: AiKnowledgeAgentVO[]
  deletionAllowed: boolean
}
export interface AiKnowledgeStatisticsVO {
  knowledgeId: AiId
  documentCount: number
  successCount: number
  parsingCount: number
  failedCount: number
  pendingCount: number
  cancelledCount: number
  unknownCount: number
  chunkCount: number
}
export const getKnowledgeAgents = (knowledgeId: AiId) =>
  request.get<AiKnowledgeAgentsVO>({ url: `${BASE_URL}/agents`, params: { knowledgeId } })
export const getKnowledgeStatistics = (knowledgeId: AiId) =>
  request.get<AiKnowledgeStatisticsVO>({ url: `${BASE_URL}/statistics`, params: { knowledgeId } })
/** true 表示删除操作已接受，不代表远端删除成功。 */
export const deleteMyKnowledge = (id: AiId, revision: AiId) =>
  request.delete<boolean>({ url: `${BASE_URL}/delete-my`, params: { id, revision } })
