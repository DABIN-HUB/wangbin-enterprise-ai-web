<template>
  <Dialog
    v-model="visible"
    :title="mode === 'create' ? '新增知识库' : '编辑知识库'"
    width="min(780px, 95vw)"
    scroll
    max-height="min(720px, 72vh)"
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
      <template v-if="options">
        <el-alert
          :title="
            options.configAvailable
              ? 'RAGFlow 本地配置可用（未检测远端连接）'
              : 'RAGFlow 本地配置不可用，暂不能保存知识库'
          "
          :type="options.configAvailable ? 'info' : 'warning'"
          :closable="false"
          show-icon
          class="mb-12px"
        />
        <div v-if="options.configAvailable === false" class="mb-12px">
          <ProductLink entry="ragflow" label="前往 RAGFlow 配置" :disabled="saving" />
        </div>
      </template>
      <el-form
        v-if="ready && options && parserOptions && retrieval"
        :model="draft"
        label-width="110px"
        :disabled="saving || !options.configAvailable"
        @submit.prevent="save"
      >
        <el-divider content-position="left">基本信息</el-divider>
        <el-form-item label="知识库名称" required>
          <el-input v-model="draft.name" maxlength="100" show-word-limit />
        </el-form-item>
        <el-form-item label="归属部门">
          <el-tree-select
            v-model="draft.ownerDeptId"
            :data="departmentTree"
            :props="defaultProps"
            check-strictly
            filterable
            :clearable="mode === 'update' || !validId(options.defaultOwnerDeptId)"
            :placeholder="mode === 'create' ? '默认本人部门（无部门则留空）' : '无归属部门'"
            class="w-full"
            @clear="draft.ownerDeptId = undefined"
          />
          <div v-if="originalDeptMissing" class="knowledge-help"
            >当前归属部门不在启用目录，请选择有效部门。编辑时也可明确清除归属。</div
          >
        </el-form-item>
        <el-form-item label="分类">
          <el-input v-model="draft.category" maxlength="64" clearable />
        </el-form-item>
        <el-form-item label="标签">
          <el-select
            v-model="draft.tags"
            multiple
            filterable
            allow-create
            default-first-option
            :multiple-limit="100"
            clearable
            placeholder="输入标签后回车"
            class="w-full"
          >
            <el-option v-for="tag in draft.tags" :key="tag" :label="tag" :value="tag" />
          </el-select>
          <div class="knowledge-help">最多 100 项，每项最多 64 字符。</div>
        </el-form-item>
        <el-form-item label="简介">
          <el-input
            v-model="draft.description"
            type="textarea"
            :rows="3"
            maxlength="500"
            show-word-limit
          />
        </el-form-item>
        <el-form-item label="头像地址">
          <el-input
            v-model="draft.avatar"
            maxlength="512"
            clearable
            placeholder="可选，填写现有头像地址"
          />
        </el-form-item>
        <el-form-item label="启用状态">
          <el-radio-group v-model="draft.status" :disabled="mode === 'update'">
            <el-radio :value="0">启用</el-radio><el-radio :value="1">停用</el-radio>
          </el-radio-group>
          <div class="knowledge-help">{{
            mode === 'update' ? '请在列表中单独操作启停。' : '启用还需等待远端同步成功。'
          }}</div>
        </el-form-item>
        <el-divider content-position="left">解析与切片</el-divider>
        <el-form-item label="适配版本">{{ parserOptions.apiVersion }}</el-form-item>
        <el-form-item label="Embedding" required>
          <el-input
            v-model="draft.embeddingModel"
            maxlength="255"
            :disabled="!embeddingEditable"
            placeholder="model@factory"
          />
          <div class="knowledge-help">{{ embeddingHelp }}</div>
        </el-form-item>
        <RagflowParserForm
          v-model="draft.parserConfig"
          v-model:parser-type="draft.parserType"
          :options="parserOptions"
        />
        <el-divider content-position="left">检索策略</el-divider>
        <RetrievalConfigForm v-model="retrieval" :options="parserOptions" />
      </el-form>
      <p v-else-if="!loading" class="knowledge-help">请关闭弹窗，刷新列表后重新打开。</p>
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
import type { AiCommonStatus, AiId } from '@/api/enterprise-ai/common/types'
import {
  createMyKnowledge,
  getKnowledge,
  getKnowledgeCreateOptions,
  getKnowledgeParserOptions,
  updateMyKnowledge,
  type AiKnowledgeCreateOptions,
  type AiKnowledgeParserConfig,
  type AiKnowledgeParserOptions,
  type AiKnowledgeSaveFields,
  type AiKnowledgeVO
} from '@/api/enterprise-ai/knowledge'
import { getKnowledgeTaskPage } from '@/api/enterprise-ai/knowledge/task'
import { getSimpleDeptList, type DeptVO } from '@/api/system/dept'
import { defaultProps, handleTree } from '@/utils/tree'
import { checkPermi } from '@/utils/permission'
import { hasCapability, isEditCandidate, validId, validRevision } from './knowledgeUi'
import {
  copyParserConfig,
  validEmbedding,
  validParserConfig,
  validParserOptions,
  validRetrieval,
  type RetrievalDraft
} from './knowledgeConfig'
import ProductLink from '../../components/ProductLink.vue'
import RagflowParserForm from './RagflowParserForm.vue'
import RetrievalConfigForm from './RetrievalConfigForm.vue'

