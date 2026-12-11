import request from '@/config/axios'
import type {
  AiCommonStatus,
  AiId,
  AiPageParam,
  AiPageResult,
  AiResourceAction,
  AiResourceGrantRevokeReq,
  AiResourceGrantSaveReq,
  AiResourceType,
  AiSubjectType
} from '../common/types'

const BASE_URL = '/enterprise-ai/resource-grant'

/** 工具只开放已注册资源的 USE 授权，与助手和知识库授权独立。 */
export type AiGrantResourceType = AiResourceType

export interface AiGrantResourcePageReq extends AiPageParam {
  resourceType: AiGrantResourceType
  name?: string
  status?: AiCommonStatus
  resourceId?: AiId
}

export interface AiGrantResourceVO {
  id: AiId
  name: string
  status: AiCommonStatus
  ownerDeptId?: AiId | null
  ownerDeptName?: string | null
  grantableActions: string[]
  /** 是否允许新增、编辑及恢复授权；撤销仍使用记录的 canModify。 */
  canSave: boolean
}

/** 各资源管理页面可使用同一个授权弹窗；能力来自当前服务端资源投影。 */
export type AiGrantTarget = Pick<
  AiGrantResourceVO,
  'id' | 'name' | 'grantableActions' | 'canSave'
> & {
  resourceType: AiResourceType
}

export interface AiResourceGrantPageReq extends AiPageParam {
  resourceType: AiResourceType
  resourceId: AiId
  subjectType?: AiSubjectType
  subjectId?: AiId
  action?: AiResourceAction
  status?: AiCommonStatus
}

export interface AiResourceGrantVO {
  id: AiId
  subjectType: AiSubjectType
  subjectId: AiId
  subjectName?: string | null
  includeChildren: boolean
  action: AiResourceAction
  expireTime: string | number | null
  status: AiCommonStatus
  grantorId: AiId
  expired: boolean
  canModify: boolean
}

export const getGrantResourcePage = (params: AiGrantResourcePageReq) => {
  return request.get<AiPageResult<AiGrantResourceVO>>({ url: `${BASE_URL}/resource-page`, params })
}

export const getResourceGrantPage = (params: AiResourceGrantPageReq) => {
  return request.get<AiPageResult<AiResourceGrantVO>>({ url: `${BASE_URL}/page`, params })
}

export const saveResourceGrants = (data: AiResourceGrantSaveReq) => {
  return request.post<boolean>({ url: `${BASE_URL}/save`, data })
}

export const revokeResourceGrants = (data: AiResourceGrantRevokeReq) => {
  return request.put<boolean>({ url: `${BASE_URL}/revoke`, data })
}

export const AI_GRANT_PERMISSIONS: Record<AiResourceType, string> = {
  AGENT: 'enterprise-ai:agent:grant',
  KNOWLEDGE: 'enterprise-ai:knowledge:grant',
  TOOL: 'enterprise-ai:tool:grant'
}

export const AI_GRANT_RESOURCE_LABELS: Record<AiResourceType, string> = {
  AGENT: '助手',
  KNOWLEDGE: '知识库',
  TOOL: '工具'
}

export const AI_GRANT_ACTION_LABELS: Record<AiResourceAction, string> = {
  USE: '使用',
  MANAGE: '管理',
  GRANT: '授权',
  RETRIEVE: '检索',
  READ_SOURCE: '阅读原文',
  DOWNLOAD: '下载',
  DOC_MANAGE: '文档管理',
  BIND: '绑定'
}
