<template>
  <Dialog
    v-model="visible"
    :title="mode === 'create' ? '新增模型供应商' : '编辑模型供应商'"
    width="min(720px, 96vw)"
    :fullscreen="false"
    scroll
    max-height="min(560px, calc(100vh - 180px))"
    :close-on-press-escape="!saving"
    :before-close="beforeClose"
  >
    <el-alert
      v-if="error"
      :title="error"
      type="error"
      show-icon
      :closable="false"
      class="mb-12px"
    />
    <div v-loading="loading" class="min-h-100px">
      <el-form
        v-if="ready"
        ref="formRef"
        :model="draft"
        :rules="rules"
        :disabled="saving"
        label-width="128px"
        @submit.prevent="save"
      >
        <el-form-item label="协议">
          <span>OpenAI 兼容（{{ AI_MODEL_PROVIDER_PLATFORM }}）</span>
        </el-form-item>
        <el-form-item label="供应商名称" prop="name">
          <el-input v-model="draft.name" placeholder="请输入供应商名称" maxlength="255" />
        </el-form-item>
        <el-form-item label="API 基础地址" prop="url">
          <el-input
            v-model="draft.url"
            placeholder="https://model.example.com/v1"
            maxlength="1024"
          />
          <div class="mt-4px w-full text-12px text-[var(--el-text-color-secondary)] leading-18px">
            请填写兼容 API
            的完整基础路径（含所需版本前缀），而非具体对话接口。真实调用仅允许部署方批准的地址。
          </div>
        </el-form-item>
        <el-form-item label="API 密钥" prop="key" :required="requiresKey">
          <el-input
            v-model="draft.key"
            type="password"
            autocomplete="new-password"
            clearable
            maxlength="2048"
            :placeholder="requiresKey ? '请输入新密钥' : '已配置，留空保留原密钥'"
          />
          <div class="mt-4px w-full text-12px text-[var(--el-text-color-secondary)] leading-18px">
            {{ keyHelp }}
          </div>
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-radio-group v-model="draft.status">
            <el-radio :value="0">启用</el-radio>
            <el-radio :value="1">停用</el-radio>
          </el-radio-group>
          <div class="w-full text-12px text-[var(--el-text-color-secondary)] leading-18px">
            启用仅表示允许使用此配置，不代表连接成功。
          </div>
        </el-form-item>
        <el-form-item label="备注" prop="remark">
          <el-input v-model="draft.remark" type="textarea" :rows="2" maxlength="512" />
        </el-form-item>
        <el-collapse v-model="advanced" class="mt-8px">
          <el-collapse-item title="高级配置（可选请求头）" name="headers">
            <p class="mt-0 text-12px text-[var(--el-text-color-secondary)]">
              仅填写非秘密的组织和项目标识，不填写密钥、令牌或其他认证信息。
            </p>
            <el-form-item label="OpenAI-Organization" label-width="168px">
              <el-input
                v-model="draft.organization"
                placeholder="组织标识（选填）"
                maxlength="128"
                clearable
              />
            </el-form-item>
            <el-form-item label="OpenAI-Project" label-width="168px">
              <el-input
                v-model="draft.project"
                placeholder="项目标识（选填）"
                maxlength="128"
                clearable
              />
            </el-form-item>
          </el-collapse-item>
        </el-collapse>
      </el-form>
      <p v-else-if="!loading && error" class="text-[var(--el-text-color-secondary)]">
        请关闭弹窗后重新打开，获取当前供应商配置。
      </p>
    </div>
    <template #footer>
      <el-button type="primary" :loading="saving" :disabled="!canSave" @click="save">
        保存
      </el-button>
      <el-button :disabled="saving" @click="close">取消</el-button>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import type { FormInstance, FormRules } from 'element-plus'
import type { AiCommonStatus, AiId } from '@/api/enterprise-ai/common/types'
import {
  AI_MODEL_PROVIDER_PLATFORM,
  createModelProvider,
  getModelProvider,
  updateModelProvider,
  type AiModelProviderHeaders,
  type AiModelProviderRevision
} from '@/api/enterprise-ai/model/provider'
import { checkPermi } from '@/utils/permission'

