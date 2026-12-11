<template>
  <section class="knowledge-scope" aria-label="本轮知识库范围">
    <el-radio-group
      :model-value="model === null ? 'auto' : 'manual'"
      :disabled="disabled"
      @change="changeMode"
    >
      <el-radio value="auto">自动选择知识库</el-radio>
      <el-radio value="manual">指定知识库</el-radio>
    </el-radio-group>
    <p v-if="status === 'loading'" role="status">正在读取当前授权知识库…</p>
    <p v-else-if="status === 'error'" role="alert"
      >知识库目录读取失败，不能确认手动选择。请刷新。</p
    >
    <p v-else-if="status === 'denied'">当前无知识库检索功能权限。</p>
    <p v-else-if="status === 'ready' && !options.length">当前助手没有可检索知识库。</p>
    <template v-if="model !== null">
      <el-select
        v-if="status === 'ready' && options.length"
        :model-value="visibleSelection"
        multiple
        filterable
        clearable
        :multiple-limit="100"
        :disabled="disabled"
        placeholder="勾选本轮知识库"
        aria-label="指定知识库"
        @change="changeSelection"
      >
        <el-option
          v-for="row in options"
          :key="String(row.id)"
          :value="String(row.id)"
          :label="row.name + (row.hasReadyDocuments ? '' : '（暂无就绪文档）')"
        />
      </el-select>
      <p v-if="!valid" role="alert">原选择无法确认，请重新选择或明确清空。</p>
      <el-button v-if="model.length || !valid" size="small" :disabled="disabled" @click="model = []"
        >清空，本轮不检索</el-button
      >
      <p v-if="!model.length">本轮不检索知识库。</p>
    </template>
    <p v-else>自动范围由服务器按当前助手与授权确定。</p>
  </section>
</template>
<script setup lang="ts">
import type { RetrievableKnowledgeVO } from '@/api/enterprise-ai/knowledge/chunk'
const model = defineModel<string[] | null>({ required: true })
const props = defineProps<{
  options: RetrievableKnowledgeVO[]
  status: 'idle' | 'loading' | 'ready' | 'error' | 'denied'
  disabled: boolean
  valid: boolean
}>()
const visibleSelection = computed(() =>
  (model.value ?? []).filter((id) => props.options.some((row) => String(row.id) === id))
)
const changeMode = (value: unknown) => {
  if (!props.disabled) model.value = value === 'auto' ? null : []
}
const changeSelection = (value: string[]) => {
  if (!props.disabled && props.status === 'ready') model.value = value
}
</script>
<style scoped>
.knowledge-scope {
  display: grid;
  gap: 6px;
  padding: 8px 0;
}

.knowledge-scope p {
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.knowledge-scope p[role='alert'] {
  color: var(--el-color-warning-dark-2);
}

.knowledge-scope :deep(.el-button) {
  justify-self: start;
}
</style>
