<template>
  <Dialog
    v-model="visible"
    title="检索配置"
    width="min(640px, 95vw)"
    scroll
    max-height="min(620px, 70vh)"
    :before-close="beforeClose"
    :close-on-press-escape="!saving"
  >
    <div v-loading="loading" class="min-h-120px">
      <el-alert
        v-if="error"
        :title="error"
        type="error"
        show-icon
        :closable="false"
        class="mb-12px"
      />
      <template v-if="target && options && draft">
        <div class="mb-12px font-medium break-all">{{ target.name }}</div>
        <el-alert
          title="仅保存本地检索参数，用于后续问答，不会重新解析已有文档或发起远端检索。"
          type="info"
          :closable="false"
          show-icon
          class="mb-12px"
        />
        <el-form :model="draft" label-width="110px" :disabled="saving" @submit.prevent="save">
          <RetrievalConfigForm v-model="draft" :options="options" />
        </el-form>
      </template>
      <p v-else-if="!loading" class="text-secondary">请关闭弹窗并刷新列表后重新打开。</p>
    </div>
    <template #footer>
      <el-button type="primary" :loading="saving" :disabled="!canSave" @click="save"
        >保存</el-button
      >
      <el-button :disabled="saving" @click="close">取消</el-button>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import type { AiId } from '@/api/enterprise-ai/common/types'
import {
  getKnowledge,
  getKnowledgeParserOptions,
  updateKnowledgeSearchConfig,
  type AiKnowledgeParserOptions,
  type AiKnowledgeVO
} from '@/api/enterprise-ai/knowledge'
import { checkPermi } from '@/utils/permission'
import { validParserOptions, validRetrieval, type RetrievalDraft } from './knowledgeConfig'
import { canConfigureSearch, hasCapability, validId, validRevision } from './knowledgeUi'
import RetrievalConfigForm from './RetrievalConfigForm.vue'

defineOptions({ name: 'EnterpriseAiKnowledgeSearchConfigDialog' })
const emit = defineEmits<{ success: [] }>()
const message = useMessage()
const visible = ref(false)
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const target = ref<AiKnowledgeVO>()
const options = ref<AiKnowledgeParserOptions>()
const draft = ref<RetrievalDraft>()
let session = 0
const permitted = computed(
  () =>
    checkPermi(['enterprise-ai:knowledge:query']) && checkPermi(['enterprise-ai:knowledge:update'])
)
const canSave = computed(
  () =>
    visible.value &&
    permitted.value &&
    !loading.value &&
    !saving.value &&
    !!target.value &&
    !!options.value &&
    !!draft.value
)
const current = (owner: number) => owner === session && visible.value && permitted.value
const close = () => {
  visible.value = false
}
const beforeClose = (done: () => void) => {
  if (!saving.value) done()
}
watch(
  visible,
  (show) => {
    if (show) return
    ++session
    target.value = undefined
    options.value = undefined
    draft.value = undefined
    error.value = ''
    loading.value = false
  },
  { flush: 'sync' }
)
watch(
  permitted,
  (allowed) => {
    if (!allowed) close()
  },
  { flush: 'sync' }
)
onBeforeUnmount(close)
const open = async (id: AiId) => {
  if (!permitted.value || visible.value || saving.value || !validId(id)) return
  const owner = ++session
  visible.value = true
  loading.value = true
  error.value = ''
  try {
    const [data, fields] = await Promise.all([getKnowledge(id), getKnowledgeParserOptions()])
    if (!current(owner)) return
    if (
      !data ||
      String(data.id) !== String(id) ||
      !hasCapability(data, 'MANAGE') ||
      !canConfigureSearch(data) ||
      !validRevision(data.revision)
    ) {
      error.value = '当前知识库不可配置检索，请核对同步状态及管理权限。'
      return
    }
    if (!validParserOptions(fields) || !validRetrieval(data.retrievalConfig, fields))
      throw new Error('invalid retrieval configuration')
    target.value = data
    options.value = fields
    draft.value = { ...data.retrievalConfig }
  } catch {
    if (current(owner)) error.value = '检索配置读取失败，请重新打开。'
  } finally {
    if (owner === session) loading.value = false
  }
}
const save = async () => {
  const data = target.value
  const fields = options.value
  const retrieval = draft.value
  if (
    !canSave.value ||
    !data ||
    !fields ||
    !hasCapability(data, 'MANAGE') ||
    !canConfigureSearch(data) ||
    !validRevision(data.revision)
  )
    return
  if (!validRetrieval(retrieval, fields)) {
    error.value = '请核对检索参数范围、候选数及重排模型标识。'
    return
  }
  const owner = session
  const payload = {
    id: data.id,
    revision: data.revision,
    retrievalConfig: { ...retrieval, rerankModel: retrieval.rerankModel ?? null }
  }
  saving.value = true
  error.value = ''
  try {
    if ((await updateKnowledgeSearchConfig(payload)) !== true)
      throw new Error('update not confirmed')
    if (!current(owner)) return
    message.success('检索配置已保存')
    close()
    emit('success')
  } catch {
    if (current(owner))
      error.value = '保存失败或结果未确认，草稿已保留。请核对同步任务与最新修订后再操作。'
  } finally {
    saving.value = false
  }
}
defineExpose({ open, close })
</script>
