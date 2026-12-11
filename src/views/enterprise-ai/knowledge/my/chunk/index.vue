<template>
  <ContentWrap>
    <el-empty v-if="!permitted" description="暂无分段目录查询权限" />
    <template v-else>
      <el-form inline label-width="auto" @submit.prevent="searchDocs">
        <el-form-item label="知识库">
          <el-select
            v-model="libraryId"
            clearable
            filterable
            :loading="libraryLoading"
            :disabled="!libraryReady || modalOpen"
            placeholder="选择可访问的知识库"
            class="!w-280px"
            @change="changeLibrary"
          >
            <el-option
              v-for="row in libraries"
              :key="String(row.id)"
              :label="row.name"
              :value="row.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="文档名称"
          ><el-input
            v-model="name"
            clearable
            maxlength="255"
            :disabled="!library || modalOpen"
            placeholder="按文档名称查询"
            class="!w-220px"
        /></el-form-item>
        <el-form-item>
          <el-button native-type="submit" :disabled="!library || modalOpen">查询文档</el-button>
          <el-button :disabled="modalOpen" @click="loadLibraries">刷新授权目录</el-button>
        </el-form-item>
      </el-form>
      <el-alert
        v-if="libraryError || docError"
        :title="libraryError || docError"
        type="error"
        show-icon
        :closable="false"
        class="mb-12px"
      />
      <div v-if="library" class="chunk-note mb-12px"
        >当前库权限：{{
          library.capabilities
            .map((a) => (a === 'READ_SOURCE' ? '读取原文' : '文档管理'))
            .join('、')
        }}。文档目录独立于文档管理菜单。</div
      >
      <el-table
        v-loading="docsLoading"
        :data="docs"
        row-key="id"
        highlight-current-row
        max-height="340"
      >
        <el-table-column label="文档名称" prop="name" min-width="210" show-overflow-tooltip />
        <el-table-column label="版本" prop="version" width="76" />
        <el-table-column label="同步 / 解析" min-width="148">
          <template #default="{ row }"
            ><el-tag :type="syncTone(row.syncStatus)" size="small">{{
              syncLabel(row.syncStatus)
            }}</el-tag
            ><el-tag class="ml-6px" :type="parseTone(row.parseStatus)" size="small">{{
              parseLabels[row.parseStatus]
            }}</el-tag></template
          >
        </el-table-column>
        <el-table-column label="分段数" width="90"
          ><template #default="{ row }">{{ row.chunkCount ?? '-' }}</template></el-table-column
        >
        <el-table-column label="访问能力" min-width="128"
          ><template #default="{ row }"
            >{{ row.canRead ? '读取正文' : '不可读正文'
            }}{{ row.canCreate ? ' / 新增' : '' }}</template
          ></el-table-column
        >
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <el-button
              link
              type="primary"
              :disabled="modalOpen || docsLoading"
              @click="chooseDoc(row)"
              >{{ selectedDoc === row ? '当前文档' : '选择' }}</el-button
            >
            <el-button
              v-if="row.canViewTasks === true"
              link
              type="primary"
              :disabled="modalOpen || docsLoading"
              @click="openTasks(row)"
              >任务</el-button
            >
          </template>
        </el-table-column>
        <template #empty>{{
          docsLoading
            ? '正在读取文档…'
            : docError
              ? '文档目录不可用'
              : docsReady
                ? '暂无符合条件的文档'
                : '请选择知识库'
        }}</template>
      </el-table>
      <Pagination
        v-if="docsReady && !modalOpen"
        v-model:page="docPage"
        v-model:limit="docSize"
        :total="docTotal"
        @pagination="() => loadDocs()"
      />
      <div class="clear-both"></div>
      <p v-if="hintMissing" class="chunk-note"
        >跳转目标无效、不在当前授权目录或当前文档页中。请核对知识库或按名称查询文档。</p
      >
    </template>
  </ContentWrap>
  <ContentWrap v-if="permitted">
    <div class="flex flex-wrap items-center justify-between gap-8px mb-12px">
      <div
        ><h3 class="m-0 text-16px font-600">分段列表</h3
        ><div v-if="selectedDoc" class="chunk-note break-all"
          >{{ selectedDoc.name }} · 文档 ID：{{ selectedDoc.id }} · 版本
          {{ selectedDoc.version }}</div
        ></div
      >
      <div class="flex flex-wrap gap-8px">
        <el-button :disabled="!selectedDoc || modalOpen" @click="refreshCurrent"
          >刷新状态</el-button
        >
        <el-button
          v-if="mayWrite('create')"
          type="primary"
          :disabled="!operable"
          @click="openCreate"
          >新增分段</el-button
        >
        <el-button
          v-if="selectedDoc?.canViewTasks === true"
          :disabled="modalOpen"
          @click="openTasks(selectedDoc)"
          >文档任务</el-button
        >
      </div>
    </div>
    <el-alert
      v-if="chunkError"
      :title="chunkError"
      type="error"
      show-icon
      :closable="false"
      class="mb-12px"
    />
    <el-alert
      v-else-if="selectedDoc && !mayRead"
      title="当前文档正文不可读；仅展示服务端授权的管理能力及任务，不显示旧正文。"
      type="info"
      :closable="false"
      show-icon
      class="mb-12px"
    />
    <el-alert
      v-if="feedback"
      :title="feedback"
      type="warning"
      :closable="false"
      show-icon
      class="mb-12px"
    />
    <div v-if="mayRead && mayWrite('enable')" class="flex flex-wrap items-center gap-8px mb-12px">
      <span class="chunk-note">已选 {{ checked.length }} 项（单次最多 20 项）</span>
      <el-button :disabled="!canBatch" @click="openCommand('enable', checked, true)"
        >批量启用</el-button
      >
      <el-button :disabled="!canBatch" @click="openCommand('enable', checked, false)"
        >批量停用</el-button
      >
    </div>
    <el-table
      v-if="mayRead"
      ref="chunkTable"
      v-loading="chunkLoading"
      :data="chunks"
      row-key="chunkId"
      @selection-change="setChecked"
    >
      <el-table-column
        v-if="mayWrite('enable')"
        type="selection"
        width="48"
        :selectable="() => operable && chunkReady"
      />
      <el-table-column label="正文 / 分段 ID" min-width="320">
        <template #default="{ row }"
          ><div class="chunk-content">{{ row.content }}</div
          ><div class="chunk-note break-all mt-6px">{{ row.chunkId }}</div></template
        >
      </el-table-column>
      <el-table-column label="关键词" min-width="180">
        <template #default="{ row }"
          ><span v-if="row.keywords === null">未知</span
          ><span v-else-if="!row.keywords.length">无</span
          ><div v-else class="flex flex-wrap gap-4px"
            ><el-tag
              v-for="(word, index) in row.keywords"
              :key="index"
              size="small"
              type="info"
              class="chunk-keyword"
              >{{ word }}</el-tag
            ></div
          ></template
        >
      </el-table-column>
      <el-table-column label="可用" width="90"
        ><template #default="{ row }"
          ><el-tag :type="row.available ? 'success' : 'info'" size="small">{{
            row.available ? '启用' : '停用'
          }}</el-tag></template
        ></el-table-column
      >
      <el-table-column label="版本" prop="version" width="80" />
      <el-table-column label="操作" min-width="200" fixed="right">
        <template #default="{ row }">
          <el-button
            link
            type="primary"
            :disabled="!operable || !chunkReady"
            @click="openDetail(row)"
            >详情</el-button
          >
          <el-button
            v-if="mayWrite('update')"
            link
            type="primary"
            :disabled="!operable || !chunkReady"
            @click="openEdit(row)"
            >编辑</el-button
          >
          <el-button
            v-if="mayWrite('enable')"
            link
            type="warning"
            :disabled="!operable || !chunkReady"
            @click="openCommand('enable', [row], !row.available)"
            >{{ row.available ? '停用' : '启用' }}</el-button
          >
          <el-button
            v-if="mayWrite('delete')"
            link
            type="danger"
            :disabled="!operable || !chunkReady"
            @click="openCommand('delete', [row])"
            >删除</el-button
          >
        </template>
      </el-table-column>
      <template #empty>{{
        chunkLoading
          ? '正在读取远端分段…'
          : chunkError
            ? '分段读取失败，请刷新'
            : chunkReady
              ? '暂无分段'
              : '等待读取'
      }}</template>
    </el-table>
    <el-empty v-else-if="!selectedDoc" description="请先选择授权文档" />
    <Pagination
      v-if="mayRead && chunkReady && !modalOpen"
      v-model:page="chunkPage"
      v-model:limit="chunkSize"
      :total="chunkTotal"
      @pagination="loadChunks"
    />
    <div class="clear-both"></div>
    <p class="chunk-note mb-0"
      >分段正文来自当前真实远端文档映射；修改将推进文档业务版本，结果以任务和重新读取的文档状态为准。</p
    >
  </ContentWrap>
  <KnowledgeChunkForm
    v-if="form"
    :key="form.key"
    :mode="form.mode"
    :document="form.doc"
    :chunk="form.chunk"
    :loading="detailLoading"
    :load-error="detailError"
    :busy="writing"
    :submitted="submitted"
    :retryable="!!failedReceipt"
    :feedback="feedback"
    @recheck="recheckFailure"
    @close="closeModal"
    @submit="submitForm"
  />
  <el-dialog
    v-if="detailTarget"
    :model-value="true"
    title="分段详情"
    width="min(780px, 94vw)"
    @update:model-value="(v) => !v && closeModal()"
  >
    <div class="chunk-note break-all"
      >分段 ID：{{ detailTarget.chunkId }} · 版本 {{ detailTarget.version }}</div
    >
    <p v-if="detailLoading" role="status">正在读取当前分段…</p>
    <el-alert v-if="detailError" :title="detailError" type="error" :closable="false" show-icon />
    <template v-else-if="detail">
      <pre class="chunk-detail">{{ detail.content }}</pre
      ><p class="chunk-note"
        >关键词：{{ detail.keywords === null ? '未知' : detail.keywords.join('、') || '无' }}</p
      ><p>可用状态：{{ detail.available ? '启用' : '停用' }}</p></template
    >
    <template #footer><el-button @click="closeModal">关闭</el-button></template>
  </el-dialog>
  <el-dialog
    v-if="command"
    :model-value="true"
    :title="command.action === 'delete' ? '删除分段' : command.available ? '启用分段' : '停用分段'"
    width="min(640px, 94vw)"
    :show-close="!writing"
    :close-on-press-escape="!writing"
    :close-on-click-modal="false"
    @update:model-value="(v) => !v && closeModal()"
  >
    <p class="break-all"
      >{{ command.doc.name }}（ID：{{ command.doc.id }}，版本 {{ command.doc.version }}）·
      {{ command.ids.length }} 个分段</p
    >
    <ul class="chunk-ids"
      ><li v-for="id in command.ids" :key="id">{{ id }}</li></ul
    >
    <el-alert
      title="本操作将暂时关闭文档检索并推进版本；旧引用不代表新版本。"
      type="warning"
      show-icon
      :closable="false"
    />
    <p v-if="feedback" role="status" class="break-all">{{ feedback }}</p>
    <template #footer
      ><el-button :disabled="writing" @click="closeModal">关闭</el-button
      ><el-button
        v-if="!submitted"
        :type="command.action === 'delete' ? 'danger' : 'primary'"
        :loading="writing"
        @click="submitCommand"
        >确认操作</el-button
      ></template
    >
  </el-dialog>
  <el-drawer
    :model-value="!!taskTarget"
    :title="taskTarget ? `分段任务 · ${taskTarget.name}` : '分段任务'"
    size="min(1060px, 96vw)"
    destroy-on-close
    @update:model-value="(v) => !v && closeModal()"
  >
    <RagflowTaskStatus
      v-if="taskTarget && active && permitted"
      :key="String(taskTarget.id)"
      :knowledge-id="taskTarget.knowledgeId"
      :document-id="taskTarget.id"
      chunk-scope
      :visible="active"
    />
  </el-drawer>
