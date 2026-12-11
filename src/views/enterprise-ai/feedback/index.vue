<template>
  <ContentWrap title="用户反馈">
    <el-empty v-if="!permitted" description="暂无反馈查询权限" />
    <OpsFilters v-else kind="feedback" :applied="applied" @search="search" />
  </ContentWrap>
  <template v-if="permitted">
    <ContentWrap title="评价汇总（已提交条件）">
      <p v-if="statistics.loading" role="status">正在读取评价汇总…</p>
      <el-alert
        v-else-if="statistics.error"
        :title="statistics.error"
        type="error"
        :closable="false"
      />
      <el-descriptions v-else-if="statistics.data" :column="1" border>
        <el-descriptions-item label="有效评价数">{{
          countText(statistics.data.feedbackCount)
        }}</el-descriptions-item>
        <el-descriptions-item label="点赞">{{
          countText(statistics.data.likeCount)
        }}</el-descriptions-item>
        <el-descriptions-item label="点踩">{{
          countText(statistics.data.dislikeCount)
        }}</el-descriptions-item>
      </el-descriptions>
    </ContentWrap>
    <ContentWrap title="评价记录">
      <p class="text-12px text-[var(--el-text-color-secondary)]"
        >已提交：{{
          applied.timeRange?.join(' 至 ')
        }}。意见仅在当前运营阅读权限允许时展示，不提供原回答访问。</p
      >
      <el-alert v-if="list.error" :title="list.error" type="error" :closable="false" />
      <el-table v-loading="list.loading" :data="list.data?.list ?? []" row-key="id">
        <el-table-column label="评价" width="100"
          ><template #default="{ row }"
            ><el-tag :type="row.feedbackType === 'LIKE' ? 'success' : 'warning'">{{
              row.feedbackType === 'LIKE' ? '点赞' : '点踩'
            }}</el-tag></template
          ></el-table-column
        >
        <el-table-column label="补充意见" min-width="280"
          ><template #default="{ row }"
            ><div class="feedback-comment">{{
              row.commentAccessStatus === 'AVAILABLE'
                ? row.comment || '未填写'
                : '当前权限不可查看意见'
            }}</div></template
          ></el-table-column
        >
        <el-table-column label="更新时间" min-width="176"
          ><template #default="{ row }">{{ timeText(row.updateTime) }}</template></el-table-column
        >
        <el-table-column label="创建时间" min-width="176"
          ><template #default="{ row }">{{ timeText(row.createTime) }}</template></el-table-column
        >
        <el-table-column
          v-for="field in ids"
          :key="field.key"
          :label="field.label"
          min-width="140"
          show-overflow-tooltip
          ><template #default="{ row }">{{ idText(row[field.key]) }}</template></el-table-column
        >
        <template #empty>{{
          list.loading
            ? '正在读取…'
            : list.error
              ? '评价列表不可用'
              : list.data
                ? '暂无评价'
                : '请查询'
        }}</template>
      </el-table>
      <OpsPager v-if="list.data" :total="list.data.total" :page="page" @change="changePage" />
    </ContentWrap>
  </template>
</template>
<script setup lang="ts">
import {
  getFeedbackPage,
  getFeedbackStatistics,
  type AiFeedbackOpsRespVO,
  type AiFeedbackStatisticsVO
} from '@/api/enterprise-ai/feedback'
import { idKey } from '../workbenchUi'
import { countText, idText, timeText, useOpsRead } from '../operations/opsUi'
import { useOpsDashboard } from '../operations/useOpsDashboard'
import OpsFilters from '../operations/OpsFilters.vue'
import OpsPager from '../operations/OpsPager.vue'
defineOptions({ name: 'EnterpriseAiFeedback' })
const statistics = reactive(useOpsRead<AiFeedbackStatisticsVO>())
const ids = [
  { key: 'agentId', label: '助手 ID' },
  { key: 'userId', label: '员工 ID' },
  { key: 'ownerDeptId', label: '部门 ID' },
  { key: 'sessionId', label: '会话 ID' },
  { key: 'messageId', label: '消息 ID' }
] as const
const { list, page, applied, permitted, search, changePage } = useOpsDashboard<AiFeedbackOpsRespVO>(
  'enterprise-ai:feedback:query',
  'EnterpriseAiFeedback',
  getFeedbackPage,
  (row) =>
    !!idKey(row?.id) &&
    (row.feedbackType === 'LIKE' || row.feedbackType === 'DISLIKE') &&
    (row.commentAccessStatus === 'AVAILABLE' || row.commentAccessStatus === 'RESTRICTED'),
  statistics.clear,
  (query, eligible) => {
    void statistics.run(
      eligible,
      (signal) => getFeedbackStatistics(query, signal),
      '评价汇总读取失败，请重新查询。'
    )
  }
)
</script>
<style scoped>
.feedback-comment {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
