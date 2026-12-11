<template>
  <ContentWrap>
    <el-empty v-if="!availableTabs.length" description="暂无资源授权管理权限" />
    <template v-else>
      <el-tabs v-model="resourceType">
        <el-tab-pane
          v-for="type in availableTabs"
          :key="type"
          :label="AI_GRANT_RESOURCE_LABELS[type]"
          :name="type"
        />
      </el-tabs>
      <p v-if="resourceType === 'KNOWLEDGE'" class="mb-12px text-[var(--el-text-color-secondary)]">
        知识库可按企业全员、部门、角色或用户共享指定动作。此处仅展示当前可授权的资源，不代表拥有库管理权限。
      </p>
      <p v-else-if="resourceType === 'AGENT'" class="mb-12px text-[var(--el-text-color-secondary)]">
        按企业全员、部门、角色或用户分别授予使用、管理及授权动作。停用助手也可管理授权；发布不自动共享助手或关联资源。
      </p>
      <p v-else-if="resourceType === 'TOOL'" class="mb-12px text-[var(--el-text-color-secondary)]">
        仅为本企业已登记的代码工具授予
        USE（使用）权限。停用工具仍可授权；实际使用还需功能权限、助手关联及工具业务权限，不自动授予工具管理权限。
      </p>
      <el-form :inline="true" :model="query" class="-mb-15px" @submit.prevent="search">
        <el-form-item label="资源名称">
          <el-input v-model="query.name" class="!w-240px" clearable placeholder="请输入名称" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" class="!w-160px" clearable placeholder="全部状态">
            <el-option :label="resourceType === 'AGENT' ? '已发布' : '启用'" :value="0" />
            <el-option label="停用" :value="1" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button native-type="submit"><Icon icon="ep:search" class="mr-5px" />搜索</el-button>
          <el-button @click="reset"><Icon icon="ep:refresh" class="mr-5px" />重置</el-button>
        </el-form-item>
      </el-form>
    </template>
  </ContentWrap>
  <ContentWrap v-if="availableTabs.length">
    <el-alert
      v-if="error"
      :title="error"
      type="error"
      show-icon
      :closable="false"
      class="mb-12px"
    />
    <el-table v-loading="loading" :data="rows" row-key="id">
      <el-table-column label="名称" prop="name" min-width="180" show-overflow-tooltip />
      <el-table-column label="资源编号" prop="id" min-width="160" show-overflow-tooltip />
      <el-table-column
        v-if="resourceType !== 'TOOL'"
        label="所属部门"
        min-width="140"
        show-overflow-tooltip
      >
        <template #default="{ row }">{{ row.ownerDeptName || row.ownerDeptId || '-' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.status === 0 ? 'success' : 'info'">{{
            row.status === 0
              ? resourceType === 'AGENT'
                ? '已发布'
                : '启用'
              : row.status === 1
                ? '停用'
                : '未知'
          }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="100">
        <template #default="{ row }">
          <el-button v-if="canOpen(row)" link type="primary" @click="openDialog(row)"
            >授权</el-button
          >
        </template>
      </el-table-column>
      <template #empty>{{
        loading
          ? '正在读取资源…'
          : error
            ? '资源读取失败，请重新搜索'
            : ready
              ? '暂无可授权资源'
              : '请搜索资源'
      }}</template>
    </el-table>
    <Pagination
      v-if="ready"
      v-model:page="query.pageNo"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="load"
    />
  </ContentWrap>
  <ResourceGrantDialog ref="dialogRef" @success="load" @reconcile="load" />
</template>

<script setup lang="ts">
import { type AiCommonStatus, AI_GRANT_ACTIONS } from '@/api/enterprise-ai/common/types'
import {
  AI_GRANT_PERMISSIONS,
  AI_GRANT_RESOURCE_LABELS,
  getGrantResourcePage,
  type AiGrantResourceType,
  type AiGrantResourceVO
} from '@/api/enterprise-ai/permission'
import { checkPermi } from '@/utils/permission'
import { useUserStoreWithOut } from '@/store/modules/user'
import { captureAiSession, isCurrentAiSession } from '../sessionContext'
import ResourceGrantDialog from './ResourceGrantDialog.vue'

