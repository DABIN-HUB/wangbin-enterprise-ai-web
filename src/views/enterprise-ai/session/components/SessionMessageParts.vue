<template>
  <section
    class="message-parts"
    :aria-label="accessStatus === 'AVAILABLE' ? '消息内容' : '消息不可查看'"
  >
    <p v-if="accessStatus !== 'AVAILABLE'" class="message-note" role="status">当前消息不可查看。</p>
    <template v-else>
      <p v-if="!displayParts.length" class="message-note">
        {{ status === 0 ? '正在等待回答内容…' : '暂无可展示内容' }}
      </p>
      <template v-for="part in displayParts" :key="part.key">
        <SessionMessageTool
          v-if="part.kind === 'tool'"
          :part="part.value"
          access-status="AVAILABLE"
        />
        <div v-else class="private-markdown" v-dompurify-html="part.html"></div>
      </template>
      <p class="message-note message-status" role="status">{{ statusLabel }}</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import MarkdownIt from 'markdown-it'

import type { AiMessageStatus, AiToolPart } from '@/api/enterprise-ai/common/types'
import type { AiMessageAccessStatus, AiMessagePart } from '@/api/enterprise-ai/session/message'
import SessionMessageTool from './SessionMessageTool.vue'

defineOptions({ name: 'EnterpriseAiSessionMessageParts' })

const props = defineProps<{
  accessStatus: AiMessageAccessStatus
  status: AiMessageStatus
  parts?: readonly AiMessagePart[] | null
}>()

const statusLabel = computed(() => {
  switch (props.status) {
    case 0:
      return '生成中'
    case 1:
      return '已完成'
    case 2:
      return '生成失败'
    case 3:
      return '已停止'
    default:
      return '状态未知'
  }
})

// 私密正文不生成任何链接、图片或原始 HTML。引用编号始终保留普通文本，交由独立来源栏读取真实授权投影。
const markdown = new MarkdownIt({ html: false, linkify: false, breaks: true })
markdown.disable(['link', 'image', 'autolink', 'reference'])
const fence = markdown.renderer.rules.fence!
const codeBlock = markdown.renderer.rules.code_block!
const wrapCode = (html: string) => `<div class="private-code">${html}</div>`
markdown.renderer.rules.fence = (tokens, idx, options, env, self) =>
  wrapCode(fence(tokens, idx, options, env, self))
markdown.renderer.rules.code_block = (tokens, idx, options, env, self) =>
  wrapCode(codeBlock(tokens, idx, options, env, self))
markdown.renderer.rules.table_open = () => '<div class="private-table"><table>\n'
markdown.renderer.rules.table_close = () => '</table></div>\n'

type DisplayPart =
  { key: string; kind: 'text'; html: string } | { key: string; kind: 'tool'; value: AiToolPart }
const displayParts = computed<DisplayPart[]>(() => {
  if (props.accessStatus !== 'AVAILABLE' || !Array.isArray(props.parts)) return []
  const rendered: DisplayPart[] = []
  for (const part of props.parts) {
    if (!part || (typeof part.partId !== 'string' && typeof part.partId !== 'number')) continue
    const key = `${part.partType}-${part.partId}`
    if (part.partType === 'text' && typeof part.text === 'string') {
      rendered.push({ key, kind: 'text', html: markdown.render(part.text) })
    } else if (part.partType === 'tool') {
      rendered.push({ key, kind: 'tool', value: part })
    }
  }
  return rendered
})
</script>

<style scoped>
.message-parts {
  min-width: 0;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

.message-note {
  margin: 6px 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.message-status {
  margin-top: 10px;
}

.private-markdown {
  max-width: 100%;
  min-width: 0;
  font-size: 14px;
  line-height: 1.75;
}

.private-markdown :deep(p) {
  margin: 0 0 8px;
}

.private-markdown :deep(li) {
  margin: 4px 0;
}

.private-markdown :deep(ul) {
  padding-left: 24px;
  list-style: disc;
}

.private-markdown :deep(ol) {
  padding-left: 24px;
  list-style: decimal;
}

.private-markdown :deep(blockquote) {
  padding-left: 12px;
  margin: 8px 0;
  color: var(--el-text-color-secondary);
  border-left: 3px solid var(--el-border-color);
}

.private-markdown :deep(.private-table),
.private-markdown :deep(pre) {
  max-width: 100%;
  overflow-x: auto;
}

.private-markdown :deep(table) {
  border-collapse: collapse;
}

.private-markdown :deep(th),
.private-markdown :deep(td) {
  padding: 6px 10px;
  text-align: left;
  white-space: nowrap;
  border: 1px solid var(--el-border-color);
}

.private-markdown :deep(th) {
  background: var(--el-fill-color-light);
}

.private-markdown :deep(.private-code) {
  padding: 8px;
  margin: 10px 0;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.private-markdown :deep(pre) {
  margin: 8px 0 0;
  overflow-wrap: normal;
  white-space: pre;
}
</style>
