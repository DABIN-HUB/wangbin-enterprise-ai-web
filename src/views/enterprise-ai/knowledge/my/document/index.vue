<template>
  <ContentWrap>
    <el-empty v-if="!canQuery" description="暂无文档目录查询权限" />
    <template v-else>
      <el-form label-width="auto" @submit.prevent="search">
        <el-form-item label="知识库">
          <KnowledgeAccessSelect
            :key="directoryKey"
            v-model="knowledgeId"
            :disabled="modalOpen"
            class="document-access"
            @validity-change="selectionValidity"
            @selection-change="setSelection"
          />
          <p v-if="invalidHint" role="status" class="document-secondary"
            >目标知识库 ID 无效，请重新选择。</p
          >
        </el-form-item>
      </el-form>
      <el-form
        inline
        :model="filters"
        :disabled="!readable || modalOpen"
        class="-mb-15px"
        @submit.prevent="search"
      >
        <el-form-item label="文档名称"
          ><el-input
            v-model="filters.name"
            placeholder="输入文档名称"
            clearable
            maxlength="255"
            class="!w-200px"
        /></el-form-item>
        <el-form-item label="启用状态"
          ><el-select v-model="filters.status" placeholder="全部状态" clearable class="!w-120px"
            ><el-option label="启用" :value="0" /><el-option label="停用" :value="1" /></el-select
        ></el-form-item>
        <el-form-item label="同步状态"
          ><el-select v-model="filters.syncStatus" clearable placeholder="全部状态" class="!w-130px"
            ><el-option
              v-for="(label, value) in documentSyncLabels"
              :key="value"
              :value="value"
              :label="label" /></el-select
        ></el-form-item>
        <el-form-item label="解析状态"
          ><el-select
            v-model="filters.parseStatus"
            clearable
            placeholder="全部状态"
            class="!w-130px"
            ><el-option
              v-for="(label, value) in parseLabels"
              :key="value"
              :value="value"
              :label="label" /></el-select
        ></el-form-item>
        <el-form-item>
          <el-button native-type="submit"><Icon icon="ep:search" class="mr-5px" />搜索</el-button
          ><el-button @click="reset">重置</el-button>
        </el-form-item>
      </el-form>
    </template>
  </ContentWrap>
  <ContentWrap v-if="canQuery">
    <div class="flex flex-wrap items-center justify-between gap-8px mb-12px">
      <div>
        <h3 class="m-0 text-16px font-600"
          >文档列表<span v-if="selected" class="document-secondary ml-8px">{{
            selected.name
          }}</span></h3
        >
        <p v-if="readable && !canManage" class="document-secondary mt-4px mb-0"
          >当前仅具有文档目录访问能力。</p
        >
        <p v-if="polling" role="status" class="document-secondary mt-4px mb-0">正在核对解析进度…</p>
      </div>
      <div class="flex flex-wrap items-center gap-8px">
        <el-button :disabled="!readable || modalOpen" @click="load"
          ><Icon icon="ep:refresh" class="mr-5px" />刷新状态</el-button
        >
        <el-button
          v-if="canManage && canUpload"
          type="primary"
          :disabled="blocked"
          @click="openUpload"
          ><Icon icon="ep:plus" class="mr-5px" />上传文档</el-button
        >
      </div>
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
      v-if="sourceFeedback"
      :title="sourceFeedback"
      type="warning"
      :closable="false"
      show-icon
      class="mb-12px"
    />
    <div v-if="canManage && canParse" class="flex flex-wrap items-center gap-8px mb-12px">
      <span class="document-secondary">已选 {{ checked.length }} 项（单次最多 20 项）</span>
      <el-button
        v-for="action in actions"
        :key="action"
        :disabled="!eligibleBatch(checked, action)"
        @click="openProcess(action, checked)"
        >批量{{ parseActions[action].label }}</el-button
      >
    </div>
    <el-table
      ref="documentTable"
      v-loading="loading"
      :data="rows"
      row-key="id"
      @selection-change="setChecked"
    >
      <el-table-column
        v-if="canManage && canParse"
        type="selection"
        width="48"
        :selectable="selectable"
      />
      <el-table-column label="文档名称" min-width="210" show-overflow-tooltip>
        <template #default="{ row }">
          <div class="flex items-center gap-6px"
            ><Icon icon="ep:document" /><span class="truncate font-medium" :title="row.name">{{
              row.name
            }}</span></div
          >
          <div class="document-secondary truncate" :title="String(row.id)">ID：{{ row.id }}</div>
        </template>
      </el-table-column>
      <el-table-column label="格式 / 大小" width="130"
        ><template #default="{ row }"
          ><el-tag v-if="row.fileType" type="info" size="small">{{ row.fileType }}</el-tag
          ><span v-else>-</span
          ><div
            class="document-secondary mt-4px"
            :title="row.fileSize == null ? '-' : `${row.fileSize} B`"
            >{{ formatBytes(row.fileSize) }}</div
          ></template
        ></el-table-column
      >
      <el-table-column prop="version" label="版本" width="76" />
      <el-table-column label="启用状态" width="90"
        ><template #default="{ row }"
          ><el-tag :type="row.status === 0 ? 'success' : 'info'" size="small">{{
            row.status === 0 ? '启用' : '停用'
          }}</el-tag></template
        ></el-table-column
      >
      <el-table-column label="同步状态" min-width="125"
        ><template #default="{ row }"
          ><el-tag :type="syncTone(row.syncStatus)" size="small">{{
            syncLabel(row.syncStatus)
          }}</el-tag
          ><div
            v-if="canManage && managed(row) && row.syncError"
            class="document-secondary truncate mt-4px"
            :title="row.syncError"
            >{{ row.syncError }}</div
          ></template
        ></el-table-column
      >
      <el-table-column label="解析状态 / 进度" min-width="170"
        ><template #default="{ row }"
          ><el-tag :type="parseTone(row.parseStatus)" size="small">{{
            parseLabels[row.parseStatus]
          }}</el-tag
          ><div v-if="validProgress(row.parseProgress)" class="mt-6px"
            ><el-progress
              :percentage="row.parseProgress"
              :status="
                row.parseStatus === 'FAILED'
                  ? 'exception'
                  : row.parseStatus === 'SUCCESS'
                    ? 'success'
                    : undefined
              " /></div
          ><div v-else class="document-secondary mt-4px">进度：-</div
          ><div
            v-if="canManage && managed(row) && row.parseMessage"
            class="document-secondary truncate mt-4px"
            :title="row.parseMessage"
            >{{ row.parseMessage }}</div
          ></template
        ></el-table-column
      >
      <el-table-column label="分段数" width="90"
        ><template #default="{ row }">{{ row.chunkCount ?? '-' }}</template></el-table-column
      >
      <el-table-column label="更新时间" width="170"
        ><template #default="{ row }">{{
          formatNullableDate(row.updateTime)
        }}</template></el-table-column
      >
      <el-table-column label="操作" min-width="250" fixed="right">
        <template #default="{ row }">
          <div class="flex flex-wrap items-center gap-x-8px gap-y-4px">
            <el-button
              v-if="canPreview(row)"
              link
              type="primary"
              :disabled="blocked"
              @click="openPreview(row)"
              >预览</el-button
            >
            <el-tooltip
              v-if="row.capabilities.includes('READ_SOURCE') && !canPreview(row)"
              content="当前文件格式不支持在线预览"
              placement="top"
              ><span><el-button link disabled>预览</el-button></span></el-tooltip
            >
            <el-button
              v-if="canDownload(row)"
              link
              type="primary"
              :disabled="blocked"
              @click="download(row)"
              >下载</el-button
            >
            <el-button
              v-if="canOpenChunks(row)"
              link
              type="primary"
              :disabled="blocked"
              @click="openChunks(row)"
              >分段</el-button
            >
            <el-button
              v-if="canManage && canDelete(row)"
              link
              type="danger"
              :disabled="blocked"
              @click="openDelete(row)"
              >删除</el-button
            >
            <el-button
              v-for="action in visibleActions(row)"
              :key="action"
              link
              :type="action === 'parse' ? 'primary' : 'warning'"
              :disabled="blocked"
              @click="openProcess(action, [row])"
              >{{ parseActions[action].label }}</el-button
            >
            <el-button
              v-if="canManage && canEdit(row)"
              link
              type="primary"
              :disabled="blocked"
              @click="openEdit(row)"
              >编辑</el-button
            >
            <el-button
              v-if="canManage && canReplaceFile(row)"
              link
              type="primary"
              :disabled="blocked"
              @click="openFile(row, 'replace')"
              >替换</el-button
            >
            <el-button
              v-if="canManage && canRetryFile(row)"
              link
              type="primary"
              :disabled="blocked"
              @click="openFile(row, 'retry')"
              >重新上传</el-button
            >
            <el-button
              v-if="canManage && managed(row) && row.canViewTasks === true"
              link
              type="primary"
              :disabled="blocked"
              @click="openTasks(row)"
              >任务</el-button
            >
            <span
              v-if="
                !row.capabilities.includes('READ_SOURCE') &&
                !canPreview(row) &&
                !canDownload(row) &&
                !canOpenChunks(row) &&
                !canDelete(row) &&
                !canEdit(row) &&
                !canReplaceFile(row) &&
                !canRetryFile(row) &&
                !visibleActions(row).length &&
                !(managed(row) && row.canViewTasks === true)
              "
              >-</span
            >
          </div>
        </template>
      </el-table-column>
      <template #empty>{{
        loading
          ? '正在读取文档…'
          : error
            ? '文档列表不可用，请刷新状态'
            : ready
              ? '暂无符合条件的文档'
              : '请选择可访问的知识库'
      }}</template>
    </el-table>
    <Pagination
      v-if="ready && !modalOpen"
      v-model:page="pageNo"
      v-model:limit="pageSize"
      :total="total"
      @pagination="load"
    />
    <div class="clear-both"></div>
    <p class="document-secondary mb-0"
      >启用为本地状态，同步与解析为独立状态；解析提交或上传任务成功不代表解析完成。</p
    >
  </ContentWrap>
  <KnowledgeDocumentPreview v-if="previewTarget" :target="previewTarget" @close="closePreview" />
  <el-dialog
    v-if="deleteTarget"
    :model-value="true"
    title="删除文档"
    width="min(540px, 94vw)"
    :show-close="!deleteBusy"
    :close-on-click-modal="false"
    :close-on-press-escape="!deleteBusy"
    @update:model-value="closeDelete"
  >
    <p class="break-all"
      >{{ deleteTarget.name }}（ID：{{ deleteTarget.id }}，版本 {{ deleteTarget.version }}）</p
    >
    <el-alert
      title="删除将停用当前文档并提交远端清理任务；成功后旧来源仅保留历史引用。实际结果以任务为准。"
      type="warning"
      :closable="false"
      show-icon
    />
    <p v-if="deleteFeedback" role="status" class="break-all">{{ deleteFeedback }}</p>
    <template #footer>
      <el-button :disabled="deleteBusy" @click="closeDelete(false)">关闭</el-button>
      <el-button v-if="!deleteSubmitted" type="danger" :loading="deleteBusy" @click="submitDelete"
        >确认删除</el-button
      >
    </template>
  </el-dialog>
  <UploadStep
    v-if="panel && panel.mode !== 'edit'"
    :key="panel.key"
    :mode="panel.mode"
    :knowledge="panel.knowledge"
    :target="panel.target"
    @close="closePanel"
    @settled="load"
  />
  <RagflowDocumentForm
    v-if="panel && panel.mode === 'edit' && panel.target"
    :key="panel.key"
    :knowledge="panel.knowledge"
    :target="panel.target"
    @close="closePanel"
    @settled="load"
  />
  <ProcessStep
    v-if="command && canManage && canParse"
    :action="command.action"
    :targets="command.targets"
    :results="commandResults"
    :busy="commandBusy"
    :submitted="commandSubmitted"
    :error="commandError"
    @close="closeProcess"
    @submit="submitProcess"
  />
  <el-drawer
    :model-value="!!taskTarget"
    :title="taskTarget ? `文档任务 · ${taskTarget.name}` : '文档任务'"
    size="min(1060px, 96vw)"
    destroy-on-close
    @update:model-value="closeTasks"
  >
    <RagflowTaskStatus
      v-if="taskTarget && readable && canManage"
      :key="String(taskTarget.id)"
      :knowledge-id="taskTarget.knowledgeId"
      :document-id="taskTarget.id"
      :visible="active && readable"
    />
  </el-drawer>
