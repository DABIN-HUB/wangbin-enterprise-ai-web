<template>
  <el-dialog
    :model-value="true"
    width="min(1120px, 96vw)"
    title="原文预览"
    destroy-on-close
    @update:model-value="close"
  >
    <div class="break-all mb-12px">
      <strong>{{ target.name }}</strong>
      <div class="preview-note">文档 ID：{{ target.id }} · 版本 {{ target.version }}</div>
    </div>
    <el-alert v-if="error" :title="error" type="warning" show-icon :closable="false" />
    <div v-else-if="loading" role="status" class="py-24px text-center">正在核对权限并读取原文…</div>
    <pre v-else-if="text !== undefined" class="preview-text">{{ text }}</pre>
    <FilePreview
      v-else-if="url"
      :url="url"
      :file-name="target.name"
      :file-type="extension"
      :downloadable="false"
    />
    <p class="preview-note mb-0"
      >预览不包含下载、打印或导出入口。原文件下载需单独授权；浏览器已接收的内容不等同于数字版权保护。</p
    >
    <template #footer><el-button @click="close(false)">关闭</el-button></template>
  </el-dialog>
</template>
<script setup lang="ts">
import { FilePreview } from '@/components/FilePreview'
import {
  getDocument,
  previewDocument,
  type AiDocumentVO
} from '@/api/enterprise-ai/knowledge/document'
import { getSessionEpoch, isCurrentSession, useUserStoreWithOut } from '@/store/modules/user'
import { canPreview, sameId, sameProcessContext, validDocument } from './documentUi'
import { mimeTypes, textTypes, trustedEngine } from './sourcePreviewUi'

defineOptions({ name: 'EnterpriseAiKnowledgeDocumentPreview' })
const props = defineProps<{ target: AiDocumentVO }>()
const emit = defineEmits<{ close: [] }>()
const user = useUserStoreWithOut()
const url = ref('')
const text = ref<string>()
const loading = ref(false)
const error = ref('')
const extension = computed(() =>
  (props.target.fileType || props.target.name.split('.').pop() || '')
    .toLowerCase()
    .replace(/^\./, '')
)

let generation = 0
let controller: AbortController | undefined
const release = () => {
  ++generation
  controller?.abort()
  controller = undefined
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = ''
  text.value = undefined
  loading.value = false
}
const close = (visible: boolean) => {
  if (visible) return
  release()
  emit('close')
}
const load = async () => {
  release()
  error.value = ''
  const target = props.target
  const ext = extension.value
  if (!canPreview(target)) {
    error.value = '当前原文预览权限不可用。'
    return
  }
  if (!Object.hasOwn(mimeTypes, ext)) {
    error.value = '当前文件格式不支持在线预览。'
    return
  }
  if (!textTypes.has(ext) && !trustedEngine()) {
    error.value = '尚未配置可信同源预览引擎，当前文件无法在线预览。'
    return
  }
  const ticket = generation
  const session = getSessionEpoch()
  const userId = user.getUser.id
  const abort = new AbortController()
  controller = abort
  const current = () =>
    generation === ticket &&
    props.target === target &&
    canPreview(target) &&
    isCurrentSession(session) &&
    user.getUser.id === userId
  loading.value = true
  try {
    const detail = await getDocument(target.id)
    if (!current()) return
    if (
      !validDocument(detail, target.knowledgeId) ||
      !sameId(detail.id, target.id) ||
      !sameProcessContext(target, detail) ||
      !canPreview(detail) ||
      detail.name !== target.name
    )
      throw new Error('changed document')
    const blob = await previewDocument(target.id, abort.signal)
    if (!current()) return
    const mime = blob.type.toLowerCase().split(';')[0].trim()
    if (
      !mimeTypes[ext].includes(mime) ||
      (target.fileSize != null && blob.size !== target.fileSize)
    )
      throw new Error('invalid preview MIME')
    if (textTypes.has(ext)) {
      const content = await blob.text()
      if (current()) text.value = content
    } else {
      if (!trustedEngine()) throw new Error('invalid preview configuration')
      url.value = URL.createObjectURL(blob)
    }
  } catch {
    if (current()) error.value = '原文读取失败或当前文件、授权已变化，请关闭后刷新文档列表。'
  } finally {
    if (generation === ticket) {
      loading.value = false
      controller = undefined
    }
  }
}
watch(
  () => [
    props.target,
    user.getUser.id,
    user.getIsSetUser,
    [...user.getPermissions],
    getSessionEpoch()
  ],
  () => close(false),
  { flush: 'sync' }
)
onMounted(load)
onDeactivated(release)
onBeforeUnmount(release)
</script>
<style scoped>
.preview-note {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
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
