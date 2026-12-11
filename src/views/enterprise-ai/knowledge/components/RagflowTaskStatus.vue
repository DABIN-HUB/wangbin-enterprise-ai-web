<template>
  <section v-if="visible" aria-label="远端资源任务">
    <div class="flex flex-wrap items-center justify-between gap-8px mb-12px">
      <h3 class="text-14px font-600 m-0">远端资源任务</h3>
      <div class="flex flex-wrap items-center gap-8px">
        <el-select
          v-model="status"
          aria-label="任务状态"
          placeholder="全部状态"
          clearable
          class="!w-140px"
          :disabled="!permitted || busy"
          @change="filterChanged"
        >
          <el-option
            v-for="(label, value) in statusLabels"
            :key="value"
            :label="label"
            :value="value"
          />
        </el-select>
        <el-button :disabled="!validContext || !permitted || busy" @click="refresh">刷新</el-button>
      </div>
    </div>
    <p class="task-help mb-12px"
      >任务成功仅表示该操作已完成；解析、分段统计及文档可用性以实际文档状态为准。</p
    >
    <el-alert
      v-if="!permitted"
      title="暂无任务查询权限"
      type="warning"
      :closable="false"
      show-icon
    />
    <template v-else>
      <el-alert
        v-if="readError"
        :title="readError"
        type="error"
        :closable="false"
        show-icon
        class="mb-12px"
      />
      <el-alert
        v-if="retryFeedback"
        :title="retryFeedback.text"
        :type="retryFeedback.type"
        :closable="false"
        show-icon
        class="mb-12px"
      />
      <el-table v-loading="loading" :data="rows" row-key="id">
        <el-table-column label="任务" min-width="150">
          <template #default="{ row }">
            <div>{{ operationLabel(row.operation) }}</div>
            <div class="task-help">{{ row.id }}</div>
            <div v-if="row.documentId != null" class="task-help">文档：{{ row.documentId }}</div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="104">
          <template #default="{ row }">
            <el-tag :type="statusTone(row.status)">{{ statusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="错误摘要" min-width="200">
          <template #default="{ row }">
            <div class="task-error">{{ row.errorMessage || '-' }}</div>
            <div v-if="row.errorCode" class="task-help">{{ row.errorCode }}</div>
          </template>
        </el-table-column>
        <el-table-column label="重试次数" prop="retryCount" width="90" />
        <el-table-column label="创建时间" width="170">
          <template #default="{ row }">{{ formatNullableDate(row.createTime) }}</template>
        </el-table-column>
        <el-table-column label="下次执行" width="170">
          <template #default="{ row }">{{ formatNullableDate(row.nextRunTime) }}</template>
        </el-table-column>
        <el-table-column label="完成时间" width="170">
          <template #default="{ row }">{{ formatNullableDate(row.finishTime) }}</template>
        </el-table-column>
        <el-table-column label="操作" min-width="126">
          <template #default="{ row }">
            <el-button
              v-if="retryAllowed(row)"
              link
              type="primary"
              :disabled="busy || loading"
              :loading="retryingId === row.id"
              @click="retry(row)"
              >{{
                row.retryMode === 'RECONCILE'
                  ? '核对结果'
                  : row.retryMode === 'OBSERVE'
                    ? '重新读取状态'
                    : '重试'
              }}</el-button
            >
            <span
              v-else-if="row.status === 'FAILED' && isFileOperation(row.operation)"
              class="task-help"
              >请在文档列表核对是否可重新选择文件</span
            >
            <span
              v-else-if="row.status === 'FAILED' && isContentOperation(row.operation)"
              class="task-help"
              >请重新核对文档状态并显式录入分段内容</span
            >
            <span v-else>-</span>
          </template>
        </el-table-column>
        <template #empty>{{
          loading
            ? '正在读取任务…'
            : readError
              ? '任务列表不可用'
              : ready
                ? '暂无任务'
                : '请选择有效资源后刷新'
        }}</template>
      </el-table>
      <Pagination
        v-if="ready"
        v-model:page="pageNo"
        v-model:limit="pageSize"
        :total="total"
        @pagination="pageChanged"
      />
      <div class="clear-both"></div>
      <p v-if="pollLimitReached" class="task-help mt-8px"
        >自动刷新已暂停，点击刷新继续查看任务进度。</p
      >
    </template>
  </section>
</template>

