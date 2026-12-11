import type { AiAnswerMode } from '@/api/enterprise-ai/common/types'
import type { AiAgentVO } from '@/api/enterprise-ai/agent'
import { validId, validRevision } from '../knowledge/components/knowledgeUi'

export { validId, validRevision }
export const answerModes: Record<AiAnswerMode, string> = {
  KNOWLEDGE_ONLY: '仅知识库回答',
  KNOWLEDGE_PREFERRED: '知识库优先',
  GENERAL: '通用回答'
}
export const answerModeLabel = (mode: AiAnswerMode) =>
  Object.hasOwn(answerModes, mode) ? answerModes[mode] : '未知'
export const manageable = (row: AiAgentVO) =>
  validId(row.id) &&
  validRevision(row.revision) &&
  Array.isArray(row.capabilities) &&
  row.capabilities.includes('MANAGE')

export const agentStatus = (
  row: AiAgentVO
): { label: string; type: 'success' | 'info' | 'warning' } => {
  if (row.status === 1) return { label: '停用', type: 'info' }
  if (row.status !== 0) return { label: '未知', type: 'info' }
  // 无发布功能权限时服务端也会返回原因，不能将权限不足误判为配置故障。
  if (row.modelAvailable === false || (row.canUpdate === true && row.publishUnavailableReason))
    return { label: '已发布 / 配置不可用', type: 'warning' }
  if (row.modelAvailable !== true) return { label: '已发布 / 配置待确认', type: 'info' }
  return { label: '已发布', type: 'success' }
}
