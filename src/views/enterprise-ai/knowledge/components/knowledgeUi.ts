import type { AiId, AiSyncStatus } from '@/api/enterprise-ai/common/types'
import type { AiKnowledgeVO } from '@/api/enterprise-ai/knowledge'

export const syncLabels: Record<AiSyncStatus, string> = {
  PENDING: '待同步',
  SYNCING: '同步中',
  READY: '已同步',
  FAILED: '同步失败',
  UNKNOWN: '结果未知',
  DELETING: '删除中'
}
export const syncLabel = (status: AiSyncStatus) =>
  Object.hasOwn(syncLabels, status) ? syncLabels[status] : '状态未知'
export const syncTone = (status: AiSyncStatus) => {
  switch (status) {
    case 'READY':
      return 'success'
    case 'FAILED':
      return 'danger'
    case 'UNKNOWN':
      return 'warning'
    case 'SYNCING':
      return 'primary'
    default:
      return 'info'
  }
}
const parserLabels: Record<string, string> = {
  general: '通用',
  qa: '问答',
  manual: '手册',
  table: '表格',
  paper: '论文',
  book: '书籍',
  laws: '法律',
  presentation: '演示文稿',
  picture: '图片',
  one: '整篇',
  audio: '音频',
  email: '邮件'
}
export const parserLabel = (parser: string) =>
  Object.hasOwn(parserLabels, parser) ? `${parserLabels[parser]} (${parser})` : parser || '-'
export const validId = (value: unknown): value is AiId =>
  typeof value === 'number'
    ? Number.isSafeInteger(value) && value > 0
    : typeof value === 'string' && /^[1-9]\d*$/.test(value)
export const validRevision = (value: unknown): value is AiId =>
  value === 0 || value === '0' || validId(value)
export const hasCapability = (row: AiKnowledgeVO, action: string) =>
  Array.isArray(row.capabilities) && row.capabilities.includes(action)
// FAILED 仍可能有可靠映射；表单加载时核对已知任务记录，服务端最终校验。
export const isEditCandidate = (row: AiKnowledgeVO) =>
  row.configAvailable === true && (row.syncStatus === 'READY' || row.syncStatus === 'FAILED')
export const canConfigureSearch = (row: AiKnowledgeVO) =>
  row.configAvailable === true && row.syncStatus === 'READY'
export const canToggleStatus = (row: AiKnowledgeVO) =>
  row.status === 0 ||
  (row.status === 1 && row.syncStatus === 'READY' && row.configAvailable === true)