defineOptions({ name: 'EnterpriseAiKnowledgeForm' })
const emit = defineEmits<{ success: [] }>()
const message = useMessage()
type Mode = 'create' | 'update'
interface Draft {
  name: string
  description: string
  avatar: string
  ownerDeptId?: AiId
  category: string
  tags: string[]
  embeddingModel: string
  parserType: string
  parserConfig: AiKnowledgeParserConfig
  status: AiCommonStatus
}
const emptyDraft = (): Draft => ({
  name: '',
  description: '',
  avatar: '',
  category: '',
  tags: [],
  embeddingModel: '',
  parserType: '',
  parserConfig: {},
  status: 1
})
const draft = ref<Draft>(emptyDraft())
const visible = ref(false)
const mode = ref<Mode>('create')
const options = ref<AiKnowledgeCreateOptions>()
const original = ref<AiKnowledgeVO>()
const retrieval = ref<RetrievalDraft>()
const parserOptions = ref<AiKnowledgeParserOptions>()
const embeddingEditable = computed(
  () =>
    mode.value === 'create' ||
    (original.value?.syncStatus === 'READY' && original.value.documentCount === 0)
)
const embeddingHelp = computed(() =>
  mode.value === 'create'
    ? '填写已在 RAGFlow 管理端配置的完整模型标识。'
    : embeddingEditable.value
      ? '仅本地无文档且已同步的库可编辑；服务端仍须确认远端无文档、无分段且无在途任务。'
      : '已有文档、计数未知或同步未就绪时不可更换模型。如需切换，请新建知识库并重新导入文档。'
)
const departments = ref<DeptVO[]>([])
const departmentTree = computed(() => handleTree(departments.value.map((dept) => ({ ...dept }))))
const originalDeptMissing = computed(
  () =>
    draft.value.ownerDeptId != null &&
    (!validId(draft.value.ownerDeptId) ||
      !departments.value.some((dept) => String(dept.id) === String(draft.value.ownerDeptId)))
)
const loading = ref(false)
const saving = ref(false)
const ready = ref(false)
const error = ref('')
let session = 0
const permitted = computed(
  () =>
    checkPermi(['enterprise-ai:knowledge:query']) &&
    checkPermi([`enterprise-ai:knowledge:${mode.value}`])
)
const canSave = computed(
  () =>
    visible.value &&
    permitted.value &&
    ready.value &&
    options.value?.configAvailable === true &&
    !loading.value &&
    !saving.value
)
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
    draft.value = emptyDraft()
    original.value = undefined
    options.value = undefined
    parserOptions.value = undefined
    retrieval.value = undefined
    departments.value = []
    loading.value = false
    ready.value = false
    error.value = ''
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
const current = (owner: number) => owner === session && visible.value && permitted.value
const selectDept = (id?: AiId | null) =>
  id == null || id === 0 || id === '0'
    ? undefined
    : (departments.value.find((dept) => String(dept.id) === String(id))?.id ?? id)
