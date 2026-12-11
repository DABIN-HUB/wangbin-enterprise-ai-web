<template>
  <section class="message-sources" aria-label="回答引用来源" :aria-busy="loading">
    <header class="source-heading">
      <h3>引用来源</h3>
      <el-button v-if="canLoad" size="small" :loading="loading" @click="loadSources">
        刷新来源
      </el-button>
    </header>
    <p v-if="restricted" class="source-note" role="status">当前消息的来源不可查看。</p>
    <p v-else-if="!validSelection" class="source-note">请选择可查看的消息。</p>
    <p v-else-if="loading" class="source-note" role="status">正在读取当前授权的引用来源…</p>
    <el-alert v-else-if="error" type="error" :title="error" :closable="false" show-icon />
    <template v-else-if="sources !== undefined && canLoad">
      <el-empty v-if="!sources.length" description="本消息暂无引用来源" :image-size="64" />
      <ol v-else class="source-list">
        <li v-for="group in sourceGroups" :key="group.key" class="source-group">
          <h4>{{ group.label }}</h4>
          <ol class="source-list">
            <li v-for="source in group.rows" :key="source.refNo" class="source-item">
              <div class="source-title">
                <strong>[{{ source.refNo }}] {{ source.title }}</strong>
                <el-tag size="small" type="info">
                  {{ source.sourceType === 'KNOWLEDGE' ? '知识文档' : '业务工具' }}
                </el-tag>
                <el-tag
                  v-if="source.sourceType === 'KNOWLEDGE'"
                  size="small"
                  :type="source.versionStatus === 'HISTORICAL' ? 'warning' : 'info'"
                >
                  {{ source.versionStatus === 'HISTORICAL' ? '历史版本' : '当前版本' }}
                </el-tag>
              </div>
              <div class="source-meta source-note">
                <span v-if="source.sourceType === 'KNOWLEDGE'">
                  文档版本：{{ source.documentVersion ?? '-' }}
                </span>
                <span>位置：{{ locationLabel(source) }}</span>
                <span>相似度分数：{{ source.score ?? '-' }}</span>
              </div>
              <div class="source-excerpt">{{ source.excerpt || '-' }}</div>
              <p class="source-note source-access">{{ accessLabel(source) }}</p>
              <div
                v-if="allowed(source, 'preview') || allowed(source, 'download')"
                class="source-actions"
              >
                <el-button
                  v-if="allowed(source, 'preview')"
                  size="small"
                  :disabled="operating"
                  @click="openOriginal(source, 'preview')"
                  >预览原文</el-button
                >
                <el-button
                  v-if="allowed(source, 'download')"
                  size="small"
                  :disabled="operating"
                  @click="openOriginal(source, 'download')"
                  >下载原文</el-button
                >
              </div>
            </li>
          </ol>
        </li>
      </ol>
    </template>
    <p v-if="operating && !previewTarget" role="status" class="source-note"
      >正在核对授权并读取原文件…</p
    >
    <el-alert v-if="operationError" :title="operationError" type="warning" :closable="false" />
    <el-dialog
      v-if="previewTarget"
      :model-value="true"
      title="原文预览"
      width="min(1120px, 96vw)"
      destroy-on-close
      @update:model-value="closePreview"
    >
      <strong class="preview-title">{{ previewTarget.title }}</strong>
      <p class="source-note"
        >引用 [{{ previewTarget.refNo }}] · 文档 ID：{{ previewTarget.documentId }} · 版本
        {{ previewTarget.documentVersion }}</p
      >
      <p v-if="operating" role="status">正在核对授权并读取原文…</p>
      <pre v-else-if="previewText !== undefined" class="preview-text">{{ previewText }}</pre>
      <FilePreview
        v-else-if="previewUrl"
        :url="previewUrl"
        :file-name="safeFileName(previewTarget.title)"
        :file-type="previewExtension"
        :downloadable="false"
      />
      <p class="source-note"
        >预览不包含下载、打印或导出入口。原文件下载需独立授权；浏览器已接收的内容不等同于数字版权保护。</p
      >
      <template #footer><el-button @click="closePreview(false)">关闭</el-button></template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import { FilePreview } from '@/components/FilePreview'
