<template>
  <el-form-item label="解析类型" required>
    <el-select :model-value="parserType" class="w-full" @update:model-value="changeParser">
      <el-option
        v-for="parser in options.supportedParsers"
        :key="parser"
        :label="parserLabel(parser)"
        :value="parser"
      />
    </el-select>
    <div class="config-help">修改默认配置仅用于后续解析，不会自动重新解析已有文档。</div>
  </el-form-item>
  <template v-if="parserType === 'general'">
    <el-form-item label="分段 Token 数">
      <el-input-number
        :model-value="general.chunk_token_size"
        :min="fields.chunkTokenSize.min"
        :max="fields.chunkTokenSize.max"
        :step="1"
        :precision="0"
        placeholder="默认"
        @update:model-value="changeSize"
      />
      <el-button
        v-if="general.chunk_token_size != null"
        link
        class="ml-8px"
        @click="changeSize(undefined)"
        >使用默认</el-button
      >
    </el-form-item>
    <el-form-item label="分隔符">
      <div class="w-full">
        <div
          v-for="(delimiter, index) in general.delimiters ?? []"
          :key="index"
          class="mb-6px flex items-start gap-8px"
        >
          <el-input
            :model-value="delimiter"
            type="textarea"
            :rows="1"
            :maxlength="fields.delimiters.maxLength"
            placeholder="分隔符（保留原字符）"
            :aria-label="`分隔符 ${index + 1}`"
            @update:model-value="changeDelimiter(index, $event)"
          />
          <el-button @click="removeDelimiter(index)">移除</el-button>
        </div>
        <el-button
          :disabled="(general.delimiters?.length ?? 0) >= fields.delimiters.maxItems"
          @click="addDelimiter"
          >添加分隔符</el-button
        >
        <el-button v-if="general.delimiters !== undefined" link @click="useDefaultDelimiters"
          >使用默认</el-button
        >
        <div class="config-help"
          >最多 {{ fields.delimiters.maxItems }} 项，每项最多
          {{ fields.delimiters.maxLength }} 字符。{{
            general.delimiters === undefined
              ? '当前未指定，使用默认意图。'
              : general.delimiters.length === 0
                ? '当前指定空列表。'
                : ''
          }}</div
        >
      </div>
    </el-form-item>
    <template v-if="fields.parentChild.supported">
      <el-form-item label="父子分段">
        <el-radio-group :model-value="parentMode" @update:model-value="changeParentMode">
          <el-radio value="default">默认</el-radio>
          <el-radio value="enabled">开启</el-radio>
          <el-radio value="disabled">关闭</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item
        v-if="parentMode !== 'default'"
        label="子分隔符"
        :required="parentMode === 'enabled'"
      >
        <el-input
          :model-value="general.parent_child?.children_delimiter ?? ''"
          type="textarea"
          :rows="1"
          :maxlength="fields.parentChild.maxDelimiterLength"
          placeholder="子分隔符（保留原字符）"
          @update:model-value="changeChildDelimiter"
        />
      </el-form-item>
    </template>
    <el-form-item>
      <div class="config-help"
        >“默认”表示不指定该参数；远端是否恢复默认值取决于 RAGFlow 实际更新行为。</div
      >
    </el-form-item>
  </template>
  <el-form-item v-else>
    <div class="config-help">当前解析类型使用 RAGFlow 默认设置，不开放未确认的参数。</div>
  </el-form-item>
</template>

<script setup lang="ts">
import type {
  AiKnowledgeGeneralParserConfig,
  AiKnowledgeParserConfig,
  AiKnowledgeParserOptions
} from '@/api/enterprise-ai/knowledge'
import { GENERAL_COMPONENT } from './knowledgeConfig'
import { parserLabel } from './knowledgeUi'

defineOptions({ name: 'EnterpriseAiRagflowParserForm' })
const props = defineProps<{
  parserType: string
  modelValue: AiKnowledgeParserConfig
  options: AiKnowledgeParserOptions
}>()
const emit = defineEmits<{
  'update:parserType': [value: string]
  'update:modelValue': [value: AiKnowledgeParserConfig]
}>()
const fields = computed(() => props.options.parserFields.general)
const general = computed<AiKnowledgeGeneralParserConfig>(
  () => props.modelValue[GENERAL_COMPONENT] ?? {}
)
const parentMode = computed(() =>
  general.value.parent_child == null
    ? 'default'
    : general.value.parent_child.use_parent_child
      ? 'enabled'
      : 'disabled'
)
const changeParser = (value: string) => {
  if (!props.options.supportedParsers.includes(value) || value === props.parserType) return
  emit('update:parserType', value)
  emit('update:modelValue', {})
}
const updateGeneral = (next: AiKnowledgeGeneralParserConfig) => {
  emit('update:modelValue', Object.keys(next).length ? { [GENERAL_COMPONENT]: next } : {})
}
const changeSize = (value: number | undefined) => {
  const next = { ...general.value }
  if (value == null) delete next.chunk_token_size
  else next.chunk_token_size = value
  updateGeneral(next)
}
const changeDelimiter = (index: number, value: string) => {
  const delimiters = [...(general.value.delimiters ?? [])]
  delimiters[index] = value
  updateGeneral({ ...general.value, delimiters })
}
const addDelimiter = () =>
  updateGeneral({ ...general.value, delimiters: [...(general.value.delimiters ?? []), ''] })
const removeDelimiter = (index: number) => {
  const delimiters = [...(general.value.delimiters ?? [])]
  delimiters.splice(index, 1)
  updateGeneral({ ...general.value, delimiters })
}
const useDefaultDelimiters = () => {
  const next = { ...general.value }
  delete next.delimiters
  updateGeneral(next)
}
const changeParentMode = (value: string | number | boolean | undefined) => {
  const next = { ...general.value }
  if (value === 'default') delete next.parent_child
  else if (value === 'enabled' || value === 'disabled') {
    next.parent_child = { ...next.parent_child, use_parent_child: value === 'enabled' }
  } else return
  updateGeneral(next)
}
const changeChildDelimiter = (value: string) => {
  if (!general.value.parent_child) return
  updateGeneral({
    ...general.value,
    parent_child: { ...general.value.parent_child, children_delimiter: value }
  })
}
</script>

<style scoped>
.config-help {
  width: 100%;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}
</style>
