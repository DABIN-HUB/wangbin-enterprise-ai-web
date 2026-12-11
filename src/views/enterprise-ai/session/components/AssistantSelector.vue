<template>
  <div class="assistant-selector">
    <label for="enterprise-ai-assistant-select">当前助手</label>
    <el-select
      id="enterprise-ai-assistant-select"
      :model-value="selected"
      placeholder="请选择助手"
      :disabled="loading || !agents.length"
      filterable
      @change="$emit('select', $event)"
    >
      <el-option
        v-for="agent in agents"
        :key="idKey(agent.id)"
        :value="idKey(agent.id)"
        :label="agent.name"
      />
    </el-select>
    <div v-if="current" class="assistant-identity">
      <el-avatar :size="36">{{ current.name.slice(0, 1) }}</el-avatar>
      <div
        ><strong>{{ current.name }}</strong
        ><p v-if="current.description">{{ current.description }}</p></div
      >
    </div>
  </div>
</template>
<script setup lang="ts">
import type { AiAgentUseVO } from '@/api/enterprise-ai/agent'
import { idKey } from '../../workbenchUi'
const props = defineProps<{ agents: AiAgentUseVO[]; selected: string; loading: boolean }>()
defineEmits<{ select: [id: string] }>()
const current = computed(() => props.agents.find((agent) => idKey(agent.id) === props.selected))
</script>
<style scoped>
.assistant-selector {
  display: grid;
  gap: 8px;
  min-width: 0;
}

.assistant-selector label {
  font-weight: 600;
}

.assistant-identity {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 10px 0;
  overflow-wrap: anywhere;
}

.assistant-identity p {
  margin: 4px 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}
</style>
