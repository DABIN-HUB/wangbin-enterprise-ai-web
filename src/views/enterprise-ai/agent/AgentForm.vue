<template>
  <Dialog
    v-model="visible"
    :title="mode === 'create' ? '新增助手' : `编辑助手 · ${original?.name || ''}`"
    width="min(880px, 96vw)"
    scroll
    max-height="min(680px, 70vh)"
    :before-close="beforeClose"
    :close-on-press-escape="!saving && !relationBusy"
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
      <el-form
        v-if="ready"
        :model="draft"
        label-width="120px"
        :disabled="saving || blocked || relationBusy"
        @submit.prevent="save"
      >
        <el-tabs v-model="tab" class="agent-tabs" :stretch="false" :before-leave="canLeaveTab">
          <el-tab-pane label="基础信息" name="basic">
            <el-form-item label="助手名称" required>
              <el-input v-model="draft.name" maxlength="64" show-word-limit />
            </el-form-item>
            <el-form-item label="头像地址">
              <el-input
                v-model="draft.avatar"
                maxlength="1024"
                clearable
                placeholder="可选，填写现有图片地址"
              />
            </el-form-item>
            <el-form-item label="分类">
              <el-input v-model="draft.category" maxlength="64" clearable />
            </el-form-item>
            <el-form-item label="说明">
              <el-input
                v-model="draft.description"
                type="textarea"
                :rows="3"
                maxlength="500"
                show-word-limit
              />
            </el-form-item>
            <el-form-item label="归属部门">
              <el-tree-select
                v-model="draft.ownerDeptId"
                :data="departmentTree"
                :props="defaultProps"
                check-strictly
                filterable
                clearable
                placeholder="无归属部门"
                class="w-full"
                @clear="draft.ownerDeptId = undefined"
              />
              <div v-if="deptMissing" class="agent-help">原部门不在启用目录，请选择有效部门。</div>
              <div class="agent-help">修改归属不自动改变资源授权。</div>
            </el-form-item>
            <el-form-item label="排序" required>
              <el-input-number v-model="draft.sort" :min="0" :max="2147483647" :precision="0" />
            </el-form-item>
            <el-form-item label="启用状态">
              <el-tag :type="original ? agentStatus(original).type : 'info'">{{
                original ? agentStatus(original).label : '停用'
              }}</el-tag>
              <div v-if="original?.publishUnavailableReason" class="agent-help">{{
                original.publishUnavailableReason
              }}</div>
              <div class="agent-help">新助手默认停用；保存配置后在助手列表发布或停用。</div>
            </el-form-item>
          </el-tab-pane>
          <el-tab-pane label="模型" name="model">
            <el-form-item label="对话模型" required>
              <ModelSelect
                ref="modelRef"
                v-model="draft.modelId"
                purpose="agent"
                require-streaming
                :required-modalities="['TEXT']"
                :unavailable-label="originalModelLabel"
                :disabled="saving || blocked"
              />
            </el-form-item>
            <el-form-item v-if="selectedModel" label="模型能力">
              <div class="flex flex-wrap gap-6px">
                <el-tag size="small" type="info">流式</el-tag>
                <el-tag size="small" type="info">{{
                  selectedModel.supportsTools ? '支持 Tools' : '不支持 Tools'
                }}</el-tag>
                <el-tag size="small" type="info">{{
                  selectedModel.inputModalities.join(' / ')
                }}</el-tag>
              </div>
              <div class="agent-help"
                >模型配置：上下文上限 {{ selectedModel.contextTokenLimit ?? '-' }}，输出上限
                {{
                  selectedModel.maxTokens ?? '-'
                }}。未配置上限不代表无限；目录可用不代表实际调用成功。</div
              >
            </el-form-item>
            <el-alert
              v-else-if="original && original.modelAvailable !== true"
              :title="original.modelUnavailableReason || '原模型配置不可用，请重新选择。'"
              type="warning"
              show-icon
              :closable="false"
              class="mb-12px"
            />
            <el-form-item label="温度">
              <el-input-number v-model="draft.temperature" :min="0" :max="2" :step="0.1" />
              <div class="agent-help">留空继承模型配置。</div>
            </el-form-item>
            <el-form-item label="输出 Token 上限">
              <el-input-number v-model="draft.maxTokens" :min="1" :max="32768" :precision="0" />
              <div class="agent-help">留空继承模型配置；显式设置需符合模型输出和上下文上限。</div>
            </el-form-item>
          </el-tab-pane>
          <el-tab-pane label="知识库" name="knowledge" lazy>
            <el-form-item label="启用知识检索">
              <el-switch
                v-model="draft.knowledgeEnabled"
                :disabled="draft.answerMode === 'KNOWLEDGE_ONLY'"
              />
              <div class="agent-help"
                >仅知识库回答模式必须启用知识检索。此开关随助手基本配置保存。</div
              >
            </el-form-item>
            <AgentKnowledgeConfig
              v-if="visible && original"
              ref="knowledgeRef"
              :agent="original"
              :base-dirty="baseDirty"
              :disabled="
                saving ||
                blocked ||
                grantChecking ||
                !!grantRef?.visible ||
                !!toolRef?.busy ||
                !!toolRef?.dirty ||
                !!toolRef?.uncertain
              "
              :reconcile="reconcileKnowledge"
              @reconcile-required="emit('reconcile')"
            />
            <p v-else class="agent-help">请先保存助手，再配置知识库关系和快捷授权。</p>
          </el-tab-pane>
          <el-tab-pane label="授权" name="grant">
            <el-alert
              title="新建助手时为当前创建人建立明确的所有者授权，不自动共享给其他员工。使用、管理和授权相互独立，发布也不会授予知识库或 Tools 权限。"
              type="info"
              :closable="false"
              show-icon
            />
            <div class="mt-12px">
              <p v-if="!original" class="agent-help">请先保存助手，再管理该助手的授权。</p>
              <template v-else-if="canGrant">
                <p class="agent-help">授权针对已保存的助手，与当前未保存的配置分开提交。</p>
                <el-button
                  type="primary"
                  plain
                  :disabled="
                    saving ||
                    blocked ||
                    grantChecking ||
                    relationBusy ||
                    relationDirty ||
                    relationUncertain
                  "
                  @click="openGrant"
                >
                  管理授权
                </el-button>
              </template>
              <p v-else class="agent-help">当前没有该助手的授权管理权限。</p>
            </div>
          </el-tab-pane>
          <el-tab-pane label="回答 / 检索策略" name="policy">
            <el-form-item label="回答模式" required>
              <el-select v-model="draft.answerMode" class="w-full" @change="onModeChange">
                <el-option
                  v-for="(label, value) in answerModes"
                  :key="value"
                  :label="label"
                  :value="value"
                />
              </el-select>
              <div class="agent-help">{{ modeHelp[draft.answerMode] }}</div>
            </el-form-item>
            <el-form-item label="系统 Prompt">
              <el-input
                v-model="draft.systemPrompt"
                type="textarea"
                :rows="6"
                maxlength="16000"
                show-word-limit
              />
            </el-form-item>
            <el-form-item label="欢迎语">
              <el-input
                v-model="draft.welcomeMessage"
                type="textarea"
                :rows="3"
                maxlength="500"
                show-word-limit
              />
            </el-form-item>
            <el-form-item label="推荐问题">
              <div class="w-full">
                <div
                  v-for="(_, index) in draft.presetQuestions"
                  :key="index"
                  class="mb-8px flex items-center gap-8px"
                >
                  <el-input
                    v-model="draft.presetQuestions[index]"
                    :aria-label="`推荐问题 ${index + 1}`"
                    maxlength="200"
                    show-word-limit
                  />
                  <el-button link type="danger" @click="draft.presetQuestions.splice(index, 1)"
                    >移除</el-button
                  >
                </div>
                <el-button
                  :disabled="draft.presetQuestions.length >= 10"
                  @click="draft.presetQuestions.push('')"
                  >新增问题</el-button
                >
                <div class="agent-help">最多 10 项，每项 200 字符。</div>
              </div>
            </el-form-item>
            <el-form-item label="历史消息上限" required>
              <el-input-number
                v-model="draft.contextMaxMessages"
                :min="1"
                :max="200"
                :precision="0"
              />
            </el-form-item>
            <el-form-item label="上下文 Token 预算">
              <el-input-number
                v-model="draft.contextTokenBudget"
                :min="1"
                :max="131072"
                :precision="0"
              />
              <div class="agent-help"
                >留空使用后续运行时安全默认；显式预算与输出预算共同受模型上下文限制。</div
              >
            </el-form-item>
            <el-divider content-position="left">检索覆盖参数</el-divider>
            <RetrievalConfigForm v-model="retrieval" override />
          </el-tab-pane>
          <el-tab-pane label="Tools" name="tools" lazy>
            <el-form-item label="启用 Tools">
              <el-switch
                v-model="draft.toolEnabled"
                :disabled="!draft.toolEnabled && selectedModel?.supportsTools !== true"
              />
              <div class="agent-help"
                >{{
                  selectedModel?.supportsTools === true
                    ? '当前模型声明支持 Tools。'
                    : '当前模型未确认支持 Tools，不可开启。'
                }}此开关随助手基本配置保存；工具关系独立保存，不自动授权或执行。</div
              >
            </el-form-item>
            <AgentToolConfig
              v-if="visible && original"
              ref="toolRef"
              :agent="original"
              :base-dirty="baseDirty"
              :disabled="
                saving ||
                blocked ||
                grantChecking ||
                !!grantRef?.visible ||
                !!knowledgeRef?.busy ||
                !!knowledgeRef?.dirty ||
                !!knowledgeRef?.uncertain
              "
              :reconcile="reconcileTools"
              @reconcile-required="emit('reconcile')"
            />
            <p v-else class="agent-help">请先保存助手，再配置普通工具关系。</p>
            <p class="agent-help"
              >知识检索由独立的知识库配置和检索权限控制，不在普通 Tools 目录中授权或绑定。</p
            >
          </el-tab-pane>
        </el-tabs>
      </el-form>
      <p v-else-if="!loading" class="agent-help">请关闭弹窗，重新读取列表后再打开。</p>
    </div>
    <template #footer>
      <el-button type="primary" :loading="saving" :disabled="!canSave" @click="save"
        >保存基本配置</el-button
      >
      <el-button :disabled="saving || relationBusy" @click="close">{{
        blocked || relationUncertain ? '关闭并刷新列表' : '取消'
      }}</el-button>
      <div v-if="relationUncertain" class="agent-help"
        >关系或授权结果未确认，请关闭并核对最新状态。</div
      >
      <div v-if="knowledgeRef?.dirty && !knowledgeRef?.uncertain" class="agent-help"
        >请先保存或放弃知识库关系草稿。</div
      >
      <div v-if="toolRef?.dirty && !toolRef?.uncertain" class="agent-help"
        >请先保存或放弃工具关系草稿。</div
      >
    </template>
  </Dialog>
  <ResourceGrantDialog ref="grantRef" @success="recheckAfterGrant" @reconcile="recheckAfterGrant" />
