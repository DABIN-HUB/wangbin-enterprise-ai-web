<template>
  <el-dialog
    :model-value="true"
    :title="`${parseActions[action].label} · ${targets.length} 项文档`"
    width="min(780px, 94vw)"
    :close-on-click-modal="false"
    :close-on-press-escape="!busy"
    :show-close="!busy"
    @update:model-value="close"
  >
    <el-alert
      :title="parseActions[action].advice"
      :type="action === 'parse' ? 'info' : 'warning'"
      show-icon
      :closable="false"
      class="mb-12px"
    />
    <el-table :data="displayRows" row-key="id" max-height="380">
      <el-table-column label="文档名称" prop="name" min-width="180" show-overflow-tooltip />
      <el-table-column label="提交时版本" prop="version" width="100" />
      <el-table-column v-if="submitted" label="任务回执" min-width="140">
        <template #default="{ row }">
          <el-tag v-if="row.result" :type="parseTone(row.result.status)" size="small">
            {{ row.result.status === 'SUCCESS' ? '任务成功' : taskLabels[row.result.status] }}
          </el-tag>
          <span v-else>{{ busy ? '等待回执' : '未取得回执' }}</span>
          <div v-if="row.result?.taskId != null">任务 ID：{{ row.result.taskId }}</div>
        </template>
      </el-table-column>
      <el-table-column v-if="submitted" label="失败原因 / 核对提示" min-width="200">
        <template #default="{ row }">
          <div v-if="row.result?.error" class="process-detail">{{ row.result.error }}</div>
          <span v-if="row.result?.status === 'UNKNOWN'">请核对任务，勿重复提交。</span>
          <span v-else-if="row.result?.status === 'FAILED'">请核对状态及任务允许的重试方式。</span>
          <span v-else-if="row.result">请核对文档实际解析状态。</span>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column v-else label="当前解析状态" min-width="130">
        <template #default="{ row }">
          <el-tag :type="parseTone(row.parseStatus)" size="small">{{
            parseLabels[row.parseStatus]
          }}</el-tag>
        </template>
      </el-table-column>
    </el-table>
    <el-alert
      v-if="error"
      :title="error"
      type="warning"
      show-icon
      :closable="false"
      class="mt-12px"
    />
    <p v-if="results.length" role="status" class="process-detail">
      {{ summary }} 任务成功不代表解析完成；关闭后可在文档列表查看实际状态及任务。
    </p>
    <template #footer>
      <el-button :disabled="busy" @click="close(false)">{{
        submitted ? '关闭' : '取消'
      }}</el-button>
      <el-button
        v-if="!submitted"
        :type="action === 'parse' ? 'primary' : 'warning'"
        :disabled="busy"
        @click="$emit('submit')"
        >确认{{ parseActions[action].label }}</el-button
      >
      <el-button v-else-if="busy" loading disabled>正在提交并等待回执</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import type {
  AiDocumentParseAction,
  AiDocumentParseResult,
  AiDocumentVO
} from '@/api/enterprise-ai/knowledge/document'
import { parseActions, parseLabels, parseTone, taskLabels } from '../documentUi'

const props = defineProps<{
  action: AiDocumentParseAction
  targets: readonly AiDocumentVO[]
  results: AiDocumentParseResult[]
  busy: boolean
  submitted: boolean
  error: string
}>()
const emit = defineEmits<{ close: []; submit: [] }>()
const displayRows = computed(() =>
  props.targets.map((row, index) => ({ ...row, result: props.results[index] }))
)
const summary = computed(() => {
  const count = (status: AiDocumentParseResult['status']) =>
    props.results.filter((row) => row.status === status).length
  return `收到 ${props.results.length} 项回执：任务成功 ${count('SUCCESS')}，失败 ${count('FAILED')}，结果未知 ${count('UNKNOWN')}，待执行或执行中 ${count('PENDING') + count('RUNNING')}，取消 ${count('CANCELLED')}。`
})
const close = (visible: boolean) => {
  if (!visible && !props.busy) emit('close')
}
</script>

<style scoped>
.process-detail {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}
</style>
