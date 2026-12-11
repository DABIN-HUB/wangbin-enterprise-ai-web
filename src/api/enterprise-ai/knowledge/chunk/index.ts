import request from '@/config/axios'
import type {
  AiId,
  AiPageParam,
  AiPageResult,
  AiCommonStatus,
  AiSyncStatus,
  AiParseStatus,
  AiTaskStatus
} from '../../common/types'

const BASE = '/enterprise-ai/knowledge/chunk'
export interface ChunkKnowledgeVO {
  id: AiId
  name: string
  status: AiCommonStatus
  syncStatus: AiSyncStatus
  capabilities: ('READ_SOURCE' | 'DOC_MANAGE')[]
}
export interface ChunkDocumentVO {
  id: AiId
  knowledgeId: AiId
  name: string
  version: number
  revision?: AiId | null
  status: AiCommonStatus
  syncStatus: AiSyncStatus
  parseStatus: AiParseStatus
  chunkCount?: number | null
  canRead: boolean
  canCreate: boolean
  canUpdate: boolean
  canDelete: boolean
  canEnable: boolean
  canViewTasks: boolean
}
export interface KnowledgeChunkVO {
  documentId: AiId
  chunkId: string
  content: string
  keywords: string[] | null
  available: boolean
  version: number
  revision?: AiId | null
}
export interface ChunkWriteReq {
  documentId: AiId
  revision: AiId
  content: string
  keywords?: string[] | null
}
export interface ChunkReceipt {
  documentId: AiId
  taskId?: AiId | null
  status: AiTaskStatus
  error?: string | null
}
// 检索用途独立投影，不包含管理能力、远端 ID 或原文地址。
export interface RetrievableKnowledgeVO {
  id: AiId
  name: string
  topK: number
  hasReadyDocuments: boolean
}
export type RetrievalStatus = 'SUCCESS' | 'NO_HIT' | 'EMPTY_SCOPE' | 'PARTIAL' | 'UPSTREAM_ERROR'
export interface RetrievalSearchReq {
  knowledgeId: AiId
  query: string
  topK?: number
}
export interface RetrievalHitVO {
  refNo: number
  knowledgeId: AiId
  knowledgeName: string
  documentId: AiId
  documentName: string
  documentVersion: number
  excerpt: string
  score?: number | null
  truncated: boolean
}
export interface RetrievalKnowledgeResultVO {
  knowledgeId: AiId
  knowledgeName: string
  status: RetrievalStatus
  hitCount: number
  errorCode?: string | null
}
export interface RetrievalSearchRespVO {
  query: string
  status: RetrievalStatus
  hits: RetrievalHitVO[]
  knowledgeResults: RetrievalKnowledgeResultVO[]
  limited: boolean
}
export const getRetrievableKnowledgeList = (signal?: AbortSignal) =>
  request.get<RetrievableKnowledgeVO[]>({
    url: `${BASE}/retrieval-simple-list`,
    signal,
    silent: true,
    silentCancel: true
  })
export const searchKnowledgeChunks = (data: RetrievalSearchReq, signal?: AbortSignal) =>
  request.post<RetrievalSearchRespVO>({
    url: `${BASE}/search`,
    data,
    signal,
    silent: true,
    silentCancel: true,
    timeout: 75_000
  })

const readOptions = { silent: true, silentCancel: true, timeout: 420_000 }
const writeOptions = { silent: true, timeout: 1_140_000 }
export const getChunkKnowledgeList = (signal?: AbortSignal) =>
  request.get<ChunkKnowledgeVO[]>({ url: `${BASE}/knowledge-simple-list`, signal, ...readOptions })
export const getChunkDocumentPage = (
  params: AiPageParam & { knowledgeId: AiId; name?: string },
  signal?: AbortSignal
) =>
  request.get<AiPageResult<ChunkDocumentVO>>({
    url: `${BASE}/document-page`,
    params,
    signal,
    ...readOptions
  })
export const getChunkPage = (params: AiPageParam & { documentId: AiId }, signal?: AbortSignal) =>
  request.get<AiPageResult<KnowledgeChunkVO>>({
    url: `${BASE}/page`,
    params,
    signal,
    ...readOptions
  })
export const getChunk = (documentId: AiId, chunkId: string, signal?: AbortSignal) =>
  request.get<KnowledgeChunkVO>({
    url: `${BASE}/get`,
    params: { documentId, chunkId },
    signal,
    ...readOptions
  })
export const createChunk = (data: ChunkWriteReq) =>
  request.post<ChunkReceipt>({ url: `${BASE}/create`, data, ...writeOptions })
export const updateChunk = (data: ChunkWriteReq & { chunkId: string }) =>
  request.put<ChunkReceipt>({ url: `${BASE}/update`, data, ...writeOptions })
export const updateChunkStatus = (data: {
  documentId: AiId
  revision: AiId
  chunkIds: string[]
  available: boolean
}) => request.put<ChunkReceipt>({ url: `${BASE}/update-status`, data, ...writeOptions })
export const deleteChunk = (documentId: AiId, chunkId: string, revision: AiId) =>
  request.delete<ChunkReceipt>({
    url: `${BASE}/delete`,
    params: { documentId, chunkId, revision },
    ...writeOptions
  })
