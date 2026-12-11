/** 企业 AI 本地 ID：按后台序列化结果传递，不能强制转为 number。 */
export type AiId = number | string

/** 沿用框架分页参数及返回结构，T 为单条记录类型。 */
export type AiPageParam = PageParam
export type AiPageResult<T> = PageResult<T[]>

// 资源授权（功能权限与资源动作分别校验）
export type AiResourceType = 'AGENT' | 'KNOWLEDGE' | 'TOOL'
export type AiSubjectType = 'TENANT' | 'DEPT' | 'ROLE' | 'USER'
export type AiAgentAction = 'USE' | 'MANAGE' | 'GRANT'
export type AiKnowledgeAction =
  'RETRIEVE' | 'READ_SOURCE' | 'DOWNLOAD' | 'DOC_MANAGE' | 'MANAGE' | 'BIND' | 'GRANT'
export type AiToolAction = 'USE'
export type AiResourceAction = AiAgentAction | AiKnowledgeAction | AiToolAction

export interface AiResourceActionByType {
  AGENT: AiAgentAction
  KNOWLEDGE: AiKnowledgeAction
  TOOL: AiToolAction
}

/** 各资源实际可授予的动作；工具管理由现有功能权限控制，不增加工具 GRANT 动作。 */
export const AI_GRANT_ACTIONS = {
  AGENT: ['USE', 'MANAGE', 'GRANT'],
  KNOWLEDGE: ['RETRIEVE', 'READ_SOURCE', 'DOWNLOAD', 'DOC_MANAGE', 'MANAGE', 'BIND', 'GRANT'],
  TOOL: ['USE']
} as const satisfies { [K in AiResourceType]: readonly AiResourceActionByType[K][] }

/** 全员固定取本企业主体 0，只有部门可以包含下级。 */
export type AiGrantSubject =
  | { subjectType: 'TENANT'; subjectId: 0 | '0'; includeChildren: false }
  | { subjectType: 'DEPT'; subjectId: AiId; includeChildren: boolean }
  | { subjectType: 'ROLE' | 'USER'; subjectId: AiId; includeChildren: false }

export type AiResourceGrantInput<K extends AiResourceType = AiResourceType> = AiGrantSubject & {
  action: AiResourceActionByType[K]
  expireTime: string | number | null
}

export type AiResourceGrantSaveReq = {
  [K in AiResourceType]: {
    resourceType: K
    resourceId: AiId
    grants: AiResourceGrantInput<K>[]
  }
}[AiResourceType]

export interface AiResourceGrantRevokeReq {
  resourceType: AiResourceType
  resourceId: AiId
  grantIds: AiId[]
}

/** 前端仅识别当前已定义的资源动作；未知动作不展示操作入口。 */
export const AI_RESOURCE_ACTIONS = [
  'USE',
  'MANAGE',
  'GRANT',
  'RETRIEVE',
  'READ_SOURCE',
  'DOWNLOAD',
  'DOC_MANAGE',
  'BIND'
] as const satisfies readonly AiResourceAction[]

/** 由服务端返回当前请求主体的实际动作，仅作 UI 能力提示。 */
export interface AiResourceCapabilities {
  capabilities: string[]
}

// 状态及回答策略
export type AiCommonStatus = 0 | 1 // 启用、停用
export type AiMessageStatus = 0 | 1 | 2 | 3 // 生成中、完成、失败、停止
export type AiSyncStatus = 'PENDING' | 'SYNCING' | 'READY' | 'FAILED' | 'UNKNOWN' | 'DELETING'
export type AiParseStatus =
  'PENDING' | 'QUEUED' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'UNKNOWN'
export type AiTaskStatus = 'PENDING' | 'RUNNING' | 'SUCCESS' | 'FAILED' | 'UNKNOWN' | 'CANCELLED'
export type AiAnswerMode = 'KNOWLEDGE_ONLY' | 'KNOWLEDGE_PREFERRED' | 'GENERAL'
export type AiIntentType =
  | 'KNOWLEDGE_QUERY'
  | 'GENERAL_CHAT'
  | 'FOLLOW_UP'
  | 'SUMMARIZE'
  | 'COMPARE'
  | 'TOOL_QUERY'
  | 'COMPREHENSIVE'

/** 检索参数，最终有效范围和预算由后端校验。 */
export interface RetrievalConfig {
  topK: number // 1–100
  similarityThreshold: number // 0–1
  keywordWeight: number // 0–1
  candidateCount: number // 正整数且不少于 topK
  rerankModel?: string | null
  maxEvidenceChars: number // 正整数，受系统上限限制
}

/** 助手及助手-知识库绑定的覆盖项：缺省或 null 表示继承上一层配置。 */
export type RetrievalConfigOverride = {
  [K in keyof RetrievalConfig]?: RetrievalConfig[K] | null
}

export type AiSourceType = 'KNOWLEDGE' | 'TOOL'
export type AiSourceVersionStatus = 'CURRENT' | 'HISTORICAL' | 'NOT_APPLICABLE'

/** 当前授权下的来源投影，不包含内部依赖、远端资源 ID 或文件 URL。 */
export interface SourceVO {
  refNo: number
  sourceType: AiSourceType
  knowledgeId?: AiId | null
  documentId?: AiId | null
  documentVersion?: number | null
  title: string
  excerpt: string
  score?: number | null
  location?: { page: number } | null
  canReadSource: boolean
  canDownload: boolean
  versionStatus: AiSourceVersionStatus
}

// 会话 SSE 协议：仅公开真实业务阶段和当前授权的消息内容。
export type AiStreamStage =
  'START' | 'INTENT' | 'SCOPE' | 'RETRIEVAL' | 'EVIDENCE' | 'TOOL' | 'GENERATING'
export type AiStageStatus = 'RUNNING' | 'DONE' | 'SKIPPED' | 'FAILED'

export interface AiStageVO {
  stage: AiStreamStage
  status: AiStageStatus
  label: string
  safeCount?: number
}

export interface AiTextDelta {
  partId: number | string
  partType: 'text'
  text: string
}

export const AI_TOOL_PART_STATUSES = [
  'RUNNING',
  'SUCCESS',
  'PARTIAL',
  'NO_MATCH',
  'FAILED',
  'DENIED',
  'CANCELLED',
  'TIMEOUT',
  'LIMIT',
  'SKIPPED'
] as const
export type AiToolPartStatus = (typeof AI_TOOL_PART_STATUSES)[number]

export interface AiToolPart {
  partId: number | string
  partType: 'tool'
  name: string
  title: string
  status: AiToolPartStatus
  summary?: string | null
}

export interface AiStreamUsage {
  modelId: AiId
  model: string
  inputTokens: number | null
  outputTokens: number | null
  totalTokens: number | null
}

/** SSE 事件及解析后的数据；refs 和 part 均采用替换语义。 */
export interface AiStreamEventDataMap {
  stream: AiId
  stage: AiStageVO
  delta: AiTextDelta
  part: AiToolPart
  refs: { sources: SourceVO[] }
  usage: AiStreamUsage
  ping: unknown
  done: { status: Exclude<AiMessageStatus, 0> }
  error: { code: number; message: string }
}

export type AiStreamEventType = keyof AiStreamEventDataMap
export type AiStreamEvent = {
  [K in AiStreamEventType]: { id?: string; event: K; data: AiStreamEventDataMap[K] }
}[AiStreamEventType]
