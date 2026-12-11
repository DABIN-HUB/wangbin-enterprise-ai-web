<template>
  <ContentWrap>
    <el-form v-if="canQuery" :model="query" inline class="-mb-15px" @submit.prevent="search">
      <el-form-item label="工具代码">
        <el-input
          v-model="query.name"
          maxlength="64"
          clearable
          placeholder="请输入工具代码"
          class="!w-220px"
          :disabled="acting"
        />
      </el-form-item>
      <el-form-item label="状态">
        <el-select
          v-model="query.status"
          placeholder="全部状态"
          clearable
          class="!w-140px"
          :disabled="acting"
        >
          <el-option label="启用" :value="0" />
          <el-option label="停用" :value="1" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button native-type="submit" :disabled="acting"
          ><Icon icon="ep:search" class="mr-5px" />搜索</el-button
        >
        <el-button :disabled="acting" @click="reset"
          ><Icon icon="ep:refresh" class="mr-5px" />重置</el-button
        >
      </el-form-item>
    </el-form>
    <div class="tool-toolbar">
      <el-button
        v-if="canUpdate"
        type="primary"
        plain
        :loading="syncing"
        :disabled="acting || editVisible || grantRef?.visible || syncUnconfirmed"
        @click="sync"
      >
        同步代码注册工具
      </el-button>
      <span class="tool-muted"
        >仅登记受控 Java
        代码定义的普通业务工具。新登记工具默认停用，不覆盖已有配置，不自动绑定助手或授权。</span
      >
    </div>
    <el-empty
      v-if="!canQuery"
      :description="
        canGrant ? '暂无工具查询权限，请通过授权中心管理工具 USE 授权。' : '暂无工具查询权限'
      "
    />
    <el-alert
      v-if="syncUnconfirmed"
      :title="
        canQuery
          ? '同步结果未确认，请重新读取已登记目录后再决定是否同步。'
          : '同步结果未确认，请由有查询权限的人员核对目录后重新打开页面。'
      "
      type="warning"
      show-icon
      :closable="false"
      class="mt-12px"
    />
    <el-alert
      v-if="error"
      :title="error"
      type="error"
      show-icon
      :closable="false"
      class="mt-12px"
    />
  </ContentWrap>
  <ContentWrap v-if="canQuery">
    <el-table v-loading="loading" :data="rows" row-key="id">
      <el-table-column label="工具代码" prop="code" min-width="156" show-overflow-tooltip />
      <el-table-column
        label="代码说明"
        prop="definitionDescription"
        min-width="210"
        show-overflow-tooltip
      />
      <el-table-column label="管理备注" min-width="160" show-overflow-tooltip>
        <template #default="{ row }">{{ row.description || '-' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="90">
        <template #default="{ row }"
          ><el-tag :type="row.status === 0 ? 'success' : 'info'">{{
            row.status === 0 ? '启用' : '停用'
          }}</el-tag></template
        >
      </el-table-column>
      <el-table-column label="超时 (ms)" min-width="120">
        <template #default="{ row }"
          >{{ row.timeoutMs }}<div class="tool-muted">上限 {{ row.maxTimeoutMs }}</div></template
        >
      </el-table-column>
      <el-table-column
        label="业务功能权限"
        prop="requiredPermission"
        min-width="175"
        show-overflow-tooltip
      />
      <el-table-column v-if="canUpdate || canGrant" label="操作" width="130" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="canUpdate && row.canUpdate === true"
            link
            type="primary"
            :disabled="!ready || acting || editVisible"
            @click="openEdit(row)"
            >编辑</el-button
          >
          <el-button
            v-if="canGrant && row.canGrant === true"
            link
            type="primary"
            :disabled="!ready || acting || editVisible"
            @click="openGrant(row)"
            >授权</el-button
          >
        </template>
      </el-table-column>
      <template #empty>
        <span v-if="loading">正在读取工具…</span>
        <span v-else-if="error">工具列表不可用，请重新搜索。</span>
        <el-empty v-else-if="ready" :description="emptyText" :image-size="72" />
        <span v-else>请搜索工具</span>
      </template>
    </el-table>
    <Pagination
      v-if="ready"
      v-model:page="query.pageNo"
      v-model:limit="query.pageSize"
      :total="total"
      :disabled="acting || editVisible || grantRef?.visible"
      @pagination="load"
    />
    <p class="tool-muted mb-0"
      >工具启用、助手绑定、用户 USE 授权及业务功能权限相互独立。知识检索（knowledge_search）由 T20
      独立接入，不属于普通工具登记目录。</p
    >
  </ContentWrap>
  <Dialog
    v-model="editVisible"
    title="编辑工具配置"
    width="min(580px, 94vw)"
    :before-close="beforeEditClose"
    :close-on-press-escape="!acting"
    append-to-body
  >
    <div v-loading="editLoading" class="min-h-120px">
      <el-alert
        v-if="editError"
        :title="editError"
        type="error"
        show-icon
        :closable="false"
        class="mb-12px"
      />
      <el-form
        v-if="detail"
        label-width="108px"
        :disabled="acting || editBlocked"
        @submit.prevent="saveEdit"
      >
        <el-form-item label="工具代码"
          ><strong>{{ detail.code }}</strong></el-form-item
        >
        <el-form-item label="代码说明"
          ><span class="tool-value">{{ detail.definitionDescription }}</span></el-form-item
        >
        <el-form-item label="业务功能权限"
          ><span class="tool-value">{{ detail.requiredPermission }}</span></el-form-item
        >
        <el-form-item label="管理备注">
          <el-input
            v-model="draft.description"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
          />
          <div class="tool-muted">仅用于管理显示，不改变代码函数说明。</div>
        </el-form-item>
        <el-form-item label="状态" required>
          <el-radio-group v-model="draft.status"
            ><el-radio :value="0">启用</el-radio
            ><el-radio :value="1">停用</el-radio></el-radio-group
          >
          <div class="tool-muted">停用不会移除绑定或已授予的使用权限；启用也不会新增授权。</div>
        </el-form-item>
        <el-form-item label="超时 (ms)" required>
          <el-input-number
            v-model="draft.timeoutMs"
            :min="100"
            :max="detail.maxTimeoutMs"
            :precision="0"
          />
          <div class="tool-muted">允许 100—{{ detail.maxTimeoutMs }} ms，不超过代码硬上限。</div>
        </el-form-item>
      </el-form>
    </div>
    <template #footer>
      <el-button type="primary" :loading="acting" :disabled="!canSaveEdit" @click="saveEdit"
        >保存配置</el-button
      >
      <el-button :disabled="acting" @click="closeEdit">{{
        editBlocked ? '关闭并刷新' : '取消'
      }}</el-button>
    </template>
  </Dialog>
  <ResourceGrantDialog ref="grantRef" @success="load" @reconcile="load" />
