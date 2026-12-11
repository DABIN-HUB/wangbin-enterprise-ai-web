<template>
  <Dialog
    v-model="visible"
    title="资源授权"
    width="min(1080px, 95vw)"
    scroll
    max-height="min(660px, 70vh)"
    :before-close="beforeClose"
    :close-on-press-escape="!busy"
    append-to-body
  >
    <div v-if="target" class="grant-dialog">
      <div class="grant-context">
        <strong>{{ AI_GRANT_RESOURCE_LABELS[target.resourceType] }}：{{ target.name }}</strong>
        <span class="grant-muted">资源编号：{{ target.id }}</span>
      </div>
      <el-collapse
        v-if="target.resourceType === 'KNOWLEDGE'"
        v-model="knowledgeHelp"
        class="mb-12px"
      >
        <el-collapse-item title="知识库共享与权限说明" name="knowledge">
          <p class="grant-muted mt-0 mb-8px">
            企业全员、部门、角色和用户仅获得明确授予的动作，不会自动分配系统角色。具体操作仍需对应功能权限；管理类动作还需现有管理数据范围。
          </p>
          <dl class="grant-action-help">
            <template v-for="action in AI_GRANT_ACTIONS.KNOWLEDGE" :key="action">
              <dt>{{ AI_GRANT_ACTION_LABELS[action] }}</dt>
              <dd>{{ knowledgeActionDescriptions[action] }}</dd>
            </template>
          </dl>
        </el-collapse-item>
      </el-collapse>
      <el-alert
        v-if="target.resourceType === 'AGENT'"
        title="助手使用、管理与授权是独立动作。使用仍需助手已发布及可用配置；管理、授权还需对应功能权限和管理数据范围。授予助手权限不会授予知识库或 Tools 权限。"
        type="info"
        show-icon
        :closable="false"
        class="mb-12px"
      />
      <el-alert
        v-if="target.resourceType === 'TOOL'"
        title="工具只允许授予 USE（使用）。仅对本企业合法主体授权，停用不撤销权限；实际使用还需工具启用、助手使用权与关联、对应功能和业务权限。授权不提供管理或执行工具入口。"
        type="info"
        show-icon
        :closable="false"
        class="mb-12px"
      />
      <el-form :inline="true" :disabled="busy" class="-mb-15px" @submit.prevent="search">
        <el-form-item label="主体类型">
          <el-select v-model="query.subjectType" clearable class="!w-128px" placeholder="全部类型">
            <el-option
              v-for="(label, type) in subjectLabels"
              :key="type"
              :label="label"
              :value="type"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="query.subjectType && query.subjectType !== 'TENANT'" label="主体">
          <GrantSubjectSelect
            :key="`${session}-${query.subjectType}`"
            v-model="query.subjectId"
            :subject-type="query.subjectType"
            :disabled="busy"
            class="!w-200px"
          />
        </el-form-item>
        <el-form-item label="动作">
          <el-select v-model="query.action" class="!w-128px" clearable placeholder="全部动作">
            <el-option
              v-for="action in resourceActions"
              :key="action"
              :label="AI_GRANT_ACTION_LABELS[action]"
              :value="action"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="query.status" class="!w-112px" clearable placeholder="全部状态">
            <el-option label="启用" :value="0" />
            <el-option label="停用" :value="1" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button native-type="submit">搜索</el-button>
          <el-button @click="resetQuery">重置</el-button>
        </el-form-item>
      </el-form>
      <el-alert
        v-if="error"
        :title="error"
        type="error"
        show-icon
        :closable="false"
        class="mb-12px"
      />
      <div class="grant-toolbar">
        <el-alert
          v-if="ready && target.canSave !== true"
          :title="
            target.resourceType === 'KNOWLEDGE' && target.canSave === false
              ? '该知识库删除处理中或待清理，不允许新增、编辑或恢复授权；仍可查询和撤销有权撤销的授权。'
              : '当前授权写入能力未确认，不允许新增、编辑或恢复；仍可查询和撤销有权撤销的授权。'
          "
          type="warning"
          show-icon
          :closable="false"
          class="mb-12px"
        />
        <el-button
          v-if="grantableActions.length"
          type="primary"
          plain
          :disabled="!canSaveGrant || busy"
          @click="startCreate"
          >新增授权</el-button
        >
        <el-button
          type="danger"
          plain
          :disabled="!ready || busy || !selection.length"
          @click="revoke(selection)"
          >批量撤销</el-button
        >
      </div>
      <el-table v-loading="loading" :data="rows" row-key="id" @selection-change="onSelectionChange">
        <el-table-column type="selection" width="48" :selectable="canModify" />
        <el-table-column label="主体类型" width="90">
          <template #default="{ row }">{{
            subjectLabels[row.subjectType as AiSubjectType] || row.subjectType
          }}</template>
        </el-table-column>
        <el-table-column label="主体名称 / 编号" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">
            {{ row.subjectName || row.subjectId
            }}<span v-if="row.subjectName" class="grant-muted">（{{ row.subjectId }}）</span>
          </template>
        </el-table-column>
        <el-table-column label="动作" width="100">
          <template #default="{ row }">{{
            AI_GRANT_ACTION_LABELS[row.action as AiResourceAction] || row.action
          }}</template>
        </el-table-column>
        <el-table-column label="含下级" width="80">
          <template #default="{ row }">{{
            row.subjectType === 'DEPT' ? (row.includeChildren ? '是' : '否') : '-'
          }}</template>
        </el-table-column>
        <el-table-column label="有效期" min-width="180">
          <template #default="{ row }">
            {{ row.expireTime == null ? '长期' : formatDate(row.expireTime) }}
            <el-tag v-if="row.expired" type="warning" size="small">已到期</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="88">
          <template #default="{ row }">
            <el-tag :type="row.status === 0 ? 'success' : 'info'">{{
              row.status === 0 ? '启用' : '停用'
            }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150">
          <template #default="{ row }">
            <template v-if="canModify(row)">
              <el-button v-if="canSaveGrant" link type="primary" @click="startEdit(row)">{{
                row.status === 1 ? '恢复授权' : '编辑'
              }}</el-button>
              <el-button link type="danger" @click="revoke([row])">撤销</el-button>
            </template>
          </template>
        </el-table-column>
        <template #empty>{{
          loading
            ? '正在读取授权…'
            : error
              ? '授权列表读取或更新失败，请重新搜索'
              : ready
                ? '暂无授权记录'
                : '请搜索授权记录'
        }}</template>
      </el-table>
      <div class="grant-pagination">
        <Pagination
          v-if="ready"
          v-model:page="query.pageNo"
          v-model:limit="query.pageSize"
          :total="total"
          :disabled="busy"
          @pagination="load"
        />
      </div>
      <el-card v-if="draft" shadow="never" class="mt-12px">
        <template #header>{{ editing ? '编辑授权（保存后启用）' : '新增授权' }}</template>
        <el-form label-width="90px" :disabled="busy" @submit.prevent="save">
          <el-form-item label="主体类型">
            <el-select
              v-model="draft.subjectType"
              :disabled="!!editing"
              class="!w-220px"
              @change="resetSubject"
            >
              <el-option
                v-for="(label, type) in subjectLabels"
                :key="type"
                :label="label"
                :value="type"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="授权主体" required>
            <span v-if="editing"
              >{{ editing.subjectName || editing.subjectId }}（编号：{{ editing.subjectId }}）</span
            >
            <span v-else-if="draft.subjectType === 'TENANT'">
              本企业全员（固定主体 0），仅共享下方选择的动作，不分配系统角色。
            </span>
            <GrantSubjectSelect
              v-else
              :key="`${session}-${draft.subjectType}`"
              ref="subjectRef"
              v-model="draft.subjectId"
              :subject-type="draft.subjectType"
              :disabled="busy"
              class="!w-300px"
            />
          </el-form-item>
          <el-form-item v-if="draft.subjectType === 'DEPT'" label="包含下级">
            <el-checkbox v-model="draft.includeChildren">包含下级部门</el-checkbox>
          </el-form-item>
          <el-form-item label="授权动作" required>
            <el-checkbox-group v-model="draft.actions" :disabled="!!editing">
              <el-checkbox v-for="action in grantableActions" :key="action" :value="action">{{
                AI_GRANT_ACTION_LABELS[action]
              }}</el-checkbox>
            </el-checkbox-group>
          </el-form-item>
          <el-form-item label="有效期" required>
            <el-radio-group v-model="draft.longTerm">
              <el-radio :value="true">长期</el-radio>
              <el-radio :value="false">指定到期时间</el-radio>
            </el-radio-group>
            <el-date-picker
              v-if="!draft.longTerm"
              v-model="draft.expireTime"
              type="datetime"
              value-format="x"
              placeholder="选择到期时间"
              class="ml-12px"
            />
          </el-form-item>
          <el-form-item>
            <el-button native-type="submit" type="primary" :loading="busy" :disabled="!canSaveGrant"
              >保存授权</el-button
            >
            <el-button :disabled="busy" @click="clearDraft">取消</el-button>
          </el-form-item>
        </el-form>
      </el-card>
    </div>
    <template #footer><el-button :disabled="busy" @click="close">关闭</el-button></template>
  </Dialog>
