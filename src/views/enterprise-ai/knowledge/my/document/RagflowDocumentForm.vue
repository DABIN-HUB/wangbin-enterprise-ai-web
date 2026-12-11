<template>
  <Dialog
    :model-value="true"
    title="编辑文档"
    width="min(810px, 95vw)"
    scroll
    max-height="min(610px, 68vh)"
    :before-close="beforeClose"
    :close-on-press-escape="!saving"
    @update:model-value="close"
  >
    <div v-loading="loading" class="min-h-120px">
      <el-alert
        v-if="error"
        :title="error"
        type="warning"
        show-icon
        :closable="false"
        class="mb-12px"
      />
      <el-alert
        v-if="taskId != null"
        :title="`保存任务已受理（任务 ${taskId}），实际同步结果请查看文档任务。`"
        type="success"
        show-icon
        :closable="false"
        class="mb-12px"
      />
      <el-form
        v-if="detail"
        label-width="110px"
        :disabled="saving || submitted"
        @submit.prevent="save"
      >
        <p class="document-help mt-0"
          >{{ knowledge.name }} / 文档 {{ detail.id }} / 版本 {{ detail.version }}</p
        >
        <el-form-item label="文档名称" required
          ><el-input v-model="name" maxlength="255" show-word-limit
        /></el-form-item>
        <el-form-item label="启用状态">
          <el-radio-group v-model="status"
            ><el-radio :value="0">启用</el-radio
            ><el-radio :value="1">停用</el-radio></el-radio-group
          >
          <div class="document-help">停用将关闭本地检索资格；远端同步以实际任务为准。</div>
        </el-form-item>
        <el-divider content-position="left">业务元数据</el-divider>
        <p class="document-help">最多 100 项，仅支持文本、数值和布尔值；元数据不用于资源授权。</p>
        <div v-for="(entry, index) in metadata" :key="entry.keyId" class="metadata-row">
          <el-input
            v-model="entry.key"
            placeholder="键名"
            maxlength="128"
            :aria-label="`第 ${index + 1} 项元数据键`"
          />
          <el-select
            :model-value="entry.type"
            :aria-label="`第 ${index + 1} 项元数据类型`"
            @change="changeType(entry, $event)"
          >
            <el-option label="文本" value="string" /><el-option
              label="数值"
              value="number"
            /><el-option label="布尔值" value="boolean" />
          </el-select>
          <el-input
            v-if="entry.type === 'string'"
            v-model="entry.text"
            maxlength="4096"
            type="textarea"
            :autosize="{ minRows: 1, maxRows: 4 }"
            :aria-label="`第 ${index + 1} 项元数据文本值`"
          />
          <el-input
            v-else-if="entry.type === 'number'"
            v-model="entry.text"
            placeholder="有限数值"
            :aria-label="`第 ${index + 1} 项元数据数值`"
          />
          <el-select v-else v-model="entry.boolean" :aria-label="`第 ${index + 1} 项元数据布尔值`"
            ><el-option label="真 (true)" :value="true" /><el-option
              label="假 (false)"
              :value="false"
          /></el-select>
          <el-button link type="danger" @click="metadata.splice(index, 1)">移除</el-button>
        </div>
        <el-button :disabled="metadata.length >= 100" @click="addMetadata"
          ><Icon icon="ep:plus" class="mr-5px" />新增元数据</el-button
        >
        <el-divider content-position="left">文档解析设置</el-divider>
        <el-form-item label="解析器">
          <el-select
            v-model="parserType"
            class="w-full"
            placeholder="继承知识库"
            :clearable="!originalParser"
          >
            <el-option
              v-for="parser in parsers"
              :key="parser"
              :value="parser"
              :label="parserLabel(parser)"
            />
          </el-select>
          <div class="document-help"
            >未覆盖时沿用原配置；已保存的解析器不支持在此清空恢复继承。</div
          >
        </el-form-item>
        <el-form-item label="分段 Token 数">
          <div class="flex flex-wrap items-center gap-8px">
            <el-checkbox v-model="useChunk" :disabled="originalChunk">设置覆盖值</el-checkbox>
            <el-input-number v-if="useChunk" v-model="chunk" :min="1" :max="4096" :precision="0" />
          </div>
        </el-form-item>
        <el-form-item label="分隔符">
          <el-checkbox v-model="useDelimiter" :disabled="originalDelimiter">设置覆盖值</el-checkbox>
          <el-input
            v-if="useDelimiter"
            v-model="delimiter"
            type="textarea"
            :rows="2"
            maxlength="128"
            show-word-limit
          />
        </el-form-item>
        <el-form-item label="版面识别">
          <el-checkbox v-model="useLayout" :disabled="originalLayout">DeepDOC</el-checkbox>
        </el-form-item>
        <p class="document-help"
          >仅支持实际文档接口的参数；已有覆盖项不提供未确认的清空操作。解析参数变动会影响旧内容的检索资格，新的解析结果需另行确认。</p
        >
        <p v-if="validationError" class="document-error" role="alert">{{ validationError }}</p>
      </el-form>
    </div>
    <template #footer>
      <el-button
        v-if="!submitted"
        type="primary"
        :loading="saving"
        :disabled="!canSave"
        @click="save"
        >保存修改</el-button
      >
      <el-button :disabled="saving" @click="close">{{
        submitted ? '关闭并核对列表' : '取消'
      }}</el-button>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import type { AiCommonStatus, AiId } from '@/api/enterprise-ai/common/types'
