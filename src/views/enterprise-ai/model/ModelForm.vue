<template>
  <Dialog
    v-model="visible"
    :title="mode === 'create' ? '新增模型' : '编辑模型'"
    width="min(760px, 96vw)"
    :fullscreen="false"
    scroll
    max-height="min(640px, calc(100vh - 180px))"
    :close-on-press-escape="!saving"
    :before-close="beforeClose"
  >
    <el-alert
      v-if="error"
      :title="error"
      show-icon
      type="error"
      :closable="false"
      class="mb-12px"
    />
    <div v-loading="loading" class="min-h-120px">
      <el-form
        v-if="ready"
        ref="formRef"
        :model="draft"
        :rules="rules"
        :disabled="saving"
        label-width="132px"
        @submit.prevent="save"
      >
        <el-divider content-position="left">基础配置</el-divider>
        <el-form-item label="类型 / 协议">
          <span>对话模型（CHAT） / OpenAI 兼容</span>
        </el-form-item>
        <el-form-item label="供应商" prop="providerId">
          <el-select
            v-model="draft.providerId"
            filterable
            placeholder="请选择启用供应商"
            class="w-full"
          >
            <el-option
              v-for="item in providers"
              :key="item.id"
              :label="item.name"
              :value="String(item.id)"
            />
            <el-option
              v-if="original && !enabledProvider(original.providerId)"
              :label="`${original.providerName || original.providerId}（不可用）`"
              :value="String(original.providerId)"
              disabled
            />
          </el-select>
          <div
            v-if="draft.providerId && !enabledProvider(draft.providerId)"
            class="mt-4px w-full text-12px text-[var(--el-color-warning)] leading-18px"
          >
            当前供应商不可用，可保留原供应商并停用模型，或改选已启用的供应商。存在助手引用时服务端禁止更换供应商。
          </div>
          <div
            v-else-if="!providers.length"
            class="mt-4px w-full text-12px text-[var(--el-text-color-secondary)]"
            >暂无启用供应商，请核对供应商配置和启用状态。</div
          >
        </el-form-item>
        <el-form-item label="模型名称" prop="name">
          <el-input v-model="draft.name" placeholder="业务展示名称" maxlength="255" />
        </el-form-item>
        <el-form-item label="模型标识" prop="model">
          <el-input v-model="draft.model" placeholder="请输入供应商实际模型标识" maxlength="255" />
          <div class="mt-4px w-full text-12px text-[var(--el-text-color-secondary)]"
            >该值用于请求供应商，不是展示名称。</div
          >
        </el-form-item>
        <el-form-item label="简介" prop="description">
          <el-input v-model="draft.description" type="textarea" :rows="2" maxlength="255" />
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-radio-group v-model="draft.status">
            <el-radio :value="0" :disabled="!enabledProvider(draft.providerId)">启用</el-radio>
            <el-radio :value="1">停用</el-radio>
          </el-radio-group>
          <div class="w-full text-12px text-[var(--el-text-color-secondary)] leading-18px"
            >启用仅表示配置允许使用；停用默认模型不会自动指定其他模型。</div
          >
        </el-form-item>
        <el-form-item label="排序" prop="sort">
          <el-input-number
            v-model="draft.sort"
            :min="-2147483648"
            :max="2147483647"
            :step="1"
            :precision="0"
            controls-position="right"
          />
        </el-form-item>
        <el-divider content-position="left">能力与参数</el-divider>
        <el-form-item label="流式输出" prop="supportsStreaming">
          <el-radio-group v-model="draft.supportsStreaming">
            <el-radio :value="true">支持</el-radio>
            <el-radio :value="false">不支持</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="工具调用（Tools）" prop="supportsTools">
          <el-radio-group v-model="draft.supportsTools">
            <el-radio :value="true">支持</el-radio>
            <el-radio :value="false">不支持</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="输入模态">
          <el-checkbox-group v-model="draft.inputModalities">
            <el-checkbox value="TEXT" disabled>文本</el-checkbox>
            <el-checkbox value="IMAGE">图片</el-checkbox>
          </el-checkbox-group>
          <div class="w-full text-12px text-[var(--el-text-color-secondary)] leading-18px"
            >文本必选。图片仅表示模型能力，不开放员工附件输入。能力由管理员配置，不自动探测。</div
          >
        </el-form-item>
        <el-form-item label="温度" prop="temperature">
          <el-input-number
            v-model="draft.temperature"
            :min="0"
            :max="2"
            :step="0.1"
            :value-on-clear="null"
            controls-position="right"
            placeholder="选填"
          />
          <el-button
            v-if="draft.temperature != null"
            link
            type="info"
            class="ml-8px"
            @click="draft.temperature = null"
            >清空</el-button
          >
        </el-form-item>
        <el-form-item label="最大输出 Token" prop="maxTokens">
          <el-input-number
            v-model="draft.maxTokens"
            :min="1"
            :max="2147483647"
            :step="1"
            :precision="0"
            :value-on-clear="null"
            controls-position="right"
            placeholder="选填"
          />
          <el-button
            v-if="draft.maxTokens != null"
            link
            type="info"
            class="ml-8px"
            @click="draft.maxTokens = null"
            >清空</el-button
          >
        </el-form-item>
        <el-form-item label="上下文 Token 上限" prop="contextTokenLimit">
          <el-input-number
            v-model="draft.contextTokenLimit"
            :min="1"
            :max="2147483647"
            :step="1"
            :precision="0"
            :value-on-clear="null"
            controls-position="right"
            placeholder="选填"
          />
          <el-button
            v-if="draft.contextTokenLimit != null"
            link
            type="info"
            class="ml-8px"
            @click="draft.contextTokenLimit = null"
            >清空</el-button
          >
          <div class="mt-4px w-full text-12px text-[var(--el-text-color-secondary)] leading-18px"
            >参数未知时留空；同时配置 Token 上限时，最大输出不得超过上下文上限。</div
          >
        </el-form-item>
      </el-form>
      <p v-else-if="!loading && error" class="text-[var(--el-text-color-secondary)]"
        >请关闭弹窗后重新打开，获取当前配置。</p
      >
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
import type { FormInstance, FormRules } from 'element-plus'
import type { AiCommonStatus, AiId } from '@/api/enterprise-ai/common/types'
import {
  AI_MODEL_PROVIDER_PLATFORM,
  AI_MODEL_TYPE,
  createModel,
  getModel,
  updateModel,
  type AiModelInputModality,
  type AiModelSaveFields
} from '@/api/enterprise-ai/model'
import {
  getModelProviderSimpleList,
  type AiModelProviderSimpleVO
} from '@/api/enterprise-ai/model/provider'
import { checkPermi } from '@/utils/permission'