</template>

<script setup lang="ts">
import {
  AI_GRANT_ACTIONS,
  type AiCommonStatus,
  type AiGrantSubject,
  type AiId,
  type AiKnowledgeAction,
  type AiResourceAction,
  type AiResourceGrantInput,
  type AiResourceGrantSaveReq,
  type AiSubjectType
} from '@/api/enterprise-ai/common/types'
import {
  AI_GRANT_ACTION_LABELS,
  AI_GRANT_PERMISSIONS,
  AI_GRANT_RESOURCE_LABELS,
  getGrantResourcePage,
  getResourceGrantPage,
  revokeResourceGrants,
  saveResourceGrants,
  type AiGrantTarget,
  type AiResourceGrantVO
} from '@/api/enterprise-ai/permission'
import { checkPermi } from '@/utils/permission'
import { formatDate } from '@/utils/formatTime'
import { useUserStoreWithOut } from '@/store/modules/user'
import { captureAiSession, isCurrentAiSession } from '../sessionContext'
import GrantSubjectSelect from './GrantSubjectSelect.vue'

defineOptions({ name: 'ResourceGrantDialog' })
const emit = defineEmits<{ success: []; reconcile: [] }>()
const message = useMessage()
const userStore = useUserStoreWithOut()
let context = captureAiSession()
const subjectLabels: Record<AiSubjectType, string> = {
  TENANT: '企业全员',
  DEPT: '部门',
  ROLE: '角色',
  USER: '用户'
}
const visible = ref(false)
const knowledgeHelp = ref<string[]>([])
const knowledgeActionDescriptions: Record<AiKnowledgeAction, string> = {
  RETRIEVE: '允许在有权使用的助手中参与知识检索，不等于阅读原文或下载。',
  READ_SOURCE: '允许阅读获准的文档原文，不包含下载权限。',
  DOWNLOAD: '允许下载获准的文档，不包含阅读原文权限。',
  DOC_MANAGE: '管理文档，仍需相应文档功能权限及管理数据范围，不包含原文阅读或下载。',
  MANAGE: '管理知识库配置和生命周期，仍需相应功能权限及管理数据范围。',
  BIND: '允许有权管理的助手绑定该库，仍需管理数据范围；绑定不授予检索等使用权限。',
  GRANT: '管理可委派的知识库授权，仍需管理数据范围及相应动作权限。'
}
const target = ref<AiGrantTarget>()
const session = ref(0)
const permitted = computed(
  () => !!target.value && checkPermi([AI_GRANT_PERMISSIONS[target.value.resourceType]])
)
const resourceActions = computed<readonly AiResourceAction[]>(() =>
  target.value ? AI_GRANT_ACTIONS[target.value.resourceType] : []
)
const grantableActions = computed(() =>
  ready.value && permitted.value
    ? resourceActions.value.filter((action) => target.value?.grantableActions.includes(action))
    : []
)
const query = reactive({
  pageNo: 1,
  pageSize: 10,
  subjectType: undefined as AiSubjectType | undefined,
  subjectId: undefined as AiId | undefined,
  action: undefined as AiResourceAction | undefined,
  status: undefined as AiCommonStatus | undefined
})
const rows = ref<AiResourceGrantVO[]>([])
const selection = ref<AiResourceGrantVO[]>([])
const total = ref(0)
const loading = ref(false)
const ready = ref(false)
const canSaveGrant = computed(
  () => ready.value && permitted.value && target.value?.canSave === true
)
const busy = ref(false)
const error = ref('')
const editing = ref<AiResourceGrantVO>()
const subjectRef = ref<InstanceType<typeof GrantSubjectSelect>>()
interface Draft {
  subjectType: AiSubjectType
  subjectId?: AiId
  includeChildren: boolean
  actions: AiResourceAction[]
  longTerm: boolean
  expireTime?: string
}
const draft = ref<Draft>()
let generation = 0