import type { AiKnowledgeDocumentAccessVO } from '@/api/enterprise-ai/knowledge'
import {
  getDocument,
  updateDocument,
  type AiDocumentMetadata,
  type AiDocumentMetadataValue,
  type AiDocumentParserConfig,
  type AiDocumentVO
} from '@/api/enterprise-ai/knowledge/document'
import { getSessionEpoch, isCurrentSession } from '@/store/modules/user'
import { parserLabel, validId, validRevision } from '../../components/knowledgeUi'
import { canEdit, docPerm, hasControl, sameId, validDocument } from './documentUi'

defineOptions({ name: 'EnterpriseAiRagflowDocumentForm' })
const props = defineProps<{ knowledge: AiKnowledgeDocumentAccessVO; target: AiDocumentVO }>()
const emit = defineEmits<{ close: []; settled: [] }>()
const parsers = [
  'general',
  'qa',
  'manual',
  'table',
  'paper',
  'book',
  'laws',
  'presentation',
  'picture',
  'one',
  'audio',
  'email'
]
type MetadataType = 'string' | 'number' | 'boolean'
interface MetadataEntry {
  keyId: number
  key: string
  type: MetadataType
  text: string
  boolean: boolean
}
let nextKey = 0
const metadata = ref<MetadataEntry[]>([])
const name = ref('')
const status = ref<AiCommonStatus>(0)
const parserType = ref<string>()
const useChunk = ref(false)
const useDelimiter = ref(false)
const useLayout = ref(false)
const chunk = ref<number>()
const delimiter = ref('')
const detail = ref<AiDocumentVO>()
const originalParser = computed(() => !!detail.value?.parserType)
const originalChunk = computed(() => detail.value?.parserConfig?.chunk_token_num != null)
const originalDelimiter = computed(() => detail.value?.parserConfig?.delimiter != null)
const originalLayout = computed(() => detail.value?.parserConfig?.layout_recognize != null)
const loading = ref(false)
const saving = ref(false)
const submitted = ref(false)
const error = ref('')
const taskId = ref<AiId>()
const session = getSessionEpoch()
let active = true
const permitted = () =>
  active &&
  isCurrentSession(session) &&
  docPerm('query') &&
  docPerm('update') &&
  props.knowledge.capabilities.includes('DOC_MANAGE')
const validNumber = (value: number) =>
  Number.isFinite(value) && (!Number.isInteger(value) || Number.isSafeInteger(value))
const scalar = (value: unknown): value is AiDocumentMetadataValue =>
  typeof value === 'boolean' ||
  (typeof value === 'string' && value.length <= 4096) ||
  (typeof value === 'number' && validNumber(value))
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const validKey = (key: string) => !!key.trim() && key.length <= 128 && !hasControl(key)
const validMeta = (value: unknown) =>
  value == null ||
  (record(value) &&
    Object.keys(value).length <= 100 &&
    Object.entries(value).every(([key, val]) => validKey(key) && scalar(val)))
const validChunk = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 4096
const validConfig = (value: unknown) =>
  value == null ||
  (record(value) &&
    Object.entries(value).every(([key, val]) =>
      key === 'chunk_token_num'
        ? validChunk(val)
        : key === 'delimiter'
          ? typeof val === 'string' && val.length <= 128
          : key === 'layout_recognize' && val === 'DeepDOC'
    ))
const numberFromText = (text: string) =>
  /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text.trim()) ? Number(text.trim()) : NaN
const valueOf = (entry: MetadataEntry): AiDocumentMetadataValue =>
  entry.type === 'boolean'
    ? entry.boolean
    : entry.type === 'number'
      ? numberFromText(entry.text)
      : entry.text