</template>

<script setup lang="ts">
import type {
  AiCommonStatus,
  AiId,
  AiParseStatus,
  AiSyncStatus
} from '@/api/enterprise-ai/common/types'
import type { AiKnowledgeDocumentAccessVO } from '@/api/enterprise-ai/knowledge'
import {
  cancelParseDocuments,
  getDocument,
  downloadDocument,
  deleteDocument,
  getDocumentProcessList,
  getDocumentPage,
  parseDocuments,
  reprocessDocuments,
  type AiDocumentParseAction,
  type AiDocumentParseResult,
  type AiDocumentPageReq,
  type AiDocumentVO
} from '@/api/enterprise-ai/knowledge/document'
import { getSessionEpoch, isCurrentSession, useUserStoreWithOut } from '@/store/modules/user'
import { useRoute, useRouter } from 'vue-router'
import { idKey } from '../../../workbenchUi'
import { canOpenProduct, productEntries } from '../../../productNavigation'
import { validId, validRevision } from '../../components/knowledgeUi'
import KnowledgeDocumentPreview from './KnowledgeDocumentPreview.vue'
import { formatNullableDate } from '@/utils/formatTime'
import KnowledgeAccessSelect from '../../components/KnowledgeAccessSelect.vue'
import RagflowTaskStatus from '../../components/RagflowTaskStatus.vue'
import { syncLabel, syncLabels, syncTone } from '../../components/knowledgeUi'
import UploadStep from './form/UploadStep.vue'
import ProcessStep from './form/ProcessStep.vue'
import RagflowDocumentForm from './RagflowDocumentForm.vue'
import {
  canEdit,
  canPreview,
  canDownload,
  canDelete,
  safeFileName,
  taskLabels,
  canParseAction,
  canReplaceFile,
  canRetryFile,
  docPerm,
  formatBytes,
  managed,
  ongoing,
  parseActions,
  parseLabels,
  parseTone,
  sameId,
  sameProcessContext,
  validDocument,
  validParseResults,
  validProcessList,
  validProgress
} from './documentUi'

