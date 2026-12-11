<template>
  <ul class="recent-list">
    <li v-for="row in rows" :key="idKey(row.id)">
      <button type="button" @click="$emit('select', row)">
        <strong>{{ row.title }}</strong>
        <span>{{ names.get(idKey(row.agentId)) }}</span>
        <time>{{ formatNullableDate(row.updateTime) }}</time>
      </button>
    </li>
  </ul>
</template>
<script setup lang="ts">
import type { AiSessionMyRespVO } from '@/api/enterprise-ai/session'
import { formatNullableDate } from '@/utils/formatTime'
import { idKey } from '../../workbenchUi'
defineProps<{ rows: AiSessionMyRespVO[]; names: Map<string, string> }>()
defineEmits<{ select: [row: AiSessionMyRespVO] }>()
</script>
<style scoped>
.recent-list {
  padding: 0;
  margin: 0;
  list-style: none;
}

.recent-list button {
  display: grid;
  width: 100%;
  padding: 12px 6px;
  color: var(--el-text-color-primary);
  text-align: left;
  cursor: pointer;
  background: transparent;
  border: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
  gap: 6px;
  overflow-wrap: anywhere;
}

.recent-list button:hover {
  color: var(--el-color-primary);
}

.recent-list button:focus-visible {
  outline: 2px solid var(--el-color-primary);
}

.recent-list time,
.recent-list span {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