</template>

<script setup lang="ts">
import {
  getTool,
  getToolPage,
  syncTools,
  updateTool,
  type AiToolVO
} from '@/api/enterprise-ai/tool'
import type { AiCommonStatus } from '@/api/enterprise-ai/common/types'
import { useUserStoreWithOut } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import { validId, validRevision } from '../agent/agentUi'
import { captureAiSession, isCurrentAiSession } from '../sessionContext'
import ResourceGrantDialog from '../permission/ResourceGrantDialog.vue'

defineOptions({ name: 'EnterpriseAiTool' })
const message = useMessage()
const userStore = useUserStoreWithOut()
const canQuery = computed(() => checkPermi(['enterprise-ai:tool:query']))
const canUpdate = computed(() => checkPermi(['enterprise-ai:tool:update']))
const canGrant = computed(() => checkPermi(['enterprise-ai:tool:grant']))
const query = reactive({
  pageNo: 1,
  pageSize: 10,
  name: '',
  status: undefined as AiCommonStatus | undefined
})
const rows = ref<AiToolVO[]>([])
const total = ref(0)
const loading = ref(false)
const ready = ref(false)
const error = ref('')
const acting = ref(false)
const syncing = ref(false)
const syncUnconfirmed = ref(false)
const grantRef = ref<InstanceType<typeof ResourceGrantDialog>>()
const emptyText = computed(() =>
  query.name.trim() || query.status != null
    ? '没有匹配的已登记工具'
    : '暂无已登记普通业务工具。本期不提供示例工具，后续由开发者注册代码定义。'
)
let active = true
let context = captureAiSession()
let generation = 0
const pageCurrent = () => active && isCurrentAiSession(context)
const clear = () => {
  ++generation
  ready.value = false
  rows.value = []
  total.value = 0
  loading.value = false
  error.value = ''
}
const validTool = (row: AiToolVO) =>
  !!row &&
  validId(row.id) &&
  validRevision(row.revision) &&
  typeof row.code === 'string' &&
  row.code.length > 0 &&
  row.name === row.code &&
  typeof row.definitionDescription === 'string' &&
  (row.description == null || typeof row.description === 'string') &&
  typeof row.requiredPermission === 'string' &&
  (row.status === 0 || row.status === 1) &&
  Number.isInteger(row.maxTimeoutMs) &&
  row.maxTimeoutMs >= 100 &&
  row.maxTimeoutMs <= 60000 &&
  Number.isInteger(row.timeoutMs) &&
  row.timeoutMs >= 100 &&
  row.timeoutMs <= row.maxTimeoutMs &&
  typeof row.canUpdate === 'boolean' &&
  typeof row.canGrant === 'boolean'
