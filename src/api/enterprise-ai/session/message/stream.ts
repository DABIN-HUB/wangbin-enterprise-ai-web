import { fetchEventSource } from '@microsoft/fetch-event-source'
import { config } from '@/config/axios/config'
import { getAccessToken, getCurrentUserId, getTenantId, getVisitTenantId } from '@/utils/auth'
import { getSessionEpoch, isCurrentSession } from '@/store/modules/user'
import { AI_TOOL_PART_STATUSES } from '../../common/types'
import type { AiId, AiStreamEvent, AiToolPart, SourceVO } from '../../common/types'
import type { RegenerateReqVO, SendReqVO } from './index'

const BASE_URL = '/enterprise-ai/session/message'
const STAGES = ['START', 'INTENT', 'SCOPE', 'RETRIEVAL', 'EVIDENCE', 'TOOL', 'GENERATING'] as const
const STAGE_STATUSES = ['RUNNING', 'DONE', 'SKIPPED', 'FAILED'] as const
const MAX_LONG = '9223372036854775807'
const MAX_EVENT_DATA = 2 * 1024 * 1024

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length <= max
const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
const positive = (value: unknown): value is number => count(value) && value > 0
const oneOf = <T extends string>(value: unknown, choices: readonly T[]): value is T =>
  typeof value === 'string' && choices.some((choice) => choice === value)
const decimal = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^(0|[1-9]\d{0,18})$/.test(value) &&
  (value.length < MAX_LONG.length || value <= MAX_LONG)
const localId = (value: unknown): value is AiId =>
  positive(value) || (decimal(value) && value !== '0')
const partId = (value: unknown): value is AiId =>
  positive(value) || (text(value, 64) && value.trim().length > 0)
const only = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).every((key) => keys.includes(key))
const eventCursor = (value: unknown): value is string =>
  decimal(value) && value.length <= 4 && BigInt(value) <= 2048n
// JSON 的 NON_NULL 配置可省略未知计量；缺省和 null 均为未知，不转为 0。
const nullableCount = (value: unknown): value is number | null | undefined =>
  value == null || count(value)

/** 精确白名单投影，不透传工具参数、输出、错误或其他内部字段。 */
const toolPart = (value: Record<string, unknown>): AiToolPart | undefined => {
  if (
    !only(value, ['partId', 'partType', 'name', 'title', 'status', 'summary']) ||
    value.partType !== 'tool' ||
    !partId(value.partId) ||
    !text(value.name, 128) ||
    !value.name.trim() ||
    !text(value.title, 255) ||
    !oneOf(value.status, AI_TOOL_PART_STATUSES) ||
    !(value.summary == null || text(value.summary, 2000))
  )
    return
  return {
    partId: value.partId,
    partType: 'tool',
    name: value.name,
    title: value.title,
    status: value.status,
    summary: value.summary as string | null | undefined
  }
}

const source = (value: unknown): value is SourceVO => {
  if (
    !record(value) ||
    !only(value, [
      'refNo',
      'sourceType',
      'knowledgeId',
      'documentId',
      'documentVersion',
      'title',
      'excerpt',
      'score',
      'location',
      'canReadSource',
      'canDownload',
      'versionStatus'
    ])
  )
    return false
  if (
    !positive(value.refNo) ||
    !text(value.title, 255) ||
    !text(value.excerpt, 2000) ||
    !(value.score == null || (typeof value.score === 'number' && Number.isFinite(value.score))) ||
    !(
      value.location == null ||
      (record(value.location) && only(value.location, ['page']) && positive(value.location.page))
    ) ||
    typeof value.canReadSource !== 'boolean' ||
    typeof value.canDownload !== 'boolean'
  )
    return false
  return value.sourceType === 'KNOWLEDGE'
    ? localId(value.knowledgeId) &&
        localId(value.documentId) &&
        count(value.documentVersion) &&
        (value.versionStatus === 'CURRENT' ||
          (value.versionStatus === 'HISTORICAL' && !value.canReadSource && !value.canDownload))
    : value.sourceType === 'TOOL' &&
        value.versionStatus === 'NOT_APPLICABLE' &&
        value.knowledgeId == null &&
        value.documentId == null &&
        value.documentVersion == null &&
        !value.canReadSource &&
        !value.canDownload
}

