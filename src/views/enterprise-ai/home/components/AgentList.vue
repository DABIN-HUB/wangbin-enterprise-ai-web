<template>
  <div class="assistant-grid">
    <button
      v-for="agent in agents"
      :key="idKey(agent.id)"
      type="button"
      class="assistant-card"
      @click="$emit('select', agent)"
    >
      <el-avatar :size="42">{{ agent.name.slice(0, 1) }}</el-avatar>
      <div class="assistant-copy">
        <strong>{{ agent.name }}</strong>
        <el-tag v-if="agent.category" size="small" type="info">{{ agent.category }}</el-tag>
        <p>{{ agent.description || '进入助手工作台' }}</p>
      </div>
    </button>
  </div>
</template>
<script setup lang="ts">
import type { AiAgentUseVO } from '@/api/enterprise-ai/agent'
import { idKey } from '../../workbenchUi'
defineProps<{ agents: AiAgentUseVO[] }>()
defineEmits<{ select: [agent: AiAgentUseVO] }>()
</script>
<style scoped>
.assistant-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
  gap: 12px;
}

.assistant-card {
  display: flex;
  padding: 16px;
  color: var(--el-text-color-primary);
  text-align: left;
  cursor: pointer;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
  gap: 12px;
  align-items: flex-start;
}

.assistant-card:hover {
  border-color: var(--el-color-primary);
}

.assistant-card:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.assistant-copy {
  min-width: 0;
  overflow-wrap: anywhere;
}

.assistant-copy strong {
  display: block;
  margin-bottom: 6px;
  font-size: 16px;
}

.assistant-copy p {
  margin: 8px 0 0;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}
</style>