defineOptions({ name: 'EnterpriseAiModelProviderForm' })
const emit = defineEmits<{ success: [] }>()
const message = useMessage()

type Mode = 'create' | 'update'
interface Draft {
  name: string
  url: string
  key: string
  status: AiCommonStatus
  remark: string
  organization: string
  project: string
}
interface Original {
  id: AiId
  revision: AiModelProviderRevision
  url: string
  hasKey: boolean
}
const emptyDraft = (): Draft => ({
  name: '',
  url: '',
  key: '',
  status: 1,
  remark: '',
  organization: '',
  project: ''
})
const visible = ref(false)
const mode = ref<Mode>('create')
const draft = ref<Draft>(emptyDraft())
const original = ref<Original>()
const advanced = ref<string[]>([])
const formRef = ref<FormInstance>()
const loading = ref(false)
const saving = ref(false)
const ready = ref(false)
const error = ref('')
let session = 0
const permitted = computed(
  () =>
    checkPermi(['enterprise-ai:model-provider:query']) &&
    checkPermi([`enterprise-ai:model-provider:${mode.value}`])
)
const normalizeBaseUrl = (value: string) => {
  // 与服务端一致地比较基础地址：忽略协议/主机大小写、默认端口和末尾斜杠。
  // 保留原始主机和路径，不用浏览器自动改写的 URL 作为实际请求地址。
  const match =
    /^(https?):\/\/(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::([0-9]+))?((?:\/[a-z0-9._~-]+)*\/?)$/i.exec(
      value
    )
  if (!match) return undefined
  const [, protocol, host, rawPort, path] = match
  if (path.split('/').some((segment) => segment === '.' || segment === '..')) return undefined
  const port = rawPort === undefined ? undefined : Number(rawPort)
  if (port !== undefined && (port < 1 || port > 65535)) return undefined
  try {
    if (!new URL(value).hostname) return undefined
  } catch {
    return undefined
  }
  const scheme = protocol.toLowerCase()
  const defaultPort = scheme === 'https' ? 443 : 80
  return `${scheme}://${host.toLowerCase()}${port === undefined || port === defaultPort ? '' : `:${port}`}${path.replace(/\/$/, '')}`
}
const addressChanged = computed(
  () => mode.value === 'update' && normalizeBaseUrl(draft.value.url.trim()) !== original.value?.url
)
const requiresKey = computed(
  () => mode.value === 'create' || addressChanged.value || !original.value?.hasKey
)
const keyHelp = computed(() =>
  mode.value === 'create'
    ? '密钥仅提交至管理服务保存，不会回填至表单。'
    : addressChanged.value
      ? 'API 基础地址已变更，必须重新填写密钥。'
      : original.value?.hasKey
        ? '已配置，留空保留。填写新密钥才会替换原密钥。'
        : '尚未配置密钥，请填写新密钥。'
)
const canSave = computed(
  () => visible.value && permitted.value && ready.value && !loading.value && !saving.value
)

const hasNewKey = (value: string) => !!value.trim() && value !== '******'
const validRevision = (value: AiModelProviderRevision) =>
  typeof value === 'number'
    ? Number.isSafeInteger(value) && value >= 0
    : typeof value === 'string' && /^\d+$/.test(value)