defineOptions({ name: 'EnterpriseAiModelForm' })
const emit = defineEmits<{ success: [] }>()
const message = useMessage()
type Mode = 'create' | 'update'
interface Draft {
  providerId?: string
  name: string
  model: string
  description: string
  status: AiCommonStatus
  sort: number | null | undefined
  temperature: number | null | undefined
  maxTokens: number | null | undefined
  contextTokenLimit: number | null | undefined
  supportsStreaming: boolean
  supportsTools: boolean
  inputModalities: AiModelInputModality[]
}
interface Original {
  id: AiId
  providerId: AiId
  providerName: string | null
}
const emptyDraft = (): Draft => ({
  providerId: undefined,
  name: '',
  model: '',
  description: '',
  status: 1,
  sort: 0,
  temperature: null,
  maxTokens: null,
  contextTokenLimit: null,
  supportsStreaming: false,
  supportsTools: false,
  inputModalities: ['TEXT']
})
const visible = ref(false)
const mode = ref<Mode>('create')
const draft = ref<Draft>(emptyDraft())
const original = ref<Original>()
const providers = ref<AiModelProviderSimpleVO[]>([])
const formRef = ref<FormInstance>()
const loading = ref(false)
const saving = ref(false)
const ready = ref(false)
const error = ref('')
let session = 0
const permitted = computed(
  () =>
    checkPermi(['enterprise-ai:model:query']) && checkPermi([`enterprise-ai:model:${mode.value}`])
)
const canSave = computed(
  () => visible.value && permitted.value && ready.value && !loading.value && !saving.value
)
const enabledProvider = (id?: AiId) =>
  id == null
    ? undefined
    : providers.value.find(
        (item) => String(item.id) === String(id) && item.platform === AI_MODEL_PROVIDER_PLATFORM
      )
