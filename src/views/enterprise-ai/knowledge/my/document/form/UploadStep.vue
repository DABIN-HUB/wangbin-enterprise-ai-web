<template>
  <Dialog
    :model-value="true"
    :title="title"
    width="min(760px, 95vw)"
    scroll
    max-height="min(540px, 65vh)"
    :before-close="beforeClose"
    :close-on-press-escape="!saving"
    @update:model-value="close"
  >
    <div v-loading="loading" class="min-h-120px">
      <p class="mt-0 mb-12px text-14px">知识库：{{ knowledge.name }}</p>
      <p v-if="detail" class="document-help mt-0"
        >文档 ID：{{ detail.id }} / 当前版本：{{ detail.version }}</p
      >
      <el-alert
        v-if="error"
        :title="error"
        type="warning"
        :closable="false"
        show-icon
        class="mb-12px"
      />
      <el-alert
        v-if="mode !== 'upload'"
        :title="
          mode === 'replace'
            ? `替换「${detail?.name ?? target?.name}」：受理后原内容停止检索；新文件成功切换后形成新版本，旧文件由独立任务清理。`
            : `重新选择「${detail?.name ?? target?.name}」的文件：保留本地文档标识，按最新任务状态重新上传。`
        "
        type="info"
        :closable="false"
        show-icon
        class="mb-12px"
      />
      <template v-if="policy">
        <p class="document-help"
          >支持 {{ policy.extensions.join('、') }}；单文件 ≤
          {{ formatBytes(policy.maxFileBytes) }}，单批 ≤
          {{ formatBytes(policy.maxBatchBytes) }}，最多
          {{ mode === 'upload' ? policy.maxFiles : 1 }} 个。最终校验以服务端为准。</p
        >
        <template v-if="!submitted">
          <div class="file-drop" @dragover.prevent @drop.prevent="dropFiles">
            <Icon icon="ep:upload-filled" class="text-30px" />
            <el-button type="primary" plain :disabled="!ready || saving" @click="input?.click()"
              >选择文件</el-button
            >
            <span class="document-help">或将文件拖入此区域</span>
            <input
              ref="input"
              type="file"
              :multiple="mode === 'upload'"
              :accept="accept"
              hidden
              @change="pickFiles"
            />
          </div>
          <div class="flex flex-wrap items-center justify-between gap-8px mt-12px mb-8px">
            <span>已选 {{ files.length }} 个文件，{{ formatBytes(totalBytes) }}</span>
            <el-button link :disabled="saving || !files.length" @click="files = []">清空</el-button>
          </div>
          <el-table :data="fileRows" size="small" max-height="235">
            <el-table-column label="文件" min-width="180" show-overflow-tooltip prop="name" />
            <el-table-column label="大小" width="110" prop="size" />
            <el-table-column label="检查" min-width="140">
              <template #default="{ row }"
                ><span :class="row.issue ? 'document-error' : 'document-help'">{{
                  row.issue || '待提交'
                }}</span></template
              >
            </el-table-column>
            <el-table-column label="操作" width="70">
              <template #default="{ $index }"
                ><el-button link type="danger" :disabled="saving" @click="removeFile($index)"
                  >移除</el-button
                ></template
              >
            </el-table-column>
            <template #empty>尚未选择文件</template>
          </el-table>
          <p v-if="batchIssue" class="document-error" role="alert">{{ batchIssue }}</p>
          <div v-if="canParse" class="mt-12px">
            <el-checkbox v-model="autoParse" :disabled="saving || !ready"
              >上传及同步完成后自动提交解析</el-checkbox
            >
            <p class="document-help mt-0">提交解析不等于解析成功；以文档解析状态和实际进度为准。</p>
          </div>
        </template>
        <div v-if="saving" class="mt-12px" role="status">
          <p>{{
            transfer === 100
              ? '请求文件已传输，等待服务端逐件派发及受理结果…'
              : '正在传输文件并等待受理…'
          }}</p>
          <el-progress v-if="transfer != null" :percentage="transfer" />
          <p class="document-help">此处为请求传输进度，不是远端解析进度。请勿重复提交。</p>
        </div>
        <template v-if="receiptRows.length">
          <el-alert
            :title="resultSummary"
            type="info"
            :closable="false"
            show-icon
            class="mb-12px"
          />
          <el-table :data="receiptRows" max-height="320" size="small">
            <el-table-column label="批次" prop="batch" width="65" />
            <el-table-column label="文件" prop="name" min-width="160" show-overflow-tooltip />
            <el-table-column label="任务状态" width="100">
              <template #default="{ row }"
                ><el-tag size="small" :type="parseTone(row.status)">{{
                  taskLabels[row.status]
                }}</el-tag></template
              >
            </el-table-column>
            <el-table-column label="本地记录 / 任务" min-width="160">
              <template #default="{ row }"
                ><div>文档：{{ row.documentId ?? '-' }}</div
                ><div class="document-help">任务：{{ row.taskId ?? '-' }}</div></template
              >
            </el-table-column>
            <el-table-column label="说明" min-width="220">
              <template #default="{ row }"
                ><div class="file-result-note">{{ row.error || '-' }}</div
                ><div class="document-help">{{ resultAdvice(row) }}</div></template
              >
            </el-table-column>
          </el-table>
          <p class="document-help"
            >任务成功仅代表该操作完成；后续配置同步、旧版清理及解析请查看文档列表与任务。未知结果不可重新上传。</p
          >
          <el-button
            v-if="submitted && retryableRejections"
            :disabled="saving"
            @click="reselectRejected"
            >重新选择未受理的失败文件</el-button
          >
        </template>
      </template>
    </div>
    <template #footer>
      <el-button
        v-if="!submitted"
        type="primary"
        :loading="saving"
        :disabled="!canSubmit"
        @click="submit"
        >{{ mode === 'replace' ? '确认替换' : '上传文件' }}</el-button
      >
      <el-button :disabled="saving" @click="close">{{
        submitted ? '关闭并核对列表' : '取消'
      }}</el-button>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import type { AiKnowledgeDocumentAccessVO } from '@/api/enterprise-ai/knowledge'
