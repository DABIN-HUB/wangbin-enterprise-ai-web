<template>
  <el-alert
    v-if="!permitted"
    title="您没有 RAGFlow 配置管理权限"
    type="warning"
    :closable="false"
    show-icon
  />
  <div v-else class="ragflow-config">
    <ContentWrap title="RAGFlow 连接配置" :body-style="{ padding: '20px' }">
      <template #header>
        <div class="flex flex-wrap items-center justify-end gap-8px w-full">
          <el-tag v-if="needsReload" type="warning">保存结果待核对</el-tag>
          <el-tag
            v-else-if="original"
            :type="original.configured && original.status === 0 ? 'primary' : 'info'"
          >
            {{ original.configured ? (original.status === 0 ? '已启用配置' : '停用') : '未配置' }}
          </el-tag>
          <el-tag v-else type="info">{{ configLoading ? '读取中' : '配置未知' }}</el-tag>
          <el-button :disabled="busy || configLoading" @click="reloadConfig">重新读取</el-button>
          <ProductLink
            v-if="
              original?.configured &&
              original.status === 0 &&
              !needsReload &&
              !dirty &&
              !configError
            "
            entry="knowledge"
            label="进入知识库管理"
            :disabled="busy || configLoading"
          />
        </div>
      </template>
      <div v-loading="configLoading" class="min-h-100px">
        <el-alert
          v-if="configError"
          :title="configError"
          type="error"
          show-icon
          :closable="false"
          class="mb-16px"
        />
        <el-form
          v-if="original && draft"
          :model="draft"
          :disabled="busy"
          label-position="top"
          class="ragflow-form"
          @submit.prevent="save"
        >
          <p class="ragflow-help ragflow-intro"
            >每个企业维护一个连接。配置启用仅表示允许使用，不代表 RAGFlow 已连通。</p
          >
          <el-alert
            v-if="original.connectionLocked"
            title="已有远端映射或任务引用，服务基址和版本不可修改。"
            type="info"
            show-icon
            :closable="false"
            class="mb-16px"
          />
          <el-form-item label="配置名称" required>
            <el-input
              v-model="draft.name"
              maxlength="100"
              class="ragflow-medium"
              placeholder="请输入配置名称"
            />
          </el-form-item>
          <el-form-item label="服务基址" required>
            <el-input
              v-model="draft.baseUrl"
              :disabled="original.connectionLocked"
              maxlength="512"
              placeholder="https://ragflow.example.com"
            />
            <p class="ragflow-help"
              >填写 HTTP(S) 服务基址，可包含反向代理路径，不含 /api/v1
              尾缀、凭据、查询参数或片段。启用前须由部署方通过
              enterprise-ai.ragflow.allowed-base-urls 批准该地址。</p
            >
          </el-form-item>
          <div class="ragflow-fields">
            <el-form-item label="适配版本">
              <span>{{ RAGFLOW_API_VERSION }}（固定版本）</span>
            </el-form-item>
            <el-form-item label="工作空间显示标签">
              <el-input
                v-model="draft.workspaceLabel"
                maxlength="128"
                placeholder="选填，仅用于识别配置"
              />
              <p class="ragflow-help">显示标签不作为远端账号或资源归属证明。</p>
            </el-form-item>
          </div>
          <el-divider content-position="left">API 密钥</el-divider>
          <el-form-item label="当前密钥">
            <el-tag :type="original.hasKey ? 'info' : 'warning'">{{
              original.hasKey ? '已配置（******）' : '未配置'
            }}</el-tag>
          </el-form-item>
          <el-form-item label="密钥操作" required>
            <el-radio-group v-model="draft.keyAction" @change="onKeyActionChange">
              <el-radio value="KEEP">保留</el-radio>
              <el-radio value="REPLACE" :disabled="!original.canReplaceKey">替换</el-radio>
              <el-radio value="CLEAR" :disabled="!original.canClearKey">清除</el-radio>
            </el-radio-group>
            <p class="ragflow-help">保留不会发送新密钥；清除将同时停用配置，不删除远端资源。</p>
            <p v-if="!original.canReplaceKey" class="ragflow-help"
              >当前资源或任务状态不允许替换密钥，请先处理相关引用或待核对任务。</p
            >
            <p v-if="!original.canClearKey" class="ragflow-help"
              >当前状态不允许清除密钥，请先处理相关任务。</p
            >
            <p v-if="original.connectionLocked" class="ragflow-help"
              >关联资源存在时，替换必须通过服务端对已知私有数据集的同一归属核验，不能借轮换迁移账号。</p
            >
          </el-form-item>
          <el-form-item v-if="draft.keyAction === 'REPLACE'" label="新 API 密钥" required>
            <el-input
              v-model="draft.apiKey"
              type="password"
              autocomplete="new-password"
              maxlength="2048"
              clearable
              placeholder="请输入实际密钥，不使用掩码"
            />
            <p class="ragflow-help">密钥仅在本次编辑中使用，不回填已保存的密钥。</p>
          </el-form-item>
          <el-alert
            v-if="addressChanged && original.hasKey && draft.keyAction === 'KEEP'"
            title="服务基址已变更，不可沿用原密钥；请选择替换，或清除后停用。"
            type="warning"
            :closable="false"
            show-icon
            class="mb-16px"
          />
          <el-divider content-position="left">请求设置</el-divider>
          <div class="ragflow-fields">
            <el-form-item label="连接超时" required>
              <div class="flex flex-wrap items-center gap-8px">
                <el-input-number
                  v-model="draft.connectTimeoutMs"
                  :min="1000"
                  :max="60000"
                  :precision="0"
                  :step="1000"
                />
                <span>ms</span>
              </div>
              <p class="ragflow-help">1000 – 60000 ms</p>
            </el-form-item>
            <el-form-item label="读取超时" required>
              <div class="flex flex-wrap items-center gap-8px">
                <el-input-number
                  v-model="draft.readTimeoutMs"
                  :min="1000"
                  :max="300000"
                  :precision="0"
                  :step="1000"
                />
                <span>ms</span>
              </div>
              <p class="ragflow-help">1000 – 300000 ms</p>
            </el-form-item>
          </div>
          <el-form-item label="状态" required>
            <el-radio-group v-model="draft.status">
              <el-radio :value="0" :disabled="draft.keyAction === 'CLEAR'">启用</el-radio>
              <el-radio :value="1">停用</el-radio>
            </el-radio-group>
            <p class="ragflow-help">启用需要有效密钥及批准的服务基址；以服务端校验为准。</p>
          </el-form-item>
          <el-alert
            v-if="saveError"
            :title="saveError"
            type="error"
            :closable="false"
            show-icon
            class="mb-16px"
          />
          <el-button
            v-hasPermi="['enterprise-ai:ragflow:config']"
            type="primary"
            native-type="submit"
            :disabled="!canSave"
            :loading="saving"
            >保存配置</el-button
          >
          <el-button v-if="needsReload" :disabled="busy" @click="reloadConfig">
            重新读取
          </el-button>
        </el-form>
        <p v-else-if="!configLoading && !configError" class="ragflow-help"
          >请重新读取当前配置后编辑。</p
        >
      </div>
    </ContentWrap>

    <ContentWrap title="静态版本能力" :body-style="{ padding: '20px' }">
      <template #header>
        <div class="flex justify-end w-full">
          <el-button :disabled="capabilitiesLoading" @click="loadCapabilities"
            >刷新能力说明</el-button
          >
        </div>
      </template>
      <div v-loading="capabilitiesLoading" class="min-h-100px">
        <p class="ragflow-help ragflow-intro"
          >以下为固定版本适配能力，不是连接检测结果，也不代表所有文件类型均已实际验收。需独立部署对应版本的
          RAGFlow，并在 RAGFlow 后台配置 Embedding；不复用本平台模型供应商的密钥。</p
        >
        <el-alert
          v-if="capabilitiesError"
          :title="capabilitiesError"
          type="error"
          show-icon
          :closable="false"
        />
        <template v-if="capabilities">
          <el-descriptions :column="1" border>
            <el-descriptions-item label="适配版本">{{
              capabilities.apiVersion
            }}</el-descriptions-item>
            <el-descriptions-item label="内置解析器">
              <div v-if="capabilities.supportedParsers.length" class="flex flex-wrap gap-6px">
                <el-tag v-for="parser in capabilities.supportedParsers" :key="parser" type="info">{{
                  parser
                }}</el-tag>
              </div>
              <span v-else>无</span>
            </el-descriptions-item>
            <el-descriptions-item label="单页上限">{{
              capabilities.parameters.pageSizeMax
            }}</el-descriptions-item>
            <el-descriptions-item label="检索候选硬上限">{{
              capabilities.parameters.candidateCountMax
            }}</el-descriptions-item>
            <el-descriptions-item label="连接超时范围"
              >{{ capabilities.parameters.connectTimeoutMinMs }} –
              {{ capabilities.parameters.connectTimeoutMaxMs }} ms</el-descriptions-item
            >
            <el-descriptions-item label="读取超时范围"
              >{{ capabilities.parameters.readTimeoutMinMs }} –
              {{ capabilities.parameters.readTimeoutMaxMs }} ms</el-descriptions-item
            >
          </el-descriptions>
          <h3 class="mt-20px mb-12px text-14px font-600">适配功能</h3>
          <div class="ragflow-feature-list">
            <div v-for="feature in featureRows" :key="feature.key" class="ragflow-feature">
              <span>{{ feature.label }}</span>
              <el-tag :type="capabilities.features[feature.key] ? 'primary' : 'info'">{{
                capabilities.features[feature.key] ? '支持' : '本期不开启'
              }}</el-tag>
            </div>
          </div>
          <p class="ragflow-help ragflow-footer-note"
            >本期使用内置解析流程与授权范围内的普通文本检索，不开放自定义 Pipeline
            或知识编译入口。实际业务功能随对应阶段交付。</p
          >
        </template>
      </div>
    </ContentWrap>
  </div>