</template>
<script setup lang="ts">
import { useRoute } from 'vue-router'
import { idKey } from '../../../workbenchUi'
import type { AiId } from '@/api/enterprise-ai/common/types'
import {
  createChunk,
  deleteChunk,
  getChunk,
  getChunkDocumentPage,
  getChunkKnowledgeList,
  getChunkPage,
  updateChunk,
  updateChunkStatus,
  type ChunkDocumentVO,
  type ChunkKnowledgeVO,
  type ChunkReceipt,
  type KnowledgeChunkVO
} from '@/api/enterprise-ai/knowledge/chunk'
import { getKnowledgeTaskPage } from '@/api/enterprise-ai/knowledge/task'
import { getSessionEpoch, isCurrentSession, useUserStoreWithOut } from '@/store/modules/user'
import { syncLabel, syncTone, validId, validRevision } from '../../components/knowledgeUi'
import { parseLabels, parseTone, sameId, taskLabels } from '../document/documentUi'
import RagflowTaskStatus from '../../components/RagflowTaskStatus.vue'
import KnowledgeChunkForm from './KnowledgeChunkForm.vue'
import {
  allowedRead,
  allowedWrite,
  chunkPerm,
  sameDocument,
  validChunk,
  validContent,
  validDoc,
  validLibrary,
  validPage,
  validReceipt,
  type ChunkAction
} from './chunkUi'

