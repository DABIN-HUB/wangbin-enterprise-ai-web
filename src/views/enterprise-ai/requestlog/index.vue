<template>
  <ContentWrap title="请求日志">
    <el-empty v-if="!permitted" description="暂无请求日志查询权限" />
    <OpsFilters v-else kind="log" :applied="applied" @search="search" />
  </ContentWrap>
  <template v-if="permitted">
    <RequestLogStatistics
      :summary="statistics.data"
      :loading="statistics.loading"
      :error="statistics.error"
    />
    <ContentWrap title="请求记录">
      <p class="text-12px text-[var(--el-text-color-secondary)]"
        >已提交：{{ applied.timeRange?.join(' 至 ') }}</p
      >
      <el-alert v-if="list.error" :title="list.error" type="error" :closable="false" />
      <el-table v-loading="list.loading" :data="list.data?.list ?? []" row-key="id">
        <el-table-column label="请求编号" prop="requestId" min-width="200" show-overflow-tooltip />
        <el-table-column label="状态" width="100"
          ><template #default="{ row }"
            ><el-tag :type="requestTone(row.status)">{{
              requestStatus(row.status)
            }}</el-tag></template
          ></el-table-column
        >
        <el-table-column label="开始时间" width="176"
          ><template #default="{ row }">{{ timeText(row.beginTime) }}</template></el-table-column
        >
        <el-table-column label="模型" prop="model" min-width="150" show-overflow-tooltip />
        <el-table-column
          v-for="field in ids"
          :key="field.key"
          :label="field.label"
          min-width="130"
          show-overflow-tooltip
          ><template #default="{ row }">{{ idText(row[field.key]) }}</template></el-table-column
        >
        <el-table-column label="耗时 (ms)" min-width="112"
          ><template #default="{ row }">{{ countText(row.duration) }}</template></el-table-column
        >
        <el-table-column label="模型调用次数" min-width="120"
          ><template #default="{ row }">{{
            countText(row.modelCallCount)
          }}</template></el-table-column
        >
        <el-table-column label="合计 Token" min-width="130"
          ><template #default="{ row }">{{ countText(row.totalTokens) }}</template></el-table-column
        >
        <el-table-column label="错误类型" prop="errorCode" min-width="150" show-overflow-tooltip />
        <el-table-column label="操作" width="80" fixed="right"
          ><template #default="{ row }"
            ><el-button link type="primary" @click="open(row)">详情</el-button></template
          ></el-table-column
        >
        <template #empty>{{
          list.loading
            ? '正在读取…'
            : list.error
              ? '请求记录不可用'
              : list.data
                ? '暂无请求记录'
                : '请查询'
        }}</template>
      </el-table>
      <OpsPager v-if="list.data" :total="list.data.total" :page="page" @change="changePage" />
    </ContentWrap>
    <RequestLogDetail
      v-if="selected"
      :key="selected"
      :id="selected"
      :current="detailCurrent"
      @close="selected = ''"
    />
  </template>
</template>
<script setup lang="ts">
import {
  getRequestLogPage,
  getRequestLogStatistics,
  type AiRequestLogRespVO
} from '@/api/enterprise-ai/requestlog'
import type { AiUsageSummaryVO } from '@/api/enterprise-ai/usage'
import { idKey } from '../workbenchUi'
import {
  countText,
  idText,
  requestStatus,
  requestTone,
  timeText,
  useOpsRead
} from '../operations/opsUi'
import { useOpsDashboard } from '../operations/useOpsDashboard'
import OpsFilters from '../operations/OpsFilters.vue'
import OpsPager from '../operations/OpsPager.vue'
import RequestLogDetail from './RequestLogDetail.vue'
import RequestLogStatistics from './RequestLogStatistics.vue'
defineOptions({ name: 'EnterpriseAiRequestLog' })
const ids = [
  { key: 'agentId', label: '助手 ID' },
  { key: 'userId', label: '员工 ID' },
  { key: 'ownerDeptId', label: '部门 ID' },
  { key: 'sessionId', label: '会话 ID' }
] as const
const selected = ref('')
const statistics = reactive(useOpsRead<AiUsageSummaryVO>())
const { list, page, applied, permitted, current, search, changePage } =
  useOpsDashboard<AiRequestLogRespVO>(
    'enterprise-ai:request-log:query',
    'EnterpriseAiRequestLog',
    getRequestLogPage,
    (row) => !!idKey(row?.id),
    statistics.clear,
    (query, eligible) => {
      void statistics.run(
        eligible,
        (signal) => getRequestLogStatistics(query, signal),
        '请求统计读取失败，请重新查询。'
      )
    },
    () => {
      selected.value = ''
    }
  )
const open = (row: AiRequestLogRespVO) => {
  if (current() && list.data?.list.includes(row)) selected.value = idKey(row.id)
}
const detailCurrent = () =>
  current() && !!selected.value && !!list.data?.list.some((row) => idKey(row.id) === selected.value)
</script>