import {
  getDocument,
  getDocumentUploadPolicy,
  replaceDocument,
  uploadDocuments,
  type AiDocumentFileResult,
  type AiDocumentUploadPolicy,
  type AiDocumentVO
} from '@/api/enterprise-ai/knowledge/document'
import { getSessionEpoch, isCurrentSession } from '@/store/modules/user'
import { validRevision } from '../../../components/knowledgeUi'
import {
  canReplaceFile,
  canRetryFile,
  docPerm,
  fileIssue,
  formatBytes,
  parseTone,
  sameId,
  taskLabels,
  validDocument,
  validFileResult,
  validPolicy
} from '../documentUi'

defineOptions({ name: 'EnterpriseAiDocumentUploadStep' })
const props = defineProps<{
  knowledge: AiKnowledgeDocumentAccessVO
  mode: 'upload' | 'replace' | 'retry'
  target?: AiDocumentVO
}>()
const emit = defineEmits<{ close: []; settled: [] }>()
const title = computed(() =>
  props.mode === 'replace' ? '替换文档' : props.mode === 'retry' ? '重新上传失败文档' : '上传文档'
)
const input = ref<HTMLInputElement>()
const files = shallowRef<File[]>([])
const results = ref<AiDocumentFileResult[]>([])
const batch = ref(1)
const previousResults = ref<(AiDocumentFileResult & { batch: number })[]>([])
const receiptRows = computed(() => [
  ...previousResults.value,
  ...results.value.map((row) => ({ ...row, batch: batch.value }))
])
const retryNames = ref<string[]>()
const policy = ref<AiDocumentUploadPolicy>()
const detail = ref<AiDocumentVO>()
const ready = ref(false)
const loading = ref(false)
const saving = ref(false)
const submitted = ref(false)
const transfer = ref<number>()
const error = ref('')
const autoParse = ref(false)
const canParse = computed(() => docPerm('parse'))
const session = getSessionEpoch()
let active = true
const permitted = () =>
  active &&
  isCurrentSession(session) &&
  docPerm('query') &&
  props.knowledge.capabilities.includes('DOC_MANAGE') &&
  (props.mode === 'replace' ? docPerm('update') : docPerm('upload'))
const allowedDetail = (row: AiDocumentVO) =>
  props.mode === 'replace' ? canReplaceFile(row) : canRetryFile(row)
const accept = computed(() => policy.value?.extensions.map((ext) => `.${ext}`).join(','))
const totalBytes = computed(() => files.value.reduce((sum, file) => sum + file.size, 0))
const fileRows = computed(() =>
  files.value.map((file) => ({
    name: file.name,
    size: formatBytes(file.size),
    issue: policy.value ? fileIssue(file, policy.value) : '尚未取得策略'
  }))
)
const batchIssue = computed(() => {
  if (!policy.value) return ''
  if (files.value.length > (props.mode === 'upload' ? policy.value.maxFiles : 1))
    return '文件数量超过上限，请移除多余文件。'
  if (totalBytes.value > policy.value.maxBatchBytes) return '文件总大小超过单批上限，请减少文件。'
  if (
    retryNames.value &&
    files.value.some(
      (file) =>
        files.value.filter((item) => item.name === file.name).length >
        retryNames.value!.filter((name) => name === file.name).length
    )
  )
    return '仅可重新选择上一批未受理失败项的同名文件，且不能超过失败项数量。'
  return ''
})
const canSubmit = computed(
  () =>
    permitted() &&
    ready.value &&
    !saving.value &&
    !submitted.value &&
    files.value.length > 0 &&
    !batchIssue.value &&
    fileRows.value.every((row) => !row.issue) &&
    (props.mode === 'upload' || (!!detail.value && allowedDetail(detail.value)))
)
const rejected = (row: AiDocumentFileResult) =>
  row.status === 'FAILED' && row.documentId == null && row.taskId == null