defineOptions({ name: 'EnterpriseAiKnowledgeChunk' })
const route = useRoute()
const user = useUserStoreWithOut()
const permitted = computed(() => chunkPerm('query'))
const active = ref(false)
const visible = ref(document.visibilityState === 'visible')
const live = computed(
  () =>
    active.value &&
    visible.value &&
    permitted.value &&
    user.getIsSetUser &&
    route.name === 'EnterpriseAiKnowledgeChunk'
)
const libraries = shallowRef<ChunkKnowledgeVO[]>([])
const libraryId = ref<AiId>()
const library = computed(() => libraries.value.find((row) => sameId(row.id, libraryId.value)))
const libraryLoading = ref(false),
  libraryReady = ref(false),
  libraryError = ref('')
const docs = shallowRef<ChunkDocumentVO[]>([])
const docPage = ref(1),
  docSize = ref(10),
  docTotal = ref(0),
  name = ref('')
let committedName = ''
const docsLoading = ref(false),
  docsReady = ref(false),
  docError = ref('')
const selectedDoc = shallowRef<ChunkDocumentVO>()
const chunks = shallowRef<KnowledgeChunkVO[]>([])
const chunkPage = ref(1),
  chunkSize = ref(10),
  chunkTotal = ref(0)
const chunkLoading = ref(false),
  chunkReady = ref(false),
  chunkError = ref('')
