<template>
  <Dialog
    v-model="visible"
    :title="mode === 'delete' ? '删除知识库' : '关联助手'"
    width="min(700px, 95vw)"
    :before-close="beforeClose"
    :close-on-press-escape="!busy"
  >
    <div v-loading="loading" class="min-h-120px">
      <div class="mb-12px font-medium break-all">{{ target?.name }}</div>
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
      <template v-if="result">
        <p class="text-secondary mt-0 mb-10px">仅显示当前有权查看的本库关联助手。</p>
        <el-table :data="result.list" row-key="id" max-height="min(320px, 40vh)">
          <el-table-column label="助手名称" min-width="180" show-overflow-tooltip>
            <template #default="{ row }">
              <div>{{ row.name }}</div>
              <div class="text-secondary text-12px">{{ row.id }}</div>
            </template>
          </el-table-column>
          <el-table-column label="助手状态" width="104">
            <template #default="{ row }">
              <el-tag :type="row.status === 0 ? 'success' : 'info'" size="small">{{
                statusLabel(row.status)
              }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="绑定状态" width="104">
            <template #default="{ row }">
              <el-tag :type="row.bindingStatus === 0 ? 'success' : 'info'" size="small">{{
                statusLabel(row.bindingStatus)
              }}</el-tag>
            </template>
          </el-table-column>
          <template #empty>暂无可查看的关联助手</template>
        </el-table>
        <el-alert
          v-if="!result.deletionAllowed"
          title="当前不可删除，请检查关联、任务和配置。"
          type="warning"
          :closable="false"
          show-icon
          class="mt-12px"
        />
        <el-alert
          v-else-if="mode === 'delete'"
          title="确认删除后，将停用本库并清理已映射的远端数据集及文档，不可恢复；历史消息、来源和审计记录保留。服务端将再次核对删除条件。"
          type="error"
          :closable="false"
          show-icon
          class="mt-12px"
        />
        <p v-else class="text-secondary mb-0">当前服务端允许发起删除操作。</p>
      </template>
    </div>
    <template #footer>
      <el-button :disabled="busy || loading" @click="refresh">刷新</el-button>
      <el-button
        v-if="mode === 'delete' && result?.deletionAllowed === true"
        type="danger"
        :disabled="!canConfirm"
        :loading="busy"
        @click="confirmDelete"
        >确认删除</el-button
      >
      <el-button :disabled="busy" @click="close">{{
        mode === 'delete' ? '取消' : '关闭'
      }}</el-button>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import type { AiId } from '@/api/enterprise-ai/common/types'
import {
  getKnowledge,
  getKnowledgeAgents,
  type AiKnowledgeAgentsVO,
  type AiKnowledgeVO
} from '@/api/enterprise-ai/knowledge'
import { checkPermi } from '@/utils/permission'
import { hasCapability, validId, validRevision } from './knowledgeUi'

defineOptions({ name: 'EnterpriseAiKnowledgeAgentsDialog' })
const props = defineProps<{ busy: boolean }>()
const emit = defineEmits<{ confirmDelete: [payload: { id: AiId; revision: AiId }] }>()
const visible = ref(false)
const loading = ref(false)
const mode = ref<'view' | 'delete'>('view')
const target = ref<{ id: AiId; name: string }>()
const revision = ref<AiId>()
const result = ref<AiKnowledgeAgentsVO>()
const error = ref('')
let generation = 0
const permitted = computed(
  () =>
    checkPermi(['enterprise-ai:knowledge:query']) &&
    (mode.value === 'view' || checkPermi(['enterprise-ai:knowledge:delete']))
)
const canConfirm = computed(
  () =>
    mode.value === 'delete' &&
    visible.value &&
    permitted.value &&
    !loading.value &&
    !props.busy &&
    !!target.value &&
    validRevision(revision.value) &&
    result.value?.deletionAllowed === true
)
const statusLabel = (status: unknown) => (status === 0 ? '启用' : status === 1 ? '停用' : '未知')
const current = (owner: number) => owner === generation && visible.value && permitted.value
const close = () => {
  visible.value = false
}
const beforeClose = (done: () => void) => {
  if (!props.busy) done()
}
const resetRead = () => {
  ++generation
  result.value = undefined
  revision.value = undefined
  error.value = ''
  loading.value = false
}
watch(
  visible,
  (show) => {
    if (show) return
    resetRead()
    target.value = undefined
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
const refresh = async () => {
  const snapshot = target.value
  if (!snapshot || !visible.value || !permitted.value || props.busy) return
  resetRead()
  const owner = generation
  const deleteMode = mode.value === 'delete'
  loading.value = true
  try {
    let detail: AiKnowledgeVO | undefined
    if (deleteMode) {
      detail = await getKnowledge(snapshot.id)
      if (!current(owner)) return
      if (
        !detail ||
        String(detail.id) !== String(snapshot.id) ||
        !hasCapability(detail, 'MANAGE') ||
        !validRevision(detail.revision) ||
        typeof detail.name !== 'string'
      )
        throw new Error('invalid knowledge detail')
    }
    const data = await getKnowledgeAgents(snapshot.id)
    if (!current(owner)) return
    if (
      !data ||
      typeof data.deletionAllowed !== 'boolean' ||
      !Array.isArray(data.list) ||
      !data.list.every(
        (row) =>
          row &&
          validId(row.id) &&
          typeof row.name === 'string' &&
          (row.status === 0 || row.status === 1) &&
          (row.bindingStatus === 0 || row.bindingStatus === 1)
      )
    )
      throw new Error('invalid knowledge agents')
    if (detail) {
      target.value = { id: snapshot.id, name: detail.name }
      revision.value = detail.revision
    }
    result.value = data
  } catch {
    if (current(owner)) error.value = '关联助手或删除条件读取失败，请刷新重试。'
  } finally {
    if (owner === generation) loading.value = false
  }
}
const open = (row: AiKnowledgeVO, intent: 'view' | 'delete') => {
  if (props.busy || !validId(row.id) || !hasCapability(row, 'MANAGE')) return
  close()
  mode.value = intent
  if (!permitted.value) return
  target.value = { id: row.id, name: row.name }
  visible.value = true
  void refresh()
}
const confirmDelete = () => {
  const id = target.value?.id
  const loadedRevision = revision.value
  if (!canConfirm.value || !validId(id) || !validRevision(loadedRevision)) return
  // 消费本次预检修订，保留关联列表和清理警告直到提交结束。
  revision.value = undefined
  emit('confirmDelete', { id, revision: loadedRevision })
}
defineExpose({ open, close })
</script>