import { downloadDocument, previewDocument } from '@/api/enterprise-ai/knowledge/document'
import { safeFileName } from '../../knowledge/my/document/documentUi'
import {
  sourcePreviewExtension,
  textTypes,
  trustedEngine
} from '../../knowledge/my/document/sourcePreviewUi'
import { idKey, readOwner } from '../../workbenchUi'
import type { AiId, SourceVO } from '@/api/enterprise-ai/common/types'
import {
  getSessionMessageSources,
  type AiMessageAccessStatus
} from '@/api/enterprise-ai/session/message'
import { useUserStoreWithOut } from '@/store/modules/user'
import { getAccessToken, getCurrentUserId } from '@/utils/auth'
import { checkPermi } from '@/utils/permission'
import { CACHE_KEY } from '@/hooks/web/useCache'
import { captureAiSession, isCurrentAiSession } from '../../sessionContext'

defineOptions({ name: 'EnterpriseAiSessionMessageSources' })

// 父工作台以当前历史投影提供消息归属；权限尚未确认时不请求来源。
const props = defineProps<{
  sessionId?: AiId | null
  messageId?: AiId | null
  accessStatus?: AiMessageAccessStatus | null
  isCurrent: () => boolean
}>()

const user = useUserStoreWithOut()
const route = useRoute()
const ownRouteName = route.name
const ownerSession = captureAiSession()
const ownerUserId = user.getUser.id
const active = ref(false)
const visible = ref(document.visibilityState === 'visible')
const identityInvalidated = ref(false)
const loading = ref(false)
const error = ref('')
const sources = shallowRef<SourceVO[]>()
const operationOwner = readOwner()
const operating = ref(false)
const operationError = ref('')
const previewTarget = shallowRef<SourceVO>()
const previewUrl = ref('')
const previewText = ref<string>()
const previewExtension = ref('')
const releaseOriginal = () => {
  operationOwner.invalidate()
  operating.value = false
  previewTarget.value = undefined
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
  previewText.value = undefined
  previewExtension.value = ''
}
const closePreview = (value: boolean) => {
  if (!value) releaseOriginal()
}
const sourceGroups = computed(() => {
  const groups = new Map<string, { key: string; label: string; rows: SourceVO[] }>()
  for (const source of sources.value ?? []) {
    const knowledge = idKey(source.knowledgeId)
    const document = idKey(source.documentId)
    const key = source.sourceType === 'KNOWLEDGE' ? `${knowledge}/${document}` : 'TOOL'
    let group = groups.get(key)
    if (!group) {
      group = {
        key,
        label:
          source.sourceType === 'KNOWLEDGE'
            ? `知识库 ID：${knowledge} / 文档 ID：${document}`
            : '业务工具',
        rows: []
      }
      groups.set(key, group)
    }
    group.rows.push(source)
  }
  return [...groups.values()]
})
const permitted = computed(
  () => checkPermi(['enterprise-ai:session:use']) && checkPermi(['enterprise-ai:agent:use'])
)
const validSelection = computed(() => !!idKey(props.sessionId) && !!idKey(props.messageId))
const restricted = computed(
  () =>
    identityInvalidated.value ||
    !user.getIsSetUser ||
    !permitted.value ||
    !props.isCurrent() ||
    (validSelection.value && props.accessStatus !== 'AVAILABLE')
)
const canLoad = computed(
  () =>
    active.value &&
    visible.value &&
    route.name === ownRouteName &&
    validSelection.value &&
    !restricted.value
)
const currentIdentity = () =>
  !identityInvalidated.value &&
  user.getIsSetUser &&
  user.getUser.id === ownerUserId &&
  isCurrentAiSession(ownerSession) &&
  !!getAccessToken() &&
  String(getCurrentUserId()) === String(ownerUserId)

const contextKey = computed(() =>
  JSON.stringify([
    canLoad.value,
    props.sessionId,
    props.messageId,
    props.accessStatus,
    route.fullPath,
    user.getUser.id,
    user.getUser.deptId,
    [...user.getPermissions],
    [...user.getRoles],
    props.isCurrent()
  ])
)

let generation = 0
let controller: AbortController | undefined
const clearSources = () => {
  releaseOriginal()
  operationError.value = ''
  ++generation
  controller?.abort()
  controller = undefined
  loading.value = false
  sources.value = undefined
  error.value = ''
}
const checkIdentity = () => {
  if (!currentIdentity()) {
    identityInvalidated.value = true
    clearSources()
    return false
  }
  return true
}