const validInt = (value: unknown, min: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= 2147483647
const rules: FormRules<Draft> = {
  providerId: [{ required: true, message: '请选择供应商', trigger: 'change' }],
  name: [{ required: true, whitespace: true, message: '请输入模型名称', trigger: 'blur' }],
  model: [{ required: true, whitespace: true, message: '请输入模型标识', trigger: 'blur' }],
  sort: [
    {
      required: true,
      type: 'integer',
      min: -2147483648,
      max: 2147483647,
      message: '排序须为整数',
      trigger: 'blur'
    }
  ],
  temperature: [
    {
      validator: (_rule, value, callback) =>
        value == null ||
        (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 2)
          ? callback()
          : callback(new Error('温度范围为 0–2')),
      trigger: 'blur'
    }
  ],
  maxTokens: [
    {
      validator: (_rule, value, callback) =>
        value == null || validInt(value, 1)
          ? callback()
          : callback(new Error('请填写正整数或留空')),
      trigger: 'blur'
    }
  ],
  contextTokenLimit: [
    {
      validator: (_rule, value, callback) =>
        value == null || validInt(value, 1)
          ? callback()
          : callback(new Error('请填写正整数或留空')),
      trigger: 'blur'
    }
  ]
}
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
    providers.value = []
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
const current = (owner: number) => owner === session && visible.value && permitted.value
const open = async (type: Mode, id?: AiId) => {
  if (
    visible.value ||
    saving.value ||
    !checkPermi(['enterprise-ai:model:query']) ||
    !checkPermi([`enterprise-ai:model:${type}`])
  )
    return
  const owner = ++session
  mode.value = type
  draft.value = emptyDraft()
  original.value = undefined
  providers.value = []
  error.value = ''
  ready.value = false
  loading.value = true
  visible.value = true
  try {
    if (type === 'update' && id == null) throw new Error('missing model id')
    const [directory, data] = await Promise.all([
      getModelProviderSimpleList(),
      type === 'update' && id != null ? getModel(id) : Promise.resolve(undefined)
    ])
    if (!current(owner)) return
    if (type === 'update') {
      if (
        !data ||
        String(data.id) !== String(id) ||
        data.platform !== AI_MODEL_PROVIDER_PLATFORM ||
        data.type !== AI_MODEL_TYPE ||
        !data.inputModalities.includes('TEXT')
      ) {
        error.value = '模型配置无效，无法编辑。'
        return
      }
      original.value = { id: data.id, providerId: data.providerId, providerName: data.providerName }
      draft.value = {
        providerId: String(data.providerId),
        name: data.name,
        model: data.model,
        description: data.description ?? '',
        status: data.status,
        sort: data.sort,
        temperature: data.temperature ?? null,
        maxTokens: data.maxTokens ?? null,
        contextTokenLimit: data.contextTokenLimit ?? null,
        supportsStreaming: data.supportsStreaming,
        supportsTools: data.supportsTools,
        inputModalities: [...data.inputModalities]
      }
    }
    providers.value = directory
    ready.value = true
  } catch {
    if (current(owner)) error.value = '模型配置或启用供应商目录读取失败。'
  } finally {
    if (owner === session) loading.value = false
  }
}
const save = async () => {
  if (!canSave.value || !formRef.value) return
  const owner = session
  const type = mode.value
  const target = original.value
  saving.value = true
  error.value = ''
  try {
    const validated = await formRef.value.validate().catch(() => false)
    if (!validated || !current(owner)) return
    const value = draft.value
    const provider = enabledProvider(value.providerId)
    const retainsOriginal =
      type === 'update' && target && value.providerId === String(target.providerId)
    const providerId =
      provider?.id ?? (retainsOriginal && value.status === 1 ? target?.providerId : undefined)
    if (providerId == null) {
      error.value = '请选择启用供应商，或保留原供应商并停用当前模型。'
      return
    }
    if (
      value.maxTokens != null &&
      value.contextTokenLimit != null &&
      value.maxTokens > value.contextTokenLimit
    ) {
      error.value = '最大输出 Token 不得超过上下文 Token 上限。'
      return
    }
    if (!validInt(value.sort, -2147483648) || value.sort == null) return
    const fields: AiModelSaveFields = {
      providerId,
      name: value.name.trim(),
      model: value.model.trim(),
      description: value.description.trim(),
      platform: AI_MODEL_PROVIDER_PLATFORM,
      type: AI_MODEL_TYPE,
      status: value.status,
      sort: value.sort,
      temperature: value.temperature ?? null,
      maxTokens: value.maxTokens ?? null,
      contextTokenLimit: value.contextTokenLimit ?? null,
      supportsStreaming: value.supportsStreaming,
      supportsTools: value.supportsTools,
      inputModalities: value.inputModalities.includes('IMAGE') ? ['TEXT', 'IMAGE'] : ['TEXT']
    }
    if (type === 'create') {
      if ((await createModel(fields)) == null) throw new Error('missing created model id')
    } else {
      if (!target || (await updateModel({ ...fields, id: target.id })) !== true)
        throw new Error('update not confirmed')
    }
    if (current(owner)) {
      message.success(type === 'create' ? '模型已新增' : '模型配置已保存')
      close()
    }
    if (checkPermi(['enterprise-ai:model:query'])) emit('success')
  } catch {
    if (current(owner)) error.value = '保存失败，草稿已保留。请核对模型和供应商配置后重试。'
  } finally {
    saving.value = false
  }
}
onBeforeUnmount(close)
defineExpose({ open, close })
</script>