</template>

<script setup lang="ts">
import {
  createMyAgent,
  getAgentCreateOptions,
  getMyAgent,
  updateMyAgent,
  type AiAgentSaveFields,
  type AiAgentVO
} from '@/api/enterprise-ai/agent'
import type { AiAnswerMode, AiId, RetrievalConfigOverride } from '@/api/enterprise-ai/common/types'
import { getSimpleDeptList, type DeptVO } from '@/api/system/dept'
import { useUserStoreWithOut } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import { defaultProps, handleTree } from '@/utils/tree'
import ModelSelect from '../components/ModelSelect.vue'
import ResourceGrantDialog from '../permission/ResourceGrantDialog.vue'
import { captureAiSession, isCurrentAiSession } from '../sessionContext'
import RetrievalConfigForm from '../knowledge/components/RetrievalConfigForm.vue'
import {
  validRetrievalOverride,
  type RetrievalDraft
} from '../knowledge/components/knowledgeConfig'
import { agentStatus, answerModes, manageable, validId } from './agentUi'
import AgentKnowledgeConfig from './components/AgentKnowledgeConfig.vue'
import AgentToolConfig from './components/AgentToolConfig.vue'

defineOptions({ name: 'EnterpriseAiAgentForm' })
const emit = defineEmits<{ success: []; reconcile: [] }>()
const message = useMessage()
const userStore = useUserStoreWithOut()
type Mode = 'create' | 'update'
interface Draft {
  name: string
  avatar: string
  description: string
  category: string
  sort?: number
  ownerDeptId?: AiId
  modelId?: AiId
  systemPrompt: string
  welcomeMessage: string
  presetQuestions: string[]
  temperature?: number
  maxTokens?: number
  contextMaxMessages?: number
  contextTokenBudget?: number
  answerMode: AiAnswerMode
  knowledgeEnabled: boolean
  toolEnabled: boolean
}
const emptyDraft = (): Draft => ({
  name: '',
  avatar: '',
  description: '',
  category: '',
  sort: 0,
  systemPrompt: '',
  welcomeMessage: '',
  presetQuestions: [],
  answerMode: 'KNOWLEDGE_ONLY',
  knowledgeEnabled: true,
  toolEnabled: false
})
const modeHelp: Record<AiAnswerMode, string> = {
  KNOWLEDGE_ONLY: '仅依据获准的知识证据回答，证据不足时明确说明。',
  KNOWLEDGE_PREFERRED: '优先使用获准知识；通用补充不得捏造企业事实。',
  GENERAL: '允许通用回答，不得将未经证实的信息当作企业事实。'
}
const visible = ref(false)
const mode = ref<Mode>('create')
const tab = ref('basic')
const draft = ref<Draft>(emptyDraft())
const retrieval = ref<RetrievalDraft>({})
const original = ref<AiAgentVO>()
const knowledgeRef = ref<InstanceType<typeof AgentKnowledgeConfig>>()
const toolRef = ref<InstanceType<typeof AgentToolConfig>>()
const relationBusy = computed(() => !!knowledgeRef.value?.busy || !!toolRef.value?.busy)
const relationDirty = computed(() => !!knowledgeRef.value?.dirty || !!toolRef.value?.dirty)
const relationUncertain = computed(
  () => !!knowledgeRef.value?.uncertain || !!toolRef.value?.uncertain
)
const canLeaveTab = () => !relationBusy.value && !saving.value
const baseSnapshot = ref('')
const baseSignature = () => JSON.stringify({ draft: draft.value, retrieval: retrieval.value })
const baseDirty = computed(() => !!baseSnapshot.value && baseSignature() !== baseSnapshot.value)
const grantRef = ref<InstanceType<typeof ResourceGrantDialog>>()
const grantChecking = ref(false)
let grantCheckGeneration = 0
const canGrant = computed(
  () => original.value?.canGrant === true && checkPermi(['enterprise-ai:agent:grant'])
)

