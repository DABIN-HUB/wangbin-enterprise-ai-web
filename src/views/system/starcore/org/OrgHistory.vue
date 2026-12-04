<template>
  <Dialog
    :model-value="true"
    title="目录变更历史"
    width="min(960px, 94vw)"
    @update:model-value="emit('close')"
  >
    <p class="mt-0 break-all"
      ><strong>{{ row.name }}</strong> · {{ row.id }}</p
    >
    <el-alert v-if="error" type="error" :closable="false" :title="error" />
    <el-button v-if="error" class="mt-2" @click="load">重新读取历史</el-button>
    <el-table
      v-else
      v-loading="loading"
      :data="data?.list ?? []"
      :empty-text="loading ? '读取中…' : '暂无变更历史'"
    >
      <el-table-column prop="changedAt" label="变更时间" min-width="180" />
      <el-table-column label="操作" width="110">
        <template #default="{ row: item }">{{
          actions[item.action as OrgHistoryRow['action']]
        }}</template>
      </el-table-column>
      <el-table-column label="原主集团 ID" min-width="170"
        ><template #default="{ row: item }">{{
          item.fromGroupId ?? '-'
        }}</template></el-table-column
      >
      <el-table-column label="新主集团 ID" min-width="170"
        ><template #default="{ row: item }">{{ item.toGroupId ?? '-' }}</template></el-table-column
      >
      <el-table-column label="原因" min-width="180"
        ><template #default="{ row: item }">{{ item.reason || '-' }}</template></el-table-column
      >
    </el-table>
    <Pagination
      v-if="data"
      v-model:page="pageNo"
      v-model:limit="pageSize"
      :total="data.total"
      @pagination="load"
    />
  </Dialog>
</template>
<script setup lang="ts">
import { getHistory, type OrgHistoryRow, type OrgRow } from '@/api/system/starcore/org'
import { useDirectoryRead } from './directoryState'

const props = defineProps<{ row: OrgRow }>()
const emit = defineEmits<{ close: [] }>()
const actions: Record<OrgHistoryRow['action'], string> = {
  CREATE: '创建',
  AFFILIATION: '调整归属',
  DISABLE: '停用'
}
const pageNo = ref(1)
const pageSize = ref(10)
const { data, loading, error, load } = useDirectoryRead(() =>
  getHistory({ id: props.row.id, pageNo: pageNo.value, pageSize: pageSize.value })
)
onMounted(load)
</script>