defineOptions({ name: 'EnterpriseAiKnowledgeDocument' })
const documentSyncLabels = {
  PENDING: syncLabels.PENDING,
  SYNCING: syncLabels.SYNCING,
  READY: syncLabels.READY,
  FAILED: syncLabels.FAILED,
  UNKNOWN: syncLabels.UNKNOWN
}
const userStore = useUserStoreWithOut()
const router = useRouter()
const route = useRoute()
const canQuery = computed(() => docPerm('query'))
const canUpload = computed(() => docPerm('upload'))
const canUpdate = computed(() => docPerm('update'))
const canParse = computed(() => docPerm('parse'))
const knowledgeId = ref<AiId>(idKey(route.query.knowledgeId) || undefined)
const invalidHint = ref(
  Object.hasOwn(route.query, 'knowledgeId') && !idKey(route.query.knowledgeId)
)
const directoryKey = ref(0)
const selectionValid = ref(false)
const selected = shallowRef<AiKnowledgeDocumentAccessVO>()
const active = ref(false)
const readable = computed(
  () =>
    active.value &&
    route.name === 'EnterpriseAiKnowledgeDocument' &&
    canQuery.value &&
    selectionValid.value &&
    !!selected.value &&
    sameId(selected.value.id, knowledgeId.value)
)
const canManage = computed(
  () => readable.value && selected.value?.capabilities.includes('DOC_MANAGE') === true
)
const rows = ref<AiDocumentVO[]>([])
const loading = ref(false)
const ready = ref(false)
const error = ref('')
const total = ref(0)
const pageNo = ref(1)
const pageSize = ref(10)
const blankFilters = () => ({
  name: '',
  status: undefined as AiCommonStatus | undefined,
  syncStatus: undefined as AiSyncStatus | undefined,
  parseStatus: undefined as AiParseStatus | undefined
})
const filters = reactive(blankFilters())
let committed = blankFilters()
let generation = 0
let pageSession = getSessionEpoch()
let panelKey = 0
interface Panel {
  key: number
  mode: 'upload' | 'replace' | 'retry' | 'edit'
  knowledge: AiKnowledgeDocumentAccessVO
  target?: AiDocumentVO
}
const panel = shallowRef<Panel>()
const taskTarget = shallowRef<AiDocumentVO>()
const actions = Object.keys(parseActions) as AiDocumentParseAction[]
const checked = shallowRef<AiDocumentVO[]>([])
const documentTable = ref<{ clearSelection: () => void }>()
const command = shallowRef<{
  action: AiDocumentParseAction
  targets: AiDocumentVO[]
  library: AiKnowledgeDocumentAccessVO
  session: number
  userId: number
  owner: number
}>()
const commandResults = ref<AiDocumentParseResult[]>([])
const commandBusy = ref(false)
const commandSubmitted = ref(false)
const commandError = ref('')
const previewTarget = shallowRef<AiDocumentVO>()
const deleteTarget = shallowRef<AiDocumentVO>()
const deleteBusy = ref(false)
const deleteSubmitted = ref(false)
const deleteFeedback = ref('')
const sourceFeedback = ref('')
let sourceController: AbortController | undefined
const downloading = ref(false)
const modalOpen = computed(
  () =>
    !!panel.value ||
    !!taskTarget.value ||
    !!command.value ||
    !!previewTarget.value ||
    !!deleteTarget.value ||
    downloading.value
)
const tabVisible = ref(document.visibilityState === 'visible')
const polling = ref(false)
let pollGeneration = 0
let pollTimer: ReturnType<typeof setTimeout> | undefined
let pollController: AbortController | undefined
const stopPoll = () => {
  ++pollGeneration
  clearTimeout(pollTimer)
  pollTimer = undefined
  pollController?.abort()
  pollController = undefined
  polling.value = false
}
const blocked = computed(
  () =>
    !ready.value ||
    loading.value ||
    polling.value ||
    modalOpen.value ||
    !readable.value ||
    !tabVisible.value ||
    !isCurrentSession(pageSession)
)
const clearChecked = () => {
  checked.value = []
  documentTable.value?.clearSelection()
}
const visibleActions = (row: AiDocumentVO) =>
  actions.filter((action) => canManage.value && canParse.value && canParseAction(row, action))
