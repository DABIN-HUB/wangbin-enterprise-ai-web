<template>
  <el-button v-if="eligible" size="small" text :aria-expanded="opened" @click="toggle">
    {{ opened ? '收起反馈' : '回答反馈' }}
  </el-button>
  <section v-if="eligible && opened" class="feedback-panel" aria-label="本回答的本人反馈">
    <p v-if="loading" class="feedback-note" role="status">正在读取本人反馈…</p>
    <p v-else-if="writing" class="feedback-note" role="status">正在提交并核对反馈…</p>
    <p v-if="notice" class="feedback-note" role="status">{{ notice }}</p>
    <template v-if="error">
      <el-alert :title="error" type="warning" :closable="false" show-icon />
      <el-button size="small" @click="retryFeedback">重新读取反馈</el-button>
    </template>
    <template v-else-if="ready && !loading && !writing">
      <div class="feedback-row">
        <span>当前评价：</span>
        <el-tag
          v-if="confirmed"
          size="small"
          :type="confirmed.feedbackType === 'LIKE' ? 'success' : 'warning'"
        >
          {{ confirmed.feedbackType === 'LIKE' ? '已点赞' : '已点踩' }}
        </el-tag>
        <span v-else class="feedback-note">尚未反馈</span>
      </div>
      <p v-if="confirmed?.comment" class="feedback-comment">{{ confirmed.comment }}</p>
      <div v-if="!editing" class="feedback-row">
        <el-button size="small" @click="editFeedback">
          {{ confirmed ? '修改评价' : '添加评价' }}
        </el-button>
        <el-button v-if="confirmed" size="small" text @click="submitFeedback('withdraw')">
          撤销反馈
        </el-button>
      </div>
      <div v-else class="feedback-editor">
        <span class="feedback-note">编辑评价（保存后才生效）</span>
        <el-radio-group v-model="draftType" aria-label="选择评价">
          <el-radio value="LIKE">点赞</el-radio>
          <el-radio value="DISLIKE">点踩</el-radio>
        </el-radio-group>
        <el-input
          v-model="draftComment"
          type="textarea"
          :rows="3"
          :maxlength="1000"
          show-word-limit
          aria-label="补充意见（选填）"
          placeholder="补充意见（选填）"
        />
        <p v-if="validationError" class="feedback-note" role="alert">{{ validationError }}</p>
        <div class="feedback-row">
          <el-button
            type="primary"
            size="small"
            :disabled="!draftType"
            @click="submitFeedback('save')"
          >
            保存评价
          </el-button>
          <el-button size="small" @click="clearDraft">取消</el-button>
        </div>
      </div>
    </template>
  </section>
</template>

<script lang="ts">
// 仅保留尚未完成的写请求，不缓存评论或响应。离页后返回同一回答时，先等待原写请求结算再读取。
const pendingWrites = new Map<string, Promise<boolean>>()
</script>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import {
  deleteMessageFeedback,
  getMyMessageFeedback,
  saveMessageFeedback,
  type AiFeedbackType,
  type AiMessageFeedbackMyRespVO
} from '@/api/enterprise-ai/session/feedback'
import type { AiSessionMessageRespVO } from '@/api/enterprise-ai/session/message'
import { useUserStoreWithOut } from '@/store/modules/user'
import { getAccessToken, getCurrentUserId } from '@/utils/auth'
import { CACHE_KEY } from '@/hooks/web/useCache'
import { canUse, captureScope, currentScope, idKey, readOwner } from '../../workbenchUi'

const props = defineProps<{
  item: AiSessionMessageRespVO
  isCurrent: () => boolean
}>()
const route = useRoute()
const user = useUserStoreWithOut()
const scope = captureScope()
const actorKey = () => JSON.stringify([user.getUser.deptId, [...user.getRoles].sort()])
const actor = actorKey()
const active = ref(false)
const visible = ref(document.visibilityState === 'visible')
const identityInvalidated = ref(false)
const opened = ref(false)
const loading = ref(false)
const writing = ref(false)
const ready = ref(false)
const error = ref('')
const notice = ref('')
const confirmed = shallowRef<AiMessageFeedbackMyRespVO | null>(null)
const editing = ref(false)
const draftType = ref<AiFeedbackType>()
const draftComment = ref('')
const validationError = ref('')
const owner = readOwner()
let generation = 0