const eligibleRejections = computed(() =>
  results.value.filter(
    (row) =>
      rejected(row) && results.value.every((other) => other.name !== row.name || rejected(other))
  )
)
const retryableRejections = computed(
  () => props.mode === 'upload' && eligibleRejections.value.length > 0
)
const resultSummary = computed(() => {
  const count = (status: AiDocumentFileResult['status']) =>
    receiptRows.value.filter((row) => row.status === status).length
  return `累计回执 ${receiptRows.value.length} 项：成功 ${count('SUCCESS')}，失败 ${count('FAILED')}，结果未知 ${count('UNKNOWN')}，待执行或执行中 ${count('PENDING') + count('RUNNING')}，取消 ${count('CANCELLED')}。`
})
const resultAdvice = (row: AiDocumentFileResult) => {
  if (row.status === 'UNKNOWN') return '请核对记录和任务；不要重发。'
  if (row.status === 'FAILED')
    return rejected(row) && props.mode === 'upload'
      ? '无记录或任务回执，可明确重新选择文件。'
      : '关闭后核对文档最新状态及是否允许重新选择文件。'
  return '请核对文档同步及解析状态。'
}
const removeFile = (index: number) => {
  files.value = files.value.filter((_, i) => i !== index)
}
const addFiles = (picked: File[]) => {
  if (!ready.value || !permitted() || saving.value || submitted.value || !picked.length) return
  if (props.mode === 'upload') files.value = [...files.value, ...picked]
  else if (picked.length === 1) files.value = picked
  else error.value = '替换或重新上传只允许选择一个文件。'
}
const pickFiles = (event: Event) => {
  const element = event.target as HTMLInputElement
  addFiles(Array.from(element.files || []))
  element.value = ''
}
const dropFiles = (event: DragEvent) => addFiles(Array.from(event.dataTransfer?.files || []))
const load = async () => {
  ready.value = false
  if (!permitted()) return
  loading.value = true
  error.value = ''
  try {
    const [rules, row] = await Promise.all([
      getDocumentUploadPolicy(props.knowledge.id),
      props.target ? getDocument(props.target.id) : Promise.resolve(undefined)
    ])
    if (!permitted()) return
    if (
      !validPolicy(rules) ||
      (props.mode !== 'upload' &&
        (!row ||
          !props.target ||
          !validDocument(row, props.knowledge.id) ||
          !sameId(row.id, props.target.id) ||
          !allowedDetail(row) ||
          !validRevision(row.revision)))
    )
      throw new Error('invalid upload context')
    policy.value = rules
    detail.value = row
    ready.value = true
  } catch {
    if (permitted()) error.value = '上传策略或文档最新操作能力无法确认，请关闭弹窗刷新后重试。'
  } finally {
    if (active) loading.value = false
  }
}
const submit = async () => {
  if (!canSubmit.value) return
  const snapshot = [...files.value]
  const target = detail.value
  const parse = canParse.value && autoParse.value
  submitted.value = true
  saving.value = true
  transfer.value = undefined
  error.value = ''
  const progress = (percent: number | undefined) => {
    if (permitted() && saving.value) transfer.value = percent
  }
  try {
    const response =
      props.mode === 'upload'
        ? await uploadDocuments(props.knowledge.id, snapshot, parse, progress)
        : [await replaceDocument(target!.id, target!.revision!, snapshot[0], parse, progress)]
    if (!permitted()) return
    if (
      !Array.isArray(response) ||
      response.length !== snapshot.length ||
      !response.every((row, i) => validFileResult(row, snapshot[i], target?.id))
    )
      throw new Error('invalid upload receipt')
    results.value = response
    // 释放已确认为成功的本地文件；失败项草稿保留到关闭，不自动重发。
    files.value = snapshot.filter((_, i) => response[i].status === 'FAILED')
  } catch {
    if (permitted())
      error.value =
        '请求未取得可确认的完整回执，结果未知。请关闭并核对文档与任务，勿重复上传或替换。'
  } finally {
    if (active) {
      saving.value = false
      if (permitted()) emit('settled')
    }
  }
}
const reselectRejected = () => {
  if (!retryableRejections.value || !permitted() || saving.value) return
  // 新一轮明确选择，仅针对未受理拒绝项；不复用旧文件对象或自动提交。
  retryNames.value = eligibleRejections.value.map((row) => row.name)
  previousResults.value = receiptRows.value
  batch.value += 1
  error.value = '仅重新选择无文档或任务回执的同名失败文件；其余文件请在文档列表核对。'
  files.value = []
  results.value = []
  submitted.value = false
  autoParse.value = false
}
const close = () => {
  if (!saving.value) emit('close')
}
const beforeClose = (done: () => void) => {
  if (!saving.value) done()
}
onMounted(load)
onBeforeUnmount(() => {
  active = false
  files.value = []
  results.value = []
  detail.value = undefined
})
</script>

<style scoped>
.file-drop {
  display: flex;
  min-height: 110px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 12px;
  color: var(--el-text-color-secondary);
  border: 1px dashed var(--el-border-color);
  border-radius: 6px;
}

.document-help,
.document-error {
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.document-help {
  color: var(--el-text-color-secondary);
}

.document-error {
  color: var(--el-color-danger);
}

.file-result-note {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
