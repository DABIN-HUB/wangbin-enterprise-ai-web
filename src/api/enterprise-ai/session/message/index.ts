import request from '@/config/axios'
import type {
  AiId,
  AiMessageStatus,
  AiPageParam,
  AiPageResult,
  AiStageVO,
  AiTextDelta,
  AiToolPart,
  SourceVO
} from '../../common/types'
import type { AiSessionAccessStatus } from '..'
import type { AiOpsPage, AiOpsPageParam } from '../../common/operations'

export type { AiIntentType, AiMessageStatus, AiStreamEvent } from '../../common/types'
export { sendStream, regenerateStream, resumeStream, stopMyMessage } from './stream'
export type { AiStreamHandlers, AiStreamResult } from './stream'

export const AI_INTENT_STAGE_LABEL = '理解问题'
export const AI_INTENT_STAGE_STATUS_LABELS = {
  RUNNING: '进行中',
  DONE: '阶段完成',
  SKIPPED: '已跳过',
  FAILED: '失败'
} as const satisfies Record<AiStageVO['status'], string>

/** 员工可见的意图阶段投影，仅包含固定业务标签和实际阶段状态。 */
export type AiIntentStageDisplay = Pick<AiStageVO, 'status'> & {
  stage: 'INTENT'
  label: typeof AI_INTENT_STAGE_LABEL
  statusLabel: (typeof AI_INTENT_STAGE_STATUS_LABELS)[AiStageVO['status']]
}

/** 仅消费真实 INTENT 事件；不透传服务端自由文本、计数或内部计划。 */
export const getIntentStageDisplay = (stage: AiStageVO): AiIntentStageDisplay | null => {
  if (
    stage?.stage !== 'INTENT' ||
    typeof stage.status !== 'string' ||
    !Object.prototype.hasOwnProperty.call(AI_INTENT_STAGE_STATUS_LABELS, stage.status)
  ) {
    return null
  }
  return {
    stage: 'INTENT',
    status: stage.status,
    label: AI_INTENT_STAGE_LABEL,
    statusLabel: AI_INTENT_STAGE_STATUS_LABELS[stage.status]
  }
}

export type AiMessageRole = 'USER' | 'ASSISTANT'
export type AiMessageAccessStatus = AiSessionAccessStatus

/** 持久化消息只包含安全的文本或工具状态部分，不包含内部推理或原始工具输入输出。 */
export type AiMessagePart = AiTextDelta | AiToolPart

export interface SendReqVO {
  sessionId: AiId
  content: string
  clientRequestId: string
  /** 缺省或 null 为自动检索范围，[] 明确不检索；非空列表指定本地知识库 ID。 */
  scopeKnowledgeIds?: AiId[] | null
}

export interface RegenerateReqVO {
  sessionId: AiId
  messageId: AiId
  clientRequestId: string
}

/** 内部接受回执契约：同一幂等请求返回原消息身份，不重复创建。 */
export type AiMessageAcceptance = {
  sessionId: AiId
  userMessageId: AiId
  messageId: AiId
} & ({ created: true; status: 0 } | { created: false; status: AiMessageStatus })

interface AiSessionMessageFields {
  id: AiId
  sessionId: AiId
  role: AiMessageRole
  status: AiMessageStatus
  parentMessageId?: AiId | null
  attemptNo?: number | null
  activeAnswer?: boolean | null
  createTime: string | number
}

/** 本人历史的当前授权投影。限制态不含正文或引用；来源另行按需读取。 */
export type AiSessionMessageRespVO = AiSessionMessageFields &
  (
    | { accessStatus: 'AVAILABLE'; parts: AiMessagePart[]; sources?: SourceVO[] | null }
    | { accessStatus: 'RESTRICTED'; parts?: null; sources?: null }
  )

export interface AiSessionMessagePageReq extends AiPageParam {
  sessionId: AiId
}

const BASE_URL = '/enterprise-ai/session/message'

/** 本人当前会话历史，服务端按记录 ID 倒序分页（默认 20，最大 50）。 */
export const getMySessionMessageList = (
  { sessionId, pageNo, pageSize }: AiSessionMessagePageReq,
  signal?: AbortSignal
) =>
  request.get<AiPageResult<AiSessionMessageRespVO>>({
    url: `${BASE_URL}/my-list`,
    params: { sessionId, pageNo, pageSize },
    signal,
    silent: true,
    silentCancel: true
  })

/** 每次打开引用栏时重新读取当前授权的来源快照，不缓存。 */
export const getSessionMessageSources = (messageId: AiId, signal?: AbortSignal) =>
  request.get<SourceVO[]>({
    url: `${BASE_URL}/sources`,
    params: { messageId },
    signal,
    silent: true,
    silentCancel: true
  })

export interface AiMyRoundState {
  sessionId: AiId
  activeMessageId?: AiId | null
  regeneratableMessageId?: AiId | null
  canSend: boolean
  request?: {
    sessionId: AiId
    userMessageId: AiId
    messageId: AiId
    status: AiMessageStatus
  } | null
}

/** 当前实际生成槽位及本会话原幂等请求回执，不创建或重发。 */
export const getMyRoundState = (sessionId: AiId, clientRequestId?: string, signal?: AbortSignal) =>
  request.get<AiMyRoundState>({
    url: `${BASE_URL}/round-state-my`,
    params: { sessionId, clientRequestId },
    signal,
    silent: true,
    silentCancel: true
  })

/** 运营消息状态投影，不含消息正文及来源。 */
export interface AiSessionMessageOpsRespVO extends AiSessionMessageFields {
  modelId?: AiId | null
}
export const getSessionMessageOpsPage = (
  params: AiOpsPageParam & { sessionId: AiId },
  signal?: AbortSignal
) =>
  request.get<AiOpsPage<AiSessionMessageOpsRespVO>>({
    url: `${BASE_URL}/ops-page`,
    params,
    signal,
    silent: true,
    silentCancel: true
  })