const checked = shallowRef<KnowledgeChunkVO[]>([])
const chunkTable = ref<{ clearSelection: () => void }>()
const detailLoading = ref(false),
  detailError = ref(''),
  detail = shallowRef<KnowledgeChunkVO>(),
  detailTarget = shallowRef<KnowledgeChunkVO>()
const form = shallowRef<{
  key: number
  mode: 'create' | 'update'
  doc: ChunkDocumentVO
  chunk?: KnowledgeChunkVO
  chunkId?: string
  recovered?: boolean
}>()
const failedReceipt = shallowRef<ChunkReceipt>()
const command = shallowRef<{
  doc: ChunkDocumentVO
  action: 'delete' | 'enable'
  ids: string[]
  available?: boolean
}>()
const taskTarget = shallowRef<ChunkDocumentVO>()
const writing = ref(false),
  submitted = ref(false),
  feedback = ref(''),
  hintMissing = ref(false)
let formKey = 0
let hintLibrary: AiId | undefined, hintDocument: AiId | undefined
const modalOpen = computed(
  () =>
    !!form.value || !!command.value || !!detailTarget.value || !!taskTarget.value || writing.value
)
const mayRead = computed(
  () =>
    !!selectedDoc.value &&
    !!library.value &&
    live.value &&
    allowedRead(selectedDoc.value, library.value)
)
const mayWrite = (action: ChunkAction) =>
  !!selectedDoc.value &&
  !!library.value &&
  live.value &&
  allowedWrite(selectedDoc.value, library.value, action)
const operable = computed(
  () =>
    live.value &&
    docsReady.value &&
    !!selectedDoc.value &&
    !docsLoading.value &&
    !chunkLoading.value &&
    !chunkError.value &&
    !modalOpen.value
)
const canBatch = computed(
  () =>
    operable.value &&
    chunkReady.value &&
    checked.value.length > 0 &&
    checked.value.length <= 20 &&
    checked.value.every((row) => chunks.value.includes(row))
)
// Independent owners for the directory, document page, chunk page and explicit detail read.
let libraryGen = 0,
  docsGen = 0,
  chunkGen = 0,
  detailGen = 0,
  contextGen = 0
let libraryAbort: AbortController | undefined,
  docsAbort: AbortController | undefined,
  chunkAbort: AbortController | undefined,
  detailAbort: AbortController | undefined
