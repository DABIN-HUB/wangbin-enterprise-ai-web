<template>
  <el-table :data="rows" :empty-text="emptyText">
    <el-table-column v-if="kind === 'trend'" label="日期" prop="date" width="122" />
    <template v-else>
      <el-table-column label="模型快照" prop="model" min-width="170" show-overflow-tooltip />
      <el-table-column label="平台" prop="platform" min-width="120" show-overflow-tooltip />
      <el-table-column label="模型 ID" min-width="130"
        ><template #default="{ row }">{{ idText(row.modelId) }}</template></el-table-column
      >
      <el-table-column label="供应商 ID" min-width="130"
        ><template #default="{ row }">{{ idText(row.providerId) }}</template></el-table-column
      >
    </template>
    <el-table-column v-for="field in counts" :key="field.key" :label="field.label" min-width="110"
      ><template #default="{ row }">{{ countText(row[field.key]) }}</template></el-table-column
    >
    <el-table-column v-for="field in tokens" :key="field.key" :label="field.label" min-width="215"
      ><template #default="{ row }">{{
        tokenText(row[field.key], row[field.known], row.usageRequestCount)
      }}</template></el-table-column
    >
  </el-table>
</template>
<script setup lang="ts">
import type { AiUsageTrendVO, AiUsageModelVO } from '@/api/enterprise-ai/usage'
import { countText, idText, tokenText } from '../operations/opsUi'
defineProps<{
  rows: (AiUsageTrendVO | AiUsageModelVO)[]
  emptyText: string
  kind: 'trend' | 'model'
}>()
const counts = [
  { key: 'requestCount', label: '请求数' },
  { key: 'modelCallCount', label: '模型调用次数' },
  { key: 'runningCount', label: '处理中' },
  { key: 'successCount', label: '成功' },
  { key: 'failureCount', label: '失败' },
  { key: 'cancelCount', label: '取消' }
] as const
const tokens = [
  { key: 'inputTokens', known: 'inputKnownRequests', label: '输入 Token' },
  { key: 'outputTokens', known: 'outputKnownRequests', label: '输出 Token' },
  { key: 'totalTokens', known: 'totalKnownRequests', label: '合计 Token' }
] as const
</script>