// FAILED 无映射投影：只在实际任务记录证明是已映射库更新失败时允许编辑；否则使用原创建任务入口。
const hasMappedFailure = async (id: AiId) => {
  const page = await getKnowledgeTaskPage({
    knowledgeId: id,
    status: 'FAILED',
    pageNo: 1,
    pageSize: 100
  })
  return page.list.some(
    (task) =>
      String(task.knowledgeId) === String(id) &&
      task.documentId == null &&
      task.operation === 'UPDATE_DATASET' &&
      task.status === 'FAILED'
  )
}
const open = async (type: Mode, id?: AiId) => {
  if (
    visible.value ||
    saving.value ||
    !checkPermi(['enterprise-ai:knowledge:query']) ||
    !checkPermi([`enterprise-ai:knowledge:${type}`])
  )
    return
  mode.value = type
  const owner = ++session
  draft.value = emptyDraft()
  visible.value = true
  loading.value = true
  error.value = ''
  try {
    if (type === 'update' && !validId(id)) throw new Error('missing id')
    const config = await getKnowledgeCreateOptions()
    if (!current(owner)) return
    if (typeof config?.configAvailable !== 'boolean') throw new Error('invalid create options')
    options.value = config
    if (!config.configAvailable) return
    const [fields, directory, data] = await Promise.all([
      getKnowledgeParserOptions(),
      getSimpleDeptList(),
      type === 'update' && id != null ? getKnowledge(id) : Promise.resolve(undefined)
    ])
    if (!current(owner)) return
    if (!validParserOptions(fields) || fields.apiVersion !== config.apiVersion)
      throw new Error('invalid parser options')
    parserOptions.value = fields
    departments.value = directory
    if (type === 'update') {
      if (
        !data ||
        String(data.id) !== String(id) ||
        !hasCapability(data, 'MANAGE') ||
        !isEditCandidate(data) ||
        !validRevision(data.revision)
      ) {
        error.value = '当前知识库不可编辑，请核对同步状态及管理权限。'
        return
      }
      if (data.syncStatus === 'FAILED') {
        const mapped = await hasMappedFailure(data.id)
        if (!current(owner)) return
        if (!mapped) {
          error.value = '未确认已有远端映射，请先通过任务面板核对或重试原任务。'
          return
        }
      }
      if (
        !validParserConfig(data.parserType, data.parserConfig, fields) ||
        !validRetrieval(data.retrievalConfig, fields)
      )
        throw new Error('invalid stored configuration')
      original.value = data
      retrieval.value = { ...data.retrievalConfig }
      draft.value = {
        name: data.name,
        description: data.description ?? '',
        avatar: data.avatar ?? '',
        ownerDeptId: selectDept(data.ownerDeptId),
        category: data.category ?? '',
        tags: [...(data.tags ?? [])],
        embeddingModel: data.embeddingModel,
        parserType: data.parserType,
        parserConfig: copyParserConfig(data.parserConfig),
        status: data.status
      }
    } else {
      retrieval.value = { ...fields.defaultRetrievalConfig }
      draft.value.ownerDeptId = selectDept(config.defaultOwnerDeptId)
      draft.value.parserType = fields.supportedParsers.includes('general')
        ? 'general'
        : fields.supportedParsers[0]
    }
    ready.value = true
  } catch {
    if (current(owner)) error.value = '知识库配置、任务状态或部门目录读取失败，请重新打开。'
  } finally {
    if (owner === session) loading.value = false
  }
}
const save = async () => {
  if (!canSave.value || !parserOptions.value || !retrieval.value) return
  const owner = session
  const type = mode.value
  const target = original.value
  const form = draft.value
  const name = form.name.trim()
  const embeddingModel =
    type === 'update' && target && !embeddingEditable.value
      ? target.embeddingModel
      : form.embeddingModel
  const tags = [...form.tags]
  if (
    !name ||
    name.length > 100 ||
    form.description.length > 500 ||
    form.avatar.length > 512 ||
    form.category.length > 64
  ) {
    error.value = '请填写有效知识库名称，检查基本信息长度。'
    return
  }
  if (originalDeptMissing.value) {
    error.value = '请选择启用部门或清除归属部门。'
    return
  }
  if (tags.length > 100 || tags.some((tag) => !tag.trim() || tag.length > 64)) {
    error.value = '标签须为非空文本，最多 100 项，每项最多 64 字符。'
    return
  }
  if (form.status !== 0 && form.status !== 1) {
    error.value = '启用状态无效，请重新打开知识库。'
    return
  }
  if (!validEmbedding(embeddingModel)) {
    error.value = '请输入完整 model@factory 标识。'
    return
  }
  if (
    !validParserConfig(form.parserType, form.parserConfig, parserOptions.value) ||
    !validRetrieval(retrieval.value, parserOptions.value)
  ) {
    error.value = '请核对分段、父子分段及检索参数范围。'
    return
  }
  const payload: AiKnowledgeSaveFields = {
    name,
    description: form.description.trim() || null,
    avatar: form.avatar.trim() || null,
    ownerDeptId: form.ownerDeptId ?? null,
    category: form.category.trim() || null,
    tags,
    embeddingModel,
    parserType: form.parserType,
    parserConfig: copyParserConfig(form.parserConfig),
    retrievalConfig: { ...retrieval.value, rerankModel: retrieval.value.rerankModel ?? null },
    status: type === 'update' && target ? target.status : form.status
  }
  saving.value = true
  error.value = ''
  try {
    if (type === 'update') {
      if (
        !target ||
        !hasCapability(target, 'MANAGE') ||
        !validRevision(target.revision) ||
        (await updateMyKnowledge({ ...payload, id: target.id, revision: target.revision })) !== true
      )
        throw new Error('update not confirmed')
    } else if (!validId(await createMyKnowledge(payload))) throw new Error('create not confirmed')
    if (!current(owner)) return
    message.success('本地保存已受理，远端结果以同步状态和任务为准。')
    close()
    emit('success')
  } catch {
    if (current(owner))
      error.value = '保存失败或结果未确认，草稿已保留；请核对最新列表及任务状态后再操作。'
  } finally {
    saving.value = false
  }
}
defineExpose({ open, close })
</script>

<style scoped>
.knowledge-help {
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}
</style>