const identityCurrent = () =>
  !identityInvalidated.value &&
  currentScope(scope) &&
  actor === actorKey() &&
  !!getAccessToken() &&
  String(getCurrentUserId()) === String(scope.user)
const eligible = computed(
  () =>
    active.value &&
    visible.value &&
    identityCurrent() &&
    canUse() &&
    props.isCurrent() &&
    props.item.role === 'ASSISTANT' &&
    props.item.status === 1 &&
    props.item.accessStatus === 'AVAILABLE' &&
    !!idKey(props.item.sessionId) &&
    !!idKey(props.item.id)
)
const clearDraft = () => {
  editing.value = false
  draftType.value = undefined
  draftComment.value = ''
  validationError.value = ''
}
const clearProjection = () => {
  ready.value = false
  confirmed.value = null
  clearDraft()
}
const reset = () => {
  ++generation
  owner.invalidate()
  opened.value = false
  loading.value = false
  writing.value = false
  error.value = ''
  notice.value = ''
  clearProjection()
}
const checkIdentity = () => {
  if (identityCurrent()) return true
  identityInvalidated.value = true
  reset()
  return false
}
const target = () => {
  const item = props.item
  const sessionId = idKey(item.sessionId)
  const messageId = idKey(item.id)
  const path = route.fullPath
  const ticket = generation
  const key = JSON.stringify([
    scope.session.tenantId,
    scope.session.visitTenantId,
    scope.user,
    sessionId,
    messageId
  ])
  return {
    messageId,
    key,
    current: () =>
      ticket === generation &&
      opened.value &&
      eligible.value &&
      identityCurrent() &&
      props.isCurrent() &&
      props.item === item &&
      route.fullPath === path &&
      idKey(props.item.sessionId) === sessionId &&
      idKey(props.item.id) === messageId
  }
}
const isFeedbackType = (value: unknown): value is AiFeedbackType =>
  value === 'LIKE' || value === 'DISLIKE'
const validComment = (value: string) => {
  if (value.length > 1000) return false
  for (const char of value) {
    const code = char.codePointAt(0)!
    // 允许正常换行与制表，拒绝孤立代理项及其他控制字符。
    if (
      (code < 32 && code !== 9 && code !== 10 && code !== 13) ||
      (code >= 127 && code <= 159) ||
      (code >= 0xd800 && code <= 0xdfff)
    )
      return false
  }
  return true
}
const validFeedback = (value: AiMessageFeedbackMyRespVO, messageId: string) =>
  !!value &&
  idKey(value.messageId) === messageId &&
  isFeedbackType(value.feedbackType) &&
  (value.comment == null || (typeof value.comment === 'string' && validComment(value.comment)))

const loadFeedback = async () => {
  if (!opened.value || !eligible.value || writing.value || !checkIdentity()) return false
  const context = target()
  const read = owner.begin(context.current)
  clearProjection()
  error.value = ''
  loading.value = true
  try {
    const pending = pendingWrites.get(context.key)
    if (pending) await pending
    if (!read.current()) return false
    const value = await getMyMessageFeedback(context.messageId, read.signal)
    if (!read.current()) return false
    if (value !== null && !validFeedback(value, context.messageId))
      throw new Error('invalid feedback projection')
    confirmed.value =
      value === null
        ? null
        : { messageId: context.messageId, feedbackType: value.feedbackType, comment: value.comment }
    ready.value = true
    return true
  } catch {
    if (read.current()) error.value = '反馈读取失败或当前授权无法确认，请重新读取。'
    return false
  } finally {
    if (read.latest()) {
      loading.value = false
      if (!context.current()) reset()
      checkIdentity()
    }
  }
}
const retryFeedback = async () => {
  const context = target()
  if (!context.current() || writing.value) return
  const loaded = await loadFeedback()
  if (loaded && context.current()) notice.value = '已重新读取当前评价。'
}
const toggle = () => {
  if (opened.value) {
    reset()
    return
  }
  if (!eligible.value || !checkIdentity()) return
  opened.value = true
  void loadFeedback()
}
const canEdit = () =>
  opened.value &&
  eligible.value &&
  ready.value &&
  !loading.value &&
  !writing.value &&
  checkIdentity()
