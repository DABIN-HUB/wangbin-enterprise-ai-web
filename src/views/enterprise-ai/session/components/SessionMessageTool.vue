<template>
  <section
    v-if="accessStatus === 'AVAILABLE' && part?.partType === 'tool'"
    class="message-tool"
    aria-label="业务工具状态"
  >
    <div class="tool-heading">
      <span class="tool-title">{{ title }}</span>
      <el-tag size="small" :type="state.tone">{{ state.label }}</el-tag>
    </div>
    <p v-if="summary" class="tool-summary">{{ summary }}</p>
  </section>
</template>

<script setup lang="ts">
import type { AiToolPart, AiToolPartStatus } from '@/api/enterprise-ai/common/types'
import type { AiMessageAccessStatus } from '@/api/enterprise-ai/session/message'

defineOptions({ name: 'EnterpriseAiSessionMessageTool' })

const props = defineProps<{
  accessStatus: AiMessageAccessStatus
  part: AiToolPart
}>()

const states = {
  RUNNING: { label: '执行中', tone: 'primary' },
  SUCCESS: { label: '已完成', tone: 'success' },
  PARTIAL: { label: '部分完成', tone: 'warning' },
  NO_MATCH: { label: '无匹配资料', tone: 'info' },
  FAILED: { label: '执行失败', tone: 'danger' },
  DENIED: { label: '不可用', tone: 'warning' },
  CANCELLED: { label: '已停止', tone: 'info' },
  TIMEOUT: { label: '已超时', tone: 'warning' },
  LIMIT: { label: '已达调用限制', tone: 'warning' },
  SKIPPED: { label: '已跳过', tone: 'info' }
} as const satisfies Record<AiToolPartStatus, { label: string; tone: string }>

const state = computed(() => {
  const status = props.part?.status
  return status && Object.hasOwn(states, status)
    ? states[status]
    : { label: '状态未知', tone: 'info' as const }
})
const title = computed(() => {
  const value = props.part?.title
  return typeof value === 'string' && value.trim() && value.length <= 255 ? value : '业务工具'
})
// 失败/拒绝等状态只显示固定标签，不展示可能含内部错误的补充内容。
const summary = computed(() => {
  if (props.accessStatus !== 'AVAILABLE' || !['SUCCESS', 'PARTIAL'].includes(props.part?.status))
    return ''
  const value = props.part.summary
  return typeof value === 'string' && value.length <= 2000 ? value : ''
})
</script>

<style scoped>
.message-tool {
  min-width: 0;
  padding: 10px 12px;
  margin: 8px 0;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.tool-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.tool-title {
  min-width: 0;
  font-size: 13px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.tool-summary {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
