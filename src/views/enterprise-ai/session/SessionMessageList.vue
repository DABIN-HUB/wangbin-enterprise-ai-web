<template>
  <div class="history-timeline">
    <article
      v-for="item in messages"
      :key="idKey(item.id)"
      :class="['history-item', { 'user-item': item.role === 'USER' }]"
    >
      <header
        ><strong>{{ item.role === 'USER' ? '我' : assistantName }}</strong
        ><time>{{ formatNullableDate(item.createTime) }}</time></header
      >
      <p v-if="item.accessStatus !== 'AVAILABLE'" class="message-text">当前消息不可查看。</p>
      <template v-else-if="item.role === 'USER'"
        ><p v-for="part in userText(item)" :key="part.partId" class="message-text">{{
          part.text
        }}</p></template
      >
      <SessionMessageParts
        v-else
        :access-status="item.accessStatus"
        :status="item.status"
        :parts="item.parts"
      />
      <template v-if="item.role === 'ASSISTANT' && item.accessStatus === 'AVAILABLE'">
        <p v-if="usage && usage.messageId === idKey(item.id)" class="message-meta"
          >输入 Token：{{ usage.usage.inputTokens ?? '-' }}；输出 Token：{{
            usage.usage.outputTokens ?? '-'
          }}；合计：{{ usage.usage.totalTokens ?? '-' }}</p
        >
        <p v-if="Array.isArray(item.sources)" class="message-meta">{{
          item.sources.length ? `引用 ${item.sources.length} 条` : '无引用资料'
        }}</p>
      </template>
      <SessionAnswerActions
        v-if="item.role === 'ASSISTANT'"
        :item="item"
        :can-regenerate="
          item.status !== 0 && !!idKey(item.parentMessageId) && regenerateId === idKey(item.id)
        "
        :is-current="() => isCurrent(item)"
        @copy="emit('copy', item)"
        @regenerate="emit('regenerate', item)"
      />
    </article>
  </div>
</template>
<script setup lang="ts">
import type { AiSessionMessageRespVO } from '@/api/enterprise-ai/session/message'
import type { AiStreamUsage } from '@/api/enterprise-ai/common/types'
import { formatNullableDate } from '@/utils/formatTime'
import { idKey } from '../workbenchUi'
import SessionMessageParts from './components/SessionMessageParts.vue'
import SessionAnswerActions from './components/SessionAnswerActions.vue'
defineProps<{
  messages: AiSessionMessageRespVO[]
  assistantName: string
  usage?: { messageId: string; usage: AiStreamUsage }
  regenerateId: string
  isCurrent: (item: AiSessionMessageRespVO) => boolean
}>()
const emit = defineEmits<{
  copy: [item: AiSessionMessageRespVO]
  regenerate: [item: AiSessionMessageRespVO]
}>()
const userText = (item: AiSessionMessageRespVO) =>
  item.accessStatus === 'AVAILABLE' ? item.parts.filter((part) => part.partType === 'text') : []
</script>
<style scoped>
.history-timeline {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.history-item {
  min-width: 0;
  padding: 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.history-item.user-item {
  width: fit-content;
  max-width: 90%;
  justify-self: end;
  background: var(--el-fill-color-light);
}

.history-item header {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: space-between;
  margin-bottom: 10px;
}

.history-item time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.message-text {
  margin: 0;
  line-height: 1.75;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.message-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
