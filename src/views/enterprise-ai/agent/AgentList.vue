<template>
  <ContentWrap>
    <el-empty v-if="!canQuery" description="暂无助手查询权限" />
    <template v-else>
      <el-radio-group v-model="scope" class="mb-14px" :disabled="acting">
        <el-radio-button value="all">全部可管理</el-radio-button>
        <el-radio-button value="my">我的助手</el-radio-button>
      </el-radio-group>
      <el-form :model="query" inline class="-mb-15px" :disabled="acting" @submit.prevent="search">
        <el-form-item label="名称"
          ><el-input
            v-model="query.name"
            maxlength="64"
            clearable
            placeholder="助手名称"
            class="!w-200px"
        /></el-form-item>
        <el-form-item label="分类"
          ><el-input
            v-model="query.category"
            maxlength="64"
            clearable
            placeholder="助手分类"
            class="!w-160px"
        /></el-form-item>
        <el-form-item label="归属部门">
          <el-tree-select
            v-model="query.ownerDeptId"
            :data="departmentTree"
            :props="defaultProps"
            :loading="departmentLoading"
            check-strictly
            filterable
            clearable
            placeholder="全部部门"
            class="!w-200px"
          />
        </el-form-item>
        <el-form-item label="启用状态">
          <el-select v-model="query.status" clearable placeholder="全部状态" class="!w-120px">
            <el-option label="已发布" :value="0" /><el-option label="停用" :value="1" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button native-type="submit"><Icon icon="ep:search" class="mr-5px" />搜索</el-button>
          <el-button @click="reset"><Icon icon="ep:refresh" class="mr-5px" />重置</el-button>
          <el-button v-if="canCreate" type="primary" plain @click="openCreate"
            ><Icon icon="ep:plus" class="mr-5px" />新增助手</el-button
          >
        </el-form-item>
      </el-form>
      <el-alert
        v-if="departmentError"
        :title="departmentError"
        type="warning"
        show-icon
        :closable="false"
        class="mt-12px"
      />
    </template>
  </ContentWrap>
  <ContentWrap v-if="canQuery">
    <p class="agent-secondary mt-0 mb-12px"
      >新助手默认停用。发布与使用授权相互独立；发布不会授予知识库或 Tools 权限。</p
    >
    <div class="flex flex-wrap gap-8px mb-12px">
      <ProductLink entry="model" :disabled="acting" />
      <ProductLink entry="knowledge" :disabled="acting" />
      <ProductLink entry="grant" :disabled="acting" />
      <ProductLink entry="workbench" label="前往问答并选择可用助手" :disabled="acting" />
    </div>
    <el-alert
      v-if="error"
      :title="error"
      type="error"
      show-icon
      :closable="false"
      class="mb-12px"
    />
    <el-alert
      v-if="actionError"
      :title="actionError"
      type="warning"
      show-icon
      :closable="false"
      class="mb-12px"
    />
    <el-table v-loading="loading" :data="rows" row-key="id">
      <el-table-column label="助手名称" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">
          <div class="font-medium truncate" :title="row.name">{{ row.name }}</div>
          <div v-if="row.description" class="agent-secondary truncate" :title="row.description">{{
            row.description
          }}</div>
        </template>
      </el-table-column>
      <el-table-column label="分类" prop="category" min-width="110" show-overflow-tooltip>
        <template #default="{ row }">{{ row.category || '-' }}</template>
      </el-table-column>
      <el-table-column label="归属 / 负责人" min-width="145">
        <template #default="{ row }">
          <div class="truncate" :title="row.ownerDeptName">{{
            row.ownerDeptName || row.ownerDeptId || '-'
          }}</div>
          <div class="agent-secondary truncate" :title="row.userName">{{
            row.userName || row.userId || '-'
          }}</div>
        </template>
      </el-table-column>
      <el-table-column label="模型 / 供应商" min-width="190">
        <template #default="{ row }">
          <div class="truncate" :title="row.modelName">{{
            row.modelName || row.modelId || '-'
          }}</div>
          <div class="agent-secondary truncate" :title="row.providerName">{{
            row.providerName || row.providerId || '-'
          }}</div>
          <el-tag
            size="small"
            :type="
              row.modelAvailable === true
                ? 'success'
                : row.modelAvailable === false
                  ? 'warning'
                  : 'info'
            "
            :title="row.modelUnavailableReason || undefined"
            >{{
              row.modelAvailable === true
                ? '模型配置可用'
                : row.modelAvailable === false
                  ? '模型不可用'
                  : '模型状态未知'
            }}</el-tag
          >
          <div
            v-if="row.modelUnavailableReason"
            class="agent-secondary truncate"
            :title="row.modelUnavailableReason"
            >{{ row.modelUnavailableReason }}</div
          >
        </template>
      </el-table-column>
      <el-table-column label="回答模式" min-width="125">
        <template #default="{ row }">{{ answerModeLabel(row.answerMode) }}</template>
      </el-table-column>
      <el-table-column label="发布状态" min-width="165">
        <template #default="{ row }">
          <el-tag :type="agentStatus(row).type" size="small">{{ agentStatus(row).label }}</el-tag>
          <div
            v-if="row.publishUnavailableReason"
            class="agent-secondary"
            :title="row.publishUnavailableReason"
            >{{ row.publishUnavailableReason }}</div
          >
        </template>
      </el-table-column>
      <el-table-column label="更新时间" min-width="170">
        <template #default="{ row }">{{ formatNullableDate(row.updateTime) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="225" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="canUpdate && manageable(row) && row.canUpdate === true"
            type="primary"
            link
            :disabled="acting"
            @click="openEdit(row)"
            >编辑</el-button
          >
          <el-button
            v-if="canUpdate && manageable(row) && row.canPublish === true && row.status === 1"
            type="primary"
            link
            :disabled="acting"
            @click="operate(row, 'publish')"
            >发布</el-button
          >
          <el-button
            v-if="canGrant && row.canGrant === true"
            type="primary"
            link
            :disabled="acting"
            @click="openGrant(row)"
            >授权</el-button
          >
          <el-button
            v-if="canUpdate && manageable(row) && row.canDisable === true && row.status === 0"
            type="danger"
            link
            :disabled="acting"
            @click="operate(row, 'disable')"
            >停用</el-button
          >
          <el-button
            v-if="canDelete && manageable(row) && row.canDelete === true"
            type="danger"
            link
            :disabled="acting"
            @click="operate(row, 'delete')"
            >删除</el-button
          >
        </template>
      </el-table-column>
      <template #empty>{{
        loading
          ? '正在读取助手…'
          : error
            ? '读取失败，请重新搜索'
            : ready
              ? '暂无助手'
              : '请搜索助手'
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
  <AgentForm ref="formRef" @success="search" @reconcile="load" />
  <ResourceGrantDialog ref="grantRef" @success="load" @reconcile="load" />