<script setup lang="ts">
import type { AiId, AiTaskStatus } from '@/api/enterprise-ai/common/types'
import {
  getKnowledgeTaskPage,
  retryKnowledgeTask,
  type AiKnowledgeTaskOperation,
  type AiKnowledgeTaskPageReq,
  type AiKnowledgeTaskVO
} from '@/api/enterprise-ai/knowledge/task'
import { formatNullableDate } from '@/utils/formatTime'
import { checkPermi } from '@/utils/permission'
import { getSessionEpoch, isCurrentSession, useUserStoreWithOut } from '@/store/modules/user'

defineOptions({ name: 'RagflowTaskStatus' })
// 知识库管理传 knowledgeId，文档管理同时传 documentId；弹窗/非活动页传 visible=false。
const props = withDefaults(
  defineProps<{ knowledgeId: AiId; documentId?: AiId; visible?: boolean; chunkScope?: boolean }>(),
  {
    visible: true
  }
)
const message = useMessage()
const statusLabels: Record<AiTaskStatus, string> = {
  PENDING: '待执行',
  RUNNING: '执行中',
  SUCCESS: '任务成功',
  FAILED: '失败',
  UNKNOWN: '结果未知',
  CANCELLED: '已取消'
}
const operations: Record<AiKnowledgeTaskOperation, { label: string; permission: string }> = {
  CREATE_DATASET: { label: '创建知识库', permission: 'enterprise-ai:knowledge:create' },
  UPDATE_DATASET: { label: '同步知识库', permission: 'enterprise-ai:knowledge:update' },
  DELETE_DATASET: { label: '删除知识库', permission: 'enterprise-ai:knowledge:delete' },
  UPLOAD_DOCUMENT: { label: '上传文档', permission: 'enterprise-ai:knowledge-document:upload' },
  REPLACE_DOCUMENT: { label: '替换文档', permission: 'enterprise-ai:knowledge-document:update' },
  CLEANUP_REPLACED_DOCUMENT: {
    label: '清理替换前的旧文件',
    permission: 'enterprise-ai:knowledge-document:update'
  },
  UPDATE_DOCUMENT: { label: '同步文档', permission: 'enterprise-ai:knowledge-document:update' },
  DELETE_DOCUMENT: { label: '删除文档', permission: 'enterprise-ai:knowledge-document:delete' },
  START_PARSE: { label: '提交解析', permission: 'enterprise-ai:knowledge-document:parse' },
  STOP_PARSE: { label: '停止解析', permission: 'enterprise-ai:knowledge-document:parse' },
  REPARSE_DOCUMENT: { label: '提交重解析', permission: 'enterprise-ai:knowledge-document:parse' },
  CREATE_CHUNK: { label: '新增分段', permission: 'enterprise-ai:knowledge-chunk:create' },
  UPDATE_CHUNK: { label: '修改分段', permission: 'enterprise-ai:knowledge-chunk:update' },
  DELETE_CHUNK: { label: '删除分段', permission: 'enterprise-ai:knowledge-chunk:delete' },
  UPDATE_CHUNK_STATUS: {
    label: '更新分段可用状态',
    permission: 'enterprise-ai:knowledge-chunk:enable'
  }
}
const statusLabel = (value: AiTaskStatus) =>
  Object.hasOwn(statusLabels, value) ? statusLabels[value] : '状态未知'
const operationLabel = (value: AiKnowledgeTaskOperation) =>
  Object.hasOwn(operations, value) ? operations[value].label : '未知操作'
const statusTone = (value: AiTaskStatus) => {
  switch (value) {
    case 'SUCCESS':
      return 'success'
    case 'FAILED':
      return 'danger'
    case 'UNKNOWN':
      return 'warning'
    case 'RUNNING':
      return 'primary'
    default:
      return 'info'
  }
}
const isFileOperation = (value: AiKnowledgeTaskOperation) =>
  value === 'UPLOAD_DOCUMENT' || value === 'REPLACE_DOCUMENT'
const isContentOperation = (value: AiKnowledgeTaskOperation) =>
  value === 'CREATE_CHUNK' || value === 'UPDATE_CHUNK'
const validId = (value: unknown): value is AiId =>
  typeof value === 'number'
    ? Number.isSafeInteger(value) && value > 0
    : typeof value === 'string' && /^[1-9]\d*$/.test(value)
