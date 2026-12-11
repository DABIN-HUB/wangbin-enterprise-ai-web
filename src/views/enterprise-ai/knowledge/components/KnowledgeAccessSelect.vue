<template>
  <div class="knowledge-access-select">
    <div class="knowledge-access-controls">
      <el-select
        :model-value="selected?.id"
        :disabled="disabled || !canQuery || !ready || !candidates.length"
        :loading="loading"
        :placeholder="placeholder"
        filterable
        clearable
        aria-label="选择知识库"
        @update:model-value="select"
      >
        <el-option
          v-for="row in candidates"
          :key="String(row.id)"
          :label="optionLabel(row)"
          :value="row.id"
        />
      </el-select>
      <el-button :disabled="disabled || !canQuery || !active" @click="load">
        <Icon icon="ep:refresh" class="mr-5px" />刷新
      </el-button>
    </div>
    <div v-if="error" class="knowledge-access-error" role="alert">{{ error }}</div>
    <div v-else role="status" class="knowledge-access-note">
      <template v-if="!canQuery">暂无文档目录查询权限</template>
      <template v-else-if="loading">正在核对可访问的知识库…</template>
      <template v-else-if="ready && !candidates.length">暂无符合当前用途的知识库</template>
      <template v-else-if="selected">{{ optionDetails(selected) }}</template>
    </div>
    <div v-if="selectionInvalid" role="status" class="knowledge-access-note">
      原选择已无法确认，请重新选择；不会自动切换到其他知识库。
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AiId } from '@/api/enterprise-ai/common/types'
import {
  getKnowledgeDocumentSimpleList,
  type AiKnowledgeDocumentAccessVO,
  type AiKnowledgeDocumentAction
} from '@/api/enterprise-ai/knowledge'
import { AI_GRANT_ACTION_LABELS } from '@/api/enterprise-ai/permission'
import { getSessionEpoch, isCurrentSession, useUserStoreWithOut } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import { captureScope, currentScope, permissionKey } from '../../workbenchUi'
import { syncLabel, syncLabels, validId } from './knowledgeUi'

defineOptions({ name: 'EnterpriseAiKnowledgeAccessSelect' })
const props = defineProps<{
  modelValue?: AiId | null
  requiredAction?: AiKnowledgeDocumentAction
  disabled?: boolean
}>()
// 受控单选；父组件仅在 validity-change=true 时使用当前选择，并在实际文档请求时重新验权。
const emit = defineEmits<{
  'update:modelValue': [value: AiId | undefined]
  'validity-change': [valid: boolean]
  'selection-change': [value: AiKnowledgeDocumentAccessVO | undefined]
}>()
const actions: readonly AiKnowledgeDocumentAction[] = ['DOC_MANAGE', 'READ_SOURCE', 'DOWNLOAD']
const userStore = useUserStoreWithOut()
const canQuery = computed(() => checkPermi(['enterprise-ai:knowledge-document:query']))
const canDownload = computed(() => checkPermi(['enterprise-ai:knowledge-document:download']))
const rows = ref<AiKnowledgeDocumentAccessVO[]>([])
const loading = ref(false)
const ready = ref(false)
const error = ref('')
const active = ref(false)
const selectionInvalid = ref(false)
let generation = 0

const candidates = computed(() => (active.value && canQuery.value && ready.value ? rows.value : []))
const findCandidate = (id: AiId | null | undefined) =>
  validId(id) ? candidates.value.find((row) => String(row.id) === String(id)) : undefined
const selected = computed(() => findCandidate(props.modelValue))
const placeholder = computed(() =>
  !canQuery.value
    ? '暂无查询权限'
    : loading.value
      ? '正在读取知识库…'
      : error.value
        ? '读取失败，请刷新'
        : ready.value && !candidates.value.length
          ? '暂无可选知识库'
          : '请选择知识库'
)
const optionDetails = (row: AiKnowledgeDocumentAccessVO) =>
  `${row.status === 0 ? '启用' : '停用'} / ${syncLabel(row.syncStatus)} / ${row.capabilities
    .map((action) => AI_GRANT_ACTION_LABELS[action])
    .join('、')}`
