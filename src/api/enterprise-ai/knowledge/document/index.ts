import request from '@/config/axios'
import type {
  AiCommonStatus,
  AiId,
  AiPageParam,
  AiPageResult,
  AiParseStatus,
  AiSyncStatus,
  AiTaskStatus
} from '../../common/types'
import type { AiKnowledgeDocumentAction } from '..'

const BASE_URL = '/enterprise-ai/knowledge/document'

export type AiDocumentMetadataValue = string | number | boolean
export type AiDocumentMetadata = Record<string, AiDocumentMetadataValue>
/** 文档 PATCH 的独立白名单，不使用知识库组件式配置。 */
export interface AiDocumentParserConfig {
  chunk_token_num?: number
  delimiter?: string
  layout_recognize?: 'DeepDOC'
}
export interface AiDocumentPageReq extends AiPageParam {
  knowledgeId: AiId
  name?: string
  status?: AiCommonStatus
  syncStatus?: AiSyncStatus
  parseStatus?: AiParseStatus
}
export interface AiDocumentProcessVO {
  id: AiId
  knowledgeId: AiId
  version: number
  revision?: AiId | null
  status: AiCommonStatus
  syncStatus: AiSyncStatus
  parseStatus: AiParseStatus
  parseProgress?: number | null
  chunkCount?: number | null
  parseMessage?: string | null
  syncError?: string | null
  updateTime?: string | number | null
  canParse: boolean
  canCancelParse: boolean
  canReprocess: boolean
  canPreview: boolean
  canDownload: boolean
  canDelete: boolean
  canManageChunks: boolean
}
export interface AiDocumentVO extends AiDocumentProcessVO {
  name: string
  fileType?: string | null
  fileSize?: number | null
  mimeType?: string | null
  metadata?: AiDocumentMetadata | null
  parserType?: string | null
  parserConfig?: AiDocumentParserConfig | null
  createTime: string | number
  capabilities: AiKnowledgeDocumentAction[]
  canUpdate: boolean
  canReplace: boolean
  canRetryUpload: boolean
  canViewTasks: boolean
}
export type AiDocumentParseAction = 'parse' | 'cancel-parse' | 'reprocess'
export interface AiDocumentParseResult {
  id: AiId
  taskId?: AiId | null
  status: AiTaskStatus
  error?: string | null
}
export interface AiDocumentUploadPolicy {
  extensions: string[]
  maxFileBytes: number
  maxBatchBytes: number
  maxFiles: number
}
export interface AiDocumentFileResult {
  name: string
  documentId?: AiId | null
  taskId?: AiId | null
  status: AiTaskStatus
  error?: string | null
}
export interface AiDocumentUpdateReq {
  id: AiId
  name: string
  metadata: AiDocumentMetadata
  status: AiCommonStatus
  parserType?: string
  parserConfig?: AiDocumentParserConfig
  revision: AiId
}
export const getDocumentPage = (params: AiDocumentPageReq) =>
  request.get<AiPageResult<AiDocumentVO>>({ url: `${BASE_URL}/page`, params, silent: true })
export const getDocument = (id: AiId) =>
  request.get<AiDocumentVO>({ url: `${BASE_URL}/get`, params: { id }, silent: true })
export const getDocumentUploadPolicy = (knowledgeId: AiId) =>
  request.get<AiDocumentUploadPolicy>({
    url: `${BASE_URL}/upload-policy`,
    params: { knowledgeId },
    silent: true
  })

