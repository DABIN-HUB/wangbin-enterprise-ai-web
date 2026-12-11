<template>
  <ContentWrap>
    <el-empty v-if="!permitted" description="暂无知识库检索权限" />
    <template v-else>
      <h3 class="mt-0 mb-12px text-16px font-600">检索验证</h3>
      <el-form label-position="top" @submit.prevent="executeSearch">
        <div class="retrieval-fields">
          <el-form-item label="知识库" class="retrieval-library">
            <div class="retrieval-controls">
              <el-select
                v-model="knowledgeId"
                @change="clearHint"
                filterable
                clearable
                :loading="directoryLoading"
                :disabled="!directoryReady || !live"
                placeholder="请选择可检索知识库"
              >
                <el-option
                  v-for="row in libraries"
                  :key="String(row.id)"
                  :label="row.name"
                  :value="row.id"
                />
              </el-select>
              <el-button :disabled="!live" @click="loadDirectory">刷新授权目录</el-button>
            </div>
            <div v-if="library" class="retrieval-note">
              {{
                library.hasReadyDocuments ? '目录显示有就绪文档' : '目录显示暂无就绪文档'
              }}，实际范围以本次检索为准。
            </div>
          </el-form-item>
          <el-form-item label="最大命中数（Top K）">
            <el-input-number
              v-model="topK"
              :min="1"
              :max="library?.topK ?? 100"
              :precision="0"
              :disabled="!library"
              controls-position="right"
              placeholder="使用库配置"
            />
            <div class="retrieval-note"
              >库配置上限：{{ library?.topK ?? '-' }}，留空使用库配置。</div
            >
          </el-form-item>
        </div>
        <el-alert
          v-if="directoryError"
          :title="directoryError"
          type="error"
          :closable="false"
          show-icon
          class="mb-12px"
        />
        <p v-else-if="directoryLoading" class="retrieval-note" role="status">正在读取授权目录…</p>
        <p v-else-if="hintUnavailable" class="retrieval-note" role="status"
          >目标知识库无效、不在当前授权检索目录中或不可用，请重新选择。</p
        >
        <p v-else-if="directoryReady && !libraries.length" class="retrieval-note" role="status">
          当前暂无可检索知识库。
        </p>
        <el-form-item label="检索问题">
          <el-input
            v-model="query"
            type="textarea"
            :rows="4"
            :maxlength="4096"
            show-word-limit
            placeholder="输入需要从所选知识库检索的问题"
            :disabled="!live"
          />
        </el-form-item>
        <div class="retrieval-controls">
          <el-button
            type="primary"
            native-type="submit"
            :loading="searchLoading"
            :disabled="!canSearch"
          >
            执行检索
          </el-button>
          <el-button :disabled="!searchLoading && !result && !searchError" @click="clearResult">
            {{ searchLoading ? '取消当前等待' : '清除结果' }}
          </el-button>
        </div>
        <p class="retrieval-note mb-0">
          检索仅返回当前合法范围内的匹配摘要，不生成回答，不授予原文读取或下载权限。取消等待仅撤销当前页面展示，不保证服务端已停止执行。
        </p>
      </el-form>
    </template>
  </ContentWrap>
  <ContentWrap v-if="permitted">
    <h3 class="mt-0 mb-12px text-16px font-600">检索结果</h3>
    <p v-if="searchLoading" role="status" class="retrieval-note">正在执行真实知识库检索…</p>
    <el-alert
      v-else-if="searchError"
      :title="searchError"
      type="error"
      :closable="false"
      show-icon
    />
    <template v-else-if="result">
      <div class="retrieval-summary">
        <el-tag :type="statusTone(result.status)">{{ statusLabels[result.status] }}</el-tag>
        <span>保留命中：{{ result.hits.length }} 条</span>
        <el-tag v-if="result.limited" type="warning">覆盖或证据受限</el-tag>
      </div>
      <p class="retrieval-note" role="status">{{ statusDescriptions[result.status] }}</p>
      <p v-if="result.limited" class="retrieval-note">
        实际覆盖范围或证据数量受限（预算限制或上游失败等），不能据此认定已完整搜索。
      </p>
      <p class="retrieval-question">本次问题：{{ result.query }}</p>
      <el-table :data="result.knowledgeResults" class="mb-12px">
        <el-table-column label="知识库" prop="knowledgeName" min-width="180" />
        <el-table-column label="检索状态" min-width="110">
          <template #default="{ row }">
            <el-tag size="small" :type="statusTone(row.status)">{{
              statusLabels[row.status]
            }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="保留命中" prop="hitCount" width="100" />
        <el-table-column label="说明" min-width="160">
          <template #default="{ row }">{{ resultExplanation(row) }}</template>
        </el-table-column>
      </el-table>
      <ol v-if="result.hits.length" class="retrieval-hits">
        <li v-for="hit in result.hits" :key="hit.refNo" class="retrieval-hit">
          <div class="retrieval-hit-heading">
            <h4 class="m-0 text-14px font-600">{{ hit.refNo }}. {{ hit.documentName }}</h4>
            <el-tag v-if="hit.truncated" type="info" size="small">摘要已截断</el-tag>
          </div>
          <div class="retrieval-note retrieval-source">
            <span>知识库：{{ hit.knowledgeName }}</span>
            <span>文档版本：{{ hit.documentVersion }}</span>
            <span>相似度分数：{{ hit.score ?? '-' }}</span>
          </div>
          <div class="retrieval-excerpt">{{ hit.excerpt }}</div>
        </li>
      </ol>
    </template>
    <el-empty v-else description="请选择授权知识库并明确执行检索" :image-size="90" />
  </ContentWrap>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import type { AiId } from '@/api/enterprise-ai/common/types'
import {
  getRetrievableKnowledgeList,
  searchKnowledgeChunks,
  type RetrievableKnowledgeVO,
  type RetrievalKnowledgeResultVO,
  type RetrievalSearchReq,
  type RetrievalSearchRespVO,
  type RetrievalStatus
} from '@/api/enterprise-ai/knowledge/chunk'
import { useUserStoreWithOut } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import { captureAiSession, isCurrentAiSession } from '../../../sessionContext'
import { validId } from '../../components/knowledgeUi'
import { idKey } from '../../../workbenchUi'

defineOptions({ name: 'EnterpriseAiKnowledgeRetrieval' })

const user = useUserStoreWithOut()
const route = useRoute()
const ownRouteName = route.name
const active = ref(false)
const visible = ref(document.visibilityState === 'visible')
const permitted = computed(() => checkPermi(['enterprise-ai:knowledge:retrieve']))
const live = computed(
  () =>
    active.value &&
    visible.value &&
    permitted.value &&
    user.getIsSetUser &&
    route.name === ownRouteName
)
const libraries = shallowRef<RetrievableKnowledgeVO[]>([])
const directoryReady = ref(false)
const directoryLoading = ref(false)
const directoryError = ref('')
const knowledgeId = ref<AiId>()
const hintUnavailable = ref(false)
let pendingHint: string | undefined
let hintRequested = false
const clearHint = () => {
  pendingHint = undefined
  hintRequested = false
  hintUnavailable.value = false
}
const readRouteHint = () => {
  hintRequested = Object.hasOwn(route.query, 'knowledgeId')
  pendingHint = idKey(route.query.knowledgeId) || undefined
  hintUnavailable.value = hintRequested && !pendingHint
  knowledgeId.value = undefined
  query.value = ''
  topK.value = undefined
}
const query = ref('')
const topK = ref<number>()
const library = computed(() =>
  directoryReady.value && live.value
    ? libraries.value.find((row) => String(row.id) === String(knowledgeId.value))
    : undefined
)
const searchLoading = ref(false)
const searchError = ref('')
const result = shallowRef<RetrievalSearchRespVO>()
const validTopK = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 100
const statusLabels: Record<RetrievalStatus, string> = {
  SUCCESS: '检索成功',
  NO_HIT: '无命中',
  EMPTY_SCOPE: '空范围',
  PARTIAL: '部分结果',
  UPSTREAM_ERROR: '上游检索失败'
}
const statusDescriptions: Record<RetrievalStatus, string> = {
  SUCCESS: '已完成本次授权范围检索。',
  NO_HIT: '本次检索已完整执行，未获得匹配片段。',
  EMPTY_SCOPE: '当前没有符合检索资格的文档范围，未调用上游检索。',
  PARTIAL: '仅获得部分结果，未覆盖的范围不能视为无命中。',
  UPSTREAM_ERROR: '本次上游检索未成功，不能据此认定库内无匹配内容。'
}
const statusTone = (status: RetrievalStatus) => {
  switch (status) {
    case 'SUCCESS':
      return 'success'
    case 'PARTIAL':
      return 'warning'
    case 'UPSTREAM_ERROR':
      return 'danger'
    default:
      return 'info'
  }
}
// 只展示已知固定类别，不透传任何上游错误正文或未知错误字符串。
const upstreamErrorLabels: Record<string, string> = {
  INVALID_REQUEST: '上游检索参数不可用',
  HTTP_REJECTED: '上游服务拒绝请求',
  BUSINESS_REJECTED: '上游检索未被接受',
  TIMEOUT: '上游检索超时',
  TRANSPORT: '上游连接异常',
  MALFORMED_RESPONSE: '上游结果格式或来源无法验证',
  LIMIT_EXCEEDED: '上游响应超过限制'
}
const resultExplanation = (row: RetrievalKnowledgeResultVO) =>
  row.errorCode
    ? Object.hasOwn(upstreamErrorLabels, row.errorCode)
      ? upstreamErrorLabels[row.errorCode]
      : '检索范围或上游服务存在异常，请核对配置及服务状态。'
    : statusDescriptions[row.status]
const canSearch = computed(
  () =>
    !!library.value &&
    live.value &&
    !searchLoading.value &&
    query.value.trim().length > 0 &&
    query.value.trim().length <= 4096 &&
    (topK.value == null || (validTopK(topK.value) && topK.value <= library.value.topK))
)

let directoryGeneration = 0,
  searchGeneration = 0
let directoryAbort: AbortController | undefined, searchAbort: AbortController | undefined
let directorySession = captureAiSession()
const clearResult = () => {
  ++searchGeneration
  searchAbort?.abort()
  searchAbort = undefined
  searchLoading.value = false
  searchError.value = ''
  result.value = undefined
}
const clearDirectory = () => {
  ++directoryGeneration
  directoryAbort?.abort()
  directoryAbort = undefined
  libraries.value = []
  directoryReady.value = false
  directoryLoading.value = false
  directoryError.value = ''
  clearResult()
}
const guard = () => {
  const session = captureAiSession(),
    userId = user.getUser.id,
    path = route.fullPath
  return () =>
    live.value &&
    isCurrentAiSession(session) &&
    user.getUser.id === userId &&
    route.fullPath === path
}
const validDirectory = (rows: RetrievableKnowledgeVO[]) =>
  Array.isArray(rows) &&
  rows.every(
    (row) =>
      row &&
      validId(row.id) &&
      typeof row.name === 'string' &&
      validTopK(row.topK) &&
      typeof row.hasReadyDocuments === 'boolean'
  ) &&
  new Set(rows.map((row) => String(row.id))).size === rows.length
const loadDirectory = async () => {
  const previous = hintRequested
    ? pendingHint
    : isCurrentAiSession(directorySession)
      ? knowledgeId.value
      : undefined
  const requested = hintRequested
  clearDirectory()
  if (!live.value) return
  if (!isCurrentAiSession(directorySession)) {
    query.value = ''
    knowledgeId.value = undefined
    topK.value = undefined
  }
  directorySession = captureAiSession()
  const ticket = directoryGeneration,
    sessionCurrent = guard(),
    abort = new AbortController()
  directoryAbort = abort
  directoryLoading.value = true
  const current = () => ticket === directoryGeneration && sessionCurrent()
  try {
    const rows = await getRetrievableKnowledgeList(abort.signal)
    if (!current()) return
    if (!validDirectory(rows)) throw new Error('invalid retrieval directory')
    libraries.value = rows
    directoryReady.value = true
    const selected = rows.find((row) => String(row.id) === String(previous))
    knowledgeId.value = selected?.id
    hintUnavailable.value = (requested || previous != null) && !selected
    if (selected) clearHint()
    if (!selected || (topK.value != null && (!validTopK(topK.value) || topK.value > selected.topK)))
      topK.value = undefined
  } catch {
    if (current()) {
      knowledgeId.value = undefined
      topK.value = undefined
      directoryError.value = '授权检索目录读取失败，请刷新后重试。'
    }
  } finally {
    if (ticket === directoryGeneration) {
      directoryLoading.value = false
      directoryAbort = undefined
      if (!sessionCurrent()) clearDirectory()
    }
  }
}
const validStatus = (value: unknown): value is RetrievalStatus =>
  typeof value === 'string' && Object.hasOwn(statusLabels, value)
const sameKnowledge = (id: unknown, target: AiId) => validId(id) && String(id) === String(target)
// 单库检索不接受其他库、未归属结果或不符合有界摘要契约的回包。
const validResult = (
  response: RetrievalSearchRespVO,
  target: RetrievalSearchReq,
  limit: number
) => {
  if (
    !response ||
    response.query !== target.query ||
    !validStatus(response.status) ||
    typeof response.limited !== 'boolean' ||
    !Array.isArray(response.hits) ||
    response.hits.length > limit ||
    !Array.isArray(response.knowledgeResults) ||
    response.knowledgeResults.length !== 1
  )
    return false
  const row = response.knowledgeResults[0]
  if (
    !row ||
    !sameKnowledge(row.knowledgeId, target.knowledgeId) ||
    typeof row.knowledgeName !== 'string' ||
    !validStatus(row.status) ||
    row.hitCount !== response.hits.length ||
    (row.errorCode != null && typeof row.errorCode !== 'string')
  )
    return false
  if (
    (['NO_HIT', 'EMPTY_SCOPE', 'UPSTREAM_ERROR'] as RetrievalStatus[]).includes(response.status) &&
    response.hits.length !== 0
  )
    return false
  return (
    response.hits.every(
      (hit) =>
        hit &&
        Number.isSafeInteger(hit.refNo) &&
        hit.refNo > 0 &&
        sameKnowledge(hit.knowledgeId, target.knowledgeId) &&
        hit.knowledgeName === row.knowledgeName &&
        validId(hit.documentId) &&
        typeof hit.documentName === 'string' &&
        Number.isSafeInteger(hit.documentVersion) &&
        hit.documentVersion >= 0 &&
        typeof hit.excerpt === 'string' &&
        hit.excerpt.length <= 2000 &&
        (hit.score == null || (typeof hit.score === 'number' && Number.isFinite(hit.score))) &&
        typeof hit.truncated === 'boolean'
    ) && new Set(response.hits.map((hit) => hit.refNo)).size === response.hits.length
  )
}
const executeSearch = async () => {
  const selected = library.value
  if (!isCurrentAiSession(directorySession)) {
    void loadDirectory()
    return
  }
  if (!canSearch.value || !selected) return
  const target: RetrievalSearchReq = {
    knowledgeId: selected.id,
    query: query.value.trim(),
    ...(topK.value == null ? {} : { topK: topK.value })
  }
  const rawQuery = query.value
  clearResult()
  const ticket = searchGeneration,
    sessionCurrent = guard(),
    abort = new AbortController()
  searchAbort = abort
  searchLoading.value = true
  const current = () =>
    ticket === searchGeneration &&
    sessionCurrent() &&
    library.value === selected &&
    isCurrentAiSession(directorySession) &&
    query.value === rawQuery &&
    (topK.value ?? undefined) === target.topK
  try {
    const response = await searchKnowledgeChunks(target, abort.signal)
    if (!current()) return
    if (!validResult(response, target, target.topK ?? selected.topK))
      throw new Error('invalid retrieval response')
    result.value = response
  } catch {
    if (current()) {
      // 无法确认本次授权/结果时，不保留已加载许可目录，须重新读取再显式查询。
      clearDirectory()
      knowledgeId.value = undefined
      topK.value = undefined
      searchError.value = '检索请求失败或结果无法确认，请刷新授权目录后重试。'
    }
  } finally {
    if (ticket === searchGeneration) {
      searchLoading.value = false
      searchAbort = undefined
      if (!sessionCurrent()) clearDirectory()
    }
  }
}
watch(
  knowledgeId,
  () => {
    topK.value = undefined
    clearResult()
  },
  { flush: 'sync' }
)
watch([query, topK], clearResult, { flush: 'sync' })
watch(
  () => [
    live.value,
    user.getUser.id,
    user.getUser.deptId,
    [...user.getPermissions],
    [...user.getRoles],
    route.fullPath
  ],
  (next, previous) => {
    if (live.value && next[5] !== previous[5]) readRouteHint()
    if (next[1] !== previous[1] || !isCurrentAiSession(directorySession)) {
      knowledgeId.value = undefined
      query.value = ''
      topK.value = undefined
      pendingHint = undefined
      hintRequested = false
      hintUnavailable.value = false
    }
    if (live.value) void loadDirectory()
    else clearDirectory()
  },
  { flush: 'sync' }
)
const visibilityChanged = () => {
  visible.value = document.visibilityState === 'visible'
}
const sessionChanged = () => {
  if (!isCurrentAiSession(directorySession)) {
    if (live.value) void loadDirectory()
    else clearDirectory()
  }
}
const activate = () => {
  if (active.value) return
  visible.value = document.visibilityState === 'visible'
  document.addEventListener('visibilitychange', visibilityChanged)
  window.addEventListener('storage', sessionChanged)
  window.addEventListener('focus', sessionChanged)
  readRouteHint()
  active.value = true
}
const deactivate = () => {
  document.removeEventListener('visibilitychange', visibilityChanged)
  window.removeEventListener('storage', sessionChanged)
  window.removeEventListener('focus', sessionChanged)
  active.value = false
  clearDirectory()
}
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
</script>

<style scoped>
.retrieval-fields {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 0 24px;
}

.retrieval-library {
  flex: 1 1 360px;
  max-width: 580px;
  min-width: 0;
}

.retrieval-controls,
.retrieval-summary,
.retrieval-hit-heading,
.retrieval-source {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
}

.retrieval-controls {
  width: 100%;
}

.retrieval-controls :deep(.el-select) {
  flex: 1 1 200px;
  min-width: 0;
}

.retrieval-controls :deep(.el-button + .el-button) {
  margin-left: 0;
}

.retrieval-note {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.retrieval-question {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.retrieval-hits {
  padding: 0;
  margin: 0;
  list-style: none;
}

.retrieval-hit {
  padding: 16px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.retrieval-hit-heading {
  overflow-wrap: anywhere;
}

.retrieval-source {
  margin-top: 6px;
}

.retrieval-excerpt {
  margin-top: 10px;
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