const optionLabel = (row: AiKnowledgeDocumentAccessVO) => `${row.name}（${optionDetails(row)}）`

const clearSelection = () => {
  if (props.modelValue == null) return
  selectionInvalid.value = true
  emit('update:modelValue', undefined)
}
const invalidate = () => {
  ++generation
  ready.value = false
  rows.value = []
  loading.value = false
  error.value = ''
}
const load = async () => {
  invalidate()
  if (!active.value || !canQuery.value) {
    clearSelection()
    return
  }
  const ticket = generation
  const requiredAction = props.requiredAction
  const downloadPermission = canDownload.value
  const userId = userStore.getUser.id
  const session = getSessionEpoch()
  const scope = captureScope()
  const current = () =>
    ticket === generation &&
    active.value &&
    canQuery.value &&
    canDownload.value === downloadPermission &&
    props.requiredAction === requiredAction &&
    userStore.getUser.id === userId &&
    isCurrentSession(session) &&
    currentScope(scope)
  loading.value = true
  try {
    const result = await getKnowledgeDocumentSimpleList()
    if (!current()) return
    // 只接收目录用途的实际投影；不从管理列表、状态或其他能力推断权限。
    if (
      !Array.isArray(result) ||
      !result.every(
        (row) =>
          row &&
          validId(row.id) &&
          typeof row.name === 'string' &&
          (row.status === 0 || row.status === 1) &&
          Object.hasOwn(syncLabels, row.syncStatus) &&
          Array.isArray(row.capabilities) &&
          row.capabilities.length > 0 &&
          row.capabilities.every((action) => actions.includes(action))
      ) ||
      new Set(result.map((row) => String(row.id))).size !== result.length
    )
      throw new Error('invalid knowledge document directory')
    rows.value = result.filter(
      (row) => !requiredAction || row.capabilities.includes(requiredAction)
    )
    ready.value = true
    if (props.modelValue != null && !selected.value) clearSelection()
  } catch {
    if (current()) {
      error.value = '可访问知识库读取失败，请刷新后重试。'
      clearSelection()
    }
  } finally {
    if (ticket === generation) loading.value = false
  }
}
const select = (id: AiId | undefined) => {
  if (props.disabled || !active.value || !canQuery.value || !ready.value) return
  const row = findCandidate(id)
  selectionInvalid.value = false
  emit('update:modelValue', row?.id)
}
watch(
  selected,
  (row) => {
    emit('validity-change', !!row)
    emit('selection-change', row)
  },
  { immediate: true, flush: 'sync' }
)
watch(
  () => props.modelValue,
  (id) => {
    if (id == null) return
    if ((!canQuery.value || error.value || ready.value) && !selected.value) clearSelection()
    else if (selected.value) selectionInvalid.value = false
  },
  { flush: 'sync' }
)
watch(
  () =>
    [
      canQuery.value,
      canDownload.value,
      userStore.getUser.id,
      props.requiredAction,
      permissionKey(),
      getSessionEpoch(),
      userStore.getIsSetUser
    ] as const,
  (next, previous) => {
    invalidate()
    // 功能权限或用户发生变化时不沿用原选择；用途变化须重新核对目录。
    if (
      next[0] !== previous[0] ||
      next[1] !== previous[1] ||
      next[2] !== previous[2] ||
      next[4] !== previous[4] ||
      next[5] !== previous[5] ||
      next[6] !== previous[6]
    )
      clearSelection()
    if (active.value) void load()
  },
  { flush: 'sync' }
)
const activate = () => {
  if (active.value) return
  active.value = true
  void load()
}
const deactivate = () => {
  active.value = false
  invalidate()
}
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
defineExpose({ refresh: load })
</script>

<style scoped>
.knowledge-access-select {
  width: 100%;
  min-width: 0;
}

.knowledge-access-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.knowledge-access-controls :deep(.el-select) {
  flex: 1 1 240px;
  min-width: 0;
}

.knowledge-access-note,
.knowledge-access-error {
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.knowledge-access-note {
  color: var(--el-text-color-secondary);
}

.knowledge-access-error {
  color: var(--el-color-danger);
}
</style>
