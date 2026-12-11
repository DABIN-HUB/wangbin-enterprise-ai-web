import type { AiStageVO, AiStreamUsage, SourceVO } from '@/api/enterprise-ai/common/types'
import {
  regenerateStream,
  resumeStream,
  sendStream,
  stopMyMessage,
  type AiMessagePart,
  type AiMyRoundState,
  type AiSessionMessageRespVO,
  type AiStreamEvent,
  type RegenerateReqVO,
  type SendReqVO
} from '@/api/enterprise-ai/session/message'
import { idKey, readOwner } from '../workbenchUi'

interface LiveRound {
  messageId: string
  cursor: string
  parts: AiMessagePart[]
  stages: AiStageVO[]
  sources?: SourceVO[]
  usage?: AiStreamUsage
}
interface PendingAdmission {
  kind: 'SEND' | 'REGENERATE'
  key: string
  question: string
  targetMessageId?: string
  messageId?: string
  userMessageId?: string
}
const freshRound = (messageId = ''): LiveRound => ({
  messageId,
  cursor: '0',
  parts: [],
  stages: []
})

/** Page-owned subscription and admission state. Aborting a read never stops the server round. */
export const useCurrentRound = (refresh: () => Promise<void>) => {
  const state = ref<AiMyRoundState>()
  const live = ref<LiveRound>()
  const pending = ref<PendingAdmission>()
  const finishedUsage = ref<{ messageId: string; usage: AiStreamUsage }>()
  const connected = ref(false)
  const stopping = ref(false)
  const notice = ref('')
  const owner = readOwner()
  let stopGeneration = 0
  const pause = () => {
    owner.invalidate()
    connected.value = false
    state.value = undefined
  }
  const clearPrivate = () => {
    pause()
    live.value = undefined
    finishedUsage.value = undefined
    if (pending.value) pending.value.question = ''
  }
  const reset = () => {
    clearPrivate()
    pending.value = undefined
    notice.value = ''
    stopGeneration++
    stopping.value = false
  }
  const activeId = computed(
    () => idKey(state.value?.activeMessageId) || live.value?.messageId || ''
  )
  const canSend = computed(
    () =>
      state.value?.canSend === true &&
      !activeId.value &&
      !pending.value &&
      !connected.value &&
      !stopping.value
  )
  const canResume = computed(
    () => !!idKey(state.value?.activeMessageId) && !connected.value && !stopping.value
  )
  const regenerateId = computed(() =>
    canSend.value ? idKey(state.value?.regeneratableMessageId) : ''
  )

  const validate = (value: AiMyRoundState, session: string) => {
    const receipt = value?.request
    if (
      idKey(value?.sessionId) !== session ||
      typeof value.canSend !== 'boolean' ||
      (value.activeMessageId != null && !idKey(value.activeMessageId)) ||
      (value.activeMessageId != null && value.canSend) ||
      (value.regeneratableMessageId != null &&
        (!idKey(value.regeneratableMessageId) ||
          !value.canSend ||
          value.activeMessageId != null)) ||
      (receipt != null &&
        (idKey(receipt.sessionId) !== session ||
          !idKey(receipt.userMessageId) ||
          !idKey(receipt.messageId) ||
          ![0, 1, 2, 3].includes(receipt.status) ||
          (receipt.status === 0 && idKey(receipt.messageId) !== idKey(value.activeMessageId)) ||
          (receipt.status !== 0 && idKey(receipt.messageId) === idKey(value.activeMessageId)) ||
          !pending.value ||
          (pending.value.kind === 'REGENERATE' &&
            (pending.value.targetMessageId === idKey(receipt.messageId) ||
              pending.value.userMessageId !== idKey(receipt.userMessageId))) ||
          (pending.value.messageId && pending.value.messageId !== idKey(receipt.messageId))))
    )
      throw new Error('invalid round state')
  }

  // History is the authoritative replacement at terminal; an active replay replaces, never appends to persisted parts.
  const reconcile = (value: AiMyRoundState, history: AiSessionMessageRespVO[]) => {
    const active = idKey(value.activeMessageId)
    if (
      history.some(
        (item) => item.role === 'ASSISTANT' && item.status === 0 && idKey(item.id) !== active
      )
    )
      throw new Error('round changed during history read')
    const receipt = value.request
    if (receipt && pending.value?.kind === 'REGENERATE') {
      const persisted = history.find((item) => idKey(item.id) === idKey(receipt.messageId))
      if (
        persisted &&
        (persisted.role !== 'ASSISTANT' ||
          idKey(persisted.parentMessageId) !== pending.value.userMessageId ||
          persisted.status !== receipt.status)
      )
        throw new Error('attempt changed during history read')
    }
    if (
      live.value?.usage &&
      live.value.messageId !== active &&
      history.some(
        (item) =>
          idKey(item.id) === live.value?.messageId &&
          item.role === 'ASSISTANT' &&
          item.accessStatus === 'AVAILABLE' &&
          item.status !== 0
      )
    ) {
      finishedUsage.value = { messageId: live.value.messageId, usage: live.value.usage }
    }
    if (
      finishedUsage.value &&
      !history.some(
        (item) =>
          idKey(item.id) === finishedUsage.value?.messageId &&
          item.role === 'ASSISTANT' &&
          item.accessStatus === 'AVAILABLE' &&
          item.status !== 0
      )
    )
      finishedUsage.value = undefined
    if (receipt && pending.value) {
      pending.value.messageId = idKey(receipt.messageId)
      pending.value.userMessageId = idKey(receipt.userMessageId)
      if (receipt.status !== 0) pending.value = undefined
    }
    if (active) {
      const persisted = history.find((item) => idKey(item.id) === active)
      if (
        live.value?.messageId !== active ||
        (persisted && persisted.accessStatus !== 'AVAILABLE')
      ) {
        live.value = freshRound(active)
      }
      notice.value =
        pending.value && !receipt
          ? '原提交结果仍未确认；当前会话有正在生成的消息，请接收或停止后刷新核对。'
          : '当前有未结束的回复，可继续接收或停止生成。'
    } else {
      live.value = undefined
      notice.value = pending.value
        ? '提交结果未确认：当前未查到原请求回执。请刷新核对，不要重复提交。'
        : value.canSend
          ? ''
          : '当前会话暂不可发送，请刷新核对。'
    }
    state.value = value
  }

  const subscribe = async (current: () => boolean, req?: SendReqVO | RegenerateReqVO) => {
    const ticket = owner.begin(current)
    const target = live.value
    if (!target) return
    connected.value = true
    notice.value = req
      ? 'messageId' in req
        ? '正在提交重新生成…'
        : '正在提交问题…'
      : '正在连接本次回复…'
    const onEvent = (event: AiStreamEvent) => {
      if (!ticket.current() || live.value !== target) throw new Error('stale subscription')
      if (event.event === 'ping' || event.event === 'error') return
      if (!event.id) throw new Error('missing sequence')
      if (event.event === 'stream') {
        const id = idKey(event.data)
        if (
          !id ||
          (target.messageId && target.messageId !== id) ||
          (req && 'messageId' in req && idKey(req.messageId) === id)
        )
          throw new Error('wrong message')
        target.messageId = id
        if (req && pending.value?.key === req.clientRequestId) pending.value.messageId = id
        notice.value = ''
      } else if (!target.messageId) throw new Error('missing message')
      else if (event.event === 'stage') {
        const index = target.stages.findIndex((stage) => stage.stage === event.data.stage)
        if (index === -1) target.stages.push(event.data)
        else target.stages[index] = event.data
      } else if (event.event === 'delta' || event.event === 'part') {
        const data = event.data
        const index = target.parts.findIndex((part) => String(part.partId) === String(data.partId))
        const previous = target.parts[index]
        if (previous && previous.partType !== data.partType) throw new Error('part changed type')
        if (index === -1) target.parts.push(data)
        else if (previous.partType === 'text' && data.partType === 'text') {
          target.parts[index] = { ...previous, text: previous.text + data.text }
        } else target.parts[index] = data
      } else if (event.event === 'refs') target.sources = event.data.sources
      else if (event.event === 'usage') target.usage = event.data
      else if (event.event === 'done') notice.value = '回复已结束，正在核对会话记录…'
      target.cursor = event.id
    }
    try {
      const handlers = { onEvent }
      const result = req
        ? 'messageId' in req
          ? await regenerateStream(req, handlers, ticket.signal)
          : await sendStream(req, handlers, ticket.signal)
        : await resumeStream(target.messageId, target.cursor, handlers, ticket.signal)
      if (!ticket.current() || live.value !== target) return
      connected.value = false
      if (result.kind === 'reset-required' || result.kind === 'aborted') {
        clearPrivate()
        notice.value = '无法确认当前消息流，正在重新读取授权记录。'
      } else if (result.kind === 'interrupted') {
        notice.value = result.message
      } else {
        // Terminal is not send permission. Re-read persisted state and history before releasing the slot.
        notice.value = '回复已结束，正在核对会话记录…'
      }
      await refresh()
    } catch {
      if (!ticket.current()) return
      clearPrivate()
      notice.value = '消息流结果未确认，请刷新核对。'
      await refresh()
    } finally {
      if (ticket.latest()) connected.value = false
    }
  }
  const send = (req: SendReqVO, current: () => boolean) => {
    if (!canSend.value || !current() || idKey(state.value?.sessionId) !== idKey(req.sessionId))
      return
    pending.value = { kind: 'SEND', key: req.clientRequestId, question: req.content }
    live.value = freshRound()
    void subscribe(current, req)
  }
  const regenerate = (req: RegenerateReqVO, parentId: string, current: () => boolean) => {
    if (
      !current() ||
      !parentId ||
      !regenerateId.value ||
      regenerateId.value !== idKey(req.messageId) ||
      idKey(state.value?.sessionId) !== idKey(req.sessionId)
    )
      return
    pending.value = {
      kind: 'REGENERATE',
      key: req.clientRequestId,
      question: '',
      targetMessageId: idKey(req.messageId),
      userMessageId: parentId
    }
    live.value = freshRound()
    void subscribe(current, req)
  }
  const resume = (session: string, current: () => boolean) => {
    if (!canResume.value || !current() || idKey(state.value?.sessionId) !== session) return
    const id = idKey(state.value?.activeMessageId)
    if (live.value?.messageId !== id) live.value = freshRound(id)
    void subscribe(current)
  }
  const stop = async (session: string, current: () => boolean) => {
    const id = activeId.value
    if (!id || stopping.value || !current() || idKey(state.value?.sessionId) !== session) return
    const generation = ++stopGeneration
    stopping.value = true
    try {
      const receipt = await stopMyMessage(session, id)
      if (generation !== stopGeneration || !current()) return
      notice.value = receipt
        ? '停止请求已确认，正在核对真实状态…'
        : '停止结果未确认，正在核对真实状态…'
    } catch {
      if (generation !== stopGeneration || !current()) return
      notice.value = '停止结果未确认，请核对当前会话。'
    } finally {
      if (generation === stopGeneration && current()) {
        await refresh()
        if (generation === stopGeneration) stopping.value = false
      }
    }
  }
  return {
    state,
    live,
    pending,
    finishedUsage,
    connected,
    stopping,
    notice,
    activeId,
    canSend,
    canResume,
    regenerateId,
    pause,
    clearPrivate,
    reset,
    validate,
    reconcile,
    send,
    regenerate,
    resume,
    stop
  }
}
