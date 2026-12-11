<template>
  <div v-if="groups.length" class="quick-groups">
    <section v-for="group in groups" :key="group.label" class="quick-group">
      <h3>{{ group.label }}</h3>
      <div class="quick-entries">
        <el-button v-for="key in group.entries" :key="key" @click="open(key)">
          {{ productEntries[key].label }}
        </el-button>
      </div>
    </section>
    <p v-if="showSetup" class="setup-note">
      初次配置：先维护 RAGFlow
      连接及模型供应商、模型，再建立知识库、上传和解析文档；配置资源授权与助手关联，确认后发布助手。各步骤仅通过有权访问的页面执行，实际可用状态以各页读取结果为准。
    </p>
  </div>
  <el-empty v-else description="暂无可用快捷入口" :image-size="64" />
</template>
<script setup lang="ts">
import { canOpenProduct, productEntries, type ProductEntry } from '../../productNavigation'
const router = useRouter()
const candidates: { label: string; entries: ProductEntry[] }[] = [
  { label: '使用', entries: ['workbench'] },
  {
    label: '资源管理',
    entries: ['agent', 'knowledge', 'document', 'chunk', 'retrieval', 'grant', 'model']
  },
  { label: '系统配置', entries: ['ragflow', 'provider', 'tools'] },
  { label: '运营', entries: ['logs', 'feedback', 'usage', 'sessions'] }
]
const groups = computed(() =>
  candidates
    .map((group) => ({
      label: group.label,
      entries: group.entries.filter((key) => canOpenProduct(router, key))
    }))
    .filter((group) => group.entries.length)
)
const showSetup = computed(() =>
  (['ragflow', 'provider', 'model', 'agent', 'knowledge', 'grant'] as ProductEntry[]).some((key) =>
    canOpenProduct(router, key)
  )
)
const open = (key: ProductEntry) => {
  if (canOpenProduct(router, key)) void router.push({ name: productEntries[key].name })
}
</script>
<style scoped>
.quick-groups {
  display: grid;
  gap: 14px;
}

.quick-group h3 {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 600;
}

.quick-entries {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.quick-entries :deep(.el-button) {
  margin-left: 0;
}

.setup-note {
  padding-top: 12px;
  margin: 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  border-top: 1px solid var(--el-border-color-lighter);
}
</style>