</template>

<script setup lang="ts">
import type { AiCommonStatus } from '@/api/enterprise-ai/common/types'
import {
  RAGFLOW_API_VERSION,
  getRagflowCapabilities,
  getRagflowConfig,
  saveRagflowConfig,
  type RagflowCapabilitiesVO,
  type RagflowConfigSaveReq,
  type RagflowConfigVO,
  type RagflowFeatures,
  type RagflowKeyAction,
  type RagflowRevision
} from '@/api/enterprise-ai/ragflow'
import { checkPermi } from '@/utils/permission'
import ProductLink from '../components/ProductLink.vue'

defineOptions({ name: 'EnterpriseAiRagflow' })
const message = useMessage()
const permitted = computed(() => checkPermi(['enterprise-ai:ragflow:config']))
const featureRows: { key: keyof RagflowFeatures; label: string }[] = [
  { key: 'datasetCrud', label: '知识库增删改查' },
  { key: 'documentCrud', label: '文档管理' },
  { key: 'documentParsing', label: '文档解析' },
  { key: 'documentParserConfig', label: '文档解析配置' },
  { key: 'chunkCrud', label: '分段管理' },
  { key: 'chunkAvailability', label: '分段启停' },
  { key: 'scopedRetrieval', label: '限定范围检索' },
  { key: 'componentParserConfig', label: '内置解析组件配置' },
  { key: 'knowledgeCompilation', label: '知识编译' },
  { key: 'customPipeline', label: '自定义 Pipeline' }
]
interface Draft {
  name: string
  baseUrl: string
  workspaceLabel: string
  connectTimeoutMs: number | undefined
  readTimeoutMs: number | undefined
  status: AiCommonStatus
  keyAction: RagflowKeyAction
  apiKey: string
}
const original = ref<RagflowConfigVO>()
const draft = ref<Draft>()
const capabilities = ref<RagflowCapabilitiesVO>()
const configLoading = ref(false)
const capabilitiesLoading = ref(false)
const saving = ref(false)
const confirmingReload = ref(false)
const needsReload = ref(false)
const configError = ref('')
const capabilitiesError = ref('')
const saveError = ref('')
let active = false
let configGeneration = 0
let capabilitiesGeneration = 0
let configController: AbortController | undefined
let capabilitiesController: AbortController | undefined
const busy = computed(() => saving.value || confirmingReload.value)
const canSave = computed(
  () =>
    permitted.value &&
    !!original.value &&
    !!draft.value &&
    !configLoading.value &&
    !busy.value &&
    !needsReload.value
)

