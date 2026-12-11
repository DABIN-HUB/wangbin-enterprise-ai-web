<template>
  <div class="w-full">
    <el-select
      :model-value="selectedKey"
      :placeholder="placeholder"
      :disabled="disabled || !permitted || !ready || loading"
      :loading="loading"
      filterable
      clearable
      class="w-full"
      @update:model-value="select"
    >
      <el-option
        v-if="selectedKey && !selected"
        :label="`${unavailableLabel || selectedKey}（当前选择待核对）`"
        :value="selectedKey"
        disabled
      />
      <el-option
        v-for="item in candidates"
        :key="item.id"
        :label="label(item)"
        :value="String(item.id)"
      >
        <div class="flex items-center gap-6px">
          <span class="min-w-0 flex-1 truncate" :title="label(item)">{{ label(item) }}</span>
          <el-tag v-if="item.isDefault" size="small">默认</el-tag>
          <el-tag v-if="item.supportsStreaming" type="info" size="small">流式</el-tag>
          <el-tag v-if="item.supportsTools" type="info" size="small">Tools</el-tag>
          <el-tag v-if="item.inputModalities.includes('IMAGE')" type="info" size="small">
            图片
          </el-tag>
        </div>
      </el-option>
      <template #empty>{{ ready ? '暂无符合条件的模型' : '模型目录不可用' }}</template>
    </el-select>
    <el-button
      v-if="purpose === 'agent' && permitted"
      link
      type="primary"
      :disabled="disabled || loading"
      @click="load"
      >刷新模型目录</el-button
    >
    <div
      v-if="!permitted"
      role="status"
      class="mt-4px text-12px text-[var(--el-text-color-secondary)]"
      >暂无模型查询权限</div
    >
    <div v-else-if="error" role="alert" class="mt-4px text-12px text-[var(--el-color-danger)]">
      {{ error }} <el-button link type="primary" :disabled="disabled" @click="load">重试</el-button>
    </div>
    <div
      v-else-if="ready && selectedKey && !selected"
      role="status"
      class="mt-4px text-12px text-[var(--el-color-warning)]"
      >当前模型不可用或不符合能力要求，请重新选择。</div
    >
    <div
      v-else-if="ready && !candidates.length"
      role="status"
      class="mt-4px text-12px text-[var(--el-text-color-secondary)]"
      >暂无符合条件的启用模型。<ProductLink
        v-if="purpose === 'agent'"
        entry="model"
        label="核对模型配置"
        :disabled="disabled"
    /></div>
  </div>
</template>

<script setup lang="ts">
import type { AiId } from '@/api/enterprise-ai/common/types'
import {
  AI_MODEL_PROVIDER_PLATFORM,
  AI_MODEL_TYPE,
  getModelSimpleList,
  type AiModelInputModality,
  type AiModelSimpleVO
} from '@/api/enterprise-ai/model'
import { getAgentModelOptions } from '@/api/enterprise-ai/agent'
import { getSessionEpoch, isCurrentSession, useUserStoreWithOut } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import ProductLink from './ProductLink.vue'

defineOptions({ name: 'EnterpriseAiModelSelect' })
const props = withDefaults(
  defineProps<{
    modelValue?: AiId | null
    purpose?: 'model' | 'agent'
    unavailableLabel?: string
    disabled?: boolean
    placeholder?: string
    requireStreaming?: boolean
    requireTools?: boolean
    requiredModalities?: readonly AiModelInputModality[]
  }>(),
  { placeholder: '请选择模型', purpose: 'model', requiredModalities: () => [] }
)
const emit = defineEmits<{
  'update:modelValue': [value: AiId | undefined]
  change: [model: AiModelSimpleVO | undefined]
}>()
const userStore = useUserStoreWithOut()
const permitted = computed(() =>
  props.purpose === 'agent'
    ? checkPermi(['enterprise-ai:agent:create', 'enterprise-ai:agent:update'])
    : checkPermi(['enterprise-ai:model:query'])
)
const options = ref<AiModelSimpleVO[]>([])
const ready = ref(false)
const loading = ref(false)
const error = ref('')
let generation = 0
let active = true
const candidates = computed(() =>
  ready.value && permitted.value
    ? options.value.filter(
        (item) =>
          item.status === 0 &&
          item.platform === AI_MODEL_PROVIDER_PLATFORM &&
          item.type === AI_MODEL_TYPE &&
          (!props.requireStreaming || item.supportsStreaming === true) &&
          (!props.requireTools || item.supportsTools === true) &&
          props.requiredModalities.every((modality) => item.inputModalities.includes(modality))
      )
    : []
)
const selectedKey = computed(() =>
  props.modelValue == null ? undefined : String(props.modelValue)
)
const selected = computed(() =>
  candidates.value.find((item) => String(item.id) === selectedKey.value)
)
const label = (item: AiModelSimpleVO) => `${item.name}（${item.providerName} / ${item.model}）`
const clear = () => {
  ++generation
  options.value = []
  ready.value = false
  loading.value = false
  error.value = ''
}
const load = async () => {
  clear()
  if (!active || !permitted.value) return
  const ticket = generation
  const epoch = getSessionEpoch()
  const purpose = props.purpose
  const current = () =>
    ticket === generation &&
    active &&
    permitted.value &&
    props.purpose === purpose &&
    isCurrentSession(epoch)
  loading.value = true
  try {
    const result = await (purpose === 'agent' ? getAgentModelOptions() : getModelSimpleList())
    if (current()) {
      options.value = result
      ready.value = true
    }
  } catch {
    if (current()) error.value = '模型目录读取失败。'
  } finally {
    if (ticket === generation) loading.value = false
  }
}
const select = (key?: string) => {
  if (props.disabled || !active || !ready.value || !permitted.value) return
  if (!key) {
    emit('update:modelValue', undefined)
    emit('change', undefined)
    return
  }
  const item = candidates.value.find((candidate) => String(candidate.id) === key)
  if (!item) return
  emit('update:modelValue', item.id)
  emit('change', item)
}
/** 调用方保存前可校验当前 ID 是否仍在成功取得的有效目录中；不替调用方静默换绑。 */
const hasCandidate = (id?: AiId | null) =>
  id != null && candidates.value.some((item) => String(item.id) === String(id))
const deactivate = () => {
  active = false
  clear()
}
watch(() => [permitted.value, props.purpose, userStore.getUser.id, userStore.getIsSetUser], load, {
  flush: 'sync'
})
onMounted(load)
onDeactivated(deactivate)
onActivated(() => {
  if (!active) {
    active = true
    void load()
  }
})
onBeforeUnmount(deactivate)
defineExpose({ refresh: load, hasCandidate, selected })
</script>
