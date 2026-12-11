<template>
  <div class="usage-metrics">
    <div v-for="item in metrics" :key="item.label" class="metric"
      ><span>{{ item.label }}</span
      ><strong>{{ countText(item.value) }}</strong></div
    >
  </div>
  <div class="token-metrics">
    <div v-for="token in tokens" :key="token.label" class="metric"
      ><span>{{ token.label }}</span
      ><strong>{{ countText(token.value) }}</strong
      ><small>{{ coverage(token.known) }}</small></div
    >
  </div>
  <p class="mb-0 text-12px text-[var(--el-text-color-secondary)]"
    >Token 仅累计实际已知值；覆盖为该指标已知请求数 /
    实际尝试模型调用的请求数。调用次数与请求数不同。</p
  >
</template>
<script setup lang="ts">
import type { AiUsageSummaryVO } from '@/api/enterprise-ai/usage'
import { countKey, countText } from './opsUi'
const props = defineProps<{ summary: AiUsageSummaryVO }>()
const metrics = computed(() => [
  { label: '请求数', value: props.summary.requestCount },
  { label: '模型调用次数', value: props.summary.modelCallCount },
  { label: '处理中', value: props.summary.runningCount },
  { label: '成功', value: props.summary.successCount },
  { label: '失败', value: props.summary.failureCount },
  { label: '取消', value: props.summary.cancelCount }
])
const tokens = computed(() => [
  {
    label: '输入 Token',
    value: props.summary.inputTokens,
    known: props.summary.inputKnownRequests
  },
  {
    label: '输出 Token',
    value: props.summary.outputTokens,
    known: props.summary.outputKnownRequests
  },
  { label: '合计 Token', value: props.summary.totalTokens, known: props.summary.totalKnownRequests }
])
const coverage = (known: unknown) => {
  const k = countKey(known)
  const u = countKey(props.summary.usageRequestCount)
  return `${k !== undefined && u !== undefined && BigInt(k) < BigInt(u) ? '已知部分 · ' : ''}覆盖 ${k ?? '未知'}/${u ?? '未知'}`
}
</script>
<style scoped>
.usage-metrics,
.token-metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(135px, 100%), 1fr));
  gap: 10px;
}

.token-metrics {
  grid-template-columns: repeat(auto-fit, minmax(min(200px, 100%), 1fr));
  margin-top: 10px;
}

.metric {
  display: grid;
  gap: 6px;
  min-width: 0;
  padding: 12px;
  color: var(--el-text-color-secondary);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
  overflow-wrap: anywhere;
}

.metric strong {
  font-size: 20px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
}
</style>