const validRevision = (value: RagflowRevision | null) =>
  typeof value === 'number'
    ? Number.isSafeInteger(value) && value >= 0
    : typeof value === 'string' && /^\d+$/.test(value)
const validInteger = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
const validConfig = (data: RagflowConfigVO) =>
  !!data &&
  data.apiVersion === RAGFLOW_API_VERSION &&
  (data.status === 0 || data.status === 1) &&
  typeof data.configured === 'boolean' &&
  typeof data.hasKey === 'boolean' &&
  typeof data.connectionLocked === 'boolean' &&
  typeof data.canReplaceKey === 'boolean' &&
  typeof data.canClearKey === 'boolean' &&
  typeof data.name === 'string' &&
  typeof data.baseUrl === 'string' &&
  (data.workspaceLabel == null || typeof data.workspaceLabel === 'string') &&
  validInteger(data.connectTimeoutMs, 1000, 60000) &&
  validInteger(data.readTimeoutMs, 1000, 300000) &&
  (data.configured
    ? validRevision(data.id) && validRevision(data.revision)
    : data.id === null &&
      data.revision === null &&
      data.status === 1 &&
      !data.hasKey &&
      !data.connectionLocked)

// 仅用于本地格式及地址变更判断；实际目标与部署许可由后端校验。
const normalizeBaseUrl = (value: string) => {
  const match =
    /^(https?):\/\/(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::([0-9]+))?((?:\/[a-z0-9._~-]+)*\/?)$/i.exec(
      value
    )
  if (!match) return undefined
  const [, protocol, host, rawPort, path] = match
  const cleanPath = path.replace(/\/$/, '')
  if (
    path.split('/').some((segment) => segment === '.' || segment === '..') ||
    /\/api\/v1$/i.test(cleanPath)
  )
    return undefined
  const port = rawPort === undefined ? undefined : Number(rawPort)
  if (port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535)) return undefined
  try {
    if (!new URL(value).hostname) return undefined
  } catch {
    return undefined
  }
  const scheme = protocol.toLowerCase()
  return `${scheme}://${host.toLowerCase()}${port === undefined || port === (scheme === 'https' ? 443 : 80) ? '' : `:${port}`}${cleanPath}`
}
const addressChanged = computed(
  () =>
    !!original.value?.configured &&
    !!draft.value &&
    normalizeBaseUrl(draft.value.baseUrl.trim()) !== normalizeBaseUrl(original.value.baseUrl)
)
const dirty = computed(() => {
  const previous = original.value
  const current = draft.value
  return (
    !!previous &&
    !!current &&
    (current.name !== previous.name ||
      current.baseUrl !== previous.baseUrl ||
      current.workspaceLabel !== (previous.workspaceLabel ?? '') ||
      current.connectTimeoutMs !== previous.connectTimeoutMs ||
      current.readTimeoutMs !== previous.readTimeoutMs ||
      current.status !== previous.status ||
      current.keyAction !== 'KEEP' ||
      !!current.apiKey)
  )
})
const configCurrent = (owner: number) => active && permitted.value && owner === configGeneration
const capabilitiesCurrent = (owner: number) =>
  active && permitted.value && owner === capabilitiesGeneration
