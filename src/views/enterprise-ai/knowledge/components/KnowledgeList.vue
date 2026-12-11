<template>
  <ContentWrap>
    <el-empty v-if="!canQuery" description="暂无知识库查询权限" />
    <template v-else>
      <el-radio-group v-model="scope" class="mb-14px" :disabled="acting">
        <el-radio-button value="all">全部可管理</el-radio-button>
        <el-radio-button value="my">我的知识库</el-radio-button>
      </el-radio-group>
      <el-form :model="query" inline class="-mb-15px" @submit.prevent="search">
        <el-form-item label="名称">
          <el-input
            v-model="query.name"
            clearable
            maxlength="100"
            placeholder="知识库名称"
            class="!w-200px"
          />
        </el-form-item>
        <el-form-item label="分类">
          <el-input
            v-model="query.category"
            clearable
            maxlength="64"
            placeholder="知识库分类"
            class="!w-160px"
          />
        </el-form-item>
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
            <el-option label="启用" :value="0" /><el-option label="停用" :value="1" />
          </el-select>
        </el-form-item>
        <el-form-item label="同步状态">
          <el-select v-model="query.syncStatus" clearable placeholder="全部状态" class="!w-130px">
            <el-option
              v-for="(label, value) in syncLabels"
              :key="value"
              :label="label"
              :value="value"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button native-type="submit"><Icon icon="ep:search" class="mr-5px" />搜索</el-button>
          <el-button @click="reset"><Icon icon="ep:refresh" class="mr-5px" />重置</el-button>
          <el-button v-if="canCreate" type="primary" plain :disabled="acting" @click="openCreate"
            ><Icon icon="ep:plus" class="mr-5px" />新增知识库</el-button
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
    <p class="knowledge-secondary mt-0 mb-12px">
      通过授权配置知识库共享范围和具体动作；跨部门管理仍受现有数据权限约束，修改归属部门不会自动共享知识库。
      <ProductLink entry="grant" label="进入授权管理" :disabled="acting" />
    </p>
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
      <el-table-column label="知识库名称" min-width="170" show-overflow-tooltip>
        <template #default="{ row }">
          <div class="truncate font-medium" :title="row.name">{{ row.name }}</div>
          <div
            v-if="row.description"
            class="knowledge-secondary truncate"
            :title="row.description"
            >{{ row.description }}</div
          >
        </template>
      </el-table-column>
      <el-table-column label="归属 / 负责人" min-width="145">
        <template #default="{ row }">
          <div class="truncate" :title="row.ownerDeptName">{{
            row.ownerDeptName || row.ownerDeptId || '-'
          }}</div>
          <div class="knowledge-secondary truncate" :title="row.userName">{{
            row.userName || row.userId || '-'
          }}</div>
        </template>
      </el-table-column>
      <el-table-column label="分类 / 标签" min-width="150">
        <template #default="{ row }">
          <div class="truncate" :title="row.category">{{ row.category || '-' }}</div>
          <div v-if="row.tags?.length" class="mt-4px flex flex-wrap gap-4px">
            <el-tag
              v-for="(tag, index) in row.tags"
              :key="index"
              type="info"
              size="small"
              class="knowledge-tag"
              :title="tag"
              >{{ tag }}</el-tag
            >
          </div>
        </template>
      </el-table-column>
      <el-table-column label="解析 / Embedding" min-width="200">
        <template #default="{ row }">
          <div>{{ parserLabel(row.parserType) }}</div>
          <div class="knowledge-secondary truncate" :title="row.embeddingModel">{{
            row.embeddingModel || '-'
          }}</div>
        </template>
      </el-table-column>
      <el-table-column label="同步状态" min-width="130">
        <template #default="{ row }">
          <el-tag :type="syncTone(row.syncStatus)" size="small">{{
            syncLabel(row.syncStatus)
          }}</el-tag>
          <div
            v-if="row.syncError"
            class="knowledge-secondary truncate mt-4px"
            :title="row.syncError"
            >{{ row.syncError }}</div
          >
        </template>
      </el-table-column>
      <el-table-column label="启用 / 配置" width="122">
        <template #default="{ row }">
          <el-tag :type="row.status === 0 ? 'success' : 'info'" size="small">{{
            row.status === 0 ? '启用' : row.status === 1 ? '停用' : '未知'
          }}</el-tag>
          <div class="knowledge-secondary mt-4px">{{
            row.configAvailable === true
              ? '配置可用'
              : row.configAvailable === false
                ? '配置不可用'
                : '配置未知'
          }}</div>
        </template>
      </el-table-column>
      <el-table-column label="文档 / 分段" min-width="100">
        <template #default="{ row }">
          <div>文档 {{ row.documentCount ?? '-' }}</div>
          <div class="knowledge-secondary">分段 {{ row.chunkCount ?? '-' }}</div>
        </template>
      </el-table-column>
      <el-table-column label="创建 / 更新" min-width="168">
        <template #default="{ row }">
          <div>{{ formatNullableDate(row.createTime) }}</div>
          <div class="knowledge-secondary">{{ formatNullableDate(row.updateTime) }}</div>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="240" fixed="right">
        <template #default="{ row }">
          <div class="flex flex-wrap gap-x-10px gap-y-4px items-center">
            <el-button
              v-if="canOpenProduct(router, 'document')"
              link
              type="primary"
              :disabled="acting || navigating"
              @click="openKnowledgePage(row, 'document')"
              >文档</el-button
            >
            <el-button
              v-if="canOpenProduct(router, 'retrieval')"
              link
              type="primary"
              :disabled="acting || navigating"
              @click="openKnowledgePage(row, 'retrieval')"
              >检索验证</el-button
            >
            <el-button
              v-if="canUpdate && hasCapability(row, 'MANAGE')"
              link
              type="primary"
              :disabled="acting || !isEditCandidate(row)"
              @click="openEdit(row)"
              >{{ row.syncStatus === 'FAILED' ? '核对编辑' : '编辑' }}</el-button
            >
            <el-button
              v-if="canUpdate && hasCapability(row, 'MANAGE')"
              link
              type="primary"
              :disabled="acting || !canConfigureSearch(row) || !validRevision(row.revision)"
              @click="openSearchConfig(row)"
              >检索配置</el-button
            >
            <el-button
              v-if="canUpdate && hasCapability(row, 'MANAGE')"
              link
              :type="row.status === 0 ? 'danger' : 'primary'"
              :disabled="acting || !canToggleStatus(row) || !validRevision(row.revision)"
              @click="toggleStatus(row)"
              >{{ row.status === 0 ? '停用' : '启用' }}</el-button
            >
            <el-button
              v-if="canGrant && hasCapability(row, 'GRANT')"
              link
              type="primary"
              :loading="grantLoadingId === String(row.id)"
              :disabled="acting || !!grantLoadingId"
              @click="openGrant(row)"
              >授权</el-button
            >
            <el-button
              v-if="hasCapability(row, 'MANAGE')"
              link
              type="primary"
              :disabled="acting"
              @click="openTasks(row)"
              >任务</el-button
            >
            <el-button
              v-if="hasCapability(row, 'MANAGE')"
              link
              type="primary"
              :disabled="acting"
              @click="openAgents(row, 'view')"
              >关联助手</el-button
            >
            <el-button
              v-if="hasCapability(row, 'MANAGE')"
              link
              type="primary"
              :disabled="acting"
              @click="openStatistics(row)"
              >统计</el-button
            >
            <el-button
              v-if="canDelete && hasCapability(row, 'MANAGE')"
              link
              type="danger"
              :disabled="acting"
              @click="openAgents(row, 'delete')"
              >删除</el-button
            >
          </div>
        </template>
      </el-table-column>
      <template #empty>{{
        loading
          ? '正在读取知识库…'
          : error
            ? '读取失败，请重新搜索'
            : ready
              ? '暂无知识库'
              : '请搜索知识库'
      }}</template>
    </el-table>
    <Pagination
      v-if="ready"
      v-model:page="query.pageNo"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="load"
    />
    <p class="knowledge-secondary mb-0"
      >启用状态为平台本地状态，远端执行结果以同步状态和任务为准；配置可用不代表远端连接成功。</p
    >
  </ContentWrap>
  <KnowledgeForm ref="formRef" @success="search" />
  <KnowledgeSearchConfigDialog ref="searchConfigRef" @success="load" />
  <ResourceGrantDialog ref="grantRef" @success="load" />
  <KnowledgeAgentsDialog ref="agentsRef" :busy="acting" @confirm-delete="submitDelete" />
  <KnowledgeStatisticsDialog ref="statisticsRef" />
  <el-drawer
    v-model="tasksVisible"
    :title="taskTarget ? `同步任务 · ${taskTarget.name}` : '同步任务'"
    size="min(1060px, 96vw)"
    destroy-on-close
  >
    <RagflowTaskStatus
      v-if="taskTarget && tasksVisible"
      :key="String(taskTarget.id)"
      :knowledge-id="taskTarget.id"
      :visible="tasksVisible && active && canQuery"
    />
  </el-drawer>
