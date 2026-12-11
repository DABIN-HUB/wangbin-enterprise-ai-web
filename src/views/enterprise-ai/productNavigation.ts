import type { Router } from 'vue-router'
import { checkPermi } from '@/utils/permission'
import { SESSION_ROUTE, canUse } from './workbenchUi'

// Names and functional permissions are those of the existing server-managed menu.
export const productEntries = {
  workbench: { name: SESSION_ROUTE, label: '企业智能问答', permissions: [] },
  agent: {
    name: 'EnterpriseAiAgentManager',
    label: '助手管理',
    permissions: ['enterprise-ai:agent:query']
  },
  knowledge: {
    name: 'EnterpriseAiKnowledgeManager',
    label: '知识库管理',
    permissions: ['enterprise-ai:knowledge:query']
  },
  document: {
    name: 'EnterpriseAiKnowledgeDocument',
    label: '文档管理',
    permissions: ['enterprise-ai:knowledge-document:query']
  },
  chunk: {
    name: 'EnterpriseAiKnowledgeChunk',
    label: '分段管理',
    permissions: ['enterprise-ai:knowledge-chunk:query']
  },
  retrieval: {
    name: 'EnterpriseAiKnowledgeRetrieval',
    label: '检索验证',
    permissions: ['enterprise-ai:knowledge:retrieve']
  },
  grant: {
    name: 'EnterpriseAiPermission',
    label: '授权管理',
    permissions: [
      'enterprise-ai:agent:grant',
      'enterprise-ai:knowledge:grant',
      'enterprise-ai:tool:grant'
    ]
  },
  model: {
    name: 'EnterpriseAiModel',
    label: '模型管理',
    permissions: ['enterprise-ai:model:query']
  },
  provider: {
    name: 'EnterpriseAiModelProvider',
    label: '模型供应商',
    permissions: ['enterprise-ai:model-provider:query']
  },
  ragflow: {
    name: 'EnterpriseAiRagflow',
    label: 'RAGFlow 配置',
    permissions: ['enterprise-ai:ragflow:config']
  },
  tools: {
    name: 'EnterpriseAiTool',
    label: 'Tools 管理',
    permissions: ['enterprise-ai:tool:query']
  },
  logs: {
    name: 'EnterpriseAiRequestLog',
    label: '请求日志',
    permissions: ['enterprise-ai:request-log:query']
  },
  usage: {
    name: 'EnterpriseAiUsage',
    label: '用量统计',
    permissions: ['enterprise-ai:usage:query']
  },
  sessions: {
    name: 'EnterpriseAiSessionManager',
    label: '会话运营',
    permissions: ['enterprise-ai:session:query']
  },
  feedback: {
    name: 'EnterpriseAiFeedback',
    label: '用户反馈',
    permissions: ['enterprise-ai:feedback:query']
  }
}
export type ProductEntry = keyof typeof productEntries

// This is only an entry-point check. The destination must independently authorize its resources.
export const canOpenProduct = (router: Router, key: ProductEntry) => {
  const entry = productEntries[key]
  return (
    router.hasRoute(entry.name) && (key === 'workbench' ? canUse() : checkPermi(entry.permissions))
  )
}