const departments = ref<DeptVO[]>([])
const departmentTree = computed(() => handleTree(departments.value.map((dept) => ({ ...dept }))))
const deptMissing = computed(
  () =>
    draft.value.ownerDeptId != null &&
    !departments.value.some(
      (dept) => validId(dept.id) && String(dept.id) === String(draft.value.ownerDeptId)
    )
)
const modelRef = ref<InstanceType<typeof ModelSelect>>()
const selectedModel = computed(() => modelRef.value?.selected)
const originalModelLabel = computed(() =>
  original.value && String(original.value.modelId) === String(draft.value.modelId)
    ? `${original.value.modelName || original.value.modelId} / ${original.value.providerName || original.value.providerId}`
    : undefined
)
const loading = ref(false)
const saving = ref(false)
const ready = ref(false)
const blocked = ref(false)
const error = ref('')
let generation = 0
let context = captureAiSession()
const permitted = computed(
  () =>
    checkPermi(['enterprise-ai:agent:query']) && checkPermi([`enterprise-ai:agent:${mode.value}`])
)
const canSave = computed(
  () =>
    visible.value &&
    permitted.value &&
    ready.value &&
    !loading.value &&
    !saving.value &&
    !blocked.value &&
    !grantChecking.value &&
    !grantRef.value?.visible &&
    !relationBusy.value &&
    !relationDirty.value &&
    !relationUncertain.value &&
    !!selectedModel.value
)
// 关系写入或确认期间，另一关系页不保留旧版本候选，也不接受跨页写入。
watch(
  () => !!knowledgeRef.value?.busy,
  (busy) => {
    const sibling = toolRef.value
    if (!visible.value || !sibling || sibling.busy || sibling.dirty || sibling.uncertain) return
    if (busy) sibling.invalidate()
    else sibling.reload()
  },
  { flush: 'sync' }
)
watch(
  () => !!toolRef.value?.busy,
  (busy) => {
    const sibling = knowledgeRef.value
    if (!visible.value || !sibling || sibling.busy || sibling.dirty || sibling.uncertain) return
    if (busy) sibling.invalidate()
    else sibling.reload()
  },
  { flush: 'sync' }
)
const current = (ticket: number) =>
  ticket === generation && visible.value && permitted.value && isCurrentAiSession(context)
