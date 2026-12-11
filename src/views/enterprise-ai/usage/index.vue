<template>
  <ContentWrap title="用量统计">
    <el-empty v-if="!permitted" description="暂无用量查询权限" />
    <OpsFilters v-else kind="usage" :applied="applied" @search="search" />
  </ContentWrap>
  <template v-if="permitted">
    <ContentWrap title="用量汇总（已提交条件）">
      <p class="text-12px text-[var(--el-text-color-secondary)]">{{
        applied.timeRange?.join(' 至 ')
      }}</p>
      <p v-if="summary.loading" role="status">正在读取用量汇总…</p>
      <el-alert v-else-if="summary.error" :title="summary.error" type="error" :closable="false" />
      <UsageSummary v-else-if="summary.data" :summary="summary.data" />
    </ContentWrap>
    <ContentWrap title="每日用量趋势">
      <p class="text-12px text-[var(--el-text-color-secondary)]"
        >按服务端自然日聚合，仅展示服务端实际返回的日期；Token 覆盖为已知请求数 /
        尝试调用请求数。</p
      >
      <el-alert v-if="trend.error" :title="trend.error" type="error" :closable="false" />
      <UsageTable
        v-loading="trend.loading"
        :rows="trend.data ?? []"
        :empty-text="trend.loading ? '正在读取…' : trend.error ? '趋势不可用' : '暂无每日记录'"
        kind="trend"
      />
    </ContentWrap>
    <ContentWrap title="历史模型用量">
      <el-alert v-if="list.error" :title="list.error" type="error" :closable="false" />
      <UsageTable
        v-loading="list.loading"
        :rows="list.data?.list ?? []"
        :empty-text="list.loading ? '正在读取…' : list.error ? '模型用量不可用' : '暂无模型记录'"
        kind="model"
      />
      <OpsPager v-if="list.data" :total="list.data.total" :page="page" @change="changePage" />
    </ContentWrap>
  </template>
</template>
<script setup lang="ts">
import {
  getUsageSummary,
  getUsageTrend,
  getUsagePage,
  type AiUsageSummaryVO,
  type AiUsageTrendVO,
  type AiUsageModelVO
} from '@/api/enterprise-ai/usage'
import { useOpsRead } from '../operations/opsUi'
import { useOpsDashboard } from '../operations/useOpsDashboard'
import OpsFilters from '../operations/OpsFilters.vue'
import OpsPager from '../operations/OpsPager.vue'
import UsageSummary from '../operations/UsageSummary.vue'
import UsageTable from './UsageTable.vue'
import { idKey } from '../workbenchUi'
defineOptions({ name: 'EnterpriseAiUsage' })
const summary = reactive(useOpsRead<AiUsageSummaryVO>())
const trend = reactive(useOpsRead<AiUsageTrendVO[]>())
const { list, page, applied, permitted, search, changePage } = useOpsDashboard<AiUsageModelVO>(
  'enterprise-ai:usage:query',
  'EnterpriseAiUsage',
  getUsagePage,
  (row) => !!idKey(row?.modelId),
  () => {
    summary.clear()
    trend.clear()
  },
  (query, eligible) => {
    void summary.run(
      eligible,
      (signal) => getUsageSummary(query, signal),
      '用量汇总读取失败，请重新查询。'
    )
    void trend.run(
      eligible,
      async (signal) => {
        const rows = await getUsageTrend(query, signal)
        if (
          !Array.isArray(rows) ||
          rows.length > 94 ||
          !rows.every((row) => /^\d{4}-\d{2}-\d{2}$/.test(row?.date))
        )
          throw new Error('invalid trend')
        return rows
      },
      '用量趋势读取失败，请重新查询。'
    )
  }
)
</script>