const rules: FormRules<Draft> = {
  name: [{ required: true, whitespace: true, message: '请输入供应商名称', trigger: 'blur' }],
  url: [
    { required: true, message: '请输入 API 基础地址', trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) =>
        normalizeBaseUrl(value.trim())
          ? callback()
          : callback(new Error('请输入合法的 HTTP(S) 基础地址，不包含凭据、查询参数或片段')),
      trigger: 'blur'
    }
  ],
  key: [
    {
      validator: (_rule, value: string, callback) => {
        if (!hasNewKey(value)) {
          return requiresKey.value
            ? callback(
                new Error(addressChanged.value ? '地址变更后必须填写新密钥' : '请输入实际密钥')
              )
            : callback()
        }
        return /^[!-~]{1,2048}$/.test(value)
          ? callback()
          : callback(new Error('密钥必须为 1–2048 个非空格可打印 ASCII 字符'))
      },
      trigger: 'blur'
    }
  ],
  status: [{ required: true, message: '请选择状态', trigger: 'change' }]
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
    // 清除密钥及当前目标；之后的过期请求不能回填表单。
    draft.value = emptyDraft()
    original.value = undefined
    advanced.value = []
    ready.value = false
    loading.value = false
    saving.value = false
    error.value = ''
  },
  { flush: 'sync' }
)
watch(permitted, (allowed) => {
  if (!allowed) close()
})
watch(addressChanged, () => formRef.value?.clearValidate('key'))
const isCurrent = (owner: number) => visible.value && permitted.value && session === owner
const open = async (type: Mode, id?: AiId) => {
  if (visible.value || !checkPermi(['enterprise-ai:model-provider:query'])) return
  if (!checkPermi([`enterprise-ai:model-provider:${type}`])) return
  const owner = ++session
  mode.value = type
  draft.value = emptyDraft()
  original.value = undefined
  advanced.value = []
  error.value = ''
  ready.value = type === 'create'
  visible.value = true
  if (type === 'create') return
  loading.value = true
  try {
    if (id === undefined) throw new Error('missing provider id')
    const data = await getModelProvider(id)
    if (!isCurrent(owner)) return
    if (
      String(data.id) !== String(id) ||
      data.platform !== AI_MODEL_PROVIDER_PLATFORM ||
      data.revision == null ||
      !validRevision(data.revision)
    ) {
      error.value = '供应商配置或版本信息无效，无法编辑。'
      return
    }
    original.value = { id: data.id, url: data.url, revision: data.revision, hasKey: data.hasKey }
    // 逐项回填，不复制响应中的掩码或其他未声明字段。
    draft.value = {
      name: data.name,
      url: data.url,
      key: '',
      status: data.status,
      remark: data.remark ?? '',
      organization: data.headers?.['OpenAI-Organization'] ?? '',
      project: data.headers?.['OpenAI-Project'] ?? ''
    }
    ready.value = true
  } catch {
    if (isCurrent(owner)) error.value = '供应商配置读取失败。'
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
    const valid = await formRef.value.validate().catch(() => false)
    if (!valid || !isCurrent(owner)) return
    const key = draft.value.key
    if (requiresKey.value && !hasNewKey(key)) return
    const organization = draft.value.organization.trim()
    const project = draft.value.project.trim()
    // 与服务端允许的非秘密标识格式一致；空对象用于清除配置。
    const validHeader = (value: string) =>
      !value || /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(value)
    if (!validHeader(organization) || !validHeader(project)) {
      advanced.value = ['headers']
      error.value =
        '组织或项目标识须以英文字母或数字开头，仅包含字母、数字、下划线、连字符和点，最长 128 字符。'
      return
    }
    const headers: AiModelProviderHeaders = {}
    if (organization) headers['OpenAI-Organization'] = organization
    if (project) headers['OpenAI-Project'] = project
    const fields = {
      name: draft.value.name.trim(),
      platform: AI_MODEL_PROVIDER_PLATFORM,
      url: draft.value.url.trim(),
      status: draft.value.status,
      remark: draft.value.remark.trim(),
      headers
    }
    if (type === 'create') {
      const id = await createModelProvider({ ...fields, apiKey: key })
      if (id == null) throw new Error('missing created provider id')
    } else {
      if (!target) return
      const updated = await updateModelProvider({
        ...fields,
        id: target.id,
        revision: target.revision,
        ...(hasNewKey(key) ? { apiKey: key } : {})
      })
      if (!updated) throw new Error('update not confirmed')
    }
    if (!isCurrent(owner)) return
    message.success(type === 'create' ? '供应商已新增' : '供应商配置已保存')
    close()
    emit('success')
  } catch {
    if (isCurrent(owner)) {
      // 不回显请求内容或异常详情，避免暴露凭据；保留草稿供操作人处理。
      error.value = '保存失败，草稿已保留。请核对配置；如版本已变化，需重新打开后编辑。'
    }
  } finally {
    if (owner === session) saving.value = false
  }
}
onBeforeUnmount(close)
defineExpose({ open, close })
</script>