// 所有业务数据从 unknown 逐项验证；无效帧不交给调用者，也不推进 cursor。
const parseEvent = (event: string, raw: string): AiStreamEvent | undefined => {
  if (raw.length > MAX_EVENT_DATA) return
  if (event === 'ping') return { event, data: null }
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return
  }
  if (event === 'stream') return localId(value) ? { event, data: String(value) } : undefined
  if (!record(value)) return
  switch (event) {
    case 'stage':
      if (
        only(value, ['stage', 'status', 'label', 'safeCount']) &&
        oneOf(value.stage, STAGES) &&
        oneOf(value.status, STAGE_STATUSES) &&
        text(value.label, 128) &&
        (value.safeCount === undefined || count(value.safeCount))
      ) {
        return {
          event,
          data: {
            stage: value.stage,
            status: value.status,
            label: value.label,
            safeCount: value.safeCount
          }
        }
      }
      break
    case 'delta':
      if (
        only(value, ['partId', 'partType', 'text']) &&
        partId(value.partId) &&
        value.partType === 'text' &&
        text(value.text, 2048)
      ) {
        return { event, data: { partId: value.partId, partType: 'text', text: value.text } }
      }
      break
    case 'part': {
      const data = toolPart(value)
      if (data) return { event, data }
      break
    }
    case 'refs':
      if (
        only(value, ['sources']) &&
        Array.isArray(value.sources) &&
        value.sources.length <= 100 &&
        value.sources.every(source) &&
        new Set(value.sources.map((row) => row.refNo)).size === value.sources.length
      ) {
        return { event, data: { sources: value.sources } }
      }
      break
    case 'usage':
      if (
        only(value, ['modelId', 'model', 'inputTokens', 'outputTokens', 'totalTokens']) &&
        localId(value.modelId) &&
        text(value.model, 255) &&
        nullableCount(value.inputTokens) &&
        nullableCount(value.outputTokens) &&
        nullableCount(value.totalTokens)
      ) {
        return {
          event,
          data: {
            modelId: value.modelId,
            model: value.model,
            inputTokens: value.inputTokens ?? null,
            outputTokens: value.outputTokens ?? null,
            totalTokens: value.totalTokens ?? null
          }
        }
      }
      break
    case 'done':
      if (
        only(value, ['status']) &&
        (value.status === 1 || value.status === 2 || value.status === 3)
      ) {
        return { event, data: { status: value.status } }
      }
      break
    case 'error':
      if (only(value, ['code', 'message']) && positive(value.code) && text(value.message, 512)) {
        return { event, data: { code: value.code, message: value.message } }
      }
      break
  }
}

export interface AiStreamHandlers {
  /** 同步提交事件；只有回调正常返回才确认该 eventId。调用方仍需持有当前页面/会话的归属。 */
  onEvent: (event: AiStreamEvent) => void
}

interface Cursor {
  messageId?: string
  lastEventId: string
}

/** interrupted 可使用原 ID/cursor 续传；reset-required 必须清除流内容并重新读取本人历史。 */
export type AiStreamResult = Cursor &
  (
    | { kind: 'done'; status: 1 | 2 | 3 }
    | { kind: 'aborted' }
    | { kind: 'interrupted'; message: string }
    | { kind: 'reset-required'; message: string; code?: number }
  )

const resetMessage = '当前消息流无法确认，请重新读取本人会话历史。'
const interruptedMessage = '消息流已断开，可继续接收本次回复。'

