<template>
  <ContentWrap title="请求统计（已提交条件）">
    <p v-if="loading" role="status">正在读取请求统计…</p>
    <el-alert v-else-if="error" :title="error" type="error" :closable="false" />
    <UsageSummary v-else-if="summary" :summary="summary" />
  </ContentWrap>
</template>
<script setup lang="ts">
import type { AiUsageSummaryVO } from '@/api/enterprise-ai/usage'
import UsageSummary from '../operations/UsageSummary.vue'
defineProps<{ loading: boolean; error: string; summary?: AiUsageSummaryVO }>()
</script>