// 不将未知定位 JSON 或任意 URL 当成可展示的定位字段。
const locationLabel = (source: SourceVO) => {
  const page = source.location?.page
  return typeof page === 'number' && Number.isSafeInteger(page) && page > 0 ? `第 ${page} 页` : '-'
}
const accessLabel = (source: SourceVO) => {
  if (source.sourceType === 'TOOL') return '业务工具证据摘录，不适用文档原文操作。'
  if (source.versionStatus === 'HISTORICAL') return '历史版本摘录，不提供新版原文或下载入口。'
  return `原文读取：${allowed(source, 'preview') ? '有权限' : '无权限'}；下载：${allowed(source, 'download') ? '有权限' : '无权限'}。`
}
const allowed = (source: SourceVO, action: 'preview' | 'download') =>
  canLoad.value &&
  source.sourceType === 'KNOWLEDGE' &&
  source.versionStatus === 'CURRENT' &&
  !!idKey(source.knowledgeId) &&
  !!idKey(source.documentId) &&
  typeof source.documentVersion === 'number' &&
  Number.isSafeInteger(source.documentVersion) &&
  source.documentVersion >= 0 &&
  (action === 'preview'
    ? source.canReadSource === true && checkPermi(['enterprise-ai:knowledge-document:query'])
    : source.canDownload === true && checkPermi(['enterprise-ai:knowledge-document:download']))
const validSources = (rows: SourceVO[]) =>
  Array.isArray(rows) &&
  rows.length <= 100 &&
  rows.every(
    (row) =>
      row &&
      Number.isSafeInteger(row.refNo) &&
      row.refNo > 0 &&
      typeof row.title === 'string' &&
      row.title.length <= 255 &&
      typeof row.excerpt === 'string' &&
      row.excerpt.length <= 2000 &&
      (row.score == null || (typeof row.score === 'number' && Number.isFinite(row.score))) &&
      (row.location == null ||
        (typeof row.location === 'object' && !Array.isArray(row.location))) &&
      typeof row.canReadSource === 'boolean' &&
      typeof row.canDownload === 'boolean' &&
      (row.sourceType === 'KNOWLEDGE'
        ? !!idKey(row.knowledgeId) &&
          !!idKey(row.documentId) &&
          typeof row.documentVersion === 'number' &&
          Number.isSafeInteger(row.documentVersion) &&
          row.documentVersion >= 0 &&
          (row.versionStatus === 'CURRENT' ||
            (row.versionStatus === 'HISTORICAL' && !row.canReadSource && !row.canDownload))
        : row.sourceType === 'TOOL' &&
          row.versionStatus === 'NOT_APPLICABLE' &&
          !row.canReadSource &&
          !row.canDownload)
  ) &&
  new Set(rows.map((row) => row.refNo)).size === rows.length

const sameSource = (row: SourceVO, target: SourceVO) =>
  row.refNo === target.refNo &&
  row.sourceType === target.sourceType &&
  idKey(row.knowledgeId) === idKey(target.knowledgeId) &&
  idKey(row.documentId) === idKey(target.documentId) &&
  row.documentVersion === target.documentVersion &&
  row.versionStatus === target.versionStatus

const openOriginal = async (source: SourceVO, action: 'preview' | 'download') => {
  const messageId = idKey(props.messageId)
  if (
    operating.value ||
    !messageId ||
    !sources.value?.includes(source) ||
    !allowed(source, action) ||
    !checkIdentity()
  )
    return
  releaseOriginal()
  operationError.value = ''
  const target = { ...source }
  const context = contextKey.value
  const read = operationOwner.begin(
    () =>
      contextKey.value === context &&
      canLoad.value &&
      currentIdentity() &&
      !!sources.value?.some((row) => sameSource(row, target) && allowed(row, action))
  )
  operating.value = true
  if (action === 'preview') previewTarget.value = target
  try {
    // Every explicit operation reauthorizes the exact message/ref/document/version and independent capability.
    const rows = await getSessionMessageSources(messageId, read.signal)
    if (!read.current()) return
    if (!validSources(rows)) throw new Error('invalid source projection')
    const latest = rows.find((row) => sameSource(row, target))
    if (!latest || !allowed(latest, action)) throw new Error('source changed')
    sources.value = [...rows].sort((a, b) => a.refNo - b.refNo)
    const id = idKey(latest.documentId)
    const version = latest.documentVersion!
    const blob =
      action === 'preview'
        ? await previewDocument(id, read.signal, version)
        : await downloadDocument(id, read.signal, version)
    if (!read.current()) return
    if (action === 'preview') {
      const extension = sourcePreviewExtension(blob, latest.title)
      if (!extension) throw new Error('unsupported original MIME')
      if (textTypes.has(extension)) {
        const content = await blob.text()
        if (!read.current()) return
        previewText.value = content
      } else {
        if (!trustedEngine()) throw new Error('untrusted preview engine')
        previewExtension.value = extension
        previewUrl.value = URL.createObjectURL(blob)
      }
      previewTarget.value = latest
    } else {
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      try {
        link.href = url
        link.download = safeFileName(latest.title)
        document.body.appendChild(link)
        link.click()
      } finally {
        link.remove()
        setTimeout(() => URL.revokeObjectURL(url), 0)
      }
    }
  } catch {
    if (read.current()) {
      clearSources()
      operationError.value =
        '原文操作未完成（权限、版本、文件或可信预览配置可能变化），请刷新引用后核对。'
    }
  } finally {
    if (read.latest()) {
      operating.value = false
      if (!read.current()) {
        clearSources()
        checkIdentity()
      }
    }
  }
}

