<template>
  <div class="grant-subject-select">
    <el-tree-select
      v-if="subjectType === 'DEPT'"
      :model-value="modelValue"
      :data="departmentTree"
      :props="{ label: 'label', value: 'id', children: 'children' }"
      :disabled="disabled || loading || !!error"
      :loading="loading"
      check-strictly
      filterable
      clearable
      placeholder="请选择部门"
      @update:model-value="select"
    />
    <el-select
      v-else
      :model-value="modelValue"
      :disabled="disabled || loading || !!error"
      :loading="loading"
      filterable
      clearable
      placeholder="请选择主体"
      @update:model-value="select"
    >
      <el-option v-for="item in options" :key="item.id" :label="item.label" :value="item.id" />
    </el-select>
    <div v-if="error" role="alert" class="grant-subject-error">
      {{ error }}
      <el-button link type="primary" :disabled="disabled" @click="load">重试</el-button>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AiId, AiSubjectType } from '@/api/enterprise-ai/common/types'
import { getSimpleDeptList } from '@/api/system/dept'
import { getSimpleRoleList } from '@/api/system/role'
import { getSimpleUserList } from '@/api/system/user'
import { handleTree } from '@/utils/tree'

const props = defineProps<{
  subjectType: Exclude<AiSubjectType, 'TENANT'>
  modelValue?: AiId
  disabled?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: AiId | undefined] }>()
interface SubjectOption {
  id: AiId
  label: string
  parentId?: AiId
}
const options = ref<SubjectOption[]>([])
const departmentTree = computed(() => handleTree(options.value.map((item) => ({ ...item }))))
const loading = ref(false)
const error = ref('')
let generation = 0

const load = async () => {
  const ticket = ++generation
  const type = props.subjectType
  options.value = []
  emit('update:modelValue', undefined)
  loading.value = true
  error.value = ''
  try {
    let result: SubjectOption[]
    if (type === 'DEPT') {
      result = (await getSimpleDeptList()).map(({ id, name, parentId }) => ({
        id,
        label: `${name}（${id}）`,
        parentId
      }))
    } else if (type === 'ROLE') {
      result = (await getSimpleRoleList()).map(({ id, name }) => ({
        id,
        label: `${name}（${id}）`
      }))
    } else {
      result = (await getSimpleUserList()).map(({ id, nickname, deptName }) => ({
        id,
        label: `${nickname || id}${deptName ? ` · ${deptName}` : ''}（${id}）`
      }))
    }
    if (ticket === generation && type === props.subjectType) options.value = result
  } catch {
    if (ticket === generation && type === props.subjectType) error.value = '主体读取失败'
  } finally {
    if (ticket === generation) loading.value = false
  }
}

const hasCandidate = (id?: AiId) =>
  !loading.value && !error.value && options.value.some((item) => item.id === id)

const select = (id: AiId | undefined) => {
  emit('update:modelValue', hasCandidate(id) ? id : undefined)
}

watch(() => props.subjectType, load, { immediate: true, flush: 'sync' })
onBeforeUnmount(() => ++generation)
defineExpose({ hasCandidate })
</script>

<style scoped>
.grant-subject-select {
  width: 100%;
}

.grant-subject-error {
  color: var(--el-color-danger);
}
</style>