const selectable = (row: AiDocumentVO) => !blocked.value && visibleActions(row).length > 0
const setChecked = (selection: AiDocumentVO[]) => {
  checked.value = selection.filter((row) => rows.value.includes(row))
}
const eligibleBatch = (selection: readonly AiDocumentVO[], action: AiDocumentParseAction) =>
  !blocked.value &&
  canManage.value &&
  canParse.value &&
  selection.length > 0 &&
  selection.length <= 20 &&
  new Set(selection.map((row) => String(row.id))).size === selection.length &&
  selection.every(
    (row) =>
      rows.value.includes(row) &&
      sameId(row.knowledgeId, selected.value?.id) &&
      canParseAction(row, action)
  )
const selectionValidity = (valid: boolean) => {
  selectionValid.value = valid
  if (!valid) selected.value = undefined
}
const setSelection = (row: AiKnowledgeDocumentAccessVO | undefined) => {
  selected.value = row
  if (row) invalidHint.value = false
}
const clearRows = () => {
  ++generation
  stopPoll()
  sourceController?.abort()
  sourceController = undefined
  downloading.value = false
  clearChecked()
  rows.value = []
  ready.value = false
  loading.value = false
  total.value = 0
  error.value = ''
}
const load = async () => {
  clearRows()
  const library = selected.value
  if (!readable.value || !library) return
  const owner = generation
  const session = getSessionEpoch()
  const userId = userStore.getUser.id
  const params: AiDocumentPageReq = {
    knowledgeId: library.id,
    pageNo: pageNo.value,
    pageSize: pageSize.value,
    name: committed.name.trim() || undefined,
    status: committed.status === 0 || committed.status === 1 ? committed.status : undefined,
    syncStatus:
      committed.syncStatus && Object.hasOwn(syncLabels, committed.syncStatus)
        ? committed.syncStatus
        : undefined,
    parseStatus:
      committed.parseStatus && Object.hasOwn(parseLabels, committed.parseStatus)
        ? committed.parseStatus
        : undefined
  }
  const current = () =>
    owner === generation &&
    readable.value &&
    selected.value === library &&
    pageNo.value === params.pageNo &&
    pageSize.value === params.pageSize &&
    userStore.getUser.id === userId &&
    isCurrentSession(session)
  loading.value = true
  try {
    const result = await getDocumentPage(params)
    if (!current()) return
    if (
      !result ||
      !Array.isArray(result.list) ||
      !Number.isSafeInteger(result.total) ||
      result.total < result.list.length ||
      result.list.length > params.pageSize ||
      !result.list.every((row) => validDocument(row, library.id)) ||
      new Set(result.list.map((row) => String(row.id))).size !== result.list.length
    )
      throw new Error('invalid document page')
    // The directory selection may outlive a resource-grant change. Do not keep its write controls
    // if the current list proves its management projection is no longer valid.
    if (result.list.some((row) => managed(row) !== library.capabilities.includes('DOC_MANAGE'))) {
      panel.value = undefined
      taskTarget.value = undefined
      resetCommand()
      error.value = '知识库文档访问能力已变化，请刷新知识库选择后重试。'
      return
    }
    const lastPage = Math.max(1, Math.ceil(result.total / params.pageSize))
    if (params.pageNo > lastPage) {
      pageNo.value = lastPage
      await load()
      return
    }
    rows.value = result.list
    total.value = result.total
    pageSession = session
    ready.value = true
  } catch {
    if (current()) error.value = '文档列表读取失败，请刷新并核对当前知识库访问权限。'
  } finally {
    if (owner === generation) {
      loading.value = false
      if (current()) schedulePoll()
    }
  }
}
const canPoll = () =>
  readable.value &&
  tabVisible.value &&
  ready.value &&
  !loading.value &&
  !modalOpen.value &&
  isCurrentSession(pageSession) &&
  rows.value.length > 0 &&
  rows.value.length <= 200 &&
  rows.value.some(ongoing)