const sessionGuard = () => {
  const epoch = getSessionEpoch()
  const id = user.getUser.id
  return () => live.value && isCurrentSession(epoch) && user.getUser.id === id
}
const clearChunks = () => {
  ++chunkGen
  chunkAbort?.abort()
  chunkAbort = undefined
  chunks.value = []
  checked.value = []
  chunkTable.value?.clearSelection()
  chunkReady.value = false
  chunkLoading.value = false
  chunkTotal.value = 0
  chunkError.value = ''
}
const clearModal = () => {
  ++detailGen
  detailAbort?.abort()
  detailAbort = undefined
  detailLoading.value = false
  detailError.value = ''
  detail.value = undefined
  detailTarget.value = undefined
  form.value = undefined
  command.value = undefined
  taskTarget.value = undefined
  writing.value = false
  submitted.value = false
  failedReceipt.value = undefined
  feedback.value = ''
}
const clearDocs = () => {
  ++docsGen
  ++contextGen
  docsAbort?.abort()
  docsAbort = undefined
  docs.value = []
  docsReady.value = false
  docsLoading.value = false
  docTotal.value = 0
  docError.value = ''
  selectedDoc.value = undefined
  clearChunks()
  clearModal()
}
const clearLibraries = () => {
  ++libraryGen
  libraryAbort?.abort()
  libraryAbort = undefined
  libraries.value = []
  libraryReady.value = false
  libraryLoading.value = false
  libraryError.value = ''
  clearDocs()
}
const loadLibraries = async () => {
  clearLibraries()
  if (!live.value) return
  const ticket = libraryGen,
    session = sessionGuard(),
    abort = new AbortController()
  libraryAbort = abort
  libraryLoading.value = true
  const current = () => ticket === libraryGen && session()
  try {
    const result = await getChunkKnowledgeList(abort.signal)
    if (!current()) return
    if (
      !Array.isArray(result) ||
      !result.every(validLibrary) ||
      new Set(result.map((r) => String(r.id))).size !== result.length
    )
      throw new Error('invalid library directory')
    libraries.value = result
    libraryReady.value = true
    const desired = hintLibrary ?? libraryId.value
    hintLibrary = undefined
    libraryId.value = result.find((row) => sameId(row.id, desired))?.id
    if (library.value) await loadDocs()
    else if (desired != null) {
      hintDocument = undefined
      hintMissing.value = true
    }
  } catch {
    if (current()) {
      libraryError.value = '授权知识库目录读取失败，请刷新。'
      libraryId.value = undefined
    }
  } finally {
    if (ticket === libraryGen) {
      libraryLoading.value = false
      libraryAbort = undefined
    }
  }
}
const docParams = () => ({
  knowledgeId: library.value!.id,
  pageNo: docPage.value,
  pageSize: docSize.value,
  name: committedName || undefined
})
const loadDocs = async (preserveId?: AiId) => {
  const requested =
    typeof preserveId === 'string' || typeof preserveId === 'number' ? preserveId : hintDocument
  clearDocs()
  const lib = library.value
  if (!live.value || !lib) return
  const ticket = docsGen,
    session = sessionGuard(),
    params = docParams(),
    abort = new AbortController()
  docsAbort = abort
  docsLoading.value = true
  const current = () =>
    ticket === docsGen &&
    session() &&
    library.value === lib &&
    docPage.value === params.pageNo &&
    docSize.value === params.pageSize
  try {
    const result = await getChunkDocumentPage(params, abort.signal)
    if (!current()) return
    if (
      !validPage(
        result,
        params.pageSize,
        (row) => validDoc(row, lib),
        (row) => String(row.id)
      )
    )
      throw new Error('invalid documents')
    const last = Math.max(1, Math.ceil(result.total / params.pageSize))
    if (params.pageNo > last) {
      docPage.value = last
      await loadDocs(requested)
      return
    }
    docs.value = result.list
    docTotal.value = result.total
    docsReady.value = true
    hintDocument = undefined
    const match = result.list.find((row) => sameId(row.id, requested))
    hintMissing.value = requested != null ? !match : hintMissing.value
    if (match) {
      selectedDoc.value = match
      chunkPage.value = 1
      void loadChunks()
    }
  } catch {
    if (current()) docError.value = '文档目录读取失败，当前访问能力无法确认。请刷新授权目录。'
  } finally {
    if (ticket === docsGen) {
      docsLoading.value = false
      docsAbort = undefined
    }
  }
}
const changeLibrary = () => {
  docPage.value = 1
  name.value = ''
  committedName = ''
  hintDocument = undefined
  hintMissing.value = false
  void loadDocs()
}
const searchDocs = () => {
  if (!live.value || !library.value || modalOpen.value) return
  committedName = name.value.trim()
  docPage.value = 1
  hintDocument = undefined
  void loadDocs()
}
const chooseDoc = (row: ChunkDocumentVO) => {
  if (modalOpen.value || !docsReady.value || !docs.value.includes(row)) return
  ++contextGen
  clearChunks()
  clearModal()
  selectedDoc.value = row
  chunkPage.value = 1
  hintMissing.value = false
  void loadChunks()
}
const loadChunks = async () => {
  clearChunks()
  const doc = selectedDoc.value,
    lib = library.value
  if (!doc || !lib || !mayRead.value) return
  const ticket = chunkGen,
    session = sessionGuard(),
    params = { documentId: doc.id, pageNo: chunkPage.value, pageSize: chunkSize.value },
    abort = new AbortController()
  chunkAbort = abort
  chunkLoading.value = true
  const current = () =>
    ticket === chunkGen &&
    session() &&
    selectedDoc.value === doc &&
    library.value === lib &&
    mayRead.value &&
    chunkPage.value === params.pageNo &&
    chunkSize.value === params.pageSize
  try {
    const result = await getChunkPage(params, abort.signal)
    if (!current()) return
    if (
      !validPage(
        result,
        params.pageSize,
        (row) => validChunk(row, doc),
        (row) => row.chunkId
      )
    )
      throw new Error('invalid chunks')
    const last = Math.max(1, Math.ceil(result.total / params.pageSize))
    if (params.pageNo > last) {
      chunkPage.value = last
      await loadChunks()
      return
    }
    chunks.value = result.list
    chunkTotal.value = result.total
    chunkReady.value = true
  } catch {
    if (current()) chunkError.value = '分段读取失败或权限、文档版本已变化。请刷新状态。'
  } finally {
    if (ticket === chunkGen) {
      chunkLoading.value = false
      chunkAbort = undefined
    }
  }
}
const setChecked = (rows: KnowledgeChunkVO[]) => {
  checked.value = rows.filter((row) => chunks.value.includes(row))
}
const refreshCurrent = () => {
  if (selectedDoc.value && !modalOpen.value) void loadDocs(selectedDoc.value.id)
}
const openTasks = (row: ChunkDocumentVO) => {
  if (
    !modalOpen.value &&
    live.value &&
    docsReady.value &&
    docs.value.includes(row) &&
    row.canViewTasks === true &&
    library.value?.capabilities.includes('DOC_MANAGE')
  )
    taskTarget.value = row
}
const currentChunk = (row: KnowledgeChunkVO) =>
  operable.value && mayRead.value && chunkReady.value && chunks.value.includes(row)