const clear = () => {
  ++generation
  ++grantCheckGeneration
  knowledgeRef.value?.close()
  toolRef.value?.close()
  grantChecking.value = false
  grantRef.value?.close()
  ready.value = false
  loading.value = false
  blocked.value = false
  error.value = ''
  original.value = undefined
  baseSnapshot.value = ''

  departments.value = []
  draft.value = emptyDraft()
  retrieval.value = {}
}
const close = () => {
  visible.value = false
}
const beforeClose = (done: () => void) => {
  if (!saving.value && !relationBusy.value) done()
}
watch(
  visible,
  (show) => {
    if (!show) {
      const reconcile =
        (blocked.value || relationUncertain.value) && permitted.value && isCurrentAiSession(context)
      clear()
      if (reconcile) emit('reconcile')
    }
  },
  { flush: 'sync' }
)
watch(
  () => [permitted.value, userStore.getUser.id, userStore.getIsSetUser],
  () => {
    if (!permitted.value || !isCurrentAiSession(context)) close()
  },
  { flush: 'sync' }
)
onBeforeUnmount(close)
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
const validMode = (value: AiAnswerMode) => Object.hasOwn(answerModes, value)
const selectDept = (id?: AiId | null) =>
  id == null || id === 0 || id === '0'
    ? undefined
    : (departments.value.find((dept) => String(dept.id) === String(id))?.id ?? id)