const schedulePoll = () => {
  clearTimeout(pollTimer)
  pollTimer = undefined
  if (canPoll() && !polling.value) pollTimer = setTimeout(poll, 10_000)
}
const poll = async () => {
  if (!canPoll() || polling.value || !selected.value) return
  const library = selected.value
  const owner = ++pollGeneration
  const pageOwner = generation
  const session = pageSession
  const userId = userStore.getUser.id
  const page = pageNo.value
  const size = pageSize.value
  const targets = [...rows.value]
  const controller = new AbortController()
  pollController = controller
  polling.value = true
  const current = () =>
    owner === pollGeneration &&
    pageOwner === generation &&
    canPoll() &&
    selected.value === library &&
    pageNo.value === page &&
    pageSize.value === size &&
    userStore.getUser.id === userId &&
    isCurrentSession(session)
  try {
    const result = await getDocumentProcessList(
      targets.map((row) => row.id),
      controller.signal
    )
    if (!current()) return
    if (!validProcessList(result, targets, library.id)) throw new Error('invalid process list')
    if (result.some((row, index) => !sameProcessContext(targets[index], row))) {
      // Changes may invalidate filters, visibility, or other write capabilities. Re-read the whole page.
      await load()
      return
    }
    result.forEach((next, index) => {
      const row = targets[index]
      row.parseProgress = next.parseProgress
      row.chunkCount = next.chunkCount
      row.parseMessage = managed(row) ? next.parseMessage : undefined
      row.syncError = managed(row) ? next.syncError : undefined
      row.updateTime = next.updateTime
    })
  } catch {
    if (current()) {
      clearRows()
      error.value = '解析进度读取失败，当前文档及操作能力无法确认，请刷新并核对访问权限。'
    }
  } finally {
    if (owner === pollGeneration) {
      polling.value = false
      pollController = undefined
      if (current()) schedulePoll()
    }
  }
}
const search = () => {
  if (!readable.value || modalOpen.value) return
  committed = { ...filters }
  pageNo.value = 1
  void load()
}
const reset = () => {
  Object.assign(filters, blankFilters())
  search()
}
const visibleRow = (row: AiDocumentVO) =>
  !blocked.value && rows.value.includes(row) && sameId(row.knowledgeId, selected.value?.id)
