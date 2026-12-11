<template>
  <Dialog v-model="visible" title="文档统计" width="min(600px, 95vw)">
    <div v-loading="loading" class="min-h-120px">
      <div class="mb-12px font-medium break-all">{{ target?.name }}</div>
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
      <template v-if="statistics">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="登记文档">{{
            statistics.documentCount
          }}</el-descriptions-item>
          <el-descriptions-item label="登记分段">{{ statistics.chunkCount }}</el-descriptions-item>
          <el-descriptions-item label="解析成功">{{
            statistics.successCount
          }}</el-descriptions-item>
          <el-descriptions-item label="解析中">{{ statistics.parsingCount }}</el-descriptions-item>
          <el-descriptions-item label="失败">{{ statistics.failedCount }}</el-descriptions-item>
          <el-descriptions-item label="待处理">{{ statistics.pendingCount }}</el-descriptions-item>
          <el-descriptions-item label="已取消">{{
            statistics.cancelledCount
          }}</el-descriptions-item>
          <el-descriptions-item label="结果未知">{{
            statistics.unknownCount
          }}</el-descriptions-item>
        </el-descriptions>
        <p class="text-secondary mb-0"
          >统计基于本库未删除的本地登记文档及分段记录，不代表远端索引实时数量。</p
        >
      </template>
    </div>
    <template #footer>
      <el-button :disabled="loading" @click="refresh">刷新</el-button>
      <el-button @click="close">关闭</el-button>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import type { AiId } from '@/api/enterprise-ai/common/types'
import {
  getKnowledgeStatistics,
  type AiKnowledgeStatisticsVO,
  type AiKnowledgeVO
} from '@/api/enterprise-ai/knowledge'
import { checkPermi } from '@/utils/permission'
import { hasCapability, validId } from './knowledgeUi'

defineOptions({ name: 'EnterpriseAiKnowledgeStatisticsDialog' })
const visible = ref(false)
const loading = ref(false)
const target = ref<{ id: AiId; name: string }>()
const statistics = ref<AiKnowledgeStatisticsVO>()
const error = ref('')
const permitted = computed(() => checkPermi(['enterprise-ai:knowledge:query']))
let generation = 0
const validCount = (value: number) => Number.isSafeInteger(value) && value >= 0
const resetRead = () => {
  ++generation
  statistics.value = undefined
  loading.value = false
  error.value = ''
}
const close = () => {
  visible.value = false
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
  if (!snapshot || !visible.value || !permitted.value) return
  resetRead()
  const owner = generation
  loading.value = true
  const current = () => owner === generation && visible.value && permitted.value
  try {
    const data = await getKnowledgeStatistics(snapshot.id)
    if (!current()) return
    if (!data || String(data.knowledgeId) !== String(snapshot.id))
      throw new Error('invalid statistics target')
    const categories = [
      data.successCount,
      data.parsingCount,
      data.failedCount,
      data.pendingCount,
      data.cancelledCount,
      data.unknownCount
    ]
    if (
      ![data.documentCount, data.chunkCount, ...categories].every(validCount) ||
      categories.reduce((sum, count) => sum + count, 0) !== data.documentCount
    )
      throw new Error('invalid statistics counts')
    statistics.value = data
  } catch {
    if (current()) error.value = '文档统计读取失败，请刷新重试。'
  } finally {
    if (owner === generation) loading.value = false
  }
}
const open = (row: AiKnowledgeVO) => {
  if (!permitted.value || !validId(row.id) || !hasCapability(row, 'MANAGE')) return
  close()
  target.value = { id: row.id, name: row.name }
  visible.value = true
  void refresh()
}
defineExpose({ open, close })
</script>