const load = async () => {
  clear()
  if (!pageCurrent() || !canQuery.value) return
  const ticket = generation
  const current = () => pageCurrent() && canQuery.value && ticket === generation
  const params = {
    ...query,
    name: query.name.trim() || undefined,
    status: query.status === 0 || query.status === 1 ? query.status : undefined
  }
  loading.value = true
  try {
    const result = await getToolPage(params)
    if (!current()) return
    if (
      !result ||
      !Array.isArray(result.list) ||
      !result.list.every(validTool) ||
      !Number.isSafeInteger(result.total) ||
      result.total < result.list.length
    )
      throw new Error('invalid tool page')
    if (params.pageNo > 1 && !result.list.length) {
      query.pageNo = Math.max(1, Math.ceil(result.total / params.pageSize))
      if (query.pageNo === params.pageNo) query.pageNo = 1
      await load()
      return
    }
    rows.value = result.list
    total.value = result.total
    ready.value = true
    syncUnconfirmed.value = false
  } catch {
    if (current()) error.value = '工具目录读取失败，请重新搜索。'
  } finally {
    if (ticket === generation) loading.value = false
  }
}
const search = () => {
  if (acting.value) return
  query.pageNo = 1
  void load()
}
const reset = () => {
  if (acting.value) return
  query.name = ''
  query.status = undefined
  search()
}
const currentRow = (row: AiToolVO) =>
  pageCurrent() && canQuery.value && ready.value && rows.value.includes(row) && !acting.value
const openGrant = (row: AiToolVO) => {
  if (currentRow(row) && canGrant.value && row.canGrant === true && !editVisible.value)
    grantRef.value?.open({ resourceType: 'TOOL', id: row.id, name: row.code })
}
const sync = async () => {
  if (
    !pageCurrent() ||
    !canUpdate.value ||
    acting.value ||
    editVisible.value ||
    grantRef.value?.visible ||
    syncUnconfirmed.value
  )
    return
  const owner = context
  const ticket = generation
  const current = () =>
    pageCurrent() && isCurrentAiSession(owner) && canUpdate.value && generation === ticket
  acting.value = true
  syncing.value = true
  try {
    try {
      await message.confirm(
        '确认同步本企业的代码注册工具？只登记尚未登记的真实定义，新工具默认停用，不修改已有配置或授权。'
      )
    } catch {
      return
    }
    if (!current()) return
    try {
      if ((await syncTools()) !== true) throw new Error('not confirmed')
      if (!current()) return
      message.success('同步登记操作已确认')
      await load()
    } catch {
      if (current()) {
        clear()
        syncUnconfirmed.value = true
      }
    }
  } finally {
    acting.value = false
    syncing.value = false
  }
}

const editVisible = ref(false)
const editLoading = ref(false)
const editBlocked = ref(false)
const editError = ref('')
const detail = ref<AiToolVO>()
const draft = reactive<{ description: string; status: AiCommonStatus; timeoutMs?: number }>({
  description: '',
  status: 1
})
let editGeneration = 0
const editCurrent = (ticket: number) =>
  ticket === editGeneration &&
  editVisible.value &&
  pageCurrent() &&
  canQuery.value &&
  canUpdate.value