const clearDraft = () => {
  draft.value = undefined
  editing.value = undefined
}
const invalidateRead = () => {
  ++generation
  rows.value = []
  selection.value = []
  total.value = 0
  loading.value = false
  ready.value = false
  error.value = ''
  clearDraft()
}
const sameSession = (id: number) =>
  visible.value && session.value === id && permitted.value && isCurrentAiSession(context)
const load = async () => {
  invalidateRead()
  const current = target.value
  if (!current || !sameSession(session.value)) return
  if (!Object.hasOwn(AI_GRANT_ACTIONS, current.resourceType)) return
  const ticket = generation
  const owner = session.value
  const params = {
    ...query,
    resourceType: current.resourceType,
    resourceId: current.id,
    subjectType: query.subjectType || undefined,
    subjectId: query.subjectType === 'TENANT' ? 0 : query.subjectType ? query.subjectId : undefined,
    action: query.action || undefined,
    status: query.status === 0 || query.status === 1 ? query.status : undefined
  }
  const isCurrent = () => ticket === generation && sameSession(owner)
  loading.value = true
  try {
    const [result, resourcePage] = await Promise.all([
      getResourceGrantPage(params),
      getGrantResourcePage({
        resourceType: current.resourceType,
        resourceId: current.id,
        pageNo: 1,
        pageSize: 10
      })
    ])
    if (!isCurrent()) return
    if (
      !Array.isArray(resourcePage.list) ||
      !Array.isArray(result.list) ||
      (current.resourceType === 'TOOL' && result.list.some((row) => row.action !== 'USE')) ||
      !Number.isSafeInteger(result.total) ||
      result.total < result.list.length
    )
      throw new Error('invalid grant page')
    const resource = resourcePage.list.find((row) => String(row.id) === String(current.id))
    if (
      !resource ||
      !Array.isArray(resource.grantableActions) ||
      !resourceActions.value.some((action) => resource.grantableActions.includes(action))
    ) {
      error.value = '当前资源已不可授权，请重新打开授权页面。'
      return
    }
    // 每次读取都重新确认服务器给出的可授动作，尤其是撤销自身授权之后。
    target.value = { ...resource, resourceType: current.resourceType }
    if (params.pageNo > 1 && !result.list.length) {
      query.pageNo = Math.max(1, Math.ceil(result.total / params.pageSize))
      if (query.pageNo === params.pageNo) query.pageNo = 1
      await load()
      return
    }
    rows.value = result.list
    total.value = result.total
    ready.value = true
  } catch {
    if (isCurrent()) error.value = '授权列表读取失败，请重新搜索。'
  } finally {
    if (ticket === generation) loading.value = false
  }
}
const search = () => {
  if (busy.value) return
  query.pageNo = 1
  void load()
}
const resetFilters = () => {
  query.subjectType = undefined
  query.subjectId = undefined
  query.action = undefined
  query.status = undefined
  query.pageNo = 1
}
const resetQuery = () => {
  resetFilters()
  search()
}
const clearContext = () => {
  ++session.value
  invalidateRead()
  target.value = undefined
  knowledgeHelp.value = []
}
const close = () => {
  if (visible.value) visible.value = false
  else clearContext()
}
const beforeClose = (done: () => void) => {
  if (!busy.value) {
    close()
    done()
  }
}
const open = (
  resource: Pick<AiGrantTarget, 'id' | 'name' | 'resourceType'> & Partial<AiGrantTarget>
) => {
  if (!Object.hasOwn(AI_GRANT_ACTIONS, resource.resourceType)) return
  if (busy.value || !checkPermi([AI_GRANT_PERMISSIONS[resource.resourceType]])) return
  close()
  context = captureAiSession()
  // 调用方仅提供资源身份；授权能力以当前弹窗读取的真实资源目录为准。
  target.value = {
    id: resource.id,
    name: resource.name,
    resourceType: resource.resourceType,
    grantableActions: [],
    canSave: false
  }
  resetFilters()
  query.pageSize = 10
  visible.value = true
  void load()
}
watch(
  () => query.subjectType,
  () => {
    query.subjectId = undefined
  },
  { flush: 'sync' }
)
watch(() => [query.subjectType, query.subjectId, query.action, query.status], invalidateRead, {
  flush: 'sync'
})
watch(
  visible,
  (value) => {
    if (!value) clearContext()
  },
  { flush: 'sync' }
)
watch(
  permitted,
  (value) => {
    if (!value && visible.value) close()
  },
  { flush: 'sync' }
)
watch(
  () => [userStore.getUser.id, userStore.getIsSetUser, userStore.getPermissions],
  () => {
    if (!visible.value) return
    if (!sameSession(session.value) || busy.value) close()
    else void load()
  },
  { flush: 'sync' }
)
onBeforeUnmount(close)
onDeactivated(close)