const onModeChange = () => {
  if (draft.value.answerMode === 'KNOWLEDGE_ONLY') draft.value.knowledgeEnabled = true
}
const normalizeRetrieval = (value: RetrievalConfigOverride | null | undefined): RetrievalDraft => ({
  topK: value?.topK ?? undefined,
  similarityThreshold: value?.similarityThreshold ?? undefined,
  keywordWeight: value?.keywordWeight ?? undefined,
  candidateCount: value?.candidateCount ?? undefined,
  maxEvidenceChars: value?.maxEvidenceChars ?? undefined,
  rerankModel: value?.rerankModel ?? null
})
const draftFromAgent = (data: AiAgentVO): Draft => ({
  name: data.name,
  avatar: data.avatar ?? '',
  description: data.description ?? '',
  category: data.category ?? '',
  sort: data.sort,
  ownerDeptId: selectDept(data.ownerDeptId),
  modelId: data.modelId,
  systemPrompt: data.systemPrompt ?? '',
  welcomeMessage: data.welcomeMessage ?? '',
  presetQuestions: [...data.presetQuestions],
  temperature: data.temperature ?? undefined,
  maxTokens: data.maxTokens ?? undefined,
  contextMaxMessages: data.contextMaxMessages,
  contextTokenBudget: data.contextTokenBudget ?? undefined,
  answerMode: data.answerMode,
  knowledgeEnabled: data.knowledgeEnabled,
  toolEnabled: data.toolEnabled
})
const open = async (type: Mode, id?: AiId) => {
  if (
    visible.value ||
    saving.value ||
    !checkPermi(['enterprise-ai:agent:query']) ||
    !checkPermi([`enterprise-ai:agent:${type}`])
  )
    return
  clear()
  mode.value = type
  context = captureAiSession()
  tab.value = 'basic'
  const ticket = generation
  visible.value = true
  loading.value = true
  try {
    if (type === 'update' && !validId(id)) throw new Error('missing id')
    const [directory, options, data] = await Promise.all([
      getSimpleDeptList(),
      type === 'create' ? getAgentCreateOptions() : Promise.resolve(undefined),
      type === 'update' && id != null ? getMyAgent(id) : Promise.resolve(undefined)
    ])
    if (!current(ticket)) return
    if (!Array.isArray(directory)) throw new Error('invalid department directory')
    departments.value = directory
    if (type === 'update') {
      if (
        !data ||
        String(data.id) !== String(id) ||
        !manageable(data) ||
        data.canUpdate !== true ||
        !validId(data.modelId) ||
        !validId(data.providerId) ||
        !validMode(data.answerMode) ||
        !Array.isArray(data.presetQuestions) ||
        !validRetrievalOverride(data.retrievalConfig)
      )
        throw new Error('invalid agent detail')
      original.value = data
      draft.value = draftFromAgent(data)
      retrieval.value = normalizeRetrieval(data.retrievalConfig)
    } else {
      if (
        !options ||
        !validMode(options.answerMode) ||
        typeof options.knowledgeEnabled !== 'boolean' ||
        typeof options.toolEnabled !== 'boolean' ||
        !integer(options.contextMaxMessages, 1, 200)
      )
        throw new Error('invalid create options')
      Object.assign(draft.value, {
        ownerDeptId: selectDept(options.defaultOwnerDeptId),
        answerMode: options.answerMode,
        knowledgeEnabled: options.knowledgeEnabled,
        toolEnabled: options.toolEnabled,
        contextMaxMessages: options.contextMaxMessages,
        contextTokenBudget: options.contextTokenBudget ?? undefined
      })
    }
    baseSnapshot.value = baseSignature()
    ready.value = true
  } catch {
    if (current(ticket))
      error.value = '助手配置或部门目录读取失败，或当前助手不可编辑，请重新打开。'
  } finally {
    if (ticket === generation) loading.value = false
  }
}
const invalid = (section: string, text: string) => {
  tab.value = section
  error.value = text
}
const openGrant = () => {
  const target = original.value
  if (
    !target ||
    !current(generation) ||
    !ready.value ||
    !canGrant.value ||
    saving.value ||
    blocked.value ||
    grantChecking.value ||
    relationBusy.value ||
    relationDirty.value ||
    relationUncertain.value
  )
    return
  grantRef.value?.open({ resourceType: 'AGENT', id: target.id, name: target.name })
}
// 授权变更可能撤销自己的管理权限；核对当前详情，但不替换草稿或原版本。
const recheckAfterGrant = async () => {
  const target = original.value
  if (!target || !current(generation)) return
  const ticket = generation
  const grantTicket = ++grantCheckGeneration
  const ownsCheck = () => current(ticket) && grantTicket === grantCheckGeneration
  grantChecking.value = true
  emit('reconcile')
  try {
    const result = await getMyAgent(target.id)
    if (!ownsCheck()) return
    if (
      !result ||
      String(result.id) !== String(target.id) ||
      !manageable(result) ||
      result.canUpdate !== true
    ) {
      close()
      return
    }
    if (String(result.revision) !== String(target.revision)) {
      blocked.value = true
      error.value = '助手版本已变化，请关闭并核对最新配置后重新编辑。'
      return
    }
    original.value = { ...result, revision: target.revision }
    knowledgeRef.value?.reload()
    toolRef.value?.reload()
  } catch {
    if (ownsCheck()) {
      close()
      message.warning('助手管理权限或配置未能重新确认，请重新打开编辑页面。')
    }
  } finally {
    if (grantTicket === grantCheckGeneration) grantChecking.value = false
  }
}
// 关系写入的 Boolean 回执不是版本：以关系和详情的同一真实版本核对，且不覆盖基础草稿。
const reconcileRelation = async (
  revision: AiId,
  operation: 'binding' | 'grant',
  surface: 'knowledge' | 'tools'
) => {
  const target = original.value
  const ticket = generation
  const permissions = userStore.getPermissions
  const sibling = surface === 'knowledge' ? toolRef.value : knowledgeRef.value
  const eligible = () =>
    current(ticket) &&
    userStore.getPermissions === permissions &&
    (surface !== 'tools' || checkPermi(['enterprise-ai:tool:query'])) &&
    !baseDirty.value &&
    !blocked.value &&
    !sibling?.busy &&
    !sibling?.dirty &&
    !sibling?.uncertain
  if (!target || !eligible()) return false
  try {
    const result = await getMyAgent(target.id)
    if (!eligible() || original.value !== target) return false
    const sameRevision = String(revision) === String(target.revision)
    const nextRevision =
      operation === 'binding' &&
      BigInt(String(revision)) === BigInt(String(target.revision)) + BigInt(1)
    if (
      !result ||
      String(result.id) !== String(target.id) ||
      !manageable(result) ||
      result.canUpdate !== true ||
      String(result.revision) !== String(revision) ||
      (!sameRevision && !nextRevision) ||
      String(result.providerId) !== String(target.providerId) ||
      result.status !== target.status ||
      result.code !== target.code ||
      !validMode(result.answerMode) ||
      !Array.isArray(result.presetQuestions) ||
      !validRetrievalOverride(result.retrievalConfig) ||
      JSON.stringify({
        draft: draftFromAgent(result),
        retrieval: normalizeRetrieval(result.retrievalConfig)
      }) !== baseSnapshot.value
    )
      return false
    // 先废弃另一关系页的旧读，再更新共享版本；仅重新读取，不静默重基其草稿。
    sibling?.invalidate()
    original.value = result
    await nextTick()
    if (!current(ticket)) return false
    emit('reconcile')
    return true
  } catch {
    return false
  }
}
const reconcileKnowledge = (revision: AiId, operation: 'binding' | 'grant') =>
  reconcileRelation(revision, operation, 'knowledge')
