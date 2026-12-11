<template>
  <el-form inline class="-mb-15px" @submit.prevent="submit">
    <el-form-item label="时间范围">
      <el-date-picker
        v-model="draft.timeRange"
        type="datetimerange"
        value-format="YYYY-MM-DD HH:mm:ss"
        start-placeholder="开始时间"
        end-placeholder="结束时间"
        range-separator="至"
        :clearable="false"
        class="ops-range"
      />
    </el-form-item>
    <template v-if="kind !== 'my'">
      <el-form-item v-for="field in fields" :key="field.key" :label="field.label">
        <el-input
          v-model="draft[field.key]"
          clearable
          :maxlength="19"
          class="!w-150px"
          placeholder="精确编号"
        />
      </el-form-item>
      <el-form-item v-if="kind === 'log'" label="请求编号">
        <el-input
          v-model="draft.requestId"
          clearable
          maxlength="64"
          class="!w-230px"
          placeholder="精确请求编号"
        />
      </el-form-item>
      <el-form-item v-if="kind === 'log' || kind === 'usage'" label="请求状态">
        <el-select v-model="draft.status" clearable placeholder="全部状态" class="!w-130px">
          <el-option
            v-for="(label, value) in REQUEST_STATUSES"
            :key="value"
            :label="label"
            :value="Number(value)"
          />
        </el-select>
      </el-form-item>
      <el-form-item v-if="kind === 'feedback'" label="评价">
        <el-select v-model="draft.type" clearable placeholder="全部评价" class="!w-130px">
          <el-option label="点赞" value="LIKE" /><el-option label="点踩" value="DISLIKE" />
        </el-select>
      </el-form-item>
    </template>
    <el-form-item>
      <el-button type="primary" native-type="submit">查询</el-button>
      <el-button @click="reset">重置</el-button>
    </el-form-item>
  </el-form>
  <p class="my-8px text-12px text-[var(--el-text-color-secondary)]"
    >{{ timeLabel }}；按服务端时间统计，结束时间不包含，最多 93 天。{{
      kind === 'my' ? '仅本人。' : '编号筛选仅缩小当前授权范围。'
    }}</p
  >
  <p v-if="dirty" class="my-8px text-12px text-[var(--el-text-color-secondary)]" role="status"
    >筛选条件尚未提交，结果仍对应上次提交条件。</p
  >
  <el-alert v-if="error" :title="error" type="warning" :closable="false" />
</template>
<script setup lang="ts">
import { defaultDraft, querySnapshot, REQUEST_STATUSES, type OpsKind, type OpsQuery } from './opsUi'
const props = defineProps<{ kind: OpsKind; applied: OpsQuery }>()
const emit = defineEmits<{ search: [query: OpsQuery] }>()
const draft = reactive(defaultDraft())
const error = ref('')
watch(
  () => props.applied,
  (query) => {
    Object.assign(draft, defaultDraft(), {
      timeRange: query.timeRange ? [...query.timeRange] : defaultDraft().timeRange,
      agentId: String(query.agentId ?? ''),
      modelId: String(query.modelId ?? ''),
      userId: String(query.userId ?? ''),
      ownerDeptId: String(query.ownerDeptId ?? ''),
      sessionId: String(query.sessionId ?? ''),
      requestId: query.requestId ?? '',
      status: query.status,
      type: query.type
    })
    error.value = ''
  },
  { immediate: true }
)
const dirty = computed(() => {
  try {
    return JSON.stringify(querySnapshot(props.kind, draft)) !== JSON.stringify(props.applied)
  } catch {
    return true
  }
})
const fields = computed(() => {
  const values = [
    { key: 'agentId', label: '助手 ID' },
    { key: 'userId', label: '员工 ID' },
    { key: 'ownerDeptId', label: '部门 ID' }
  ] as const
  return [
    ...values,
    ...(props.kind !== 'feedback' ? ([{ key: 'modelId', label: '模型 ID' }] as const) : []),
    ...(props.kind === 'log' ? ([{ key: 'sessionId', label: '会话 ID' }] as const) : [])
  ]
})
const timeLabel = computed(() =>
  props.kind === 'feedback'
    ? '评价更新时间'
    : props.kind === 'session'
      ? '会话更新时间'
      : '请求开始时间'
)
const submit = () => {
  try {
    const query = querySnapshot(props.kind, draft)
    error.value = ''
    emit('search', query)
  } catch (e) {
    error.value = e instanceof Error ? e.message : '筛选条件无效。'
  }
}
const reset = () => {
  Object.assign(draft, defaultDraft(), { status: undefined, type: undefined })
  submit()
}
</script>
<style scoped>
.ops-range {
  max-width: 100%;
}
</style>