const clearConfig = () => {
  // 不保留旧配置、revision 或明文草稿；迟到响应不能回填失效的编辑上下文。
  if (draft.value) draft.value.apiKey = ''
  original.value = undefined
  draft.value = undefined
  needsReload.value = false
  saveError.value = ''
}
const loadConfig = async () => {
  if (!active || !permitted.value) return
  const owner = ++configGeneration
  configController?.abort()
  const controller = new AbortController()
  configController = controller
  configLoading.value = true
  configError.value = ''
  clearConfig()
  try {
    const data = await getRagflowConfig(controller.signal)
    if (!configCurrent(owner)) return
    if (!validConfig(data)) throw new Error('invalid config response')
    original.value = data
    draft.value = {
      name: data.name,
      baseUrl: data.baseUrl,
      workspaceLabel: data.workspaceLabel ?? '',
      connectTimeoutMs: data.connectTimeoutMs,
      readTimeoutMs: data.readTimeoutMs,
      status: data.status,
      keyAction: 'KEEP',
      apiKey: ''
    }
  } catch {
    if (configCurrent(owner)) configError.value = '配置读取失败或返回信息无效，请重新读取后编辑。'
  } finally {
    if (owner === configGeneration) {
      configLoading.value = false
      configController = undefined
    }
  }
}
const loadCapabilities = async () => {
  if (!active || !permitted.value) return
  const owner = ++capabilitiesGeneration
  capabilitiesController?.abort()
  const controller = new AbortController()
  capabilitiesController = controller
  capabilitiesLoading.value = true
  capabilitiesError.value = ''
  capabilities.value = undefined
  try {
    const data = await getRagflowCapabilities(controller.signal)
    if (!capabilitiesCurrent(owner)) return
    if (
      !data ||
      data.apiVersion !== RAGFLOW_API_VERSION ||
      !Array.isArray(data.supportedParsers) ||
      !data.supportedParsers.every((parser) => typeof parser === 'string') ||
      !data.parameters ||
      !data.features ||
      !featureRows.every(({ key }) => typeof data.features[key] === 'boolean') ||
      !(
        [
          'pageSizeMax',
          'candidateCountMax',
          'connectTimeoutMinMs',
          'connectTimeoutMaxMs',
          'readTimeoutMinMs',
          'readTimeoutMaxMs'
        ] as const
      ).every((key) => validInteger(data.parameters[key], 1, Number.MAX_SAFE_INTEGER))
    ) {
      throw new Error('invalid capability response')
    }
    capabilities.value = data
  } catch {
    if (capabilitiesCurrent(owner)) capabilitiesError.value = '静态能力读取失败，请刷新能力说明。'
  } finally {
    if (owner === capabilitiesGeneration) {
      capabilitiesLoading.value = false
      capabilitiesController = undefined
    }
  }
}
const reloadConfig = async () => {
  if (!active || !permitted.value || busy.value || configLoading.value) return
  const owner = configGeneration
  confirmingReload.value = true
  try {
    if (dirty.value) await message.confirm('重新读取将放弃当前未保存的草稿（含新密钥），是否继续？')
    if (configCurrent(owner)) await loadConfig()
  } catch {
    // 用户取消，保留草稿。
  } finally {
    confirmingReload.value = false
  }
}
const onKeyActionChange = () => {
  if (draft.value?.keyAction === 'CLEAR') draft.value.status = 1
}