const sameId = (left: AiId, right: AiId) => String(left) === String(right)
const validContext = computed(
  () => validId(props.knowledgeId) && (props.documentId === undefined || validId(props.documentId))
)
const knowledgeQuery = computed(() => checkPermi(['enterprise-ai:knowledge:query']))
const documentQuery = computed(() => checkPermi(['enterprise-ai:knowledge-document:query']))
const chunkQuery = computed(() => checkPermi(['enterprise-ai:knowledge-chunk:query']))
const userStore = useUserStoreWithOut()
const permitted = computed(() =>
  props.chunkScope
    ? props.documentId !== undefined && chunkQuery.value
    : props.documentId === undefined
      ? knowledgeQuery.value || documentQuery.value
      : documentQuery.value
)
const active = ref(false)
const tabVisible = ref(document.visibilityState === 'visible')
const readable = computed(
  () =>
    active.value &&
    props.visible &&
    tabVisible.value &&
    validContext.value &&
    permitted.value &&
    userStore.getIsSetUser
)
const rows = ref<AiKnowledgeTaskVO[]>([])
const status = ref<AiTaskStatus>()
const pageNo = ref(1)
const pageSize = ref(10)
const total = ref(0)
const loading = ref(false)
const ready = ref(false)
const readError = ref('')
const retryFeedback = ref<{ text: string; type: 'success' | 'warning' }>()
const busy = ref(false)
const retryingId = ref<AiId>()
const pollLimitReached = ref(false)
const POLL_INTERVAL_MS = 5000
const MAX_POLLS = 12
let pollsRemaining = MAX_POLLS
let timer: ReturnType<typeof setTimeout> | undefined
let contextGeneration = 0
let readGeneration = 0
let controller: AbortController | undefined

const stopTimer = () => {
  clearTimeout(timer)
  timer = undefined
}
const invalidateRead = () => {
  ++readGeneration
  controller?.abort()
  controller = undefined
  loading.value = false
  stopTimer()
}
const resetPoll = () => {
  pollsRemaining = MAX_POLLS
  pollLimitReached.value = false
}
const clearRows = () => {
  rows.value = []
  total.value = 0
  ready.value = false
}
const schedulePoll = () => {
  stopTimer()
  if (
    !readable.value ||
    loading.value ||
    busy.value ||
    !ready.value ||
    !rows.value.some(
      (row) =>
        row.status === 'PENDING' ||
        row.status === 'RUNNING' ||
        (row.status === 'SUCCESS' &&
          row.nextRunTime != null &&
          (row.operation.startsWith('START_PARSE') ||
            row.operation === 'STOP_PARSE' ||
            row.operation === 'REPARSE_DOCUMENT' ||
            ['CREATE_CHUNK', 'UPDATE_CHUNK', 'DELETE_CHUNK', 'UPDATE_CHUNK_STATUS'].includes(
              row.operation
            )))
    )
  )
    return
  if (pollsRemaining <= 0) {
    pollLimitReached.value = true
    return
  }
  timer = setTimeout(() => {
    if (!readable.value || busy.value || loading.value) return
    --pollsRemaining
    void load()
  }, POLL_INTERVAL_MS)
}
const load = async () => {
  if (!readable.value) return
  invalidateRead()
  const owner = readGeneration
  const context = contextGeneration
  const session = getSessionEpoch()
  const userId = userStore.getUser.id
  const params: AiKnowledgeTaskPageReq = {
    knowledgeId: props.knowledgeId,
    documentId: props.documentId,
    status: status.value || undefined,
    pageNo: pageNo.value,
    pageSize: pageSize.value
  }
  const current = () =>
    readable.value &&
    owner === readGeneration &&
    context === contextGeneration &&
    isCurrentSession(session) &&
    userStore.getUser.id === userId
  const signalOwner = new AbortController()
  controller = signalOwner
  clearRows()
  loading.value = true
  readError.value = ''
  try {
    const result = await getKnowledgeTaskPage(params, signalOwner.signal)
    if (!current()) return
    if (
      !result ||
      !Array.isArray(result.list) ||
      !Number.isSafeInteger(result.total) ||
      result.total < 0 ||
      result.total < result.list.length ||
      !result.list.every(
        (row) =>
          row &&
          validId(row.id) &&
          validId(row.knowledgeId) &&
          sameId(row.knowledgeId, params.knowledgeId) &&
          (row.documentId == null || validId(row.documentId)) &&
          (params.documentId === undefined ||
            (row.documentId != null && sameId(row.documentId, params.documentId))) &&
          typeof row.status === 'string' &&
          typeof row.operation === 'string' &&
          Number.isSafeInteger(row.retryCount) &&
          row.retryCount >= 0 &&
          typeof row.canRetry === 'boolean'
      )
    ) {
      throw new Error('invalid task page')
    }
    const lastPage = Math.max(1, Math.ceil(result.total / pageSize.value))
    if (pageNo.value > lastPage) {
      pageNo.value = lastPage
      await load()
      return
    }
    rows.value = result.list
    total.value = result.total
    ready.value = true
  } catch {
    if (current()) {
      clearRows()
      readError.value = '任务读取失败，请刷新后重试。'
    }
  } finally {
    if (owner === readGeneration) {
      loading.value = false
      controller = undefined
      schedulePoll()
    }
  }
}
// 资源、权限、可见性及筛选切换使旧请求和确认弹窗的目标失效。
const resetContext = (resetPage: boolean) => {
  ++contextGeneration
  invalidateRead()
  clearRows()
  readError.value = ''
  retryFeedback.value = undefined
  if (resetPage) pageNo.value = 1
  resetPoll()
  if (readable.value) void load()
}
const filterChanged = () => resetContext(true)
const pageChanged = () => resetContext(false)
const refresh = () => {
  if (!readable.value || busy.value) return
  resetPoll()
  void load()
}
// 父页面完成实际业务操作后可通过组件 ref 显式刷新任务。
defineExpose({ refresh })

