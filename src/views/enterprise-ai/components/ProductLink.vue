<template>
  <el-button v-if="allowed" link type="primary" :disabled="disabled" @click="open">
    {{ label || productEntries[entry].label }}
  </el-button>
</template>

<script setup lang="ts">
import { canOpenProduct, productEntries, type ProductEntry } from '../productNavigation'

const props = defineProps<{ entry: ProductEntry; label?: string; disabled?: boolean }>()
const router = useRouter()
const allowed = computed(() => canOpenProduct(router, props.entry))
const open = () => {
  if (!props.disabled && canOpenProduct(router, props.entry)) {
    void router.push({ name: productEntries[props.entry].name })
  }
}
</script>