const canSaveEdit = computed(
  () =>
    editCurrent(editGeneration) &&
    detail.value?.canUpdate === true &&
    !editLoading.value &&
    !editBlocked.value &&
    !acting.value
)
const clearEdit = () => {
  ++editGeneration
  detail.value = undefined
  editLoading.value = false
  editBlocked.value = false
  editError.value = ''
  Object.assign(draft, { description: '', status: 1, timeoutMs: undefined })
}
const closeEdit = () => {
  const reconcile = editBlocked.value
  editVisible.value = false
  if (reconcile && pageCurrent() && canQuery.value && !acting.value) void load()
}
const beforeEditClose = (done: () => void) => {
  if (!acting.value) {
    closeEdit()
    done()
  }
}
watch(
  editVisible,
  (visible) => {
    if (!visible) clearEdit()
  },
  { flush: 'sync' }
)
const openEdit = async (row: AiToolVO) => {
  if (
    !currentRow(row) ||
    !canUpdate.value ||
    row.canUpdate !== true ||
    editVisible.value ||
    grantRef.value?.visible
  )
    return
  clearEdit()
  const ticket = editGeneration
  editVisible.value = true
  editLoading.value = true
  try {
    const result = await getTool(row.id)
    if (!editCurrent(ticket)) return
    if (
      !validTool(result) ||
      String(result.id) !== String(row.id) ||
      result.code !== row.code ||
      result.canUpdate !== true
    )
      throw new Error('invalid tool detail')
    detail.value = result
    Object.assign(draft, {
      description: result.description ?? '',
      status: result.status,
      timeoutMs: result.timeoutMs
    })
  } catch {
    if (editCurrent(ticket)) editError.value = '工具配置读取失败或不可编辑，请关闭后重新读取。'
  } finally {
    if (ticket === editGeneration) editLoading.value = false
  }
}
const saveEdit = async () => {
  const target = detail.value
  if (!canSaveEdit.value || !target) return
  const timeoutMs = draft.timeoutMs
  if (
    draft.description.length > 500 ||
    (draft.status !== 0 && draft.status !== 1) ||
    typeof timeoutMs !== 'number' ||
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 100 ||
    timeoutMs > target.maxTimeoutMs
  )
    return message.warning('请核对备注、状态及允许的超时时间。')
  const ticket = editGeneration
  const payload = {
    id: target.id,
    revision: target.revision,
    status: draft.status,
    description: draft.description.trim() || null,
    timeoutMs
  }
  acting.value = true
  editError.value = ''
  try {
    if (payload.status !== target.status) {
      try {
        await message.confirm(
          `确认${payload.status === 0 ? '启用' : '停用'}工具「${target.code}」？不会变更已有绑定或授权。`
        )
      } catch {
        return
      }
    }
    if (
      !editCurrent(ticket) ||
      detail.value !== target ||
      editBlocked.value ||
      target.canUpdate !== true
    )
      return
    if ((await updateTool(payload)) !== true) throw new Error('not confirmed')
    if (!editCurrent(ticket)) return
    const result = await getTool(payload.id)
    if (!editCurrent(ticket)) return
    if (
      !validTool(result) ||
      String(result.id) !== String(payload.id) ||
      result.code !== target.code ||
      result.status !== payload.status ||
      result.timeoutMs !== payload.timeoutMs ||
      (result.description?.trim() || null) !== payload.description ||
      (String(result.revision) !== String(payload.revision) &&
        BigInt(String(result.revision)) !== BigInt(String(payload.revision)) + BigInt(1))
    )
      throw new Error('configuration not reconciled')
    message.success('工具配置已保存')
    editVisible.value = false
    await load()
  } catch {
    if (editCurrent(ticket)) {
      clear()
      editBlocked.value = true
      editError.value =
        '保存失败或最新配置未能核对，已保留草稿。请关闭并刷新后核对状态，不会自动重试。'
    }
  } finally {
    acting.value = false
  }
}
watch(
  () => [query.name, query.status],
  () => {
    clear()
    editVisible.value = false
    grantRef.value?.close()
  },
  { flush: 'sync' }
)
watch(
  () => [
    userStore.getUser.id,
    userStore.getIsSetUser,
    userStore.getPermissions,
    canQuery.value,
    canUpdate.value,
    canGrant.value
  ],
  () => {
    clear()
    editVisible.value = false
    grantRef.value?.close()
    if (pageCurrent()) void load()
  },
  { flush: 'sync' }
)
const deactivate = () => {
  active = false
  clear()
  editVisible.value = false
  grantRef.value?.close()
}
onMounted(load)
onActivated(() => {
  if (!active) {
    active = true
    context = captureAiSession()
    void load()
  }
})
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
</script>

<style scoped>
.tool-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 16px;
  margin-top: 12px;
}

.tool-muted {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.tool-value {
  overflow-wrap: anywhere;
}
</style>