const buildPayload = (): RagflowConfigSaveReq | undefined => {
  const current = draft.value
  const previous = original.value
  if (!current || !previous) return undefined
  const fail = (text: string) => {
    saveError.value = text
    return undefined
  }
  const name = current.name.trim()
  const baseUrl = current.baseUrl.trim()
  const workspaceLabel = current.workspaceLabel.trim()
  if (!name || name.length > 100) return fail('请输入配置名称（最长 100 字符）。')
  if (!baseUrl || baseUrl.length > 512 || !normalizeBaseUrl(baseUrl))
    return fail('请输入合法的 HTTP(S) 服务基址，不含 /api/v1 尾缀或凭据、查询参数、片段。')
  if (workspaceLabel.length > 128) return fail('工作空间显示标签最长 128 字符。')
  if (
    !validInteger(current.connectTimeoutMs, 1000, 60000) ||
    !validInteger(current.readTimeoutMs, 1000, 300000)
  )
    return fail('请填写有效的整数超时值，连接 1000–60000 ms，读取 1000–300000 ms。')
  if (current.status !== 0 && current.status !== 1) return fail('请选择配置状态。')
  if (previous.connectionLocked && current.baseUrl !== previous.baseUrl)
    return fail('已有引用的连接不允许修改服务基址。')
  const fields = {
    name,
    baseUrl,
    workspaceLabel,
    apiVersion: RAGFLOW_API_VERSION,
    connectTimeoutMs: current.connectTimeoutMs,
    readTimeoutMs: current.readTimeoutMs,
    status: current.status,
    revision: previous.revision
  }
  if (current.keyAction === 'CLEAR') {
    if (!previous.canClearKey) return fail('当前配置不允许清除密钥。')
    return { ...fields, keyAction: 'CLEAR', status: 1 }
  }
  if (current.keyAction === 'REPLACE') {
    if (!previous.canReplaceKey) return fail('当前配置不允许替换密钥。')
    if (current.apiKey === '******' || !/^[!-~]{1,2048}$/.test(current.apiKey))
      return fail('请输入实际新密钥，不得使用掩码或空格。')
    return { ...fields, keyAction: 'REPLACE', apiKey: current.apiKey }
  }
  if (current.keyAction !== 'KEEP') return fail('请选择密钥操作。')
  if (previous.hasKey && addressChanged.value) return fail('服务基址变更后必须替换或清除原密钥。')
  if (current.status === 0 && !previous.hasKey) return fail('启用前必须配置有效密钥，请选择替换。')
  return { ...fields, keyAction: 'KEEP' }
}
const save = async () => {
  if (!active || !canSave.value) return
  saveError.value = ''
  const payload = buildPayload()
  if (!payload) return
  const owner = configGeneration
  saving.value = true
  try {
    if (payload.keyAction === 'CLEAR') {
      try {
        await message.confirm('清除已保存的 API 密钥并停用 RAGFlow 配置？相关资源映射将保留。')
      } catch {
        return
      }
    }
    if (!configCurrent(owner)) return
    const saved = await saveRagflowConfig(payload)
    if (!configCurrent(owner)) return
    if (saved !== true) throw new Error('save not confirmed')
    if (draft.value) draft.value.apiKey = ''
    message.success('RAGFlow 配置已保存')
    await loadConfig()
  } catch {
    if (configCurrent(owner)) {
      // 通用请求封装不保留业务错误码，无法可靠区分冲突与结果未知。保留草稿，禁止自动重试或改写 revision。
      needsReload.value = true
      saveError.value =
        '保存失败或结果未确认，草稿已保留。请核对配置、部署许可及版本；重新读取当前配置后再保存。'
    }
  } finally {
    saving.value = false
    // 缓存页面可能在写请求尚未结束时重新激活。等待写入结束后，才读取新的权威配置。
    if (active && permitted.value && !original.value && !configLoading.value && !configError.value)
      void loadConfig()
  }
}

