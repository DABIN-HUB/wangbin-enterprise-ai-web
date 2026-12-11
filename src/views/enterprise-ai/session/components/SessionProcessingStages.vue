<template>
  <section v-if="stages.length" class="processing-stages" aria-label="本轮处理进度">
    <strong>处理进度</strong>
    <ul>
      <li v-for="stage in stages" :key="stage.stage">
        <span>{{ labels[stage.stage] }}</span>
        <el-tag size="small" :type="tones[stage.status]">{{ statuses[stage.status] }}</el-tag>
        <span v-if="stage.status === 'SKIPPED' && safeReasons.has(stage.label)">{{
          stage.label
        }}</span>
        <span v-if="stage.stage === 'EVIDENCE' && stage.safeCount !== undefined"
          >证据 {{ stage.safeCount }} 条</span
        >
      </li>
    </ul>
    <p v-if="stages.some((stage) => stage.status === 'FAILED')" role="status"
      >部分处理未成功，请结合最终回答和引用判断。</p
    >
  </section>
</template>
<script setup lang="ts">
import type { AiStageVO, AiStreamStage, AiStageStatus } from '@/api/enterprise-ai/common/types'
defineProps<{ stages: AiStageVO[] }>()
const labels: Record<AiStreamStage, string> = {
  START: '开始处理',
  INTENT: '理解问题',
  SCOPE: '确认范围',
  RETRIEVAL: '检索资料',
  EVIDENCE: '整理证据',
  TOOL: '业务工具',
  GENERATING: '生成回答'
}
const statuses: Record<AiStageStatus, string> = {
  RUNNING: '进行中',
  DONE: '已完成',
  SKIPPED: '已跳过',
  FAILED: '未成功'
}
const tones = { RUNNING: 'primary', DONE: 'success', SKIPPED: 'info', FAILED: 'warning' } as const
// 仅采用编排器当前固定业务说明，不透传任意阶段文本或模型内部输出。
const safeReasons = new Set([
  '无需检索',
  '无需知识检索',
  '无需资料',
  '本轮未调用业务工具',
  '固定操作引导',
  '输入预算不足',
  '没有有效资料',
  '资料不足'
])
</script>
<style scoped>
.processing-stages {
  padding: 10px 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.processing-stages ul {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  padding: 0;
  margin: 8px 0;
  list-style: none;
}

.processing-stages li {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.processing-stages p {
  margin: 6px 0;
}
</style>
