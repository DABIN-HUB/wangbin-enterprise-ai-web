<template>
  <el-drawer
    :model-value="true"
    title="请求日志详情"
    size="min(760px, 96vw)"
    @update:model-value="close"
  >
    <p v-if="detail.loading" role="status">正在读取请求详情…</p>
    <el-alert v-else-if="detail.error" :title="detail.error" type="error" :closable="false" />
    <template v-else-if="detail.data">
      <el-descriptions :column="1" border>
        <el-descriptions-item v-for="field in fields" :key="field.label" :label="field.label">{{
          field.value
        }}</el-descriptions-item>
      </el-descriptions>
      <h3 class="mt-20px">处理阶段</h3>
      <el-table :data="detail.data.stages ?? []" empty-text="暂无合法阶段记录">
        <el-table-column label="阶段" min-width="130"
          ><template #default="{ row }">{{
            stageLabels[row.stage] ?? '未知'
          }}</template></el-table-column
        >
        <el-table-column label="状态" min-width="100"
          ><template #default="{ row }">{{
            stageStatuses[row.status] ?? '未知'
          }}</template></el-table-column
        >
        <el-table-column label="耗时 (ms)" min-width="110"
          ><template #default="{ row }">{{ countText(row.durationMs) }}</template></el-table-column
        >
        <el-table-column label="已记录数量" min-width="120"
          ><template #default="{ row }">{{ countText(row.safeCount) }}</template></el-table-column
        >
      </el-table>
    </template>
  </el-drawer>
</template>
<script setup lang="ts">
import { getRequestLog, type AiRequestLogRespVO } from '@/api/enterprise-ai/requestlog'
import { idKey } from '../workbenchUi'
import { countText, idText, requestStatus, timeText, useOpsRead } from '../operations/opsUi'
const props = defineProps<{ id: string; current: () => boolean }>()
const emit = defineEmits<{ close: [] }>()
const detail = reactive(useOpsRead<AiRequestLogRespVO>())
const stageLabels: Record<string, string> = {
  START: '开始',
  INTENT: '理解问题',
  SCOPE: '范围确认',
  RETRIEVAL: '知识检索',
  EVIDENCE: '证据整理',
  TOOL: '工具调用',
  GENERATING: '生成回答'
}
const stageStatuses: Record<string, string> = {
  RUNNING: '进行中',
  DONE: '完成',
  SKIPPED: '跳过',
  FAILED: '失败'
}
const fields = computed(() => {
  const r = detail.data
  if (!r) return []
  return [
    { label: '日志 ID', value: idText(r.id) },
    { label: '请求编号', value: r.requestId },
    { label: '请求状态', value: requestStatus(r.status) },
    { label: '员工 ID', value: idText(r.userId) },
    { label: '部门 ID', value: idText(r.ownerDeptId) },
    { label: '助手 ID', value: idText(r.agentId) },
    { label: '会话 ID', value: idText(r.sessionId) },
    { label: '供应商 ID', value: idText(r.providerId) },
    { label: '模型 ID', value: idText(r.modelId) },
    { label: '模型', value: r.model || '-' },
    { label: '平台', value: r.platform || '-' },
    { label: '开始时间', value: timeText(r.beginTime) },
    { label: '结束时间', value: timeText(r.endTime) },
    { label: '耗时 (ms)', value: countText(r.duration) },
    { label: '模型调用次数', value: countText(r.modelCallCount) },
    { label: '输入 Token', value: countText(r.inputTokens) },
    { label: '输出 Token', value: countText(r.outputTokens) },
    { label: '合计 Token', value: countText(r.totalTokens) },
    { label: '缓存读取输入 Token', value: countText(r.cacheReadInputTokens) },
    { label: '错误类型', value: r.errorCode || '-' }
  ]
})
const close = (open: boolean) => {
  if (!open) {
    detail.clear()
    emit('close')
  }
}
onMounted(() => {
  const id = props.id
  void detail.run(
    () => props.current() && props.id === id,
    async (signal) => {
      const row = await getRequestLog(id, signal)
      if (idKey(row?.id) !== id) throw new Error('invalid detail')
      return row
    },
    '请求详情读取失败，请关闭后重试。'
  )
})
onBeforeUnmount(detail.clear)
onDeactivated(detail.clear)
</script>
