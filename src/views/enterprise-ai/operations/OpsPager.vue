<template>
  <el-pagination
    v-if="normalTotal !== undefined"
    :current-page="page"
    :page-size="PAGE_SIZE"
    :total="normalTotal"
    :pager-count="5"
    layout="total, prev, pager, next"
    class="mt-12px flex-wrap"
    @current-change="emit('change', $event)"
  />
  <div v-else class="flex flex-wrap items-center justify-end gap-8px mt-12px">
    <span>共 {{ countText(total) }} 条，第 {{ page }} 页</span>
    <el-button :disabled="page <= 1" @click="emit('change', page - 1)">上一页</el-button>
    <el-button :disabled="!hasNextPage(total, page)" @click="emit('change', page + 1)"
      >下一页</el-button
    >
  </div>
</template>
<script setup lang="ts">
import type { AiOpsCount } from '@/api/enterprise-ai/common/operations'
import { countKey, countText, hasNextPage, PAGE_SIZE } from './opsUi'
const props = defineProps<{ total: AiOpsCount; page: number }>()
const emit = defineEmits<{ change: [page: number] }>()
const normalTotal = computed(() => {
  const exact = countKey(props.total)
  return exact !== undefined && BigInt(exact) <= 2147483647n ? Number(exact) : undefined
})
</script>