const validationError = computed(() => {
  if (!name.value.trim() || name.value.length > 255 || hasControl(name.value))
    return '请输入有效文档名称（1–255 字符）。'
  if (
    metadata.value.length > 100 ||
    metadata.value.some((entry) => !validKey(entry.key) || !scalar(valueOf(entry)))
  )
    return '请检查元数据键名、值类型及长度；整数须可精确表示。'
  if (new Set(metadata.value.map((entry) => entry.key)).size !== metadata.value.length)
    return '元数据键名不能重复。'
  if (parserType.value && !parsers.includes(parserType.value)) return '解析器不受当前接口支持。'
  if (originalParser.value && !parserType.value) return '不支持清空已保存的解析器。'
  if (!parserType.value && (useChunk.value || useDelimiter.value || useLayout.value))
    return '设置文档解析参数前，请明确选择解析器。'
  if (
    (useChunk.value && !validChunk(chunk.value)) ||
    (useDelimiter.value && delimiter.value.length > 128)
  )
    return '请检查解析参数范围。'
  return ''
})
const canSave = computed(
  () =>
    permitted() &&
    !!detail.value &&
    canEdit(detail.value) &&
    !loading.value &&
    !saving.value &&
    !submitted.value &&
    !validationError.value
)
const addMetadata = () => {
  if (metadata.value.length < 100)
    metadata.value.push({ keyId: nextKey++, key: '', type: 'string', text: '', boolean: false })
}
const changeType = (entry: MetadataEntry, type: MetadataType) => {
  entry.type = type
  entry.text = ''
  entry.boolean = false
}
const load = async () => {
  if (!permitted()) return
  loading.value = true
  try {
    const row = await getDocument(props.target.id)
    if (!permitted()) return
    if (
      !validDocument(row, props.knowledge.id) ||
      !sameId(row.id, props.target.id) ||
      !canEdit(row) ||
      !validMeta(row.metadata) ||
      !validConfig(row.parserConfig) ||
      (row.parserType && !parsers.includes(row.parserType))
    )
      throw new Error('invalid document detail')
    name.value = row.name
    status.value = row.status
    parserType.value = row.parserType || undefined
    const config = row.parserConfig || {}
    useChunk.value = config.chunk_token_num != null
    chunk.value = config.chunk_token_num
    useDelimiter.value = config.delimiter != null
    delimiter.value = config.delimiter ?? ''
    useLayout.value = config.layout_recognize === 'DeepDOC'
    metadata.value = Object.entries(row.metadata || {}).map(([key, value]) => ({
      keyId: nextKey++,
      key,
      type: typeof value as MetadataType,
      text: typeof value === 'boolean' ? '' : String(value),
      boolean: value === true
    }))
    detail.value = row
  } catch {
    if (permitted())
      error.value = '文档详情或编辑权限无法确认，或配置包含不受支持的字段。请关闭并刷新列表。'
  } finally {
    if (active) loading.value = false
  }
}
const save = async () => {
  const row = detail.value
  if (!canSave.value || !row || !validRevision(row.revision)) return
  const config: AiDocumentParserConfig = {}
  if (useChunk.value && validChunk(chunk.value)) config.chunk_token_num = chunk.value
  if (useDelimiter.value) config.delimiter = delimiter.value
  if (useLayout.value) config.layout_recognize = 'DeepDOC'
  const body = {
    id: row.id,
    revision: row.revision,
    name: name.value.trim(),
    metadata: Object.fromEntries(
      metadata.value.map((entry) => [entry.key, valueOf(entry)])
    ) as AiDocumentMetadata,
    status: status.value,
    parserType: parserType.value || undefined,
    parserConfig: Object.keys(config).length ? config : undefined
  }
  submitted.value = true
  saving.value = true
  error.value = ''
  try {
    const result = await updateDocument(body)
    if (!permitted()) return
    if (!validId(result)) throw new Error('invalid task receipt')
    taskId.value = result
  } catch {
    if (permitted())
      error.value =
        '保存未取得可确认的任务回执，可能已受理。已保留本次草稿；请关闭并核对最新文档及任务，不要直接重发。'
  } finally {
    if (active) {
      saving.value = false
      if (permitted()) emit('settled')
    }
  }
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
  detail.value = undefined
  metadata.value = []
})
</script>

<style scoped>
.metadata-row {
  display: grid;
  grid-template-columns: minmax(120px, 1fr) 112px minmax(150px, 1.6fr) auto;
  align-items: start;
  gap: 8px;
  margin-bottom: 8px;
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

@media (width <= 640px) {
  .metadata-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
}
</style>
