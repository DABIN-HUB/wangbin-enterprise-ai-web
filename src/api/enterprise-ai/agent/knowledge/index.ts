import request from '@/config/axios'
import type { RetrievableKnowledgeVO } from '../../knowledge/chunk'
import type {
  AiCommonStatus,
  AiGrantSubject,
  AiId,
  AiSyncStatus,
  RetrievalConfigOverride
} from '../../common/types'

const BASE_URL = '/enterprise-ai/agent/knowledge'

export interface AgentKnowledgeBindingInput {
  knowledgeId: AiId
  sort: number
  status: AiCommonStatus
  retrievalConfig?: RetrievalConfigOverride | null
}

export interface AgentBindableKnowledge {
  knowledgeId: AiId
  name: string
  knowledgeStatus: AiCommonStatus
  syncStatus: AiSyncStatus
  bindable: boolean
  reason?: string | null
}

export interface AgentKnowledgeBinding extends AgentKnowledgeBindingInput, AgentBindableKnowledge {}

export interface AgentGrantableKnowledge {
  knowledgeId: AiId
  name: string
}

export interface AgentKnowledgeConfigVO {
  agentId: AiId
  revision: AiId
  canSave: boolean
  saveUnavailableReason?: string | null
  bindings: AgentKnowledgeBinding[]
  grantableKnowledge: AgentGrantableKnowledge[]
}

export interface AgentKnowledgeSaveReq {
  agentId: AiId
  revision: AiId
  bindings: AgentKnowledgeBindingInput[]
}

export type AgentKnowledgeGrantSubject = AiGrantSubject & { expireTime?: number | null }

export interface AgentKnowledgeQuickGrantReq {
  agentId: AiId
  revision: AiId
  knowledgeIds: AiId[]
  subjects: AgentKnowledgeGrantSubject[]
}

export const getAgentKnowledgeConfig = (agentId: AiId) =>
  request.get<AgentKnowledgeConfigVO>({ url: `${BASE_URL}/list`, params: { agentId } })

export const getAgentBindableKnowledge = (agentId: AiId) =>
  request.get<AgentBindableKnowledge[]>({ url: `${BASE_URL}/bindable-list`, params: { agentId } })

export const saveAgentKnowledge = (data: AgentKnowledgeSaveReq) =>
  request.put<boolean>({ url: `${BASE_URL}/save`, data })

export const quickGrantAgentKnowledge = (data: AgentKnowledgeQuickGrantReq) =>
  request.post<boolean>({ url: `${BASE_URL}/quick-grant`, data })

// 员工使用目录独立于绑定管理目录，实际 USE/RETRIEVE 由服务端判断。
export const getAgentRetrievableKnowledge = (agentId: AiId, signal?: AbortSignal) =>
  request.get<RetrievableKnowledgeVO[]>({
    url: `${BASE_URL}/retrievable-list`,
    params: { agentId },
    signal,
    silent: true,
    silentCancel: true
  })

/** 当前助手本人可检索目录，不包含绑定管理能力。 */
export const getAgentMyKnowledge = (agentId: AiId, signal?: AbortSignal) =>
  request.get<RetrievableKnowledgeVO[]>({
    url: `${BASE_URL}/my-list`,
    params: { agentId },
    signal,
    silent: true,
    silentCancel: true
  })