</template>

<script setup lang="ts">
import type { AiCommonStatus, AiId, AiSyncStatus } from '@/api/enterprise-ai/common/types'
import {
  deleteMyKnowledge,
  getKnowledgePage,
  getKnowledgeDocumentSimpleList,
  getMyKnowledgePage,
  updateKnowledgeStatus,
  type AiKnowledgePageReq,
  type AiKnowledgeVO
} from '@/api/enterprise-ai/knowledge'
import { getGrantResourcePage } from '@/api/enterprise-ai/permission'
import { getSimpleDeptList, type DeptVO } from '@/api/system/dept'
import { defaultProps, handleTree } from '@/utils/tree'
import { formatNullableDate } from '@/utils/formatTime'
import { checkPermi } from '@/utils/permission'
import ResourceGrantDialog from '../../permission/ResourceGrantDialog.vue'
import { getRetrievableKnowledgeList } from '@/api/enterprise-ai/knowledge/chunk'
import { captureScope, currentScope, idKey } from '../../workbenchUi'
import { canOpenProduct, productEntries } from '../../productNavigation'
import ProductLink from '../../components/ProductLink.vue'
import RagflowTaskStatus from './RagflowTaskStatus.vue'
import KnowledgeForm from './KnowledgeForm.vue'
import KnowledgeSearchConfigDialog from './KnowledgeSearchConfigDialog.vue'
import KnowledgeAgentsDialog from './KnowledgeAgentsDialog.vue'
import KnowledgeStatisticsDialog from './KnowledgeStatisticsDialog.vue'
import {
  canConfigureSearch,
  canToggleStatus,
  hasCapability,
  isEditCandidate,
  parserLabel,
  syncLabel,
  syncLabels,
  syncTone,
  validId,
  validRevision
} from './knowledgeUi'