const retryAllowed = (row: AiKnowledgeTaskVO) => {
  if (
    !readable.value ||
    !ready.value ||
    row.canRetry !== true ||
    !Object.hasOwn(operations, row.operation) ||
    !checkPermi([operations[row.operation].permission])
  )
    return false
  return (
    (row.status === 'UNKNOWN' && row.retryMode === 'RECONCILE') ||
    (row.status === 'FAILED' &&
      row.retryMode === 'WRITE' &&
      !isFileOperation(row.operation) &&
      !isContentOperation(row.operation)) ||
    (row.status === 'SUCCESS' && row.retryMode === 'OBSERVE')
  )
}
const retry = async (row: AiKnowledgeTaskVO) => {
  if (busy.value || loading.value || !rows.value.includes(row) || !retryAllowed(row)) return
  const context = contextGeneration
  const id = row.id
  const mode = row.retryMode
  busy.value = true
  stopTimer()
  try {
    try {
      await message.confirm(
        mode === 'RECONCILE'
          ? '确认核对该任务的远端结果？本次仅核对，不重新发出写操作。'
          : mode === 'OBSERVE'
            ? '确认重新读取远端状态或统计？本次仅进行只读核对，不重新发出写操作。'
            : '确认重试该失败任务？服务端将重新校验权限和任务状态。'
      )
    } catch {
      return
    }
    if (context !== contextGeneration || !rows.value.includes(row) || !retryAllowed(row)) return
    retryingId.value = id
    retryFeedback.value = undefined
    try {
      const accepted = await retryKnowledgeTask({ id })
      if (context !== contextGeneration || !readable.value) return
      if (accepted !== true) throw new Error('task acceptance not confirmed')
      retryFeedback.value = {
        type: 'success',
        text:
          mode === 'RECONCILE'
            ? '核对请求已接受，结果以任务状态为准。'
            : mode === 'OBSERVE'
              ? '重新读取请求已接受，结果以任务及文档状态为准。'
              : '重试请求已接受，结果以任务状态为准。'
      }
    } catch {
      if (context === contextGeneration && readable.value)
        retryFeedback.value = {
          type: 'warning',
          text: '任务请求失败或结果未确认，请核对最新状态后再操作。'
        }
    } finally {
      if (context === contextGeneration && readable.value) {
        clearRows()
        resetPoll()
        await load()
      }
    }
  } finally {
    retryingId.value = undefined
    busy.value = false
    schedulePoll()
  }
}
const visibilityChanged = () => {
  tabVisible.value = document.visibilityState === 'visible'
}
watch(
  () => [
    props.knowledgeId,
    props.documentId,
    props.visible,
    active.value,
    tabVisible.value,
    knowledgeQuery.value,
    documentQuery.value,
    chunkQuery.value,
    props.chunkScope,
    userStore.getUser.id,
    userStore.getIsSetUser,
    [...userStore.getPermissions],
    getSessionEpoch()
  ],
  () => resetContext(true),
  { flush: 'sync' }
)
onMounted(() => {
  document.addEventListener('visibilitychange', visibilityChanged)
  active.value = true
})
onActivated(() => {
  active.value = true
})
onDeactivated(() => {
  active.value = false
})
onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', visibilityChanged)
  active.value = false
  invalidateRead()
})
</script>

<style scoped>
.task-help {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.task-error {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
