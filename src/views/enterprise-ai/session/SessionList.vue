<template>
  <div class="session-list">
    <p v-if="loading" role="status" class="list-note">正在读取会话…</p>
    <el-alert v-else-if="error" :title="error" type="error" :closable="false" />
    <el-empty v-else-if="!rows.length" :description="emptyText" :image-size="58" />
    <ul v-else>
      <li
        v-for="row in rows"
        :key="idKey(row.id)"
        :class="{ selected: selected === idKey(row.id) }"
      >
        <button
          v-if="!cleanup && row.accessStatus === 'AVAILABLE'"
          type="button"
          class="session-title"
          :aria-current="selected === idKey(row.id) ? 'true' : undefined"
          @click="$emit('select', row)"
        >
          <strong>{{ row.title }}</strong
          ><el-tag v-if="row.pinned" type="info" size="small">置顶</el-tag>
          <small>{{ formatNullableDate(row.updateTime) }}</small>
        </button>
        <div v-else class="session-title"
          ><strong>{{ row.title }}</strong
          ><small>{{ formatNullableDate(row.updateTime) }}</small
          ><el-tag type="info" size="small">不可用</el-tag></div
        >
        <div class="session-actions">
          <template v-if="!cleanup && row.accessStatus === 'AVAILABLE' && row.canUpdate === true">
            <el-button link type="primary" :disabled="busy" @click="$emit('rename', row)"
              >重命名</el-button
            >
            <el-button link type="primary" :disabled="busy" @click="$emit('pin', row)">{{
              row.pinned ? '取消置顶' : '置顶'
            }}</el-button>
          </template>
          <el-button
            v-if="row.canDelete === true"
            link
            type="danger"
            :disabled="busy"
            @click="$emit('delete', row)"
            >删除</el-button
          >
        </div>
      </li>
    </ul>
    <div v-if="!loading && !error && total > pageSize" class="list-pagination">
      <el-pagination
        small
        layout="prev, pager, next"
        :current-page="page"
        :page-size="pageSize"
        :total="total"
        :pager-count="5"
        @current-change="$emit('page', $event)"
      />
    </div>
  </div>
</template>
<script setup lang="ts">
import type { AiSessionMyRespVO } from '@/api/enterprise-ai/session'
import { formatNullableDate } from '@/utils/formatTime'
import { idKey } from '../workbenchUi'
withDefaults(
  defineProps<{
    rows: AiSessionMyRespVO[]
    selected?: string
    loading: boolean
    error: string
    busy: boolean
    page: number
    pageSize: number
    total: number
    cleanup?: boolean
    emptyText?: string
  }>(),
  { selected: '', cleanup: false, emptyText: '暂无会话' }
)
defineEmits<{
  select: [row: AiSessionMyRespVO]
  rename: [row: AiSessionMyRespVO]
  pin: [row: AiSessionMyRespVO]
  delete: [row: AiSessionMyRespVO]
  page: [page: number]
}>()
</script>
<style scoped>
.session-list {
  min-width: 0;
}

.session-list ul {
  display: grid;
  gap: 6px;
  padding: 0;
  margin: 0;
  list-style: none;
}

.session-list li {
  padding: 8px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.session-list li.selected {
  background-color: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary);
}

.session-title {
  display: flex;
  width: 100%;
  padding: 4px;
  color: var(--el-text-color-primary);
  text-align: left;
  background: transparent;
  border: 0;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  overflow-wrap: anywhere;
}

button.session-title {
  cursor: pointer;
}

button.session-title:focus-visible {
  outline: 2px solid var(--el-color-primary);
}

.session-title small {
  width: 100%;
  color: var(--el-text-color-secondary);
}

.session-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  padding: 4px;
}

.session-actions :deep(.el-button) {
  margin-left: 0;
}

.list-note {
  color: var(--el-text-color-secondary);
}

.list-pagination {
  display: flex;
  justify-content: center;
  margin-top: 12px;
}
</style>
