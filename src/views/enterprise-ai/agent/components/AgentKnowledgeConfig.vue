<template>
  <section class="binding-config" v-loading="loading">
    <p class="binding-help"
      >绑定不等于授权；解绑不会撤销已独立授予的权限。关系与助手基本配置分别保存。</p
    >
    <el-alert
      v-if="baseDirty"
      title="助手基本配置有未保存修改，请先保存基本配置，再打开关系配置。"
      type="warning"
      :closable="false"
      show-icon
    />
    <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
    <el-alert
      v-if="ready && config?.canSave !== true"
      :title="config?.saveUnavailableReason || '当前没有完整绑定管理权限，不能替换关联。'"
      type="warning"
      :closable="false"
      show-icon
    />
    <div class="binding-toolbar">
      <strong>知识库关系</strong>
      <el-button :disabled="busy || disabled || uncertain" @click="refresh">刷新关系</el-button>
      <el-button
        v-if="canGrantFeature && ready && config?.grantableKnowledge.length"
        :disabled="!canQuickGrant"
        type="primary"
        plain
        @click="openQuickGrant"
        >快捷授权</el-button
      >
    </div>
    <template v-if="ready">
      <div class="binding-directory">
        <el-select
          v-model="selectedIds"
          multiple
          filterable
          clearable
          collapse-tags
          collapse-tags-tooltip
          placeholder="搜索并勾选可绑定知识库"
          :disabled="!canEdit"
          class="binding-select"
          aria-label="可绑定知识库"
        >
          <el-option
            v-for="item in candidates"
            :key="String(item.knowledgeId)"
            :value="String(item.knowledgeId)"
            :label="item.name"
            :disabled="!item.bindable"
          >
            <span>{{ item.name }}</span>
            <span v-if="!item.bindable" class="binding-option-state">{{
              item.reason || syncLabel(item.syncStatus)
            }}</span>
          </el-option>
        </el-select>
        <el-button :disabled="!canEdit || !selectedIds.length" @click="addBindings">添加</el-button>
      </div>
      <el-table :data="rows" row-key="knowledgeId" max-height="380">
        <el-table-column label="知识库" min-width="155" show-overflow-tooltip prop="name" />
        <el-table-column label="库状态" width="112">
          <template #default="{ row }">
            <el-tag
              size="small"
              :type="row.knowledgeStatus === 1 ? 'info' : syncTone(row.syncStatus)"
              >{{ row.knowledgeStatus === 1 ? '库已停用' : syncLabel(row.syncStatus) }}</el-tag
            >
            <div v-if="!row.bindable" class="binding-help">不可启用关联</div>
          </template>
        </el-table-column>
        <el-table-column label="关联状态" width="100">
          <template #default="{ row }">
            <el-switch
              :model-value="row.status === 0"
              :disabled="!canEdit || (row.status === 1 && !row.bindable)"
              :aria-label="`${row.name} 关联启用`"
              @change="row.status = $event ? 0 : 1"
            />
            <span class="binding-help">{{ row.status === 0 ? '启用' : '停用' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="排序" width="140">
          <template #default="{ row }">
            <el-input-number
              v-model="row.sort"
              :min="0"
              :max="2147483647"
              :precision="0"
              size="small"
              :disabled="!canEdit || (row.status === 0 && !row.bindable)"
              :aria-label="`${row.name} 排序`"
            />
          </template>
        </el-table-column>
        <el-table-column label="检索覆盖" width="112">
          <template #default="{ row }">
            <el-button
              link
              :disabled="!canEdit || (row.status === 0 && !row.bindable)"
              type="primary"
              @click="openOverride(row)"
              >{{
                row.retrievalConfig &&
                Object.values(row.retrievalConfig).some((value) => value != null)
                  ? '已覆盖 / 编辑'
                  : '继承 / 编辑'
              }}</el-button
            >
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80">
          <template #default="{ row }">
            <el-button link type="danger" :disabled="!canEdit" @click="removeBinding(row)"
              >移除</el-button
            >
          </template>
        </el-table-column>
        <template #empty>暂无可见关联</template>
      </el-table>
      <p class="binding-help"
        >检索参数由知识库基础配置、助手非空覆盖、关系非空覆盖依次合并。留空继承上一层；最终组合及发布条件由服务端校验。移除仅关闭关系，已停用历史仍可能显示。</p
      >
      <div class="binding-toolbar">
        <span class="binding-help"
          >当前可见草稿 {{ rows.length }} 项 · {{ dirty ? '未保存' : '已读取' }}</span
        >
        <el-button :disabled="!dirty || busy || disabled || uncertain" @click="discard"
          >放弃关系修改</el-button
        >
        <el-button type="primary" :disabled="!canEdit || !dirty" :loading="working" @click="save"
          >保存知识库关系</el-button
        >
      </div>
    </template>
    <p v-else-if="!loading" class="binding-help"
      >未确认当前关系及可选目录，不能提交。{{ dirty ? '未确认草稿已保留，不会自动重试。' : '' }}</p
    >
  </section>
  <Dialog
    v-model="overrideVisible"
    title="关系检索覆盖"
    width="min(560px, 94vw)"
    append-to-body
    scroll
    max-height="min(520px, 65vh)"
  >
    <p class="binding-help">{{ overrideTarget?.name }}：留空继承助手或知识库的上一层有效配置。</p>
    <el-form
      label-width="120px"
      :disabled="!ready || disabled || baseDirty || uncertain"
      @submit.prevent="applyOverride"
    >
      <RetrievalConfigForm v-model="overrideDraft" override />
    </el-form>
    <template #footer>
      <el-button
        type="primary"
        :disabled="!ready || disabled || baseDirty || uncertain"
        @click="applyOverride"
        >应用到关系草稿</el-button
      >
      <el-button @click="overrideVisible = false">取消</el-button>
    </template>
  </Dialog>
  <Dialog
    v-model="quickVisible"
    title="快捷授权 · 知识检索"
    width="min(680px, 94vw)"
    scroll
    max-height="min(600px, 70vh)"
    append-to-body
    :before-close="beforeQuickClose"
    :close-on-press-escape="!working"
  >
    <el-alert
      title="仅授予 RETRIEVE（知识检索）。不会复制助手使用授权，不授予原文阅读、下载或其他权限。已有相同主体的检索授权将按本次下级范围及期限更新或恢复。"
      type="info"
      :closable="false"
      show-icon
    />
    <el-alert
      v-if="quickError"
      :title="quickError"
      type="error"
      show-icon
      :closable="false"
      class="mt-8px"
    />
    <el-form
      v-show="ready && canGrantFeature"
      label-width="96px"
      :disabled="working || disabled || uncertain || baseDirty"
      class="mt-12px"
      @submit.prevent="submitQuickGrant"
    >
      <el-form-item label="目标助手"
        ><strong>{{ agent.name }}</strong></el-form-item
      >
      <el-form-item label="知识库" required>
        <el-select
          v-model="quickIds"
          multiple
          filterable
          clearable
          placeholder="明确选择要授权的已绑定库"
          class="w-full"
        >
          <el-option
            v-for="item in config?.grantableKnowledge"
            :key="String(item.knowledgeId)"
            :label="item.name"
            :value="String(item.knowledgeId)"
          />
        </el-select>
        <div class="binding-help">最多 20 个库。仅显示当前服务端确认可快捷授权的库。</div>
      </el-form-item>
      <div v-for="(subject, index) in subjects" :key="subject.key" class="binding-subject">
        <div class="binding-toolbar"
          ><strong>主体 {{ index + 1 }}</strong
          ><el-button
            link
            type="danger"
            :disabled="working || uncertain"
            @click="subjects.splice(index, 1)"
            >移除</el-button
          ></div
        >
        <el-form-item label="主体类型" required>
          <el-select v-model="subject.subjectType" @change="resetSubject(subject)">
            <el-option
              v-for="(label, type) in subjectLabels"
              :key="type"
              :label="label"
              :value="type"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="授权主体" required>
          <span v-if="subject.subjectType === 'TENANT'">本企业全员（固定主体 0）</span>
          <GrantSubjectSelect
            v-else
            :key="`${subject.key}-${subject.subjectType}`"
            :ref="(el) => setSubjectRef(subject.key, el)"
            v-model="subject.subjectId"
            :subject-type="subject.subjectType"
            :disabled="working || uncertain"
          />
        </el-form-item>
        <el-form-item v-if="subject.subjectType === 'DEPT'" label="包含下级"
          ><el-checkbox v-model="subject.includeChildren">包含下级部门</el-checkbox></el-form-item
        >
        <el-form-item label="有效期" required>
          <el-radio-group v-model="subject.longTerm"
            ><el-radio :value="true">长期</el-radio
            ><el-radio :value="false">指定到期时间</el-radio></el-radio-group
          >
          <el-date-picker
            v-if="!subject.longTerm"
            v-model="subject.expireTime"
            type="datetime"
            value-format="x"
            placeholder="选择到期时间"
          />
        </el-form-item>
      </div>
      <el-button :disabled="subjects.length >= 20 || working || uncertain" @click="addSubject"
        >添加授权主体</el-button
      >
    </el-form>
    <p v-if="!ready || !canGrantFeature" class="binding-help">当前授权目录未确认，不能操作。</p>
    <template #footer>
      <el-button
        :disabled="!quickReady || working || uncertain"
        :loading="working"
        type="primary"
        @click="submitQuickGrant"
        >确认授权范围</el-button
      >
      <el-button :disabled="working" @click="quickVisible = false">关闭</el-button>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import type { AiAgentVO } from '@/api/enterprise-ai/agent'
import {
  getAgentBindableKnowledge,
  getAgentKnowledgeConfig,
  quickGrantAgentKnowledge,
  saveAgentKnowledge,
  type AgentBindableKnowledge,
  type AgentKnowledgeBinding,
  type AgentKnowledgeBindingInput,
  type AgentKnowledgeConfigVO,
  type AgentKnowledgeGrantSubject,
  type AgentKnowledgeQuickGrantReq
} from '@/api/enterprise-ai/agent/knowledge'
import type { AiId, AiSubjectType, RetrievalConfigOverride } from '@/api/enterprise-ai/common/types'
import { useUserStoreWithOut } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import { formatDate } from '@/utils/formatTime'
import { captureAiSession, isCurrentAiSession } from '../../sessionContext'
import {
  syncLabel,
  syncLabels,
  syncTone,
  validId,
  validRevision
} from '../../knowledge/components/knowledgeUi'
import {
  validRetrievalOverride,
  type RetrievalDraft
} from '../../knowledge/components/knowledgeConfig'
import RetrievalConfigForm from '../../knowledge/components/RetrievalConfigForm.vue'
import GrantSubjectSelect from '../../permission/GrantSubjectSelect.vue'

defineOptions({ name: 'EnterpriseAiAgentKnowledgeConfig' })
const props = defineProps<{
  agent: AiAgentVO
  baseDirty: boolean
  disabled: boolean
  reconcile: (revision: AiId, operation: 'binding' | 'grant') => Promise<boolean>
}>()
const emit = defineEmits<{ reconcileRequired: [] }>()
const message = useMessage()
const userStore = useUserStoreWithOut()
const context = captureAiSession()
const agentId = props.agent.id
let generation = 0
let active = true
const permitted = computed(
  () => checkPermi(['enterprise-ai:agent:query']) && checkPermi(['enterprise-ai:agent:update'])
)
const canGrantFeature = computed(() => checkPermi(['enterprise-ai:knowledge:grant']))
const current = (ticket: number) =>
  active &&
  ticket === generation &&
  permitted.value &&
  String(props.agent.id) === String(agentId) &&
  isCurrentAiSession(context)
const config = ref<AgentKnowledgeConfigVO>()
const directory = ref<AgentBindableKnowledge[]>([])
const rows = ref<AgentKnowledgeBinding[]>([])
const selectedIds = ref<string[]>([])
const loading = ref(false)
const working = ref(false)
const ready = ref(false)
const uncertain = ref(false)
const error = ref('')
const baseline = ref('')
const normalizeOverride = (
  value?: RetrievalConfigOverride | null
): RetrievalConfigOverride | null => {
  if (!value) return null
  const result: RetrievalConfigOverride = {
    topK: value.topK ?? undefined,
    similarityThreshold: value.similarityThreshold ?? undefined,
    keywordWeight: value.keywordWeight ?? undefined,
    candidateCount: value.candidateCount ?? undefined,
    maxEvidenceChars: value.maxEvidenceChars ?? undefined,
    rerankModel: value.rerankModel ?? undefined
  }
  return Object.values(result).some((item) => item != null) ? result : null
}
const inputFor = (row: AgentKnowledgeBinding): AgentKnowledgeBindingInput => ({
  knowledgeId: row.knowledgeId,
  sort: row.sort,
  status: row.status,
  retrievalConfig: normalizeOverride(row.retrievalConfig)
})
const signature = (items: AgentKnowledgeBinding[]) => JSON.stringify(items.map(inputFor))
const sameBinding = (row: AgentKnowledgeBinding, input: AgentKnowledgeBindingInput) =>
  String(row.knowledgeId) === String(input.knowledgeId) &&
  row.sort === input.sort &&
  row.status === input.status &&
  JSON.stringify(normalizeOverride(row.retrievalConfig)) ===
    JSON.stringify(normalizeOverride(input.retrievalConfig))
const dirty = computed(() => !!baseline.value && signature(rows.value) !== baseline.value)
const overrideVisible = ref(false)
const overrideTarget = ref<AgentKnowledgeBinding>()
const overrideDraft = ref<RetrievalDraft>({})
const quickVisible = ref(false)
const busy = computed(() => working.value || overrideVisible.value || quickVisible.value)
const canEdit = computed(
  () =>
    ready.value &&
    config.value?.canSave === true &&
    !props.baseDirty &&
    !props.disabled &&
    !busy.value &&
    !uncertain.value &&
    current(generation)
)
const canQuickGrant = computed(
  () =>
    ready.value &&
    !!config.value?.grantableKnowledge.length &&
    canGrantFeature.value &&
    !dirty.value &&
    !props.baseDirty &&
    !props.disabled &&
    !busy.value &&
    !uncertain.value &&
    current(generation)
)
const candidates = computed(() =>
  directory.value.filter(
    (item) => !rows.value.some((row) => String(row.knowledgeId) === String(item.knowledgeId))
  )
)
const validStatus = (status: unknown) => status === 0 || status === 1
const validSort = (sort: unknown) =>
  typeof sort === 'number' && Number.isInteger(sort) && sort >= 0 && sort <= 2147483647
const validDirectory = (item: AgentBindableKnowledge) =>
  !!item &&
  validId(item.knowledgeId) &&
  typeof item.name === 'string' &&
  validStatus(item.knowledgeStatus) &&
  Object.hasOwn(syncLabels, item.syncStatus) &&
  typeof item.bindable === 'boolean'
const uniqueIds = (items: { knowledgeId: AiId }[]) =>
  new Set(items.map((item) => String(item.knowledgeId))).size === items.length
const read = async () => {
  const [result, options] = await Promise.all([
    getAgentKnowledgeConfig(agentId),
    getAgentBindableKnowledge(agentId)
  ])
  if (
    !result ||
    String(result.agentId) !== String(agentId) ||
    !validRevision(result.revision) ||
    typeof result.canSave !== 'boolean' ||
    !Array.isArray(result.bindings) ||
    !result.bindings.every(
      (row) =>
        validDirectory(row) &&
        validStatus(row.status) &&
        validSort(row.sort) &&
        validRetrievalOverride(row.retrievalConfig)
    ) ||
    !uniqueIds(result.bindings) ||
    !Array.isArray(result.grantableKnowledge) ||
    !result.grantableKnowledge.every(
      (item) => !!item && validId(item.knowledgeId) && typeof item.name === 'string'
    ) ||
    !uniqueIds(result.grantableKnowledge) ||
    !Array.isArray(options) ||
    !options.every(validDirectory) ||
    !uniqueIds(options)
  )
    throw new Error('invalid binding snapshot')
  return { result, options }
}
const clearRead = () => {
  ready.value = false
  config.value = undefined
  directory.value = []
  selectedIds.value = []
}
const commit = (snapshot: Awaited<ReturnType<typeof read>>) => {
  config.value = snapshot.result
  directory.value = snapshot.options
  rows.value = snapshot.result.bindings.map((row) => ({
    ...row,
    retrievalConfig: normalizeOverride(row.retrievalConfig)
  }))
  baseline.value = signature(rows.value)
  ready.value = true
}
const load = async () => {
  const ticket = ++generation
  clearRead()
  error.value = ''
  if (!current(ticket)) return
  const revision = props.agent.revision
  loading.value = true
  try {
    const snapshot = await read()
    if (!current(ticket)) return
    if (
      String(snapshot.result.revision) !== String(revision) ||
      String(props.agent.revision) !== String(revision)
    ) {
      uncertain.value = true
      error.value = '助手版本已变化，请关闭并核对最新配置后重新编辑。'
      emit('reconcileRequired')
      return
    }
    commit(snapshot)
  } catch {
    if (current(ticket)) error.value = '知识库关系或可选目录读取失败，请刷新关系。'
  } finally {
    if (ticket === generation) loading.value = false
  }
}
const refresh = async () => {
  if (busy.value || props.disabled || uncertain.value || !current(generation)) return
  if (dirty.value) {
    working.value = true
    const ticket = generation
    try {
      await message.confirm('刷新将放弃未保存的关系草稿，确认刷新？')
    } catch {
      return
    } finally {
      working.value = false
    }
    if (!current(ticket) || props.disabled) return
  }
  await load()
}
const discard = () => {
  if (
    busy.value ||
    props.disabled ||
    uncertain.value ||
    !ready.value ||
    !config.value ||
    !current(generation)
  )
    return
  rows.value = config.value.bindings.map((row) => ({
    ...row,
    retrievalConfig: normalizeOverride(row.retrievalConfig)
  }))
  selectedIds.value = []
}
const addBindings = () => {
  if (!canEdit.value) return
  const selected = selectedIds.value.map((id) =>
    candidates.value.find((item) => String(item.knowledgeId) === id && item.bindable)
  )
  if (
    !selected.length ||
    selected.some((item) => !item) ||
    rows.value.length + selected.length > 100 ||
    new Set(selectedIds.value).size !== selectedIds.value.length
  )
    return message.warning('请选择当前可绑定的库，关系草稿最多 100 项。')
  for (const item of selected)
    if (item) rows.value.push({ ...item, status: 0, sort: 0, retrievalConfig: null })
  selectedIds.value = []
}
const removeBinding = (row: AgentKnowledgeBinding) => {
  if (canEdit.value) rows.value = rows.value.filter((item) => item !== row)
}
const openOverride = (row: AgentKnowledgeBinding) => {
  if (!canEdit.value || (row.status === 0 && !row.bindable)) return
  overrideTarget.value = row
  const value = normalizeOverride(row.retrievalConfig)
  overrideDraft.value = {
    topK: value?.topK ?? undefined,
    similarityThreshold: value?.similarityThreshold ?? undefined,
    keywordWeight: value?.keywordWeight ?? undefined,
    candidateCount: value?.candidateCount ?? undefined,
    maxEvidenceChars: value?.maxEvidenceChars ?? undefined,
    rerankModel: value?.rerankModel ?? null
  }
  overrideVisible.value = true
}
const applyOverride = () => {
  const row = overrideTarget.value
  if (
    !overrideVisible.value ||
    !row ||
    !rows.value.includes(row) ||
    !current(generation) ||
    !ready.value ||
    config.value?.canSave !== true ||
    props.disabled ||
    props.baseDirty ||
    uncertain.value ||
    (row.status === 0 && !row.bindable)
  )
    return
  if (!validRetrievalOverride(overrideDraft.value)) return message.warning('请核对检索覆盖参数。')
  row.retrievalConfig = normalizeOverride(overrideDraft.value)
  overrideVisible.value = false
}
watch(
  overrideVisible,
  (visible) => {
    if (!visible) {
      overrideTarget.value = undefined
      overrideDraft.value = {}
    }
  },
  { flush: 'sync' }
)

// 写入只捕获已保存版本；成功后重新读取关系及父表单详情，不能自行计算新 revision。
const write = async (
  kind: 'binding' | 'grant',
  operation: () => Promise<boolean>,
  ticket: number,
  submitted?: AgentKnowledgeBindingInput[]
) => {
  let confirmed = false
  const revision = props.agent.revision
  const draft = rows.value.map((row) => ({
    ...row,
    retrievalConfig: normalizeOverride(row.retrievalConfig)
  }))
  try {
    confirmed = (await operation()) === true
    if (!confirmed) throw new Error('not confirmed')
    if (!current(ticket)) return
    clearRead()
    const snapshot = await read()
    if (!current(ticket)) return
    if (
      submitted &&
      (snapshot.result.canSave !== true ||
        submitted.some(
          (input) => !snapshot.result.bindings.some((row) => sameBinding(row, input))
        ) ||
        snapshot.result.bindings.some(
          (row) =>
            row.status === 0 &&
            !submitted.some(
              (input) => String(input.knowledgeId) === String(row.knowledgeId) && input.status === 0
            )
        ))
    )
      throw new Error('binding readback mismatch')
    if (!(await props.reconcile(snapshot.result.revision, kind)) || !current(ticket))
      throw new Error('revision not reconciled')
    commit(snapshot)
    quickVisible.value = false
    message.success(kind === 'binding' ? '知识库关系已保存' : '所选库的检索授权已保存')
  } catch (failure) {
    if (!current(ticket)) return
    clearRead()
    // 框架将非成功业务响应拒绝为 'error'。先重新确认原版本和当前权限，才恢复合法草稿；网络/未知结果不走此分支。
    if (!confirmed && failure === 'error') {
      try {
        const snapshot = await read()
        if (!current(ticket)) return
        const restored: (AgentKnowledgeBinding | undefined)[] = draft.map((row) => {
          const visible =
            snapshot.result.bindings.find(
              (item) => String(item.knowledgeId) === String(row.knowledgeId)
            ) ??
            snapshot.options.find((item) => String(item.knowledgeId) === String(row.knowledgeId))
          return visible ? { ...visible, ...inputFor(row) } : undefined
        })
        const authorized =
          kind === 'binding'
            ? snapshot.result.canSave === true && restored.every((row) => !!row)
            : canGrantFeature.value &&
              quickIds.value.every((id) =>
                snapshot.result.grantableKnowledge.some((row) => String(row.knowledgeId) === id)
              )
        if (
          authorized &&
          String(snapshot.result.revision) === String(revision) &&
          (await props.reconcile(revision, 'grant')) &&
          current(ticket)
        ) {
          commit(snapshot)
          if (kind === 'binding')
            rows.value = restored.filter((row): row is AgentKnowledgeBinding => !!row)
          const text = '操作被拒绝，已重新核对原版本和当前权限。请检查提示并修改草稿后手动提交。'
          error.value = text
          if (kind === 'grant') quickError.value = text
          return
        }
      } catch {
        if (!current(ticket)) return
      }
    }
    if (!current(ticket)) return
    // 未确认写入结果不可自动重试。保留草稿但撤销旧的授权和绑定操作能力；重新打开前不可写。
    uncertain.value = true
    const text = confirmed
      ? '操作已受理，但最新配置或版本未能核对。'
      : '操作失败或结果未确认，已保留草稿。'
    error.value = `${text}请关闭并核对最新关系${kind === 'grant' ? '及授权中心记录' : ''}后重新编辑，不会自动重试。`
    quickError.value = error.value
    emit('reconcileRequired')
  }
}
const save = async () => {
  if (!canEdit.value || !dirty.value || !config.value) return
  if (
    rows.value.length > 100 ||
    !uniqueIds(rows.value) ||
    rows.value.some(
      (row) =>
        !validId(row.knowledgeId) ||
        !validSort(row.sort) ||
        !validStatus(row.status) ||
        !validRetrievalOverride(row.retrievalConfig)
    )
  )
    return message.warning('请核对关系数量、排序、状态及检索覆盖。')
  const ticket = generation
  const payload = { agentId, revision: config.value.revision, bindings: rows.value.map(inputFor) }
  working.value = true
  try {
    try {
      await message.confirm(
        `确认保存「${props.agent.name}」的 ${payload.bindings.length} 项知识库关系？省略的已启用关系将关闭；不会授予或撤销知识库权限。`
      )
    } catch {
      return
    }
    if (
      !current(ticket) ||
      props.disabled ||
      props.baseDirty ||
      !ready.value ||
      config.value?.canSave !== true ||
      String(payload.revision) !== String(props.agent.revision)
    )
      return
    await write('binding', () => saveAgentKnowledge(payload), ticket, payload.bindings)
  } finally {
    working.value = false
  }
}

const subjectLabels: Record<AiSubjectType, string> = {
  USER: '用户',
  DEPT: '部门',
  ROLE: '角色',
  TENANT: '企业全员'
}
interface SubjectDraft {
  key: number
  subjectType: AiSubjectType
  subjectId?: AiId
  includeChildren: boolean
  longTerm: boolean
  expireTime?: string
}
const quickIds = ref<string[]>([])
const subjects = ref<SubjectDraft[]>([])
const quickError = ref('')
let subjectKey = 0
const subjectRefs = new Map<number, InstanceType<typeof GrantSubjectSelect>>()
const setSubjectRef = (key: number, instance: unknown) => {
  if (instance) subjectRefs.set(key, instance as InstanceType<typeof GrantSubjectSelect>)
  else subjectRefs.delete(key)
}
const addSubject = () => {
  if (subjects.value.length < 20)
    subjects.value.push({
      key: ++subjectKey,
      subjectType: 'USER',
      includeChildren: false,
      longTerm: true
    })
}
const resetSubject = (subject: SubjectDraft) => {
  subject.subjectId = undefined
  subject.includeChildren = false
}
const openQuickGrant = () => {
  if (!canQuickGrant.value) return
  quickIds.value = []
  subjects.value = []
  quickError.value = ''
  addSubject()
  quickVisible.value = true
}
const beforeQuickClose = (done: () => void) => {
  if (!working.value) done()
}
watch(
  quickVisible,
  (visible) => {
    if (!visible) {
      quickIds.value = []
      subjects.value = []
      subjectRefs.clear()
      quickError.value = ''
    }
  },
  { flush: 'sync' }
)
const quickReady = computed(
  () =>
    quickVisible.value &&
    ready.value &&
    !!config.value &&
    canGrantFeature.value &&
    !props.disabled &&
    !props.baseDirty &&
    !dirty.value &&
    !uncertain.value &&
    current(generation) &&
    quickIds.value.length > 0 &&
    subjects.value.length > 0
)
const grantPayload = (): AgentKnowledgeQuickGrantReq | undefined => {
  if (
    !config.value ||
    !quickReady.value ||
    quickIds.value.length > 20 ||
    subjects.value.length > 20 ||
    new Set(quickIds.value).size !== quickIds.value.length
  )
    return
  const knowledgeIds: AiId[] = []
  for (const key of quickIds.value) {
    const item = config.value.grantableKnowledge.find((row) => String(row.knowledgeId) === key)
    if (!item) return
    knowledgeIds.push(item.knowledgeId)
  }
  const result: AgentKnowledgeGrantSubject[] = []
  const keys = new Set<string>()
  for (const row of subjects.value) {
    const id = row.subjectType === 'TENANT' ? 0 : row.subjectId
    if (
      row.subjectType !== 'TENANT' &&
      (!validId(id) || !subjectRefs.get(row.key)?.hasCandidate(id))
    )
      return
    const expireTime = row.longTerm ? null : Number(row.expireTime)
    if (expireTime !== null && (!Number.isSafeInteger(expireTime) || expireTime <= Date.now()))
      return
    const key = `${row.subjectType}:${id}`
    if (keys.has(key)) return
    keys.add(key)
    if (row.subjectType === 'TENANT')
      result.push({ subjectType: 'TENANT', subjectId: 0, includeChildren: false, expireTime })
    else if (validId(id)) {
      if (row.subjectType === 'DEPT')
        result.push({
          subjectType: 'DEPT',
          subjectId: id,
          includeChildren: row.includeChildren,
          expireTime
        })
      else
        result.push({
          subjectType: row.subjectType,
          subjectId: id,
          includeChildren: false,
          expireTime
        })
    } else return
  }
  return { agentId, revision: config.value.revision, knowledgeIds, subjects: result }
}
const submitQuickGrant = async () => {
  if (working.value || !quickReady.value) return
  const payload = grantPayload()
  if (!payload)
    return message.warning(
      '请选择 1—20 个唯一库与 1—20 个唯一合法主体，核对下级范围和未来到期时间。'
    )
  const ticket = generation
  const names = payload.knowledgeIds
    .map((id) => {
      const item = config.value?.grantableKnowledge.find(
        (row) => String(row.knowledgeId) === String(id)
      )
      return `${item?.name}（${id}）`
    })
    .join('、')
  const scope = payload.subjects
    .map(
      (item) =>
        `${subjectLabels[item.subjectType]} ${item.subjectId}${item.includeChildren ? '（含下级）' : ''}：${item.expireTime == null ? '长期' : formatDate(item.expireTime)}`
    )
    .join('；')
  working.value = true
  try {
    try {
      await message.confirm(
        `确认向以下主体授予检索权限（RETRIEVE）？库：${names}。主体：${scope}。已有相同主体的检索授权将按本次范围及期限更新或恢复；不会授予其他动作。`
      )
    } catch {
      return
    }
    const checked = grantPayload()
    if (
      !current(ticket) ||
      !checked ||
      JSON.stringify(checked) !== JSON.stringify(payload) ||
      String(payload.revision) !== String(props.agent.revision)
    )
      return
    await write('grant', () => quickGrantAgentKnowledge(payload), ticket)
  } finally {
    working.value = false
  }
}
const invalidate = () => {
  ++generation
  clearRead()
  rows.value = []
  baseline.value = ''
  loading.value = false
  overrideVisible.value = false
  quickVisible.value = false
}
// 父级授权弹窗/权限变化后，旧授权候选立即失效；只能重新从服务端读取。
watch(
  () => [
    permitted.value,
    canGrantFeature.value,
    userStore.getPermissions,
    userStore.getUser.id,
    userStore.getIsSetUser
  ],
  () => {
    invalidate()
    if (!current(generation)) return
    if (working.value) {
      uncertain.value = true
      error.value = '权限已变化，请重新打开并核对操作结果。'
      emit('reconcileRequired')
    } else if (!uncertain.value) void load()
  },
  { flush: 'sync' }
)
const reload = () => {
  if (!busy.value && !dirty.value && !uncertain.value) void load()
}
onMounted(load)
const close = () => {
  active = false
  invalidate()
}
onBeforeUnmount(close)
onDeactivated(close)
defineExpose({ dirty, busy, uncertain, reload, invalidate, close })
</script>

<style scoped>
.binding-config {
  padding-top: 4px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.binding-config > .el-alert {
  margin: 8px 0;
}

.binding-help {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.binding-toolbar,
.binding-directory {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 12px 0;
}

.binding-toolbar > strong,
.binding-toolbar > span {
  flex: 1;
}

.binding-select {
  flex: 1 1 240px;
  min-width: 0;
}

.binding-option-state {
  margin-left: 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.binding-subject {
  padding: 0 12px;
  margin-bottom: 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}
</style>
