import request from '@/config/axios'
import type {
  AiAgentAction,
  AiAnswerMode,
  AiCommonStatus,
  AiId,
  AiPageParam,
  AiPageResult,
  RetrievalConfigOverride
} from '../common/types'
import type { AiModelSimpleVO } from '../model'

const BASE_URL = '/enterprise-ai/agent'

export interface AiAgentSaveFields {
  name: string
  avatar: string | null
  description: string | null
  category: string | null
  sort: number
  ownerDeptId: AiId | null
  providerId: AiId
  modelId: AiId
  systemPrompt: string | null
  welcomeMessage: string | null
  presetQuestions: string[]
  temperature: number | null
  maxTokens: number | null
  contextMaxMessages: number
  contextTokenBudget: number | null
  answerMode: AiAnswerMode
  knowledgeEnabled: boolean
  retrievalConfig: RetrievalConfigOverride | null
  toolEnabled: boolean
}

export interface AiAgentSimpleVO {
  id: AiId
  name: string
  avatar: string | null
  status: AiCommonStatus
  capabilities: AiAgentAction[]
}

export interface AiAgentVO extends AiAgentSaveFields, AiAgentSimpleVO {
  code: string
  revision: AiId
  userId: AiId
  userName: string | null
  ownerDeptName: string | null
  modelName: string | null
  providerName: string | null
  modelAvailable: boolean
  modelSupportsStreaming: boolean | null
  modelSupportsTools: boolean | null
  modelContextTokenLimit: number | null
  modelMaxTokens: number | null
  modelUnavailableReason: string | null
  createTime: string | number
  updateTime: string | number
  canUpdate: boolean
  canDelete: boolean
  canDisable: boolean
  canPublish: boolean
  publishUnavailableReason?: string | null
  canGrant: boolean
}

/** 员工使用目录，不包含管理配置、资源关系或 ACL。 */
export interface AiAgentUseVO {
  id: AiId
  name: string
  avatar?: string | null
  description?: string | null
  category?: string | null
  welcomeMessage?: string | null
  presetQuestions: string[]
  answerMode: AiAnswerMode
  modelName?: string | null
}

export interface AiAgentPageReq extends AiPageParam {
  name?: string
  category?: string
  ownerDeptId?: AiId
  status?: AiCommonStatus
}

export interface AiAgentCreateOptions {
  defaultOwnerDeptId?: AiId | null
  answerMode: AiAnswerMode
  knowledgeEnabled: boolean
  toolEnabled: boolean
  contextMaxMessages: number
  contextTokenBudget?: number | null
}

export const getAgentPage = (params: AiAgentPageReq) =>
  request.get<AiPageResult<AiAgentVO>>({ url: `${BASE_URL}/page`, params })
export const getMyAgentPage = (params: AiAgentPageReq) =>
  request.get<AiPageResult<AiAgentVO>>({ url: `${BASE_URL}/my-page`, params })
export const getMyAgent = (id: AiId) =>
  request.get<AiAgentVO>({ url: `${BASE_URL}/get-my`, params: { id } })
export const getMyAgentList = (signal?: AbortSignal) =>
  request.get<AiAgentUseVO[]>({ url: `${BASE_URL}/my-list`, signal, silentCancel: true })
export const getAgentSimpleList = () =>
  request.get<AiAgentSimpleVO[]>({ url: `${BASE_URL}/simple-list` })
export const getAdminAgentSimpleList = () =>
  request.get<AiAgentSimpleVO[]>({ url: `${BASE_URL}/admin-simple-list` })
export const getAgentModelOptions = () =>
  request.get<AiModelSimpleVO[]>({ url: `${BASE_URL}/model-options` })
export const getAgentCreateOptions = () =>
  request.get<AiAgentCreateOptions>({ url: `${BASE_URL}/create-options` })
export const createMyAgent = (data: AiAgentSaveFields) =>
  request.post<AiId>({ url: `${BASE_URL}/create-my`, data })
export const updateMyAgent = (data: AiAgentSaveFields & { id: AiId; revision: AiId }) =>
  request.put<boolean>({ url: `${BASE_URL}/update-my`, data })
export const deleteMyAgent = (id: AiId, revision: AiId) =>
  request.delete<boolean>({ url: `${BASE_URL}/delete-my`, params: { id, revision } })
export const updateAgentStatus = (id: AiId, status: AiCommonStatus, revision: AiId) =>
  request.put<boolean>({ url: `${BASE_URL}/update-status`, data: { id, revision, status } })
