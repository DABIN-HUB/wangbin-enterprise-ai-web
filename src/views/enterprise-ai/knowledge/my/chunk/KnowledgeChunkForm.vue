<template>
  <el-dialog
    :model-value="true"
    :title="mode === 'create' ? '新增分段' : '编辑分段'"
    width="min(780px, 94vw)"
    :show-close="!busy"
    :close-on-press-escape="!busy"
    :close-on-click-modal="false"
    @update:model-value="close"
  >
    <div class="break-all mb-12px"
      >{{ document.name }}（ID：{{ document.id }}，版本 {{ document.version }}）<div
        v-if="chunk"
        class="chunk-note"
        >分段 ID：{{ chunk.chunkId }}</div
      ></div
    >
    <el-alert
      title="修改分段将暂时关闭当前文档检索，并推进业务版本；旧引用不代表新版本内容。"
      type="warning"
      show-icon
      :closable="false"
      class="mb-12px"
    />
    <el-form
      label-position="top"
      :disabled="busy || submitted || loading || !!loadError"
      @submit.prevent="submit"
    >
      <el-form-item label="正文" required>
        <el-input v-model="content" type="textarea" :rows="10" maxlength="65536" show-word-limit />
      </el-form-item>
      <el-form-item label="关键词（最多 100 项，每项最多 255 字符）">
        <el-switch
          v-if="chunk?.keywords === null"
          v-model="editKeywords"
          active-text="设置关键词"
          inactive-text="保留未提供状态"
        />
        <div v-if="editKeywords" class="w-full">
          <div v-for="(_, index) in keywords" :key="index" class="flex items-center gap-8px mb-6px">
            <el-input
              v-model="keywords[index]"
              maxlength="255"
              :aria-label="`关键词 ${index + 1}`"
            />
            <el-button :aria-label="`移除关键词 ${index + 1}`" @click="keywords.splice(index, 1)"
              >移除</el-button
            >
          </div>
          <el-button :disabled="keywords.length >= 100" @click="keywords.push('')"
            >添加关键词</el-button
          >
        </div>
        <p v-else class="chunk-note">原关键词不可知；未设置时不发送空关键词列表。</p>
      </el-form-item>
    </el-form>
    <el-alert
      v-if="loadError || feedback"
      :title="loadError || feedback"
      type="warning"
      show-icon
      :closable="false"
    />
    <p v-if="loading" role="status">正在读取当前分段详情…</p>
    <template #footer>
      <el-button :disabled="busy" @click="close(false)">关闭</el-button>
      <el-button v-if="retryable" :disabled="busy" @click="$emit('recheck')"
        >核对失败任务并保留草稿</el-button
      >
      <el-button
        v-if="!submitted"
        type="primary"
        :loading="busy"
        :disabled="loading || !!loadError || !valid"
        @click="submit"
        >{{ mode === 'create' ? '确认新增' : '确认修改' }}</el-button
      >
    </template>
  </el-dialog>
</template>
<script setup lang="ts">
import type { ChunkDocumentVO, KnowledgeChunkVO } from '@/api/enterprise-ai/knowledge/chunk'
import { validContent } from './chunkUi'
const props = defineProps<{
  mode: 'create' | 'update'
  document: ChunkDocumentVO
  chunk?: KnowledgeChunkVO
  loading: boolean
  loadError: string
  busy: boolean
  submitted: boolean
  retryable: boolean
  feedback: string
}>()
const emit = defineEmits<{
  close: []
  recheck: []
  submit: [value: { content: string; keywords: string[] | null }]
}>()
const content = ref('')
const keywords = ref<string[]>([])
const editKeywords = ref(true)
watch(
  () => props.chunk,
  (chunk) => {
    content.value = chunk?.content ?? ''
    keywords.value = [...(chunk?.keywords ?? [])]
    editKeywords.value = chunk?.keywords !== null
  },
  { immediate: true }
)
const payloadKeywords = computed(() => (editKeywords.value ? [...keywords.value] : null))
const valid = computed(() => validContent(content.value, payloadKeywords.value))
const close = (visible: boolean) => {
  if (!visible && !props.busy) emit('close')
}
const submit = () => {
  if (!props.busy && !props.submitted && !props.loading && !props.loadError && valid.value)
    emit('submit', { content: content.value, keywords: payloadKeywords.value })
}
</script>
<style scoped>
.chunk-note {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}
</style>
