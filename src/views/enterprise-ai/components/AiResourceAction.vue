<template>
  <el-button v-if="visible" v-bind="$attrs">
    <template v-if="$slots.icon" #icon>
      <slot name="icon"></slot>
    </template>
    <slot></slot>
  </el-button>
</template>

<script setup lang="ts">
import { AI_RESOURCE_ACTIONS, type AiResourceAction } from '@/api/enterprise-ai/common/types'
import { checkPermi } from '@/utils/permission'

defineOptions({ name: 'EnterpriseAiResourceAction', inheritAttrs: false })

const props = defineProps<{
  permission?: string
  action?: AiResourceAction
  capabilities?: readonly string[] | null
}>()

// 功能权限沿用系统判断，资源动作必须由后端明确返回；这里只控制入口显示。
const visible = computed(() => {
  const { permission, action, capabilities } = props
  return (
    typeof permission === 'string' &&
    permission.trim().length > 0 &&
    action !== undefined &&
    AI_RESOURCE_ACTIONS.includes(action) &&
    Array.isArray(capabilities) &&
    capabilities.includes(action) &&
    checkPermi([permission])
  )
})
</script>