const resetContext = () => {
  ++configGeneration
  ++capabilitiesGeneration
  configController?.abort()
  capabilitiesController?.abort()
  configController = undefined
  capabilitiesController = undefined
  configLoading.value = false
  capabilitiesLoading.value = false
  configError.value = ''
  capabilitiesError.value = ''
  capabilities.value = undefined
  clearConfig()
}
const activate = () => {
  if (active) return
  active = true
  if (permitted.value) {
    if (!saving.value) void loadConfig()
    void loadCapabilities()
  }
}
const deactivate = () => {
  active = false
  resetContext()
}
watch(
  permitted,
  (allowed) => {
    resetContext()
    if (active && allowed) {
      if (!saving.value) void loadConfig()
      void loadCapabilities()
    }
  },
  { flush: 'sync' }
)
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
</script>

<style scoped>
.ragflow-form {
  max-width: 720px;
}

.ragflow-medium {
  max-width: 360px;
}

.ragflow-help {
  width: 100%;
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.ragflow-intro {
  margin: 0 0 16px;
}

.ragflow-footer-note {
  margin-top: 12px;
}

.ragflow-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  gap: 0 20px;
}

.ragflow-feature-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  gap: 0 24px;
}

.ragflow-feature {
  display: flex;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
  gap: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
</style>
