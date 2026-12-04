<template>
  <Dialog
    :model-value="true"
    :title="title"
    width="min(660px, 94vw)"
    :fullscreen="false"
    :before-close="beforeClose"
    @update:model-value="close"
  >
    <el-form label-position="top" :disabled="saving || !!failure" @submit.prevent="submit">
      <el-form-item v-if="edit.kind === 'create'" :label="`${typeLabel[edit.type]}名称`" required>
        <el-input v-model="name" :maxlength="100" autofocus />
      </el-form-item>
      <template v-else>
        <p class="mt-0 break-all"
          ><strong>{{ edit.row.name }}</strong> · {{ edit.row.id }} · 版本 {{ edit.row.version }}</p
        >
        <p v-if="edit.row.type === 'ENTERPRISE'" class="break-all"
          >当前主集团：{{ edit.row.groupId === null ? '独立企业' : edit.row.groupId }}</p
        >
        <template v-if="edit.kind === 'assign'">
          <el-form-item label="搜索可选集团">
            <el-input
              v-model="groupName"
              :maxlength="100"
              clearable
              placeholder="按集团名称搜索"
              @keydown.enter.prevent="searchGroups"
            >
              <template #append><el-button @click="searchGroups">搜索</el-button></template>
            </el-input>
          </el-form-item>
          <el-alert v-if="groupError" type="error" :title="groupError" :closable="false" />
          <el-form-item v-else label="新主集团" required>
            <el-select
              v-model="groupId"
              :loading="groupLoading"
              placeholder="从本页选择集团"
              no-data-text="没有匹配的集团"
            >
              <el-option
                v-for="group in groups?.list"
                :key="group.id"
                :value="group.id"
                :label="`${group.name}（${group.id}）`"
                :disabled="group.enabled !== true || group.id === edit.row.groupId"
              />
            </el-select>
          </el-form-item>
          <el-pagination
            v-if="groups && groups.total > groupPageSize"
            v-model:current-page="groupPageNo"
            :page-size="groupPageSize"
            :total="groups.total"
            layout="prev, pager, next"
            @current-change="readGroups"
          />
        </template>
        <el-alert
          v-if="edit.kind === 'detach'"
          type="warning"
          title="解除后此企业将成为独立企业。"
          :closable="false"
        />
        <el-alert
          v-if="edit.kind === 'disable'"
          type="warning"
          :title="
            edit.row.type === 'GROUP'
              ? '停用不删除数据。集团仍有启用的企业时，请先调整归属。'
              : '停用此企业不会删除目录记录或变更历史。'
          "
          :closable="false"
        />
        <el-form-item class="mt-3" label="变更原因" required
          ><el-input v-model="reason" type="textarea" :rows="3" :maxlength="300" show-word-limit
        /></el-form-item>
      </template>
    </el-form>
    <el-alert
      v-if="failure"
      type="error"
      :closable="false"
      :title="failure"
      description="未确认本次操作成功。请返回并刷新目录，核对最新状态后再决定是否操作。"
    />
    <template #footer>
      <el-button :disabled="saving" @click="close">{{
        failure ? '返回并刷新目录' : '取消'
      }}</el-button>
      <el-button
        v-if="!failure"
        :type="edit.kind === 'disable' ? 'danger' : 'primary'"
        :loading="saving"
        :disabled="!ready"
        @click="submit"
        >{{ title }}</el-button
      >
    </template>
  </Dialog>
</template>
<script setup lang="ts">
import { changeAffiliation, createOrg, disableOrg, getOrgPage } from '@/api/system/starcore/org'
import { checkPermi } from '@/utils/permission'
import { errorText, type DirectoryEdit, typeLabel, useDirectoryRead } from './directoryState'

const props = defineProps<{ edit: DirectoryEdit }>()
const emit = defineEmits<{ close: [refresh: boolean]; saved: [] }>()
const name = ref('')
const reason = ref('')
const saving = ref(false)
const failure = ref('')
let alive = true
onScopeDispose(() => {
  alive = false
})
const title = computed(() => {
  const edit = props.edit
  if (edit.kind === 'create') return edit.type === 'GROUP' ? '新增集团' : '新增独立企业'
  return { assign: '确认设置主集团', detach: '确认解除归属', disable: '确认停用' }[edit.kind]
})
const groupPageNo = ref(1)
const groupPageSize = 10
const groupName = ref('')
const appliedName = ref('')
const groupId = ref<string>()
const {
  data: groups,
  loading: groupLoading,
  error: groupError,
  load: loadGroups
} = useDirectoryRead(() =>
  getOrgPage({
    type: 'GROUP',
    pageNo: groupPageNo.value,
    pageSize: groupPageSize,
    name: appliedName.value || undefined
  })
)
function readGroups() {
  groupId.value = undefined
  void loadGroups()
}
function searchGroups() {
  appliedName.value = groupName.value.trim()
  groupPageNo.value = 1
  readGroups()
}
onMounted(() => {
  if (props.edit.kind === 'assign') readGroups()
})

const ready = computed(() => {
  const edit = props.edit
  if (saving.value || failure.value) return false
  if (edit.kind === 'create') return checkPermi(['starcore:org:create']) && !!name.value.trim()
  if (!checkPermi(['starcore:org:update']) || !edit.row.enabled || !reason.value.trim())
    return false
  if (edit.kind === 'disable') return true
  if (edit.row.type !== 'ENTERPRISE') return false
  if (edit.kind === 'detach') return edit.row.groupId !== null
  return (
    groups.value?.list.some(
      (g) => g.id === groupId.value && g.enabled && g.id !== edit.row.groupId
    ) === true
  )
})
function close() {
  if (!saving.value) emit('close', !!failure.value)
}
function beforeClose(done: () => void) {
  if (!saving.value) done()
}
async function submit() {
  if (!ready.value) return
  const edit = props.edit
  const targetGroup = groupId.value
  const note = reason.value.trim()
  saving.value = true
  try {
    if (edit.kind === 'create') {
      const id = await createOrg({ type: edit.type, name: name.value.trim() })
      if (typeof id !== 'string' || !id.trim()) throw new Error('服务端未返回新对象 ID。')
    } else {
      const { id, version } = edit.row
      let confirmed: boolean
      if (edit.kind === 'disable') {
        confirmed = await disableOrg({ id, version, reason: note })
      } else {
        const groupId = edit.kind === 'detach' ? null : targetGroup
        if (groupId === undefined) return
        confirmed = await changeAffiliation({
          enterpriseId: id,
          groupId,
          version,
          reason: note
        })
      }
      if (confirmed !== true) throw new Error('服务端未确认变更。')
    }
    if (alive) emit('saved')
  } catch (e) {
    if (alive) failure.value = errorText(e)
  } finally {
    if (alive) saving.value = false
  }
}
</script>