const reconcileTools = (revision: AiId) => reconcileRelation(revision, 'binding', 'tools')
const save = async () => {
  if (!canSave.value || !isCurrentAiSession(context)) return
  const ticket = generation
  const target = original.value
  const model = selectedModel.value
  const form = draft.value
  if (
    !model ||
    !modelRef.value?.hasCandidate(form.modelId) ||
    !validId(model.id) ||
    !validId(model.providerId)
  )
    return invalid('model', '请选择当前可用的流式模型。')
  if (
    !form.name.trim() ||
    form.name.length > 64 ||
    form.avatar.length > 1024 ||
    form.description.length > 500 ||
    form.category.length > 64 ||
    !integer(form.sort, 0, 2147483647) ||
    deptMissing.value
  )
    return invalid('basic', '请核对名称、基本信息长度、排序及归属部门。')
  const output = form.maxTokens
  const effectiveOutput = output ?? model.maxTokens
  const budget = form.contextTokenBudget
  const contextLimit = model.contextTokenLimit
  if (
    (form.temperature != null &&
      (!Number.isFinite(form.temperature) || form.temperature < 0 || form.temperature > 2)) ||
    (output != null &&
      (!integer(output, 1, 32768) || (model.maxTokens != null && output > model.maxTokens))) ||
    (model.maxTokens != null && !integer(model.maxTokens, 1, Number.MAX_SAFE_INTEGER)) ||
    (contextLimit != null && !integer(contextLimit, 1, Number.MAX_SAFE_INTEGER)) ||
    (contextLimit != null && effectiveOutput != null && effectiveOutput > contextLimit)
  )
    return invalid('model', '温度或输出 Token 上限超出允许范围。')
  if (
    !validMode(form.answerMode) ||
    (form.answerMode === 'KNOWLEDGE_ONLY' && !form.knowledgeEnabled) ||
    form.systemPrompt.length > 16000 ||
    form.welcomeMessage.length > 500 ||
    form.presetQuestions.length > 10 ||
    form.presetQuestions.some((question) => !question.trim() || question.length > 200) ||
    !integer(form.contextMaxMessages, 1, 200) ||
    (budget != null &&
      (!integer(budget, 1, 131072) ||
        (contextLimit != null && budget + (effectiveOutput ?? 0) > contextLimit))) ||
    !validRetrievalOverride(retrieval.value)
  )
    return invalid('policy', '请核对回答模式、文本长度、推荐问题、上下文和检索参数。')
  if (form.toolEnabled && model.supportsTools !== true)
    return invalid('tools', '当前模型不支持 Tools，请关闭该开关或更换模型。')
  const payload: AiAgentSaveFields = {
    name: form.name.trim(),
    avatar: form.avatar.trim() || null,
    description: form.description.trim() || null,
    category: form.category.trim() || null,
    sort: form.sort,
    ownerDeptId: form.ownerDeptId ?? null,
    modelId: model.id,
    providerId: model.providerId,
    systemPrompt: form.systemPrompt.trim() ? form.systemPrompt : null,
    welcomeMessage: form.welcomeMessage.trim() ? form.welcomeMessage : null,
    presetQuestions: form.presetQuestions.map((question) => question.trim()),
    temperature: form.temperature ?? null,
    maxTokens: output ?? null,
    contextMaxMessages: form.contextMaxMessages,
    contextTokenBudget: budget ?? null,
    answerMode: form.answerMode,
    knowledgeEnabled: form.knowledgeEnabled,
    toolEnabled: form.toolEnabled,
    retrievalConfig: Object.values(retrieval.value).some((value) => value != null)
      ? { ...retrieval.value }
      : null
  }
  saving.value = true
  error.value = ''
  try {
    if (mode.value === 'update') {
      if (
        !target ||
        !manageable(target) ||
        target.canUpdate !== true ||
        (await updateMyAgent({ ...payload, id: target.id, revision: target.revision })) !== true
      )
        throw new Error('update not confirmed')
    } else if (!validId(await createMyAgent(payload))) throw new Error('create not confirmed')
    if (!current(ticket)) return
    message.success('助手已保存')
    close()
    emit('success')
  } catch {
    if (current(ticket)) {
      blocked.value = true
      error.value =
        '保存失败或结果未确认，已保留草稿。请核对最新状态及版本后重新编辑，不会自动重试。'
    }
  } finally {
    saving.value = false
  }
}
defineExpose({ open, close })
</script>

<style scoped>
.agent-help {
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}
</style>