</template>

<script setup lang="ts">
import {
  getAgentPage,
  getMyAgentPage,
  deleteMyAgent,
  updateAgentStatus,
  type AiAgentPageReq,
  type AiAgentVO
} from '@/api/enterprise-ai/agent'
import type { AiCommonStatus, AiId } from '@/api/enterprise-ai/common/types'
import { getSimpleDeptList, type DeptVO } from '@/api/system/dept'
import { useUserStoreWithOut } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import { defaultProps, handleTree } from '@/utils/tree'
import { formatNullableDate } from '@/utils/formatTime'
import AgentForm from './AgentForm.vue'
import ProductLink from '../components/ProductLink.vue'
import ResourceGrantDialog from '../permission/ResourceGrantDialog.vue'
import { captureAiSession, isCurrentAiSession } from '../sessionContext'
import { agentStatus, answerModeLabel, manageable, validId } from './agentUi'

defineOptions({ name: 'EnterpriseAiAgentList' })
const props = defineProps<{ initialScope: 'all' | 'my' }>()
const message = useMessage()
const userStore = useUserStoreWithOut()
const scope = ref(props.initialScope)
const canQuery = computed(() => checkPermi(['enterprise-ai:agent:query']))
const canCreate = computed(() => checkPermi(['enterprise-ai:agent:create']))
const canUpdate = computed(() => checkPermi(['enterprise-ai:agent:update']))
const canDelete = computed(() => checkPermi(['enterprise-ai:agent:delete']))
const canGrant = computed(() => checkPermi(['enterprise-ai:agent:grant']))
const query = reactive({
  pageNo: 1,
  pageSize: 10,
  name: '',
  category: '',
  ownerDeptId: undefined as AiId | undefined,
  status: undefined as AiCommonStatus | undefined
})
const rows = ref<AiAgentVO[]>([])
const total = ref(0)
const ready = ref(false)
const loading = ref(false)
const error = ref('')
const actionError = ref('')
const acting = ref(false)
const formRef = ref<InstanceType<typeof AgentForm>>()
const grantRef = ref<InstanceType<typeof ResourceGrantDialog>>()
const departments = ref<DeptVO[]>([])
const departmentTree = computed(() => handleTree(departments.value.map((dept) => ({ ...dept }))))
const departmentLoading = ref(false)
const departmentError = ref('')
let active = false
let context = captureAiSession()
let generation = 0
let deptGeneration = 0
const pageActive = () => active && canQuery.value && isCurrentAiSession(context)
const clearRows = () => {
  ++generation
  rows.value = []
  total.value = 0
  ready.value = false
  loading.value = false
  error.value = ''
}
const clearDepartments = () => {
  ++deptGeneration
  departments.value = []
  departmentLoading.value = false
  departmentError.value = ''
}
const loadDepartments = async () => {
  clearDepartments()
  if (!pageActive()) return
  const ticket = deptGeneration
  const current = () => ticket === deptGeneration && pageActive()
  departmentLoading.value = true
  try {
    const result = await getSimpleDeptList()
    if (!Array.isArray(result)) throw new Error('invalid department directory')
    if (current()) departments.value = result
  } catch {
    if (current()) departmentError.value = '部门目录读取失败，请搜索重试。'
  } finally {
    if (ticket === deptGeneration) departmentLoading.value = false
  }
}
const load = async () => {
  clearRows()
  if (!pageActive()) return
  const ticket = generation
  const targetScope = scope.value
  const params: AiAgentPageReq = {
    pageNo: query.pageNo,
    pageSize: query.pageSize,
    name: query.name.trim() || undefined,
    category: query.category.trim() || undefined,
    ownerDeptId: validId(query.ownerDeptId) ? query.ownerDeptId : undefined,
    status: query.status === 0 || query.status === 1 ? query.status : undefined
  }
  const current = () => ticket === generation && pageActive() && targetScope === scope.value
  loading.value = true
  try {
    const result = await (targetScope === 'my' ? getMyAgentPage(params) : getAgentPage(params))
    if (!current()) return
    if (
      !Array.isArray(result.list) ||
      !Number.isSafeInteger(result.total) ||
      result.total < result.list.length ||
      !result.list.every(manageable)
    )
      throw new Error('invalid agent page')
    const lastPage = Math.max(1, Math.ceil(result.total / params.pageSize))
    if (params.pageNo > lastPage) {
      query.pageNo = lastPage
      await load()
      return
    }
    rows.value = result.list
    total.value = result.total
    ready.value = true
  } catch {
    if (current()) error.value = '助手列表读取失败，请重新搜索。'
  } finally {
    if (ticket === generation) loading.value = false
  }
}
const search = () => {
  query.pageNo = 1
  actionError.value = ''
  if (departmentError.value) void loadDepartments()
  void load()
}
const reset = () => {
  query.name = ''
  query.category = ''
  query.ownerDeptId = undefined
  query.status = undefined
  search()
}
const currentRow = (row: AiAgentVO) =>
  pageActive() && ready.value && rows.value.includes(row) && manageable(row)