const canModify = (row: AiResourceGrantVO) =>
  ready.value &&
  !busy.value &&
  permitted.value &&
  row.canModify === true &&
  grantableActions.value.includes(row.action) &&
  rows.value.includes(row)
const onSelectionChange = (selected: AiResourceGrantVO[]) => {
  selection.value = selected.filter(canModify)
}
const resetSubject = () => {
  if (draft.value) {
    draft.value.subjectId = undefined
    draft.value.includeChildren = false
  }
}
const startCreate = () => {
  if (!canSaveGrant.value || busy.value || !grantableActions.value.length) return
  editing.value = undefined
  draft.value = { subjectType: 'USER', includeChildren: false, actions: [], longTerm: true }
}
const startEdit = (row: AiResourceGrantVO) => {
  if (!canSaveGrant.value || !canModify(row)) return
  editing.value = row
  draft.value = {
    subjectType: row.subjectType,
    subjectId: row.subjectId,
    includeChildren: row.subjectType === 'DEPT' && row.includeChildren,
    actions: [row.action],
    longTerm: row.expireTime == null,
    expireTime: row.expireTime == null ? undefined : String(new Date(row.expireTime).getTime())
  }
}

// 写入开始前冻结完整目标和 payload；失败后要求重新读取，避免未知提交结果重复写入。
const write = async (owner: number, operation: () => Promise<boolean>, successText: string) => {
  busy.value = true
  try {
    if ((await operation()) !== true) throw new Error('未确认操作成功')
    if (!sameSession(owner)) return
    message.success(successText)
    clearDraft()
    await load()
    if (sameSession(owner)) emit('success')
  } catch {
    if (sameSession(owner)) {
      invalidateRead()
      error.value = '授权操作未确认成功，请重新搜索并核对当前授权后再操作。'
      emit('reconcile')
    }
  } finally {
    busy.value = false
  }
}
const save = async () => {
  const current = target.value
  const form = draft.value
  if (!sameSession(session.value) || !canSaveGrant.value || busy.value || !current || !form) return
  if (editing.value && !canModify(editing.value)) return
  const actions = [...new Set(form.actions)]
  if (!actions.length || actions.some((action) => !grantableActions.value.includes(action))) {
    message.warning('请选择可授予的动作')
    return
  }
  const id = form.subjectId
  let subject: AiGrantSubject
  if (form.subjectType === 'TENANT') {
    subject = { subjectType: 'TENANT', subjectId: 0, includeChildren: false }
  } else {
    if (id == null || (!editing.value && !subjectRef.value?.hasCandidate(id))) {
      message.warning('请选择当前可用主体')
      return
    }
    subject =
      form.subjectType === 'DEPT'
        ? { subjectType: 'DEPT', subjectId: id, includeChildren: form.includeChildren }
        : { subjectType: form.subjectType, subjectId: id, includeChildren: false }
  }
  const expireTime = form.longTerm ? null : Number(form.expireTime)
  if (expireTime !== null && (!Number.isFinite(expireTime) || expireTime <= Date.now())) {
    message.warning('请选择未来的到期时间')
    return
  }
  const grants: AiResourceGrantInput[] = actions.map((action) => ({
    ...subject,
    action,
    expireTime
  }))
  // actions 已通过实际资源类型与当前可授动作的交集校验。
  const payload = {
    resourceType: current.resourceType,
    resourceId: current.id,
    grants
  } as AiResourceGrantSaveReq
  await write(session.value, () => saveResourceGrants(payload), `已保存「${current.name}」授权`)
}
const revoke = async (selected: AiResourceGrantVO[]) => {
  const current = target.value
  if (
    !sameSession(session.value) ||
    !current ||
    !selected.length ||
    selected.some((row) => !canModify(row))
  )
    return
  const owner = session.value
  const payload = {
    resourceType: current.resourceType,
    resourceId: current.id,
    grantIds: selected.map((row) => row.id)
  }
  const ticket = generation
  busy.value = true
  try {
    await message.confirm(`确认撤销「${current.name}」的 ${payload.grantIds.length} 条授权？`)
  } catch {
    busy.value = false
    return
  }
  if (!sameSession(owner) || ticket !== generation) {
    busy.value = false
    return
  }
  await write(owner, () => revokeResourceGrants(payload), `已撤销「${current.name}」授权`)
}
defineExpose({ open, close, visible })
</script>

<style scoped>
.grant-context {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 16px;
  margin-bottom: 16px;
  overflow-wrap: anywhere;
}

.grant-muted {
  color: var(--el-text-color-secondary);
}

.grant-action-help {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 6px 16px;
  margin: 0;
}

.grant-action-help dt {
  font-weight: 500;
}

.grant-action-help dd {
  margin: 0;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.grant-toolbar {
  margin-bottom: 12px;
}

.grant-pagination {
  display: flow-root;
  overflow-x: auto;
}
</style>