const readDetail = async (source: KnowledgeChunkVO, update: boolean) => {
  const doc = selectedDoc.value!,
    lib = library.value!,
    ticket = ++detailGen,
    session = sessionGuard(),
    abort = new AbortController()
  detailAbort = abort
  detailLoading.value = true
  detailError.value = ''
  const current = () =>
    ticket === detailGen &&
    session() &&
    selectedDoc.value === doc &&
    library.value === lib &&
    mayRead.value
  try {
    const result = await getChunk(doc.id, source.chunkId, abort.signal)
    if (!current()) return
    if (!validChunk(result, doc) || result.chunkId !== source.chunkId)
      throw new Error('changed chunk')
    if (update && form.value && mayWrite('update')) form.value = { ...form.value, chunk: result }
    else if (!update && detailTarget.value) detail.value = result
  } catch {
    if (current()) {
      detailError.value = '当前分段详情无法确认，请关闭并刷新状态。'
      clearChunks()
    }
  } finally {
    if (ticket === detailGen) {
      detailLoading.value = false
      detailAbort = undefined
    }
  }
}
const openDetail = (row: KnowledgeChunkVO) => {
  if (currentChunk(row)) {
    detailTarget.value = { ...row }
    void readDetail(row, false)
  }
}
const openCreate = () => {
  if (operable.value && mayWrite('create') && selectedDoc.value) {
    feedback.value = ''
    submitted.value = false
    form.value = { key: ++formKey, mode: 'create', doc: selectedDoc.value }
  }
}
const openEdit = (row: KnowledgeChunkVO) => {
  if (currentChunk(row) && mayWrite('update') && selectedDoc.value) {
    feedback.value = ''
    submitted.value = false
    form.value = { key: ++formKey, mode: 'update', doc: selectedDoc.value, chunkId: row.chunkId }
    void readDetail(row, true)
  }
}
const openCommand = (
  action: 'enable' | 'delete',
  rows: KnowledgeChunkVO[],
  available?: boolean
) => {
  if (
    !selectedDoc.value ||
    !mayWrite(action) ||
    !rows.length ||
    rows.length > 20 ||
    (action === 'delete' && rows.length !== 1) ||
    !rows.every(currentChunk) ||
    new Set(rows.map((r) => r.chunkId)).size !== rows.length
  )
    return
  feedback.value = ''
  submitted.value = false
  command.value = { doc: selectedDoc.value, action, ids: rows.map((r) => r.chunkId), available }
}
const closeModal = () => {
  if (writing.value) return
  const id = selectedDoc.value?.id ?? taskTarget.value?.id
  const changed = submitted.value || !!detailError.value || !!taskTarget.value
  clearModal()
  if (changed && id != null) void loadDocs(id)
}
const submitMutation = async (
  doc: ChunkDocumentVO,
  action: ChunkAction,
  ids: string[],
  submit: () => Promise<ChunkReceipt>
) => {
  const lib = library.value
  const recovered = form.value?.recovered === true
  const allowed = () => !!lib && live.value && allowedWrite(doc, lib, action, recovered)
  if (
    !lib ||
    writing.value ||
    submitted.value ||
    selectedDoc.value !== doc ||
    !allowed() ||
    !validRevision(doc.revision)
  )
    return
  const owner = contextGen,
    session = sessionGuard(),
    intent = form.value ?? command.value,
    params = docParams()
  const current = () =>
    owner === contextGen &&
    session() &&
    selectedDoc.value === doc &&
    library.value === lib &&
    (form.value ?? command.value) === intent &&
    allowed()
  if (!intent || !current()) return
  writing.value = true
  submitted.value = true
  feedback.value = ''
  failedReceipt.value = undefined
  let dispatched = false
  try {
    const result = await getChunkDocumentPage(params)
    if (!current()) return
    if (
      !validPage(
        result,
        params.pageSize,
        (row) => validDoc(row, lib),
        (row) => String(row.id)
      )
    )
      throw new Error('invalid documents')
    const fresh = result.list.find((row) => sameId(row.id, doc.id))
    if (!fresh || !sameDocument(doc, fresh) || !allowedWrite(fresh, lib, action, recovered))
      throw new Error('changed document')
    // IDs originate exclusively in the current authorized page/detail. The server rechecks their exact belonging at write time.
    if (
      action !== 'create' &&
      !recovered &&
      (!allowedRead(fresh, lib) ||
        !ids.length ||
        ids.some((id) => !chunks.value.some((row) => row.chunkId === id)))
    )
      throw new Error('changed chunks')
    clearChunks()
    dispatched = true
    const receipt = await submit()
    if (!current()) return
    if (!validReceipt(receipt, doc.id)) throw new Error('invalid receipt')
    if (receipt.status === 'FAILED' && form.value && validId(receipt.taskId))
      failedReceipt.value = receipt
    feedback.value = `任务回执：${taskLabels[receipt.status]}${receipt.taskId == null ? '' : `（任务 ID：${receipt.taskId}）`}${receipt.error ? `；${receipt.error}` : ''}。${receipt.status === 'FAILED' ? '草稿保留，可显式核对失败任务与当前版本；不会自动重发。' : '请核对文档及任务实际状态，勿重复提交。'}`
  } catch {
    if (current()) {
      feedback.value = dispatched
        ? '未取得可确认的回执，结果未知。请核对任务和文档，勿重复提交。'
        : '当前授权、版本或分段状态无法确认，本次未提交。请关闭并刷新。'
      clearChunks()
    }
  } finally {
    if (owner === contextGen && (form.value ?? command.value) === intent) writing.value = false
  }
}
const recheckFailure = async () => {
  const target = form.value,
    receipt = failedReceipt.value,
    lib = library.value
  if (!target || !receipt || !lib || writing.value || !validId(receipt.taskId) || !submitted.value)
    return
  const owner = contextGen,
    session = sessionGuard(),
    params = docParams()
  const current = () =>
    owner === contextGen &&
    session() &&
    form.value === target &&
    library.value === lib &&
    failedReceipt.value === receipt
  writing.value = true
  try {
    const authorized = await getChunkKnowledgeList()
    if (!current()) return
    const freshLib = Array.isArray(authorized)
      ? authorized.find((row) => validLibrary(row) && sameId(row.id, lib.id))
      : undefined
    if (
      !freshLib ||
      !freshLib.capabilities.includes('DOC_MANAGE') ||
      (target.mode === 'update' && !freshLib.capabilities.includes('READ_SOURCE'))
    )
      throw new Error('changed scope')
    const result = await getChunkDocumentPage(params)
    if (!current()) return
    if (
      !validPage(
        result,
        params.pageSize,
        (row) => validDoc(row, freshLib),
        (row) => String(row.id)
      )
    )
      throw new Error('invalid page')
    const fresh = result.list.find((row) => sameId(row.id, target.doc.id))
    if (
      !fresh ||
      fresh.version !== target.doc.version ||
      fresh.name !== target.doc.name ||
      fresh.syncStatus !== 'FAILED' ||
      !validRevision(fresh.revision) ||
      String(fresh.revision) === String(target.doc.revision) ||
      !allowedWrite(fresh, freshLib, target.mode, true)
    )
      throw new Error('changed document')
    const tasks = await getKnowledgeTaskPage({
      knowledgeId: fresh.knowledgeId,
      documentId: fresh.id,
      status: 'FAILED',
      pageNo: 1,
      pageSize: 20
    })
    if (!current()) return
    if (
      !tasks ||
      !Array.isArray(tasks.list) ||
      !tasks.list.some(
        (row) =>
          sameId(row.id, receipt.taskId) &&
          sameId(row.knowledgeId, fresh.knowledgeId) &&
          sameId(row.documentId, fresh.id) &&
          row.status === 'FAILED' &&
          row.operation === (target.mode === 'create' ? 'CREATE_CHUNK' : 'UPDATE_CHUNK')
      )
    )
      throw new Error('missing failed task')
    libraries.value = libraries.value.map((row) => (sameId(row.id, freshLib.id) ? freshLib : row))
    docs.value = result.list
    docTotal.value = result.total
    selectedDoc.value = fresh
    form.value = { ...target, doc: fresh, recovered: true }
    submitted.value = false
    failedReceipt.value = undefined
    feedback.value = '已核对已知失败任务及当前文档版本。草稿保留，确认内容后可显式重新提交。'
  } catch {
    if (current()) {
      // No verified authorization/context: remove stale content and require a fresh selection.
      clearModal()
      void loadDocs(target.doc.id)
      // This refresh is asynchronous; the directory will show actual capabilities or error.
      feedback.value = '无法核对当前权限、版本及失败任务，已清除旧草稿，请重新选择。'
    }
  } finally {
    if (owner === contextGen) writing.value = false
  }
}
const submitForm = (payload: { content: string; keywords: string[] | null }) => {
  const target = form.value
  if (
    !target ||
    detailLoading.value ||
    detailError.value ||
    !validContent(payload.content, payload.keywords) ||
    !validRevision(target.doc.revision)
  )
    return
  const data = {
    documentId: target.doc.id,
    revision: target.doc.revision,
    content: payload.content,
    ...(payload.keywords === null ? {} : { keywords: [...payload.keywords] })
  }
  if (target.mode === 'create')
    void submitMutation(target.doc, 'create', [], () => createChunk(data))
  else if (target.chunkId && target.chunk?.chunkId === target.chunkId) {
    const chunkId = target.chunkId
    void submitMutation(target.doc, 'update', [chunkId], () => updateChunk({ ...data, chunkId }))
  }
}
const submitCommand = () => {
  const target = command.value
  if (!target || !validRevision(target.doc.revision)) return
  const { doc, action, ids, available } = target,
    revision = doc.revision!
  if (action === 'delete')
    void submitMutation(doc, action, ids, () => deleteChunk(doc.id, ids[0], revision))
  else if (typeof available === 'boolean')
    void submitMutation(doc, action, ids, () =>
      updateChunkStatus({ documentId: doc.id, revision, chunkIds: [...ids], available })
    )
}
const readHints = () => {
  hintLibrary = idKey(route.query.knowledgeId) || undefined
  hintDocument = hintLibrary != null ? idKey(route.query.documentId) || undefined : undefined
  hintMissing.value =
    (Object.hasOwn(route.query, 'knowledgeId') && hintLibrary == null) ||
    (Object.hasOwn(route.query, 'documentId') && hintDocument == null)
  libraryId.value = undefined
  docPage.value = 1
  committedName = ''
  name.value = ''
}
const visibilityChanged = () => {
  visible.value = document.visibilityState === 'visible'
}
watch(
  () => [
    live.value,
    user.getUser.id,
    user.getIsSetUser,
    [...user.getPermissions],
    getSessionEpoch()
  ],
  (next, previous) => {
    if (next[1] !== previous[1] || next[4] !== previous[4]) {
      libraryId.value = undefined
      hintLibrary = undefined
      hintDocument = undefined
      docPage.value = 1
      name.value = ''
      committedName = ''
    }
    if (live.value) void loadLibraries()
    else clearLibraries()
  },
  { flush: 'sync' }
)
watch(
  () => [route.name, route.query.knowledgeId, route.query.documentId],
  () => {
    if (route.name !== 'EnterpriseAiKnowledgeChunk') return
    readHints()
    if (live.value) void loadLibraries()
  },
  { flush: 'sync' }
)
const activate = () => {
  if (active.value) return
  visible.value = document.visibilityState === 'visible'
  document.addEventListener('visibilitychange', visibilityChanged)
  readHints()
  active.value = true
}
const deactivate = () => {
  document.removeEventListener('visibilitychange', visibilityChanged)
  active.value = false
  clearLibraries()
}
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
</script>
<style scoped>
.chunk-note {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.chunk-content {
  display: -webkit-box;
  overflow: hidden;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
}

.chunk-keyword {
  height: auto;
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
}

.chunk-detail {
  max-height: 60vh;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.chunk-ids {
  max-height: 160px;
  overflow: auto;
  overflow-wrap: anywhere;
}
</style>