const currentRow = (row: AiDocumentVO) => canManage.value && visibleRow(row)
const canOpenChunks = (row: AiDocumentVO) =>
  canOpenProduct(router, 'chunk') &&
  row.canManageChunks === true &&
  !!idKey(row.knowledgeId) &&
  !!idKey(row.id)
const openChunks = (row: AiDocumentVO) => {
  if (visibleRow(row) && canOpenChunks(row))
    void router.push({
      name: productEntries.chunk.name,
      query: { knowledgeId: idKey(row.knowledgeId), documentId: idKey(row.id) }
    })
}
const openPreview = (row: AiDocumentVO) => {
  if (visibleRow(row) && canPreview(row)) previewTarget.value = { ...row }
}
const closePreview = () => {
  previewTarget.value = undefined
  void load()
}
const download = async (row: AiDocumentVO) => {
  if (!visibleRow(row) || !canDownload(row)) return
  const owner = generation
  const session = getSessionEpoch()
  const userId = userStore.getUser.id
  const target = { ...row }
  const abort = new AbortController()
  sourceController = abort
  downloading.value = true
  sourceFeedback.value = ''
  const current = () =>
    generation === owner &&
    sourceController === abort &&
    readable.value &&
    tabVisible.value &&
    isCurrentSession(session) &&
    userStore.getUser.id === userId &&
    canDownload(target)
  try {
    const latest = await getDocument(target.id)
    if (!current()) return
    if (
      !validDocument(latest, target.knowledgeId) ||
      !sameId(latest.id, target.id) ||
      latest.version !== target.version ||
      latest.name !== target.name ||
      !canDownload(latest)
    )
      throw new Error('changed document')
    const blob = await downloadDocument(target.id, abort.signal)
    if (!current()) return
    if (latest.fileSize != null && blob.size !== latest.fileSize)
      throw new Error('incomplete original')
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    try {
      link.href = url
      link.download = safeFileName(target.name)
      document.body.appendChild(link)
      link.click()
    } finally {
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 0)
    }
  } catch {
    if (current()) sourceFeedback.value = '下载失败，请刷新文档列表并核对当前下载权限。'
  } finally {
    if (sourceController === abort) {
      sourceController = undefined
      downloading.value = false
      schedulePoll()
    }
  }
}
const openDelete = (row: AiDocumentVO) => {
  if (!currentRow(row) || !canDelete(row)) return
  deleteTarget.value = { ...row }
  deleteSubmitted.value = false
  deleteFeedback.value = ''
}
const closeDelete = (visible: boolean) => {
  if (visible || deleteBusy.value) return
  deleteTarget.value = undefined
  void load()
}
const submitDelete = async () => {
  const target = deleteTarget.value
  if (
    !target ||
    deleteBusy.value ||
    deleteSubmitted.value ||
    !canDelete(target) ||
    !validRevision(target.revision)
  )
    return
  const session = getSessionEpoch()
  const owner = generation
  const userId = userStore.getUser.id
  const current = () =>
    deleteTarget.value === target &&
    owner === generation &&
    readable.value &&
    canManage.value &&
    canDelete(target) &&
    isCurrentSession(session) &&
    userStore.getUser.id === userId
  if (!current() || !tabVisible.value) return
  deleteBusy.value = true
  deleteSubmitted.value = true
  let dispatched = false
  try {
    const latest = await getDocument(target.id)
    if (!current()) return
    if (
      !tabVisible.value ||
      !validDocument(latest, target.knowledgeId) ||
      !sameId(latest.id, target.id) ||
      !sameProcessContext(target, latest) ||
      !canDelete(latest) ||
      latest.name !== target.name
    )
      throw new Error('changed document')
    dispatched = true
    const result = await deleteDocument(target.id, target.revision)
    if (!current()) return
    if (
      !result ||
      !sameId(result.id, target.id) ||
      !Object.hasOwn(taskLabels, result.status) ||
      (result.taskId != null && !validId(result.taskId)) ||
      (result.error != null && typeof result.error !== 'string')
    )
      throw new Error('invalid receipt')
    if (result.status === 'SUCCESS' && result.taskId == null) {
      deleteFeedback.value = '服务端确认本地清理成功，关闭后重新读取文档列表。'
      return
    }
    deleteFeedback.value = `任务回执：${taskLabels[result.status]}${result.taskId == null ? '' : `（任务 ID：${result.taskId}）`}${result.error ? `；${result.error}` : ''}。请核对实际任务及文档状态，勿重复提交。`
  } catch {
    if (current())
      deleteFeedback.value = dispatched
        ? '删除结果未确认，请核对文档及任务，勿重复提交。'
        : '当前文档状态或权限已变化，本次未提交。请关闭后刷新。'
  } finally {
    if (deleteTarget.value === target) deleteBusy.value = false
  }
}
const clearSourceActions = () => {
  previewTarget.value = undefined
  deleteTarget.value = undefined
  deleteBusy.value = false
  deleteSubmitted.value = false
  deleteFeedback.value = ''
  sourceFeedback.value = ''
  sourceController?.abort()
  sourceController = undefined
  downloading.value = false
}
const resetCommand = () => {
  command.value = undefined
  commandResults.value = []
  commandBusy.value = false
  commandSubmitted.value = false
  commandError.value = ''
}
const openProcess = (action: AiDocumentParseAction, selection: AiDocumentVO[]) => {
  if (!eligibleBatch(selection, action) || !selected.value) return
  stopPoll()
  resetCommand()
  command.value = {
    action,
    targets: selection.map((row) => ({ ...row })),
    library: selected.value,
    session: getSessionEpoch(),
    userId: userStore.getUser.id,
    owner: generation
  }
}
const closeProcess = () => {
  if (commandBusy.value) return
  resetCommand()
  void load()
}
const submitProcess = async () => {
  const intent = command.value
  if (!intent || commandBusy.value || commandSubmitted.value) return
  const current = () =>
    command.value === intent &&
    canManage.value &&
    canParse.value &&
    selected.value === intent.library &&
    userStore.getUser.id === intent.userId &&
    isCurrentSession(intent.session)
  if (!current() || !tabVisible.value || !ready.value || intent.owner !== generation) return
  const ids = intent.targets.map((row) => row.id)
  commandBusy.value = true
  commandSubmitted.value = true
  let dispatched = false
  try {
    // Recheck the complete batch after confirmation, never silently substitute a changed revision.
    const latest = await getDocumentProcessList(ids)
    if (!current()) return
    if (
      !tabVisible.value ||
      intent.owner !== generation ||
      !validProcessList(latest, intent.targets, intent.library.id) ||
      !latest.every(
        (row, index) =>
          sameProcessContext(intent.targets[index], row) &&
          row[parseActions[intent.action].flag] === true
      )
    ) {
      throw new Error('changed document context')
    }
    dispatched = true
    const submit = {
      parse: parseDocuments,
      'cancel-parse': cancelParseDocuments,
      reprocess: reprocessDocuments
    }[intent.action]
    const result = await submit(ids)
    if (!current()) return
    if (!validParseResults(result, ids)) throw new Error('invalid parse receipt')
    commandResults.value = result
  } catch {
    if (current())
      commandError.value = dispatched
        ? '未取得可确认的完整任务回执，结果未知。请关闭并核对文档及任务，勿重复提交。'
        : '文档状态、版本或操作权限无法重新确认，本次未提交；请关闭并刷新。'
  } finally {
    if (current()) {
      commandBusy.value = false
      if (dispatched) await load()
      else clearRows()
    }
  }
}
const openUpload = () => {
  if (!blocked.value && canManage.value && canUpload.value && selected.value)
    panel.value = { key: ++panelKey, mode: 'upload', knowledge: selected.value }
}
const openEdit = (row: AiDocumentVO) => {
  if (currentRow(row) && canEdit(row) && selected.value)
    panel.value = { key: ++panelKey, mode: 'edit', target: row, knowledge: selected.value }
}
const openFile = (row: AiDocumentVO, mode: 'replace' | 'retry') => {
  if (
    currentRow(row) &&
    (mode === 'replace' ? canReplaceFile(row) : canRetryFile(row)) &&
    selected.value
  )
    panel.value = { key: ++panelKey, mode, target: row, knowledge: selected.value }
}
const openTasks = (row: AiDocumentVO) => {
  if (currentRow(row) && managed(row) && row.canViewTasks === true) taskTarget.value = row
}
const closePanel = () => {
  panel.value = undefined
  void load()
}
const closeTasks = (visible: boolean) => {
  if (!visible && taskTarget.value) {
    taskTarget.value = undefined
    void load()
  }
}
watch(
  () =>
    [
      readable.value,
      selected.value,
      canUpload.value,
      canUpdate.value,
      canParse.value,
      userStore.getUser.id,
      [...userStore.getPermissions],
      userStore.getIsSetUser,
      getSessionEpoch()
    ] as const,
  () => {
    clearSourceActions()
    panel.value = undefined
    taskTarget.value = undefined
    resetCommand()
    pageNo.value = 1
    void load()
  },
  { flush: 'sync' }
)
watch(
  modalOpen,
  (open) => {
    if (open) stopPoll()
  },
  { flush: 'sync' }
)
const readRouteHint = () => {
  selectionValid.value = false
  selected.value = undefined
  knowledgeId.value = idKey(route.query.knowledgeId) || undefined
  invalidHint.value = Object.hasOwn(route.query, 'knowledgeId') && !knowledgeId.value
  ++directoryKey.value
}
watch(
  () => [route.name, route.query.knowledgeId],
  (next, previous) => {
    if (
      next[0] === 'EnterpriseAiKnowledgeDocument' &&
      (next[0] !== previous[0] || next[1] !== previous[1])
    )
      readRouteHint()
  },
  { flush: 'sync' }
)
const visibilityChanged = () => {
  tabVisible.value = document.visibilityState === 'visible'
  if (!tabVisible.value) {
    stopPoll()
    previewTarget.value = undefined
    sourceController?.abort()
    sourceController = undefined
    downloading.value = false
  } else if (active.value && !modalOpen.value) void load()
}
const activate = () => {
  if (active.value) return
  tabVisible.value = document.visibilityState === 'visible'
  document.addEventListener('visibilitychange', visibilityChanged)
  active.value = true
}
const deactivate = () => {
  document.removeEventListener('visibilitychange', visibilityChanged)
  active.value = false
  clearSourceActions()
  clearRows()
  panel.value = undefined
  taskTarget.value = undefined
  resetCommand()
}
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
</script>

<style scoped>
.document-access {
  max-width: 680px;
}

.document-secondary {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}
</style>
