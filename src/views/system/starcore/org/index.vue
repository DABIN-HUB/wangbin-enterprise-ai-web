<template>
  <ContentWrap title="集团与企业目录">
    <el-alert v-if="!canQuery" title="没有查看目录的权限。" type="warning" :closable="false" />
    <template v-else>
      <div v-if="subjectLoading" role="status">正在读取登录主体…</div>
      <template v-else-if="subjectError">
        <el-alert type="error" :title="subjectError" :closable="false" />
        <el-button class="mt-2" @click="readSubject">重新读取登录主体</el-button>
      </template>
      <template v-else-if="subject">
        <div class="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1">
          <span
            >后台账号：<strong>{{ subject.userId }}</strong></span
          >
          <span
            >登录租户：<strong>{{ subject.loginTenantId }}</strong></span
          >
          <span class="text-[var(--el-text-color-secondary)]">登录主体不代表企业成员身份。</span>
        </div>
        <el-tabs :model-value="type" @update:model-value="changeType">
          <el-tab-pane label="企业目录" name="ENTERPRISE" />
          <el-tab-pane label="集团目录" name="GROUP" />
        </el-tabs>
        <div v-if="groupFilter" class="mb-3 flex flex-wrap items-center gap-2">
          <span class="break-all">主集团：{{ groupFilter.name }}（{{ groupFilter.id }}）</span>
          <el-button link type="primary" @click="resetFilter">查看全部企业</el-button>
        </div>
        <el-form :inline="true" @submit.prevent="search">
          <el-form-item :label="`${typeLabel[type]}名称`">
            <el-input v-model="name" :maxlength="100" clearable placeholder="输入名称" />
          </el-form-item>
          <el-form-item
            ><el-button native-type="submit">查询</el-button
            ><el-button @click="resetFilter">重置</el-button></el-form-item
          >
          <el-form-item>
            <el-button
              v-hasPermi="['starcore:org:create']"
              type="primary"
              plain
              @click="edit = { kind: 'create', type }"
              >{{ type === 'GROUP' ? '新增集团' : '新增独立企业' }}</el-button
            >
          </el-form-item>
        </el-form>
        <el-alert v-if="error" type="error" :title="error" :closable="false" />
        <el-table
          v-else
          v-loading="loading"
          row-key="id"
          :data="page?.list ?? []"
          :empty-text="loading ? '读取中…' : '没有符合条件的目录记录'"
        >
          <el-table-column :label="`${typeLabel[type]}名称`" prop="name" min-width="140" />
          <el-table-column label="目录 ID" prop="id" min-width="180" />
          <el-table-column v-if="type === 'ENTERPRISE'" label="主集团" min-width="180">
            <template #default="{ row }">{{
              row.groupId === null ? '独立企业' : row.groupId
            }}</template>
          </el-table-column>
          <el-table-column label="状态" width="88"
            ><template #default="{ row }"
              ><el-tag :type="row.enabled ? 'success' : 'info'">{{
                row.enabled ? '启用' : '停用'
              }}</el-tag></template
            ></el-table-column
          >
          <el-table-column label="版本" prop="version" width="72" />
          <el-table-column label="操作" min-width="240">
            <template #default="{ row }">
              <el-button
                v-if="row.type === 'GROUP'"
                link
                type="primary"
                @click="showEnterprises(row)"
                >查看企业</el-button
              >
              <el-button link type="primary" @click="history = row">历史</el-button>
              <template v-if="row.enabled">
                <template v-if="row.type === 'ENTERPRISE'">
                  <el-button
                    v-hasPermi="['starcore:org:update']"
                    link
                    type="primary"
                    @click="openEdit('assign', row)"
                    >设置主集团</el-button
                  >
                  <el-button
                    v-if="row.groupId !== null"
                    v-hasPermi="['starcore:org:update']"
                    link
                    @click="openEdit('detach', row)"
                    >解除归属</el-button
                  >
                </template>
                <el-button
                  v-hasPermi="['starcore:org:update']"
                  link
                  type="danger"
                  @click="openEdit('disable', row)"
                  >停用</el-button
                >
              </template>
            </template>
          </el-table-column>
        </el-table>
        <Pagination
          v-if="page"
          v-model:page="pageNo"
          v-model:limit="pageSize"
          :total="page.total"
          @pagination="load"
        />
        <OrgEditor v-if="edit" :edit="edit" @close="closeEditor" @saved="saved" />
        <OrgHistory v-if="history" :key="history.id" :row="history" @close="history = undefined" />
      </template>
    </template>
  </ContentWrap>
</template>
<script setup lang="ts">
import { getOrgPage, getSubject, type OrgRow, type OrgType } from '@/api/system/starcore/org'
import { checkPermi } from '@/utils/permission'
import { type DirectoryEdit, typeLabel, useDirectoryRead } from './directoryState'
import OrgEditor from './OrgEditor.vue'
import OrgHistory from './OrgHistory.vue'

defineOptions({ name: 'StarcoreOrgDirectory' })
const message = useMessage()
const canQuery = computed(() => checkPermi(['starcore:org:query']))
const type = ref<OrgType>('ENTERPRISE')
const pageNo = ref(1)
const pageSize = ref(10)
const name = ref('')
const appliedName = ref('')
const groupFilter = shallowRef<OrgRow>()
const edit = shallowRef<DirectoryEdit>()
const history = shallowRef<OrgRow>()
const {
  data: subject,
  error: subjectError,
  loading: subjectLoading,
  load: readSubject,
  clear: clearSubject
} = useDirectoryRead(getSubject)
const {
  data: page,
  error,
  loading,
  load,
  clear
} = useDirectoryRead(() => {
  const paging = {
    pageNo: pageNo.value,
    pageSize: pageSize.value,
    name: appliedName.value || undefined
  }
  return type.value === 'GROUP'
    ? getOrgPage({ ...paging, type: 'GROUP' })
    : getOrgPage({ ...paging, type: 'ENTERPRISE', groupId: groupFilter.value?.id })
})
watch(
  canQuery,
  (allowed) => {
    clearSubject()
    clear()
    edit.value = undefined
    history.value = undefined
    groupFilter.value = undefined
    if (allowed) void readSubject()
  },
  { immediate: true }
)
watch(subject, (identity) => {
  if (identity && canQuery.value) void load()
})

function search() {
  pageNo.value = 1
  appliedName.value = name.value.trim()
  void load()
}
function resetFilter() {
  groupFilter.value = undefined
  name.value = ''
  search()
}
function changeType(next: string | number) {
  if (next !== 'ENTERPRISE' && next !== 'GROUP') return
  type.value = next
  resetFilter()
}
function showEnterprises(row: OrgRow) {
  type.value = 'ENTERPRISE'
  groupFilter.value = row
  name.value = ''
  search()
}
function openEdit(kind: 'assign' | 'detach' | 'disable', row: OrgRow) {
  edit.value = { kind, row: { ...row } }
}
function closeEditor(refresh: boolean) {
  edit.value = undefined
  if (refresh) void load()
}
function saved() {
  message.success('目录变更已确认。')
  closeEditor(true)
}
</script>
