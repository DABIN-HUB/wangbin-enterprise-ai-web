<template>
  <section class="tool-config" v-loading="loading">
    <p class="tool-help"
      >普通工具绑定与助手基本配置分别保存。绑定不授予 USE
      权限；解绑不撤销独立授权，也不会停用工具。</p
    >
    <el-alert
      v-if="baseDirty"
      title="助手基本配置有未保存修改，请先保存基本配置，再打开关系配置。"
      type="warning"
      show-icon
      :closable="false"
    />
    <el-alert
      v-else-if="agent.toolEnabled !== true"
      title="已保存的助手尚未启用 Tools；可以配置关系，但不会因此启用工具调用。"
      type="info"
      show-icon
      :closable="false"
    />
    <el-alert
      v-else-if="agent.modelAvailable !== true || agent.modelSupportsTools !== true"
      title="已保存的模型不可用或未确认支持 Tools；绑定不代表可以调用。"
      type="warning"
      show-icon
      :closable="false"
    />
    <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" />
    <el-alert
      v-if="ready && config?.canSave !== true"
      :title="config?.saveUnavailableReason || '当前没有工具关系保存权限。'"
      type="warning"
      show-icon
      :closable="false"
    />
    <div class="tool-toolbar">
      <strong>普通工具关系</strong>
      <el-button :disabled="!permitted || busy || disabled || uncertain" @click="refresh"
        >刷新关系</el-button
      >
    </div>
    <template v-if="ready">
      <div class="tool-toolbar">
        <el-select
          v-model="selectedIds"
          multiple
          filterable
          clearable
          collapse-tags
          collapse-tags-tooltip
          class="tool-select"
          aria-label="可绑定工具"
          placeholder="搜索并勾选可绑定工具"
          :disabled="!canEdit || !candidates.length"
        >
          <el-option
            v-for="item in candidates"
            :key="String(item.toolId)"
            :label="item.code"
            :value="String(item.toolId)"
            :disabled="!item.bindable || item.toolStatus !== 0"
          >
            <span>{{ item.code }}</span>
            <span v-if="!item.bindable || item.toolStatus !== 0" class="tool-help ml-12px"
              >不可绑定</span
            >
          </el-option>
        </el-select>
        <el-button :disabled="!canEdit || !selectedIds.length" @click="add">添加</el-button>
      </div>
      <el-table :data="rows" row-key="toolId" max-height="360">
        <el-table-column label="工具代码" prop="code" min-width="150" show-overflow-tooltip />
        <el-table-column label="说明" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ row.description || '-' }}</template>
        </el-table-column>
        <el-table-column label="工具状态" width="106">
          <template #default="{ row }">
            <el-tag size="small" :type="row.toolStatus === 0 ? 'success' : 'info'">{{
              row.toolStatus === 0 ? '启用' : '停用'
            }}</el-tag>
            <div v-if="!row.bindable" class="tool-help">不可新增绑定</div>
          </template>
        </el-table-column>
        <el-table-column label="关联状态" width="112">
          <template #default="{ row }">
            <el-switch
              :model-value="row.status === 0"
              :aria-label="`${row.code} 关联启用`"
              :disabled="!canEdit || (row.status === 1 && (!row.bindable || row.toolStatus !== 0))"
              @change="toggle(row, $event === true)"
            />
            <span class="tool-help">{{ row.status === 0 ? '启用' : '停用' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="80">
          <template #default="{ row }"
            ><el-button
              v-if="row.status === 0"
              link
              type="danger"
              :disabled="!canEdit"
              @click="toggle(row, false)"
              >解除</el-button
            ></template
          >
        </el-table-column>
        <template #empty>暂无已登记的普通工具关系</template>
      </el-table>
      <p v-if="!config?.options.length" class="tool-help"
        >当前没有可见的普通工具目录。本期没有普通外部业务工具；后续由代码注册并由管理员登记、启用。知识检索不在此绑定。</p
      >
      <p
        v-else-if="!candidates.some((item) => item.bindable && item.toolStatus === 0)"
        class="tool-help"
        >当前没有可新增的启用工具。</p
      >
      <p class="tool-help"
        >保存将替换当前助手的启用关系集合；不再登记的历史关系也可能被关闭。最多选择 100
        个工具，可明确保存空集合解除全部关系。</p
      >
      <div class="tool-toolbar">
        <span class="tool-help"
          >可见启用关系 {{ activeRows.length }} 项，{{ dirty ? '未保存' : '已读取' }}</span
        >
        <el-button :disabled="!dirty || busy || disabled || uncertain" @click="discard"
          >放弃关系修改</el-button
        >
        <el-button type="primary" :disabled="!canEdit" :loading="working" @click="save"
          >保存工具关系</el-button
        >
      </div>
    </template>
    <p v-else-if="!loading" class="tool-help"
      >{{
        permitted
          ? '未确认当前工具关系和目录，不能提交。'
          : '当前没有工具查询权限，无法读取工具关系。'
      }}{{ dirty ? '未确认草稿已保留，不会自动重试。' : '' }}</p
    >
  </section>
</template>

<script setup lang="ts">
import type { AiAgentVO } from '@/api/enterprise-ai/agent'
import type { AiId } from '@/api/enterprise-ai/common/types'
import {
  getAgentToolConfig,
  saveAgentTools,
  type AgentToolBinding,
  type AgentToolConfigVO,
  type AgentToolOption
} from '@/api/enterprise-ai/agent/tool'
import { useUserStoreWithOut } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import { validId, validRevision } from '../agentUi'
import { captureAiSession, isCurrentAiSession } from '../../sessionContext'

defineOptions({ name: 'EnterpriseAiAgentToolConfig' })
const props = defineProps<{
  agent: AiAgentVO
  baseDirty: boolean
  disabled: boolean
  reconcile: (revision: AiId) => Promise<boolean>
}>()
const emit = defineEmits<{ reconcileRequired: [] }>()
const message = useMessage()
const userStore = useUserStoreWithOut()
const context = captureAiSession()
const agentId = props.agent.id
let active = true
let generation = 0
const permitted = computed(
  () => checkPermi(['enterprise-ai:agent:query']) && checkPermi(['enterprise-ai:tool:query'])
)
const updateAllowed = computed(() => checkPermi(['enterprise-ai:agent:update']))
const current = (ticket: number) =>
  active &&
  ticket === generation &&
  permitted.value &&
  String(props.agent.id) === String(agentId) &&
  isCurrentAiSession(context)
const config = ref<AgentToolConfigVO>()
const rows = ref<AgentToolBinding[]>([])
const selectedIds = ref<string[]>([])
const baseline = ref('')
const loading = ref(false)
const working = ref(false)
const ready = ref(false)
const uncertain = ref(false)
const error = ref('')
const activeRows = computed(() => rows.value.filter((row) => row.status === 0))
const signature = (items: AgentToolBinding[]) =>
  JSON.stringify(
    items
      .filter((row) => row.status === 0)
      .map((row) => String(row.toolId))
      .sort()
  )
const dirty = computed(() => !!baseline.value && signature(rows.value) !== baseline.value)
const busy = computed(() => working.value)
const canEdit = computed(
  () =>
    current(generation) &&
    updateAllowed.value &&
    ready.value &&
    config.value?.canSave === true &&
    String(config.value.revision) === String(props.agent.revision) &&
    !props.disabled &&
    !props.baseDirty &&
    !busy.value &&
    !uncertain.value
)
const candidates = computed(() =>
  (config.value?.options ?? []).filter(
    (item) => !rows.value.some((row) => String(row.toolId) === String(item.toolId))
  )
)
const status = (value: unknown) => value === 0 || value === 1
const validOption = (item: AgentToolOption) =>
  !!item &&
  validId(item.toolId) &&
  typeof item.code === 'string' &&
  item.code.length > 0 &&
  typeof item.name === 'string' &&
  (item.description == null || typeof item.description === 'string') &&
  status(item.toolStatus) &&
  typeof item.bindable === 'boolean'
const unique = (items: AgentToolOption[]) =>
  new Set(items.map((item) => String(item.toolId))).size === items.length
const read = async () => {
  const result = await getAgentToolConfig(agentId)
  if (
    !result ||
    String(result.agentId) !== String(agentId) ||
    !validRevision(result.revision) ||
    typeof result.canSave !== 'boolean' ||
    !Array.isArray(result.options) ||
    !result.options.every(validOption) ||
    !unique(result.options) ||
    !Array.isArray(result.bindings) ||
    !result.bindings.every((row) => validOption(row) && status(row.status)) ||
    !unique(result.bindings)
  )
    throw new Error('invalid tool binding snapshot')
  return result
}
const clearRead = () => {
  ready.value = false
  config.value = undefined
  selectedIds.value = []
}
const commit = (result: AgentToolConfigVO) => {
  config.value = result
  rows.value = result.bindings.map((row) => ({ ...row }))
  baseline.value = signature(rows.value)
  ready.value = true
}
const load = async () => {
  const ticket = ++generation
  clearRead()
  loading.value = false
  error.value = ''
  if (!current(ticket)) return
  const revision = props.agent.revision
  loading.value = true
  try {
    const result = await read()
    if (!current(ticket)) return
    if (
      String(result.revision) !== String(revision) ||
      String(props.agent.revision) !== String(revision)
    ) {
      uncertain.value = true
      error.value = '助手版本已变化，请关闭并核对最新配置后重新编辑。'
      emit('reconcileRequired')
      return
    }
    commit(result)
  } catch {
    if (current(ticket)) error.value = '工具关系或可选目录读取失败，请刷新关系。'
  } finally {
    if (ticket === generation) loading.value = false
  }
}
const refresh = async () => {
  if (!current(generation) || busy.value || props.disabled || uncertain.value) return
  if (dirty.value) {
    const ticket = generation
    working.value = true
    try {
      await message.confirm('刷新将放弃未保存的工具关系草稿，确认刷新？')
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
    !current(generation) ||
    busy.value ||
    props.disabled ||
    uncertain.value ||
    !ready.value ||
    !config.value
  )
    return
  commit(config.value)
  selectedIds.value = []
}
const add = () => {
  if (!canEdit.value) return
  const selected = selectedIds.value.map((id) =>
    candidates.value.find(
      (item) => String(item.toolId) === id && item.bindable && item.toolStatus === 0
    )
  )
  if (
    !selected.length ||
    selected.some((item) => !item) ||
    activeRows.value.length + selected.length > 100 ||
    new Set(selectedIds.value).size !== selectedIds.value.length
  )
    return message.warning('请选择当前可绑定的启用工具，最多 100 项。')
  for (const item of selected) if (item) rows.value.push({ ...item, status: 0 })
  selectedIds.value = []
}
const toggle = (row: AgentToolBinding, enabled: boolean) => {
  if (!canEdit.value || !rows.value.includes(row)) return
  if (enabled && (!row.bindable || row.toolStatus !== 0 || activeRows.value.length >= 100)) return
  row.status = enabled ? 0 : 1
}
const save = async () => {
  if (!canEdit.value || !config.value) return
  const submitted = activeRows.value.map((row) => ({ ...row }))
  if (
    submitted.length > 100 ||
    !unique(submitted) ||
    !submitted.every((row) => validId(row.toolId))
  )
    return message.warning('请核对工具关系，最多 100 项且不能重复。')
  const original = config.value
  if (
    submitted.some(
      (row) =>
        !original.bindings.some(
          (item) => String(item.toolId) === String(row.toolId) && item.status === 0
        ) &&
        (!row.bindable || row.toolStatus !== 0)
    )
  )
    return message.warning('不能新增未启用或不可绑定的工具。')
  const payload = {
    agentId,
    toolIds: submitted.map((row) => row.toolId),
    revision: original.revision
  }
  const ticket = generation
  working.value = true
  error.value = ''
  try {
    try {
      await message.confirm(
        `确认保存「${props.agent.name}」的 ${payload.toolIds.length} 项启用工具关系？将替换此助手的全部启用关系，包括关闭不再登记的历史关系；不会变更工具配置或 USE 授权。`
      )
    } catch {
      return
    }
    if (
      !current(ticket) ||
      !updateAllowed.value ||
      !ready.value ||
      props.disabled ||
      props.baseDirty ||
      uncertain.value ||
      config.value !== original ||
      String(props.agent.revision) !== String(payload.revision)
    )
      return
    if ((await saveAgentTools(payload)) !== true) throw new Error('not confirmed')
    if (!current(ticket)) return
    clearRead()
    const result = await read()
    if (!current(ticket)) return
    if (
      result.canSave !== true ||
      signature(result.bindings) !== signature(submitted) ||
      !(await props.reconcile(result.revision)) ||
      !current(ticket)
    )
      throw new Error('tool binding result not reconciled')
    commit(result)
    message.success('工具关系已保存')
  } catch {
    if (!current(ticket)) return
    clearRead()
    uncertain.value = true
    error.value =
      '关系保存失败或最新版本未能核对，已保留草稿。请关闭并核对最新关系后重新编辑，不会自动重试。'
    emit('reconcileRequired')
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
}
const reload = () => {
  if (!busy.value && !dirty.value && !uncertain.value) void load()
}
watch(
  () => [
    permitted.value,
    updateAllowed.value,
    userStore.getPermissions,
    userStore.getUser.id,
    userStore.getIsSetUser
  ],
  () => {
    invalidate()
    if (!active || !isCurrentAiSession(context)) return
    if (working.value) {
      uncertain.value = true
      error.value = '权限已变化，请重新打开并核对操作结果。'
      emit('reconcileRequired')
    } else if (!uncertain.value) void load()
  },
  { flush: 'sync' }
)
const close = () => {
  active = false
  invalidate()
}
onMounted(load)
onBeforeUnmount(close)
onDeactivated(close)
defineExpose({ dirty, busy, uncertain, reload, invalidate, close })
</script>

<style scoped>
.tool-config {
  padding-top: 4px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.tool-config > .el-alert {
  margin: 8px 0;
}

.tool-help {
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.tool-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 12px 0;
}

.tool-toolbar > strong,
.tool-toolbar > span {
  flex: 1;
}

.tool-select {
  flex: 1 1 220px;
  min-width: 0;
}
</style>