const loadSources = async () => {
  clearSources()
  const messageId = idKey(props.messageId)
  if (!canLoad.value || !messageId || !checkIdentity()) return
  const ticket = generation
  const context = contextKey.value
  const abort = new AbortController()
  controller = abort
  loading.value = true
  const current = () =>
    ticket === generation && contextKey.value === context && canLoad.value && currentIdentity()
  try {
    const rows = await getSessionMessageSources(messageId, abort.signal)
    if (!current()) return
    if (!validSources(rows)) throw new Error('invalid source projection')
    sources.value = [...rows].sort((a, b) => a.refNo - b.refNo)
  } catch {
    if (current()) error.value = '来源读取失败或当前授权无法确认，请刷新来源后重试。'
  } finally {
    if (ticket === generation) {
      controller = undefined
      loading.value = false
      checkIdentity()
    }
  }
}

// 同步撤下旧内容，待父组件本轮 props 更新完毕后再按最终选择发起新请求。
watch(
  contextKey,
  () => {
    clearSources()
    const ticket = generation
    void nextTick(() => {
      if (ticket === generation) void loadSources()
    })
  },
  { flush: 'sync' }
)
const visibilityChanged = () => {
  visible.value = document.visibilityState === 'visible'
  if (visible.value) checkIdentity()
}
const focusChanged = () => {
  if (checkIdentity() && canLoad.value) void loadSources()
}
const storageChanged = (event: StorageEvent) => {
  if (
    event.key === null ||
    event.key === CACHE_KEY.USER ||
    event.key === CACHE_KEY.TenantId ||
    event.key === CACHE_KEY.VisitTenantId ||
    event.key === 'ACCESS_TOKEN'
  ) {
    // 其他标签页登出后，即使同一账号随后登录，旧选择也不能继续归属于新会话。
    if (event.key === null || (event.key === 'ACCESS_TOKEN' && event.newValue === null)) {
      identityInvalidated.value = true
      clearSources()
      return
    }
    focusChanged()
  }
}
const activate = () => {
  if (active.value) return
  visible.value = document.visibilityState === 'visible'
  document.addEventListener('visibilitychange', visibilityChanged)
  window.addEventListener('focus', focusChanged)
  window.addEventListener('storage', storageChanged)
  checkIdentity()
  active.value = true
}
const deactivate = () => {
  document.removeEventListener('visibilitychange', visibilityChanged)
  window.removeEventListener('focus', focusChanged)
  window.removeEventListener('storage', storageChanged)
  active.value = false
  clearSources()
}
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
</script>

<style scoped>
.message-sources {
  min-width: 0;
  padding: 12px 0;
  border-top: 1px solid var(--el-border-color-lighter);
}

.source-heading,
.source-title,
.source-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
}

.source-heading {
  justify-content: space-between;
  margin-bottom: 10px;
}

.source-heading h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.source-note {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.source-list {
  padding: 0;
  margin: 0;
  list-style: none;
}

.source-item {
  padding: 12px 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.source-title strong {
  min-width: 0;
  overflow-wrap: anywhere;
}

.source-meta {
  margin-top: 6px;
}

.source-excerpt {
  padding: 10px 12px;
  margin-top: 8px;
  line-height: 1.65;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.source-access {
  margin: 8px 0 0;
}

.source-group h4 {
  margin: 12px 0 4px;
  font-size: 13px;
  overflow-wrap: anywhere;
  color: var(--el-text-color-secondary);
}

.source-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

.source-actions :deep(.el-button) {
  margin-left: 0;
}

.preview-title {
  overflow-wrap: anywhere;
}

.preview-text {
  max-height: 65vh;
  padding: 16px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
}
</style>