// 同步逐文件派发：按远端最大读取预算预留时间，不改变全局超时，不自动重试。
const fileTimeout = (count: number, stages: number) => 60_000 + count * stages * 360_000
export const uploadDocuments = (
  knowledgeId: AiId,
  files: readonly File[],
  autoParse: boolean,
  onProgress: (percent: number | undefined) => void
) => {
  const data = new FormData()
  data.append('knowledgeId', String(knowledgeId))
  files.forEach((file) => data.append('files', file, file.name))
  data.append('autoParse', String(autoParse))
  return request.post<AiDocumentFileResult[]>({
    url: `${BASE_URL}/upload`,
    data,
    headersType: 'multipart/form-data',
    silent: true,
    timeout: fileTimeout(files.length, autoParse ? 2 : 1),
    onUploadProgress: ({ loaded, total }: { loaded: number; total?: number }) =>
      onProgress(total && total > 0 ? Math.min(100, Math.floor((loaded / total) * 100)) : undefined)
  })
}
export const replaceDocument = (
  id: AiId,
  revision: AiId,
  file: File,
  autoParse: boolean,
  onProgress: (percent: number | undefined) => void
) => {
  const data = new FormData()
  data.append('id', String(id))
  data.append('revision', String(revision))
  data.append('file', file, file.name)
  data.append('autoParse', String(autoParse))
  return request.post<AiDocumentFileResult>({
    url: `${BASE_URL}/replace`,
    data,
    headersType: 'multipart/form-data',
    silent: true,
    timeout: fileTimeout(1, 4),
    onUploadProgress: ({ loaded, total }: { loaded: number; total?: number }) =>
      onProgress(total && total > 0 ? Math.min(100, Math.floor((loaded / total) * 100)) : undefined)
  })
}
/** 返回已接受的任务 ID，而非远端同步成功。 */
export const updateDocument = (data: AiDocumentUpdateReq) =>
  request.put<AiId>({ url: `${BASE_URL}/update`, data, silent: true, timeout: fileTimeout(1, 1) })

const validLocalIds = (ids: readonly AiId[], max: number) =>
  ids.length > 0 &&
  ids.length <= max &&
  ids.every((id) =>
    typeof id === 'number'
      ? Number.isSafeInteger(id) && id > 0
      : typeof id === 'string' && /^[1-9]\d*$/.test(id)
  ) &&
  new Set(ids.map(String)).size === ids.length

export const getDocumentProcessList = (ids: readonly AiId[], signal?: AbortSignal) => {
  if (!validLocalIds(ids, 200)) return Promise.reject(new Error('invalid document IDs'))
  return request.get<AiDocumentProcessVO[]>({
    url: `${BASE_URL}/get-process-list`,
    params: { ids: ids.join(',') },
    signal,
    silent: true,
    silentCancel: true
  })
}
const submitParseAction = (action: AiDocumentParseAction, ids: readonly AiId[]) => {
  if (!validLocalIds(ids, 20)) return Promise.reject(new Error('invalid parse batch IDs'))
  return request.post<AiDocumentParseResult[]>({
    url: `${BASE_URL}/${action}`,
    data: { ids: [...ids] },
    silent: true,
    timeout: fileTimeout(ids.length, 3)
  })
}
export const parseDocuments = (ids: readonly AiId[]) => submitParseAction('parse', ids)
export const cancelParseDocuments = (ids: readonly AiId[]) => submitParseAction('cancel-parse', ids)
export const reprocessDocuments = (ids: readonly AiId[]) => submitParseAction('reprocess', ids)

const MAX_SOURCE_BYTES = 128 * 1024 * 1024
const source = async (
  action: 'preview' | 'download',
  id: AiId,
  signal?: AbortSignal,
  expectedVersion?: number
) => {
  if (
    expectedVersion !== undefined &&
    (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0)
  ) {
    throw new Error('invalid expected document version')
  }
  const blob = await request.download<unknown>({
    url: `${BASE_URL}/${action}`,
    params: { id, expectedVersion },
    signal,
    silent: true,
    silentCancel: true,
    timeout: fileTimeout(1, 1)
  })
  if (
    !(blob instanceof Blob) ||
    blob.size <= 0 ||
    blob.size > MAX_SOURCE_BYTES ||
    /(?:json|html|javascript|svg)/i.test(blob.type)
  )
    throw new Error('invalid file response')
  if (action === 'download' && blob.type.toLowerCase() !== 'application/octet-stream')
    throw new Error('invalid download response')
  return blob
}
export const previewDocument = (id: AiId, signal?: AbortSignal, expectedVersion?: number) =>
  source('preview', id, signal, expectedVersion)
export const downloadDocument = (id: AiId, signal?: AbortSignal, expectedVersion?: number) =>
  source('download', id, signal, expectedVersion)
export const deleteDocument = (id: AiId, revision: AiId) =>
  request.delete<AiDocumentParseResult>({
    url: `${BASE_URL}/delete`,
    params: { id, revision },
    silent: true,
    timeout: fileTimeout(1, 3)
  })