const openCreate = () => {
  if (pageActive() && canCreate.value && !acting.value) void formRef.value?.open('create')
}
const openEdit = (row: AiAgentVO) => {
  if (currentRow(row) && canUpdate.value && row.canUpdate === true && !acting.value)
    void formRef.value?.open('update', row.id)
}
const openGrant = (row: AiAgentVO) => {
  if (!currentRow(row) || !canGrant.value || row.canGrant !== true || acting.value) return
  grantRef.value?.open({ resourceType: 'AGENT', id: row.id, name: row.name })
}
const operate = async (row: AiAgentVO, operation: 'publish' | 'disable' | 'delete') => {
  const allowed = () =>
    currentRow(row) &&
    (operation === 'publish'
      ? canUpdate.value && row.canPublish === true && row.status === 1
      : operation === 'disable'
        ? canUpdate.value && row.canDisable === true && row.status === 0
        : canDelete.value && row.canDelete === true)
  if (!allowed() || acting.value) return
  const ticket = generation
  const targetContext = context
  const { id, revision, name } = row
  const label = operation === 'publish' ? '发布' : operation === 'disable' ? '停用' : '删除'
  acting.value = true
  actionError.value = ''
  try {
    try {
      await message.confirm(
        operation === 'publish'
          ? `确认发布「${name}」？具有助手使用功能权限及有效使用授权的员工可在可用助手目录中看到该助手。发布不会授予知识库或 Tools 权限。`
          : operation === 'disable'
            ? `确认停用「${name}」？停用后不再出现在员工可用助手目录中，保留已有授权及历史记录。`
            : `确认删除「${name}」？此操作将停用并删除助手、关闭其授权及知识库和 Tools 关联，保留历史会话及日志，不删除模型或知识库。`
      )
    } catch {
      return
    }
    if (ticket !== generation || !allowed() || !isCurrentAiSession(targetContext)) return
    const current = () => ticket === generation && pageActive() && isCurrentAiSession(targetContext)
    try {
      const result = await (operation === 'delete'
        ? deleteMyAgent(id, revision)
        : updateAgentStatus(id, operation === 'publish' ? 0 : 1, revision))
      if (result !== true) throw new Error('operation not confirmed')
      if (current()) message.success(`「${name}」已${label}`)
    } catch {
      if (current()) actionError.value = `「${name}」${label}未确认，请核对最新状态后再操作。`
    }
    if (current()) await load()
  } finally {
    acting.value = false
  }
}
const invalidate = () => {
  clearRows()
  formRef.value?.close()
  grantRef.value?.close()
  actionError.value = ''
}
watch(() => [query.name, query.category, query.ownerDeptId, query.status], invalidate, {
  flush: 'sync'
})
watch(
  scope,
  () => {
    invalidate()
    search()
  },
  { flush: 'sync' }
)
watch(
  () => [
    canQuery.value,
    canCreate.value,
    canUpdate.value,
    canDelete.value,
    canGrant.value,
    userStore.getPermissions,
    userStore.getUser.id,
    userStore.getIsSetUser
  ],
  () => {
    invalidate()
    clearDepartments()
    if (pageActive()) {
      void loadDepartments()
      void load()
    }
  },
  { flush: 'sync' }
)
const activate = () => {
  if (active) return
  active = true
  context = captureAiSession()
  void loadDepartments()
  void load()
}
const deactivate = () => {
  active = false
  invalidate()
  clearDepartments()
}
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
</script>

<style scoped>
.agent-secondary {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}
</style>