const captureRequest = () => {
  const epoch = getSessionEpoch()
  const token = getAccessToken()
  const userId = getCurrentUserId()
  const tenantId = getTenantId()
  const visitTenantId = getVisitTenantId()
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`
  if (import.meta.env.VITE_APP_TENANT_ENABLE === 'true') {
    if (tenantId) headers['tenant-id'] = String(tenantId)
    if (token && visitTenantId) headers['visit-tenant-id'] = String(visitTenantId)
  }
  return {
    headers,
    current: () =>
      !!token &&
      !!userId &&
      isCurrentSession(epoch) &&
      userId === getCurrentUserId() &&
      token === getAccessToken() &&
      tenantId === getTenantId() &&
      visitTenantId === getVisitTenantId()
  }
}

const openStream = async (
  path: string,
  body: string | undefined,
  handlers: AiStreamHandlers,
  initialCursor: Cursor,
  signal?: AbortSignal
): Promise<AiStreamResult> => {
  const cursor = { ...initialCursor }
  const { headers, current } = captureRequest()
  const controller = new AbortController()
  const state: { outcome?: AiStreamResult } = {}
  const finish = (result: AiStreamResult) => {
    if (state.outcome) return
    state.outcome = result
    controller.abort()
  }
  const reset = (code?: number) =>
    finish({ ...cursor, kind: 'reset-required', message: resetMessage, code })
  const disconnect = () => finish({ ...cursor, kind: 'aborted' })
  const ensureCurrent = () => {
    if (state.outcome || controller.signal.aborted) return false
    if (signal?.aborted) {
      disconnect()
      return false
    }
    if (!current()) {
      reset()
      return false
    }
    return true
  }
  if (!ensureCurrent()) return state.outcome!
  signal?.addEventListener('abort', disconnect, { once: true })
  try {
    await fetchEventSource(`${config.base_url}${BASE_URL}${path}`, {
      method: 'POST',
      headers,
      body,
      signal: controller.signal,
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      openWhenHidden: true,
      async onopen(response) {
        if (!ensureCurrent()) return
        const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
        if (!response.ok || mime !== 'text/event-stream' || !response.body) reset()
      },
      onmessage(message) {
        if (!ensureCurrent()) return
        if (!message.event && !message.data && !message.id) return // SSE 注释心跳
        const parsed = parseEvent(message.event, message.data)
        if (!parsed) {
          reset()
          return
        }
        const id = message.id
        if (parsed.event === 'ping') {
          if (id) {
            reset()
            return
          }
          try {
            handlers.onEvent(parsed)
          } catch {
            reset()
          }
          return
        }
        // 非日志化的拒绝/恢复失败也可终止订阅，但绝不能推进已确认 cursor。
        if (parsed.event === 'error' && !id) {
          try {
            handlers.onEvent(parsed)
          } finally {
            reset(parsed.data.code)
          }
          return
        }
        if (!eventCursor(id) || id === '0') {
          reset()
          return
        }
        const sequence = BigInt(id)
        const previous = BigInt(cursor.lastEventId)
        if (parsed.event === 'stream') {
          if (id !== '1' || (cursor.messageId && cursor.messageId !== String(parsed.data))) {
            reset()
            return
          }
        } else if (id === '1') {
          reset()
          return
        }
        if (sequence <= previous) return // 同一消息已确认的事件不重复提交
        if (sequence !== previous + 1n || (parsed.event !== 'stream' && !cursor.messageId)) {
          reset()
          return
        }
        // 0 cursor 必须从 stream 建立身份；不能从中间 delta 开始。
        if (previous === 0n && parsed.event !== 'stream') {
          reset()
          return
        }
        try {
          handlers.onEvent({ ...parsed, id })
        } catch {
          reset()
          return
        }
        if (parsed.event === 'stream') cursor.messageId = String(parsed.data)
        cursor.lastEventId = id
        if (state.outcome) return
        if (parsed.event === 'done') finish({ ...cursor, kind: 'done', status: parsed.data.status })
        if (parsed.event === 'error') reset(parsed.data.code)
      },
      onclose() {
        ensureCurrent()
      },
      onerror() {
        throw new Error('消息流已断开')
      } // 禁止库重试 POST
    })
  } catch {
    // 连接异常没有终态，不能当作回答完成；未确认身份/cursor 不允许续传。
  } finally {
    signal?.removeEventListener('abort', disconnect)
    controller.abort()
  }
  if (state.outcome) return { ...state.outcome, ...cursor }
  if (!current() || !cursor.messageId || cursor.lastEventId === '0') {
    return { ...cursor, kind: 'reset-required', message: resetMessage }
  }
  return { ...cursor, kind: 'interrupted', message: interruptedMessage }
}

export const sendStream = (
  req: SendReqVO,
  handlers: AiStreamHandlers,
  signal?: AbortSignal
): Promise<AiStreamResult> => {
  const cursor = { lastEventId: '0' }
  if (
    !localId(req.sessionId) ||
    !text(req.content, 16000) ||
    !req.content.trim() ||
    typeof req.clientRequestId !== 'string' ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(req.clientRequestId) ||
    !(
      req.scopeKnowledgeIds == null ||
      (Array.isArray(req.scopeKnowledgeIds) &&
        req.scopeKnowledgeIds.length <= 100 &&
        req.scopeKnowledgeIds.every(localId))
    )
  ) {
    return Promise.resolve({
      ...cursor,
      kind: 'reset-required',
      message: '发送参数不合法，请检查当前会话。'
    })
  }
  // 仅显式用户提交一次；保留原幂等键及 null/[] 范围语义。
  return openStream(
    '/send-stream',
    JSON.stringify({
      sessionId: req.sessionId,
      content: req.content,
      clientRequestId: req.clientRequestId,
      scopeKnowledgeIds: req.scopeKnowledgeIds
    }),
    handlers,
    cursor,
    signal
  )
}

/** Explicit new attempt; the server owns the original question and stored retrieval scope. */
export const regenerateStream = (
  req: RegenerateReqVO,
  handlers: AiStreamHandlers,
  signal?: AbortSignal
): Promise<AiStreamResult> => {
  const cursor = { lastEventId: '0' }
  if (
    !localId(req.sessionId) ||
    !localId(req.messageId) ||
    typeof req.clientRequestId !== 'string' ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(req.clientRequestId)
  ) {
    return Promise.resolve({ ...cursor, kind: 'reset-required', message: resetMessage })
  }
  return openStream(
    '/regenerate-stream',
    JSON.stringify({
      sessionId: req.sessionId,
      messageId: req.messageId,
      clientRequestId: req.clientRequestId
    }),
    handlers,
    cursor,
    signal
  )
}

export const resumeStream = (
  messageId: AiId,
  lastEventId: string | undefined,
  handlers: AiStreamHandlers,
  signal?: AbortSignal
): Promise<AiStreamResult> => {
  const cursor = { messageId: String(messageId), lastEventId: lastEventId ?? '0' }
  if (!localId(messageId) || !eventCursor(cursor.lastEventId)) {
    return Promise.resolve({ lastEventId: '0', kind: 'reset-required', message: resetMessage })
  }
  const params = new URLSearchParams(cursor)
  return openStream(`/resume-stream?${params}`, undefined, handlers, cursor, signal)
}

/** 停止精确的本人消息，不取消订阅或自动重试；调用方必须等待真实终态/历史投影。 */
export const stopMyMessage = async (sessionId: AiId, messageId: AiId): Promise<boolean> => {
  const { headers, current } = captureRequest()
  const failure = () => new Error('停止结果无法确认，请重新读取本人会话历史。')
  if (!localId(sessionId) || !localId(messageId) || !current()) throw failure()
  const params = new URLSearchParams({ sessionId: String(sessionId), messageId: String(messageId) })
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), config.request_timeout)
  try {
    const response = await fetch(`${config.base_url}${BASE_URL}/stop-my?${params}`, {
      method: 'POST',
      headers,
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: controller.signal
    })
    const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
    if (!response.ok || mime !== 'application/json' || !current()) throw failure()
    const value: unknown = await response.json()
    if (
      !current() ||
      !record(value) ||
      (value.code !== 0 && value.code !== 200) ||
      typeof value.data !== 'boolean'
    )
      throw failure()
    return value.data
  } catch {
    throw failure()
  } finally {
    window.clearTimeout(timer)
  }
}
