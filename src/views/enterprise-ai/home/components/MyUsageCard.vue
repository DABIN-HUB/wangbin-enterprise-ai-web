<template>
  <el-card v-if="permitted" shadow="never">
    <template #header><h2 class="m-0 text-16px font-600">我的用量</h2></template>
    <OpsFilters kind="my" :applied="applied" @search="search" />
    <p class="text-12px text-[var(--el-text-color-secondary)]"
      >已提交：{{ applied.timeRange?.join(' 至 ') }}</p
    >
    <p v-if="summary.loading" role="status">正在读取本人用量…</p>
    <el-alert v-else-if="summary.error" :title="summary.error" type="error" :closable="false" />
    <UsageSummary v-else-if="summary.data" :summary="summary.data" />
  </el-card>
</template>
<script setup lang="ts">
import { getMyUsageSummary, type AiUsageSummaryVO } from '@/api/enterprise-ai/usage'
import type { AiOpsTimeQuery } from '@/api/enterprise-ai/common/operations'
import { defaultRange, useOpsRead, useOpsScope } from '../../operations/opsUi'
import OpsFilters from '../../operations/OpsFilters.vue'
import UsageSummary from '../../operations/UsageSummary.vue'
const applied = shallowRef<AiOpsTimeQuery>({ timeRange: defaultRange() })
const summary = reactive(useOpsRead<AiUsageSummaryVO>())
const load = () => {
  const query = applied.value
  void summary.run(
    () => scope.current() && applied.value === query,
    (signal) => getMyUsageSummary(query, signal),
    '本人用量读取失败，请重新查询。'
  )
}
const scope = useOpsScope(
  'enterprise-ai:session:use',
  'EnterpriseAiHome',
  () => {
    summary.clear()
    applied.value = { timeRange: defaultRange() }
  },
  load
)
const { permitted } = scope
const search = (query: AiOpsTimeQuery) => {
  if (scope.current()) {
    applied.value = { timeRange: query.timeRange }
    load()
  }
}
</script>