const editFeedback = () => {
  if (!canEdit()) return
  draftType.value = confirmed.value?.feedbackType
  draftComment.value = confirmed.value?.comment ?? ''
  validationError.value = ''
  editing.value = true
}
const submitFeedback = async (action: 'save' | 'withdraw') => {
  if (!canEdit() || (action === 'withdraw' && !confirmed.value)) return
  const feedbackType = draftType.value
  // 与服务端 Character.isWhitespace/isSpaceChar 对合法文本的判定一致。
  const comment = /^[\p{Z}\t\r\n]*$/u.test(draftComment.value) ? null : draftComment.value
  if (action === 'save') {
    if (!editing.value || !isFeedbackType(feedbackType)) return
    if (!validComment(draftComment.value)) {
      validationError.value = '意见最多 1000 字符，不可包含非法字符。'
      return
    }
  }
  const context = target()
  if (!context.current()) return
  if (pendingWrites.has(context.key)) {
    notice.value = '已有反馈操作待核对，请先读取当前评价。'
    void loadFeedback()
    return
  }
  owner.invalidate()
  writing.value = true
  notice.value = ''
  clearProjection()
  const operation = async () => {
    try {
      if (action === 'withdraw') return (await deleteMessageFeedback(context.messageId)) === true
      if (!feedbackType) return false
      const value = await saveMessageFeedback({
        messageId: context.messageId,
        feedbackType,
        comment
      })
      return validFeedback(value, context.messageId) && value.feedbackType === feedbackType
    } catch {
      return false
    }
  }
  const pending = operation()
  pendingWrites.set(context.key, pending)
  const accepted = await pending
  if (pendingWrites.get(context.key) === pending) pendingWrites.delete(context.key)
  if (!context.current()) return
  writing.value = false
  notice.value = accepted
    ? '提交已返回，正在核对当前评价。'
    : '操作结果未确认，正在重新读取，请勿直接重试。'
  const loaded = await loadFeedback()
  if (!context.current()) return
  if (!loaded) {
    notice.value = '操作后尚未核对当前评价，重新读取成功前不可再次提交。'
    return
  }
  if (!accepted) {
    notice.value = '原操作结果未确认；已重新读取当前评价，请核对后再决定是否修改。'
    return
  }
  const matches =
    action === 'withdraw'
      ? confirmed.value === null
      : confirmed.value?.feedbackType === feedbackType &&
        (confirmed.value?.comment ?? null) === comment
  notice.value = matches
    ? action === 'withdraw'
      ? '已撤销反馈。'
      : '评价已保存。'
    : '当前评价与提交内容不一致，请核对最新状态。'
}

watch(
  () => [
    props.item,
    props.item.id,
    props.item.sessionId,
    props.item.status,
    props.item.accessStatus,
    eligible.value,
    route.fullPath
  ],
  reset,
  { flush: 'sync' }
)
const visibilityChanged = () => {
  visible.value = document.visibilityState === 'visible'
  reset()
  if (visible.value) checkIdentity()
}
const focusChanged = () => {
  checkIdentity()
}
const storageChanged = (event: StorageEvent) => {
  if (
    event.key === null ||
    event.key === CACHE_KEY.USER ||
    event.key === CACHE_KEY.TenantId ||
    event.key === CACHE_KEY.VisitTenantId ||
    event.key === 'ACCESS_TOKEN'
  ) {
    if (event.key === null || (event.key === 'ACCESS_TOKEN' && event.newValue === null))
      identityInvalidated.value = true
    reset()
    checkIdentity()
  }
}
const activate = () => {
  if (active.value) return
  visible.value = document.visibilityState === 'visible'
  document.addEventListener('visibilitychange', visibilityChanged)
  window.addEventListener('focus', focusChanged)
  window.addEventListener('storage', storageChanged)
  checkIdentity()
  active.value = true
}
const deactivate = () => {
  active.value = false
  document.removeEventListener('visibilitychange', visibilityChanged)
  window.removeEventListener('focus', focusChanged)
  window.removeEventListener('storage', storageChanged)
  reset()
}
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
</script>

<style scoped>
.feedback-panel {
  display: grid;
  flex: 1 1 100%;
  gap: 8px;
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.feedback-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.feedback-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.feedback-comment {
  margin: 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.feedback-editor {
  display: grid;
  gap: 8px;
  max-width: 600px;
  min-width: 0;
}
</style>
