import request from '@/config/axios'
import type { AiCommonStatus, AiId } from '../../common/types'

const BASE_URL = '/enterprise-ai/agent/tool'

export interface AgentToolOption {
  toolId: AiId
  code: string
  name: string
  description?: string | null
  toolStatus: AiCommonStatus
  bindable: boolean
}

export interface AgentToolBinding extends AgentToolOption {
  status: AiCommonStatus
}

export interface AgentToolConfigVO {
  agentId: AiId
  revision: AiId
  canSave: boolean
  saveUnavailableReason?: string | null
  bindings: AgentToolBinding[]
  options: AgentToolOption[]
}

export interface AgentToolSaveReq {
  agentId: AiId
  toolIds: AiId[]
  revision: AiId
}

export const getAgentToolConfig = (agentId: AiId) =>
  request.get<AgentToolConfigVO>({ url: `${BASE_URL}/list`, params: { agentId } })
export const saveAgentTools = (data: AgentToolSaveReq) =>
  request.put<boolean>({ url: `${BASE_URL}/save`, data })
