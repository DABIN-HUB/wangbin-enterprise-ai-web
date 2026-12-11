<template>
  <ContentWrap title="会话运营">
    <el-empty v-if="!permitted" description="暂无会话运营查询权限" />
    <OpsFilters v-else kind="session" :applied="applied" @search="search" />
  </ContentWrap>
  <ContentWrap v-if="permitted" title="会话记录">
    <p class="text-12px text-[var(--el-text-color-secondary)]"
      >已提交：{{
        applied.timeRange?.join(' 至 ')
      }}。仅运营元数据，不提供员工会话标题、问答正文或来源。</p
    >
    <el-alert v-if="list.error" :title="list.error" type="error" :closable="false" />
    <el-table v-loading="list.loading" :data="list.data?.list ?? []" row-key="id">
      <el-table-column
        v-for="field in ids"
        :key="field.key"
        :label="field.label"
        min-width="140"
        show-overflow-tooltip
        ><template #default="{ row }">{{ idText(row[field.key]) }}</template></el-table-column
      >
      <el-table-column label="创建时间" min-width="176"
        ><template #default="{ row }">{{ timeText(row.createTime) }}</template></el-table-column
      >
      <el-table-column label="更新时间" min-width="176"
        ><template #default="{ row }">{{ timeText(row.updateTime) }}</template></el-table-column
      >
      <el-table-column label="操作" width="90" fixed="right"
        ><template #default="{ row }"
          ><el-button link type="primary" @click="open(row)">状态详情</el-button></template
        ></el-table-column
      >
      <template #empty>{{
        list.loading
          ? '正在读取…'
          : list.error
            ? '会话记录不可用'
            : list.data
              ? '暂无会话记录'
              : '请查询'
      }}</template>
    </el-table>
    <OpsPager v-if="list.data" :total="list.data.total" :page="page" @change="changePage" />
    <SessionDetail
      v-if="selected"
      :key="selected"
      :id="selected"
      :current="detailCurrent"
      @close="selected = ''"
    />
  </ContentWrap>
</template>
<script setup lang="ts">
import { getSessionOpsPage, type AiSessionOpsRespVO } from '@/api/enterprise-ai/session'
import { idKey } from '../../workbenchUi'
import { idText, timeText } from '../../operations/opsUi'
import { useOpsDashboard } from '../../operations/useOpsDashboard'
import OpsFilters from '../../operations/OpsFilters.vue'
import OpsPager from '../../operations/OpsPager.vue'
import SessionDetail from './SessionDetail.vue'
defineOptions({ name: 'EnterpriseAiSessionManager' })
const selected = ref('')
const ids = [
  { key: 'id', label: '会话 ID' },
  { key: 'agentId', label: '助手 ID' },
  { key: 'userId', label: '员工 ID' },
  { key: 'ownerDeptId', label: '部门 ID' },
  { key: 'modelId', label: '模型 ID' }
] as const
const { list, page, applied, permitted, current, search, changePage } =
  useOpsDashboard<AiSessionOpsRespVO>(
    'enterprise-ai:session:query',
    'EnterpriseAiSessionManager',
    getSessionOpsPage,
    (row) => !!idKey(row?.id),
    undefined,
    undefined,
    () => {
      selected.value = ''
    }
  )
const open = (row: AiSessionOpsRespVO) => {
  if (current() && list.data?.list.includes(row)) selected.value = idKey(row.id)
}
const detailCurrent = () =>
  current() && !!selected.value && !!list.data?.list.some((row) => idKey(row.id) === selected.value)
</script>
