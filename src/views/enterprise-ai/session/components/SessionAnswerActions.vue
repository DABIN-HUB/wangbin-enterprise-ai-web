<template>
  <div class="answer-actions">
    <el-tag size="small" :type="tone">{{ versionLabel }}</el-tag>
    <el-button v-if="canCopy" size="small" text @click="emit('copy')">复制回答</el-button>
    <el-button
      v-if="readable && item.status !== 0"
      size="small"
      text
      :aria-expanded="sourcesOpen"
      @click="sourcesOpen = !sourcesOpen"
      >{{ sourcesOpen ? '收起引用' : '查看引用' }}</el-button
    >
    <el-button v-if="canRegenerate" size="small" text @click="emit('regenerate')"
      >重新生成</el-button
    >
    <SessionFeedbackForm
      v-if="readable && item.role === 'ASSISTANT' && item.status === 1"
      :item="item"
      :is-current="isCurrent"
    />
  </div>
  <SessionMessageSources
    v-if="sourcesOpen && readable && item.status !== 0"
    :session-id="item.sessionId"
    :message-id="item.id"
    :access-status="item.accessStatus"
    :is-current="isCurrent"
  />
</template>
<script setup lang="ts">
import type { AiSessionMessageRespVO } from '@/api/enterprise-ai/session/message'
import SessionMessageSources from './SessionMessageSources.vue'
import SessionFeedbackForm from './SessionFeedbackForm.vue'

const props = defineProps<{
  item: AiSessionMessageRespVO
  canRegenerate: boolean
  isCurrent: () => boolean
}>()
const emit = defineEmits<{ copy: []; regenerate: [] }>()
const sourcesOpen = ref(false)
const readable = computed(() => props.item.accessStatus === 'AVAILABLE' && props.isCurrent())
const canCopy = computed(
  () =>
    readable.value &&
    props.item.status !== 0 &&
    props.item.accessStatus === 'AVAILABLE' &&
    props.item.parts.some((part) => part?.partType === 'text' && !!part.text)
)
const versionLabel = computed(() => {
  const item = props.item
  const version =
    typeof item.attemptNo === 'number' && Number.isSafeInteger(item.attemptNo) && item.attemptNo > 0
      ? `版本 ${item.attemptNo}：`
      : ''
  const status =
    item.status === 0
      ? '生成中'
      : item.status === 2
        ? '生成失败'
        : item.status === 3
          ? '已停止'
          : item.activeAnswer === true
            ? '当前生效'
            : item.activeAnswer === false
              ? '历史版本'
              : '已完成'
  return version + status
})
const tone = computed(() =>
  props.item.status === 2
    ? 'danger'
    : props.item.status === 3
      ? 'warning'
      : props.item.status === 1 && props.item.activeAnswer === true
        ? 'success'
        : 'info'
)
watch(
  () => [props.item, readable.value],
  () => {
    sourcesOpen.value = false
  },
  { flush: 'sync' }
)
</script>
<style scoped>
.answer-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}

.answer-actions :deep(.el-button) {
  margin-left: 0;
}
</style>