defineOptions({ name: 'EnterpriseAiKnowledgeList' })
const props = defineProps<{ initialScope: 'all' | 'my' }>()
const message = useMessage()
const router = useRouter()
const route = useRoute()
const navigating = ref(false)
let navigationGeneration = 0
const scope = ref(props.initialScope)
const canQuery = computed(() => checkPermi(['enterprise-ai:knowledge:query']))
const canCreate = computed(() => checkPermi(['enterprise-ai:knowledge:create']))
const canUpdate = computed(() => checkPermi(['enterprise-ai:knowledge:update']))
const canGrant = computed(() => checkPermi(['enterprise-ai:knowledge:grant']))
const canDelete = computed(() => checkPermi(['enterprise-ai:knowledge:delete']))
const query = reactive({
  pageNo: 1,
  pageSize: 10,
  name: '',
  category: '',
  ownerDeptId: undefined as AiId | undefined,
  status: undefined as AiCommonStatus | undefined,
  syncStatus: undefined as AiSyncStatus | undefined
})
const rows = ref<AiKnowledgeVO[]>([])
const ready = ref(false)
const total = ref(0)
const loading = ref(false)
const error = ref('')
const actionError = ref('')
const acting = ref(false)
const active = ref(false)
const departments = ref<DeptVO[]>([])
const departmentTree = computed(() => handleTree(departments.value.map((dept) => ({ ...dept }))))
const departmentLoading = ref(false)
const departmentError = ref('')
const grantLoadingId = ref('')
const formRef = ref<InstanceType<typeof KnowledgeForm>>()
const searchConfigRef = ref<InstanceType<typeof KnowledgeSearchConfigDialog>>()
const grantRef = ref<InstanceType<typeof ResourceGrantDialog>>()
const agentsRef = ref<InstanceType<typeof KnowledgeAgentsDialog>>()
const statisticsRef = ref<InstanceType<typeof KnowledgeStatisticsDialog>>()
let deleteTarget: AiKnowledgeVO | undefined
const tasksVisible = ref(false)
const taskTarget = ref<{ id: AiId; name: string }>()
let generation = 0
let deptGeneration = 0
let grantGeneration = 0
const clearGrantRead = () => {
  ++grantGeneration
  grantLoadingId.value = ''
}
const closeRelatedPanels = () => {
  deleteTarget = undefined
  agentsRef.value?.close()
  statisticsRef.value?.close()
}
const clearRows = () => {
  ++generation
  ++navigationGeneration
  navigating.value = false
  clearGrantRead()
  closeRelatedPanels()
  rows.value = []
  ready.value = false
  total.value = 0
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
  if (!active.value || !canQuery.value) return
  const owner = deptGeneration
  departmentLoading.value = true
  const current = () => owner === deptGeneration && active.value && canQuery.value
  try {
    const result = await getSimpleDeptList()
    if (current()) departments.value = result
  } catch {
    if (current()) departmentError.value = '部门目录读取失败，请搜索重试。'
  } finally {
    if (owner === deptGeneration) departmentLoading.value = false
  }
}
const load = async () => {
  clearRows()
  if (!active.value || !canQuery.value) return
  const owner = generation
  const targetScope = scope.value
  const params: AiKnowledgePageReq = {
    pageNo: query.pageNo,
    pageSize: query.pageSize,
    name: query.name.trim() || undefined,
    category: query.category.trim() || undefined,
    ownerDeptId: validId(query.ownerDeptId) ? query.ownerDeptId : undefined,
    status: query.status === 0 || query.status === 1 ? query.status : undefined,
    syncStatus:
      query.syncStatus && Object.hasOwn(syncLabels, query.syncStatus) ? query.syncStatus : undefined
  }
  const current = () =>
    owner === generation && active.value && canQuery.value && targetScope === scope.value
  loading.value = true
  try {
    const result = await (targetScope === 'my'
      ? getMyKnowledgePage(params)
      : getKnowledgePage(params))
    if (!current()) return
    if (
      !Array.isArray(result.list) ||
      !Number.isSafeInteger(result.total) ||
      result.total < result.list.length ||
      !result.list.every(
        (row) => validId(row.id) && validRevision(row.revision) && Array.isArray(row.capabilities)
      )
    )
      throw new Error('invalid knowledge page')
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
    if (current()) error.value = '知识库列表读取失败，请重新搜索。'
  } finally {
    if (owner === generation) loading.value = false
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
  query.syncStatus = undefined
  search()
}
const currentRow = (row: AiKnowledgeVO) =>
  active.value && canQuery.value && ready.value && rows.value.includes(row)
const openKnowledgePage = async (row: AiKnowledgeVO, target: 'document' | 'retrieval') => {
  const id = idKey(row.id)
  if (
    !id ||
    !currentRow(row) ||
    acting.value ||
    navigating.value ||
    !canOpenProduct(router, target)
  )
    return
  const owner = ++navigationGeneration
  const context = captureScope()
  const path = route.fullPath
  const current = () =>
    owner === navigationGeneration &&
    currentRow(row) &&
    !acting.value &&
    currentScope(context) &&
    route.fullPath === path &&
    canOpenProduct(router, target)
  actionError.value = ''
  navigating.value = true
  try {
    const allowed =
      target === 'document'
        ? (await getKnowledgeDocumentSimpleList()).some(
            (item) =>
              idKey(item.id) === id &&
              Array.isArray(item.capabilities) &&
              item.capabilities.some(
                (action) =>
                  action === 'DOC_MANAGE' || action === 'READ_SOURCE' || action === 'DOWNLOAD'
              )
          )
        : (await getRetrievableKnowledgeList()).some((item) => idKey(item.id) === id)
    if (!current()) return
    if (!allowed) {
      actionError.value = '当前知识库不在所选用途的授权目录中或不可用。'
      return
    }
    await router.push({ name: productEntries[target].name, query: { knowledgeId: id } })
  } catch {
    if (current()) actionError.value = '当前用途的授权目录读取失败，请刷新后重试。'
  } finally {
    if (owner === navigationGeneration) navigating.value = false
  }
}
const closePanels = () => {
  closeRelatedPanels()
  formRef.value?.close()
  searchConfigRef.value?.close()
  grantRef.value?.close()
  taskTarget.value = undefined
  tasksVisible.value = false
}
const openCreate = () => {
  if (active.value && canQuery.value && canCreate.value && !acting.value) {
    clearGrantRead()
    void formRef.value?.open('create')
  }
}
const openEdit = (row: AiKnowledgeVO) => {
  if (
    currentRow(row) &&
    canUpdate.value &&
    hasCapability(row, 'MANAGE') &&
    isEditCandidate(row) &&
    !acting.value
  ) {
    clearGrantRead()
    void formRef.value?.open('update', row.id)
  }
}
const openSearchConfig = (row: AiKnowledgeVO) => {
  if (
    currentRow(row) &&
    canUpdate.value &&
    hasCapability(row, 'MANAGE') &&
    canConfigureSearch(row) &&
    validRevision(row.revision) &&
    !acting.value
  ) {
    clearGrantRead()
    void searchConfigRef.value?.open(row.id)
  }
}
const toggleStatus = async (row: AiKnowledgeVO) => {
  const allowed = () =>
    currentRow(row) &&
    canUpdate.value &&
    hasCapability(row, 'MANAGE') &&
    canToggleStatus(row) &&
    validRevision(row.revision)
  if (!allowed() || acting.value) return
  clearGrantRead()
  const ticket = generation
  const payload = {
    id: row.id,
    revision: row.revision,
    status: (row.status === 0 ? 1 : 0) as AiCommonStatus
  }
  const name = row.name
  acting.value = true
  actionError.value = ''
  try {
    try {
      await message.confirm(
        payload.status === 1
          ? `确认停用「${name}」？将立即停止本地检索资格，保留映射、文档及授权。`
          : `确认启用「${name}」？服务端将核对同步状态及配置。`
      )
    } catch {
      return
    }
    if (ticket !== generation || !allowed()) return
    try {
      if ((await updateKnowledgeStatus(payload)) !== true) throw new Error('status not confirmed')
      if (active.value && canQuery.value) {
        message.success(`「${name}」本地${payload.status === 1 ? '停用' : '启用'}已受理`)
        await load()
      }
    } catch {
      if (active.value && canQuery.value && ticket === generation) {
        clearRows()
        actionError.value = `「${name}」操作未确认，请重新搜索核对实际状态后再操作。`
      }
    }
  } finally {
    acting.value = false
  }
}
const openGrant = async (row: AiKnowledgeVO) => {
  if (
    !currentRow(row) ||
    !canGrant.value ||
    !hasCapability(row, 'GRANT') ||
    acting.value ||
    grantLoadingId.value
  )
    return
  const ticket = ++grantGeneration
  const id = row.id
  grantLoadingId.value = String(id)
  actionError.value = ''
  const current = () =>
    ticket === grantGeneration && currentRow(row) && canGrant.value && hasCapability(row, 'GRANT')
  try {
    const result = await getGrantResourcePage({
      resourceType: 'KNOWLEDGE',
      resourceId: id,
      pageNo: 1,
      pageSize: 10
    })
    if (!current()) return
    const resource = result.list.find((entry) => String(entry.id) === String(id))
    if (!resource || !Array.isArray(resource.grantableActions))
      throw new Error('resource not grantable')
    grantRef.value?.open({
      resourceType: 'KNOWLEDGE',
      id: resource.id,
      name: resource.name,
      grantableActions: resource.grantableActions,
      canSave: resource.canSave
    })
  } catch {
    if (current()) actionError.value = `「${row.name}」当前授权能力读取失败或已不可授权。`
  } finally {
    if (ticket === grantGeneration) grantLoadingId.value = ''
  }
}
const openTasks = (row: AiKnowledgeVO) => {
  if (!currentRow(row) || acting.value || !hasCapability(row, 'MANAGE')) return
  clearGrantRead()
  taskTarget.value = { id: row.id, name: row.name }
  tasksVisible.value = true
}
const openAgents = (row: AiKnowledgeVO, intent: 'view' | 'delete') => {
  if (
    !currentRow(row) ||
    !hasCapability(row, 'MANAGE') ||
    acting.value ||
    (intent === 'delete' && !canDelete.value)
  )
    return
  clearGrantRead()
  closeRelatedPanels()
  deleteTarget = intent === 'delete' ? row : undefined
  agentsRef.value?.open(row, intent)
}
const openStatistics = (row: AiKnowledgeVO) => {
  if (!currentRow(row) || !hasCapability(row, 'MANAGE') || acting.value) return
  clearGrantRead()
  closeRelatedPanels()
  statisticsRef.value?.open(row)
}
const submitDelete = async (payload: { id: AiId; revision: AiId }) => {
  const row = deleteTarget
  if (
    !row ||
    !currentRow(row) ||
    !canDelete.value ||
    !hasCapability(row, 'MANAGE') ||
    acting.value ||
    String(row.id) !== String(payload.id) ||
    !validId(payload.id) ||
    !validRevision(payload.revision)
  )
    return
  deleteTarget = undefined
  const ticket = generation
  const { id, revision } = payload
  const name = row.name
  acting.value = true
  actionError.value = ''
  try {
    try {
      if ((await deleteMyKnowledge(id, revision)) !== true) throw new Error('delete not confirmed')
      if (active.value && canQuery.value)
        message.success(`「${name}」删除操作已接受，请查看同步/任务状态。`)
    } catch {
      if (active.value && canQuery.value && ticket === generation)
        actionError.value = `「${name}」删除操作未确认，请核对同步/任务状态后再操作。`
    }
    if (!active.value || !canQuery.value || ticket !== generation) return
    // 重新读取列表；不在本地移除记录，不自动重发删除。
    const refresh = load()
    const refreshTicket = generation
    await refresh
    if (!active.value || !canQuery.value || refreshTicket !== generation || !ready.value) return
    const remaining = rows.value.find(
      (entry) => String(entry.id) === String(id) && hasCapability(entry, 'MANAGE')
    )
    if (remaining) {
      taskTarget.value = { id: remaining.id, name: remaining.name }
      tasksVisible.value = true
    } else if (query.status !== undefined || query.syncStatus !== undefined || actionError.value) {
      // 删除会改变启用/同步状态，当前筛选缺项不能证明远端已清理。
      actionError.value = `${actionError.value ? `${actionError.value} ` : ''}当前页未返回该库，可清除筛选后重新搜索并查看仍保留的同步任务。`
    }
  } finally {
    acting.value = false
  }
}
watch(
  tasksVisible,
  (show) => {
    if (!show && taskTarget.value) {
      taskTarget.value = undefined
      if (active.value && canQuery.value) void load()
    }
  },
  { flush: 'sync' }
)
watch(
  () => [query.name, query.category, query.ownerDeptId, query.status, query.syncStatus],
  () => {
    clearRows()
    actionError.value = ''
    closePanels()
  },
  { flush: 'sync' }
)
watch(
  scope,
  () => {
    closePanels()
    search()
  },
  { flush: 'sync' }
)
watch(
  canGrant,
  (allowed) => {
    if (!allowed) {
      clearGrantRead()
      grantRef.value?.close()
    }
  },
  { flush: 'sync' }
)
watch(
  canQuery,
  (allowed) => {
    clearRows()
    clearDepartments()
    closePanels()
    if (allowed && active.value) {
      void loadDepartments()
      search()
    }
  },
  { flush: 'sync' }
)
const activate = () => {
  if (active.value) return
  active.value = true
  void loadDepartments()
  void load()
}
const deactivate = () => {
  active.value = false
  clearRows()
  clearDepartments()
  actionError.value = ''
  closePanels()
}
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
</script>

<style scoped>
.knowledge-secondary {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.knowledge-tag {
  max-width: 100%;
}

.knowledge-tag :deep(.el-tag__content) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
