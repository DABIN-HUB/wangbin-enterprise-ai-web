import type { AiId, AiPageResult } from '@/api/enterprise-ai/common/types'
import type {
  ChunkKnowledgeVO,
  ChunkDocumentVO,
  KnowledgeChunkVO,
  ChunkReceipt
} from '@/api/enterprise-ai/knowledge/chunk'
import { checkPermi } from '@/utils/permission'
import { validId, validRevision, syncLabels } from '../../components/knowledgeUi'
import { parseLabels, sameId, taskLabels } from '../document/documentUi'

export type ChunkAction = 'create' | 'update' | 'delete' | 'enable'
export const chunkPerm = (action: ChunkAction | 'query') =>
  checkPermi([`enterprise-ai:knowledge-chunk:${action}`])
export const validLibrary = (row: ChunkKnowledgeVO) =>
  !!row &&
  validId(row.id) &&
  typeof row.name === 'string' &&
  row.status === 0 &&
  row.syncStatus === 'READY' &&
  Array.isArray(row.capabilities) &&
  row.capabilities.length > 0 &&
  row.capabilities.every((flag) => flag === 'READ_SOURCE' || flag === 'DOC_MANAGE')
export const validDoc = (row: ChunkDocumentVO, library: ChunkKnowledgeVO) =>
  !!row &&
  validId(row.id) &&
  sameId(row.knowledgeId, library.id) &&
  typeof row.name === 'string' &&
  Number.isSafeInteger(row.version) &&
  row.version > 0 &&
  (row.revision == null || validRevision(row.revision)) &&
  (row.status === 0 || row.status === 1) &&
  Object.hasOwn(syncLabels, row.syncStatus) &&
  Object.hasOwn(parseLabels, row.parseStatus) &&
  (row.chunkCount == null || (Number.isSafeInteger(row.chunkCount) && row.chunkCount >= 0)) &&
  [row.canRead, row.canCreate, row.canUpdate, row.canDelete, row.canEnable, row.canViewTasks].every(
    (flag) => typeof flag === 'boolean'
  ) &&
  (!row.canRead || library.capabilities.includes('READ_SOURCE')) &&
  (library.capabilities.includes('DOC_MANAGE') ||
    ![row.canCreate, row.canUpdate, row.canDelete, row.canEnable, row.canViewTasks].some(Boolean))
export const sameDocument = (a: ChunkDocumentVO, b: ChunkDocumentVO) =>
  sameId(a.id, b.id) &&
  sameId(a.knowledgeId, b.knowledgeId) &&
  a.version === b.version &&
  String(a.revision ?? '') === String(b.revision ?? '') &&
  a.name === b.name &&
  a.status === b.status &&
  a.syncStatus === b.syncStatus &&
  a.parseStatus === b.parseStatus &&
  a.canRead === b.canRead &&
  a.canCreate === b.canCreate &&
  a.canUpdate === b.canUpdate &&
  a.canDelete === b.canDelete &&
  a.canEnable === b.canEnable &&
  a.canViewTasks === b.canViewTasks
export const stable = (doc: ChunkDocumentVO) =>
  doc.status === 0 && doc.syncStatus === 'READY' && doc.parseStatus === 'SUCCESS'
export const allowedRead = (doc: ChunkDocumentVO, library: ChunkKnowledgeVO) =>
  chunkPerm('query') &&
  doc.canRead === true &&
  stable(doc) &&
  library.capabilities.includes('READ_SOURCE')
const flags = {
  create: 'canCreate',
  update: 'canUpdate',
  delete: 'canDelete',
  enable: 'canEnable'
} as const
export const allowedWrite = (
  doc: ChunkDocumentVO,
  library: ChunkKnowledgeVO,
  action: ChunkAction,
  knownFailure = false
) =>
  chunkPerm('query') &&
  chunkPerm(action) &&
  library.capabilities.includes('DOC_MANAGE') &&
  (stable(doc) ||
    ((action === 'create' || (knownFailure && action === 'update')) &&
      doc.status === 0 &&
      doc.syncStatus === 'FAILED' &&
      doc.parseStatus === 'SUCCESS')) &&
  validRevision(doc.revision) &&
  doc[flags[action]] === true &&
  (action === 'create' ||
    allowedRead(doc, library) ||
    (knownFailure &&
      action === 'update' &&
      doc.syncStatus === 'FAILED' &&
      library.capabilities.includes('READ_SOURCE')))
export const validChunk = (row: KnowledgeChunkVO, doc: ChunkDocumentVO) =>
  !!row &&
  sameId(row.documentId, doc.id) &&
  typeof row.chunkId === 'string' &&
  /^[A-Za-z0-9_-]{1,128}$/.test(row.chunkId) &&
  typeof row.content === 'string' &&
  (row.keywords === null ||
    (Array.isArray(row.keywords) && row.keywords.every((k) => typeof k === 'string'))) &&
  typeof row.available === 'boolean' &&
  row.version === doc.version &&
  (row.revision == null || validRevision(row.revision)) &&
  (row.revision == null || doc.revision == null || String(row.revision) === String(doc.revision))
export function validPage<T>(
  result: AiPageResult<T>,
  size: number,
  validate: (row: T) => boolean,
  identity: (row: T) => string
) {
  return (
    !!result &&
    Array.isArray(result.list) &&
    Number.isSafeInteger(result.total) &&
    result.total >= result.list.length &&
    result.list.length <= size &&
    result.list.every(validate) &&
    new Set(result.list.map(identity)).size === result.list.length
  )
}
export const validReceipt = (r: ChunkReceipt, id: AiId) =>
  !!r &&
  sameId(r.documentId, id) &&
  Object.hasOwn(taskLabels, r.status) &&
  (r.taskId == null || validId(r.taskId)) &&
  (r.error == null || typeof r.error === 'string')
export const validContent = (content: string, keywords: string[] | null) =>
  !!content.trim() &&
  content.length <= 65536 &&
  (keywords === null ||
    (keywords.length <= 100 &&
      keywords.every((k) => typeof k === 'string' && !!k.trim() && k.length <= 255)))
