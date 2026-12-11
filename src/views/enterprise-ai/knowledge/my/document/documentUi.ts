import type { AiId, AiParseStatus, AiTaskStatus } from '@/api/enterprise-ai/common/types'
import type {
  AiDocumentVO,
  AiDocumentUploadPolicy,
  AiDocumentFileResult,
  AiDocumentProcessVO,
  AiDocumentParseAction,
  AiDocumentParseResult
} from '@/api/enterprise-ai/knowledge/document'
import { syncLabels, validId, validRevision } from '../../components/knowledgeUi'
import { checkPermi } from '@/utils/permission'

export const docPerm = (action: 'query' | 'upload' | 'update' | 'parse' | 'download' | 'delete') =>
  checkPermi([`enterprise-ai:knowledge-document:${action}`])
export const sameId = (a: AiId | null | undefined, b: AiId | null | undefined) =>
  validId(a) && validId(b) && String(a) === String(b)
export const parseLabels: Record<AiParseStatus, string> = {
  PENDING: '待解析',
  QUEUED: '已排队',
  RUNNING: '解析中',
  SUCCESS: '解析成功',
  FAILED: '解析失败',
  CANCELLED: '已取消',
  UNKNOWN: '结果未知'
}
export const taskLabels: Record<AiTaskStatus, string> = {
  PENDING: '待执行',
  RUNNING: '执行中',
  SUCCESS: '任务成功',
  FAILED: '失败',
  UNKNOWN: '结果未知',
  CANCELLED: '已取消'
}
export const parseTone = (status: AiParseStatus | AiTaskStatus) => {
  switch (status) {
    case 'SUCCESS':
      return 'success'
    case 'FAILED':
      return 'danger'
    case 'UNKNOWN':
      return 'warning'
    case 'RUNNING':
      return 'primary'
    default:
      return 'info'
  }
}
export const validProgress = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
export const formatBytes = (value: number | null | undefined) => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return '-'
  if (value < 1024) return `${value} B`
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(2)} KiB`
  return `${(value / 1024 ** 2).toFixed(2)} MiB`
}
export const managed = (row: AiDocumentVO) => row.capabilities.includes('DOC_MANAGE')
export const canEdit = (row: AiDocumentVO) =>
  managed(row) && row.canUpdate === true && validRevision(row.revision) && docPerm('update')
export const canRetryFile = (row: AiDocumentVO) =>
  managed(row) && row.canRetryUpload === true && validRevision(row.revision) && docPerm('upload')
export const canReplaceFile = (row: AiDocumentVO) =>
  managed(row) && row.canReplace === true && validRevision(row.revision) && docPerm('update')
export const parseActions = {
  parse: { flag: 'canParse', label: '解析', advice: '提交解析后需等待实际解析结果。' },
  'cancel-parse': {
    flag: 'canCancelParse',
    label: '停止解析',
    advice: '停止提交后仍不可检索，需等待远端真实终态。'
  },
  reprocess: {
    flag: 'canReprocess',
    label: '重解析',
    advice: '重解析将新增业务版本并关闭当前检索；旧来源仅作为历史引用，不代表新版本内容。'
  }
} as const satisfies Record<
  AiDocumentParseAction,
  { flag: keyof AiDocumentProcessVO; label: string; advice: string }
>
export const canParseAction = (row: AiDocumentVO, action: AiDocumentParseAction) =>
  managed(row) &&
  validRevision(row.revision) &&
  docPerm('parse') &&
  row[parseActions[action].flag] === true
export const ongoing = (row: AiDocumentProcessVO) =>
  row.parseStatus === 'QUEUED' ||
  row.parseStatus === 'RUNNING' ||
  row.syncStatus === 'PENDING' ||
  row.syncStatus === 'SYNCING'
const validProcess = (row: AiDocumentProcessVO, knowledgeId: AiId) =>
  !!row &&
  validId(row.id) &&
  sameId(row.knowledgeId, knowledgeId) &&
  (row.status === 0 || row.status === 1) &&
  Number.isSafeInteger(row.version) &&
  row.version > 0 &&
  Object.hasOwn(syncLabels, row.syncStatus) &&
  Object.hasOwn(parseLabels, row.parseStatus) &&
  (row.revision == null || validRevision(row.revision)) &&
  (row.parseProgress == null || validProgress(row.parseProgress)) &&
  (row.chunkCount == null || (Number.isSafeInteger(row.chunkCount) && row.chunkCount >= 0)) &&
  (row.parseMessage == null || typeof row.parseMessage === 'string') &&
  (row.syncError == null || typeof row.syncError === 'string') &&
  [
    row.canParse,
    row.canCancelParse,
    row.canReprocess,
    row.canPreview,
    row.canDownload,
    row.canDelete,
    row.canManageChunks
  ].every((flag) => typeof flag === 'boolean') &&
  (validRevision(row.revision) ||
    ![row.canParse, row.canCancelParse, row.canReprocess].some(Boolean))
export const validProcessList = (
  result: AiDocumentProcessVO[],
  targets: readonly AiDocumentVO[],
  knowledgeId: AiId
) =>
  Array.isArray(result) &&
  result.length === targets.length &&
  result.every((row, index) => validProcess(row, knowledgeId) && sameId(row.id, targets[index].id))
// A minimal process projection cannot authorize retaining unrelated write capabilities after a change.
export const sameProcessContext = (row: AiDocumentVO, next: AiDocumentProcessVO) =>
  row.version === next.version &&
  String(row.revision ?? '') === String(next.revision ?? '') &&
  row.status === next.status &&
  row.syncStatus === next.syncStatus &&
  row.parseStatus === next.parseStatus &&
  row.canParse === next.canParse &&
  row.canCancelParse === next.canCancelParse &&
  row.canReprocess === next.canReprocess &&
  row.canPreview === next.canPreview &&
  row.canDownload === next.canDownload &&
  row.canDelete === next.canDelete &&
  row.canManageChunks === next.canManageChunks
export const validParseResults = (result: AiDocumentParseResult[], ids: readonly AiId[]) =>
  Array.isArray(result) &&
  result.length === ids.length &&
  result.every(
    (row, index) =>
      !!row &&
      sameId(row.id, ids[index]) &&
      Object.hasOwn(taskLabels, row.status) &&
      (row.taskId == null || validId(row.taskId)) &&
      (row.error == null || typeof row.error === 'string') &&
      (row.status !== 'SUCCESS' || validId(row.taskId))
  )
export const validDocument = (row: AiDocumentVO, knowledgeId: AiId) =>
  validProcess(row, knowledgeId) &&
  typeof row.name === 'string' &&
  Array.isArray(row.capabilities) &&
  row.capabilities.length > 0 &&
  row.capabilities.every((action) => ['DOC_MANAGE', 'READ_SOURCE', 'DOWNLOAD'].includes(action)) &&
  [row.canUpdate, row.canReplace, row.canRetryUpload, row.canViewTasks].every(
    (flag) => typeof flag === 'boolean'
  ) &&
  (managed(row) ||
    ![
      row.canParse,
      row.canCancelParse,
      row.canReprocess,
      row.canDelete,
      row.canUpdate,
      row.canReplace,
      row.canRetryUpload,
      row.canViewTasks
    ].some(Boolean))
const positive = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0
export const validPolicy = (policy: AiDocumentUploadPolicy) =>
  !!policy &&
  Array.isArray(policy.extensions) &&
  policy.extensions.length > 0 &&
  policy.extensions.every((ext) => typeof ext === 'string' && /^[a-z0-9]+$/.test(ext)) &&
  positive(policy.maxFileBytes) &&
  positive(policy.maxBatchBytes) &&
  positive(policy.maxFiles)
export const validFileResult = (result: AiDocumentFileResult, file: File, id?: AiId) =>
  !!result &&
  result.name === file.name &&
  Object.hasOwn(taskLabels, result.status) &&
  (result.documentId == null || validId(result.documentId)) &&
  (result.taskId == null || validId(result.taskId)) &&
  (id == null || result.documentId == null || sameId(result.documentId, id)) &&
  (result.status !== 'SUCCESS' || (validId(result.documentId) && validId(result.taskId)))
export const hasControl = (text: string) =>
  Array.from(text).some((char) => {
    const code = char.charCodeAt(0)
    return code < 32 || (code >= 127 && code <= 159)
  })
export const fileIssue = (file: File, policy: AiDocumentUploadPolicy) => {
  const name = file.name
  if (
    !name.trim() ||
    name !== name.trim() ||
    name.length > 255 ||
    name.startsWith('.') ||
    /[\\/:"<>|*?]/.test(name) ||
    /\p{Cf}/u.test(name) ||
    hasControl(name)
  )
    return '文件名无效'
  if (
    !policy.extensions.includes(name.slice(name.lastIndexOf('.') + 1).toLowerCase()) ||
    !name.includes('.')
  )
    return '不支持的文件格式'
  if (file.size <= 0) return '空文件'
  if (file.size > policy.maxFileBytes) return `超过单文件上限 ${formatBytes(policy.maxFileBytes)}`
  return ''
}

export const canPreview = (row: AiDocumentVO) =>
  docPerm('query') && row.canPreview === true && row.capabilities.includes('READ_SOURCE')
export const canDownload = (row: AiDocumentVO) =>
  docPerm('download') && row.canDownload === true && row.capabilities.includes('DOWNLOAD')
export const canDelete = (row: AiDocumentVO) =>
  docPerm('delete') && row.canDelete === true && managed(row) && validRevision(row.revision)
export const safeFileName = (name: string) => {
  const sanitized = name
    .replace(/[\\/:"<>|*?\p{Cc}\p{Cf}]/gu, '_')
    .trim()
    .replace(/^\.+|[. ]+$/g, '')
  return sanitized.slice(0, 255) || 'document'
}
