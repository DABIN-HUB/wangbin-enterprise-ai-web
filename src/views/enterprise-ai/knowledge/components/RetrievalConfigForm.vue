<template>
  <el-form-item label="Top K" :required="!override">
    <el-input-number
      :model-value="modelValue.topK"
      :min="limits.topKMin"
      :max="limits.topKMax"
      :step="1"
      :precision="0"
      @update:model-value="change('topK', $event)"
    />
    <div class="config-help"
      >每次检索返回的目标片段数。{{ override ? '留空继承知识库配置。' : '' }}</div
    >
  </el-form-item>
  <el-form-item label="相似度阈值" :required="!override">
    <el-input-number
      :model-value="modelValue.similarityThreshold"
      :min="0"
      :max="1"
      :step="0.01"
      @update:model-value="change('similarityThreshold', $event)"
    />
  </el-form-item>
  <el-form-item label="关键词权重" :required="!override">
    <el-input-number
      :model-value="modelValue.keywordWeight"
      :min="0"
      :max="1"
      :step="0.01"
      @update:model-value="change('keywordWeight', $event)"
    />
  </el-form-item>
  <el-form-item label="候选数" :required="!override" :error="candidateError">
    <el-input-number
      :model-value="modelValue.candidateCount"
      :min="1"
      :max="limits.candidateCountMax"
      :step="1"
      :precision="0"
      @update:model-value="change('candidateCount', $event)"
    />
    <div class="config-help">不少于 Top K，最多 {{ limits.candidateCountMax }}。</div>
  </el-form-item>
  <el-form-item label="证据字符上限" :required="!override">
    <el-input-number
      :model-value="modelValue.maxEvidenceChars"
      :min="1"
      :max="limits.maxEvidenceCharsMax"
      :step="1"
      :precision="0"
      @update:model-value="change('maxEvidenceChars', $event)"
    />
  </el-form-item>
  <el-form-item label="Rerank 模型">
    <el-input
      :model-value="modelValue.rerankModel ?? ''"
      :maxlength="limits.rerankModelMaxLength"
      clearable
      placeholder="可选，已配置的重排模型 ID"
      @update:model-value="change('rerankModel', $event === '' ? null : $event)"
    />
    <div class="config-help"
      >填写 RAGFlow 已配置的准确标识（不得有首尾空白），清空则{{
        override ? '继承知识库配置' : '不指定重排模型'
      }}。不自动发现模型。</div
    >
  </el-form-item>
  <el-form-item>
    <el-button @click="reset">{{ override ? '清空全部覆盖项' : '恢复默认检索参数' }}</el-button>
    <div class="config-help">保存后用于后续问答检索，不会重新解析历史文档。</div>
  </el-form-item>
</template>

<script setup lang="ts">
import type { AiKnowledgeParserOptions } from '@/api/enterprise-ai/knowledge'
import { RETRIEVAL_OVERRIDE_LIMITS, type RetrievalDraft } from './knowledgeConfig'

defineOptions({ name: 'EnterpriseAiRetrievalConfigForm' })
const props = defineProps<{
  modelValue: RetrievalDraft
  options?: AiKnowledgeParserOptions
  override?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: RetrievalDraft] }>()
const limits = computed(() => props.options?.limits ?? RETRIEVAL_OVERRIDE_LIMITS)
const reset = () => {
  if (props.override) emit('update:modelValue', {})
  else if (props.options) emit('update:modelValue', { ...props.options.defaultRetrievalConfig })
}
const candidateError = computed(() =>
  props.modelValue.topK != null &&
  props.modelValue.candidateCount != null &&
  props.modelValue.candidateCount < props.modelValue.topK
    ? '候选数不能小于 Top K'
    : ''
)
const change = <K extends keyof RetrievalDraft>(key: K, value: RetrievalDraft[K]) => {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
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