defineOptions({ name: 'EnterpriseAiPermission' })
const types: AiGrantResourceType[] = ['AGENT', 'KNOWLEDGE', 'TOOL']
const userStore = useUserStoreWithOut()
const availableTabs = computed(() =>
  types.filter((type) => checkPermi([AI_GRANT_PERMISSIONS[type]]))
)
const resourceType = ref<AiGrantResourceType | undefined>()
const query = reactive({
  pageNo: 1,
  pageSize: 10,
  name: '',
  status: undefined as AiCommonStatus | undefined
})
const rows = ref<AiGrantResourceVO[]>([])
const total = ref(0)
const loading = ref(false)
const ready = ref(false)
const error = ref('')
const dialogRef = ref<InstanceType<typeof ResourceGrantDialog>>()
let generation = 0
let active = true
let context = captureAiSession()
const pageActive = () => active && isCurrentAiSession(context)

const clear = () => {
  ++generation
  rows.value = []
  total.value = 0
  ready.value = false
  loading.value = false
  error.value = ''
}
const load = async () => {
  clear()
  const type = resourceType.value
  if (!pageActive() || !type || !availableTabs.value.includes(type)) return
  const ticket = generation
  const params = {
    resourceType: type,
    ...query,
    name: query.name.trim() || undefined,
    status: query.status === 0 || query.status === 1 ? query.status : undefined
  }
  const isCurrent = () =>
    pageActive() &&
    ticket === generation &&
    resourceType.value === type &&
    availableTabs.value.includes(type)
  loading.value = true
  try {
    const result = await getGrantResourcePage(params)
    if (!isCurrent()) return
    if (
      !Array.isArray(result.list) ||
      !Number.isSafeInteger(result.total) ||
      result.total < result.list.length
    )
      throw new Error('invalid resource page')
    if (params.pageNo > 1 && !result.list.length) {
      query.pageNo = Math.max(1, Math.ceil(result.total / params.pageSize))
      if (query.pageNo === params.pageNo) query.pageNo = 1
      await load()
      return
    }
    rows.value = result.list
    total.value = result.total
    ready.value = true
  } catch {
    if (isCurrent()) error.value = '资源列表读取失败，请重试。'
  } finally {
    if (ticket === generation) loading.value = false
  }
}
const search = () => {
  query.pageNo = 1
  void load()
}
const reset = () => {
  query.name = ''
  query.status = undefined
  search()
}
const canOpen = (row: AiGrantResourceVO) => {
  const type = resourceType.value
  return (
    pageActive() &&
    ready.value &&
    !!type &&
    availableTabs.value.includes(type) &&
    rows.value.includes(row) &&
    AI_GRANT_ACTIONS[type].some((action) => row.grantableActions?.includes(action))
  )
}
const openDialog = (row: AiGrantResourceVO) => {
  if (!resourceType.value || !canOpen(row)) return
  dialogRef.value?.open({
    resourceType: resourceType.value,
    id: row.id,
    name: row.name,
    grantableActions: [...row.grantableActions],
    canSave: row.canSave
  })
}
watch(
  () => [query.name, query.status],
  () => {
    clear()
    dialogRef.value?.close()
  },
  { flush: 'sync' }
)
watch(
  resourceType,
  () => {
    dialogRef.value?.close()
    reset()
  },
  { flush: 'sync' }
)
watch(
  availableTabs,
  (tabs) => {
    if (!resourceType.value || !tabs.includes(resourceType.value)) resourceType.value = tabs[0]
  },
  { immediate: true, flush: 'sync' }
)
watch(
  () => [userStore.getUser.id, userStore.getIsSetUser, userStore.getPermissions],
  () => {
    clear()
    dialogRef.value?.close()
    if (pageActive()) void load()
  },
  { flush: 'sync' }
)
onDeactivated(() => {
  active = false
  clear()
  dialogRef.value?.close()
})
onActivated(() => {
  if (!active) {
    active = true
    context = captureAiSession()
    void load()
  }
})
onBeforeUnmount(() => {
  active = false
  clear()
  dialogRef.value?.close()
})
</script>
