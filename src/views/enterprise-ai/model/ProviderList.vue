<template>
  <ContentWrap>
    <el-empty v-if="!canQuery" description="暂无模型供应商查询权限" />
    <el-form v-else :inline="true" :model="query" class="-mb-15px" @submit.prevent="search">
      <el-form-item label="供应商名称">
        <el-input
          v-model="query.name"
          placeholder="请输入供应商名称"
          maxlength="255"
          clearable
          class="!w-240px"
        />
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" placeholder="全部状态" clearable class="!w-160px">
          <el-option label="启用" :value="0" />
          <el-option label="停用" :value="1" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button native-type="submit"><Icon icon="ep:search" class="mr-5px" />搜索</el-button>
        <el-button @click="reset"><Icon icon="ep:refresh" class="mr-5px" />重置</el-button>
        <el-button v-if="canCreate" type="primary" plain :disabled="deleting" @click="openCreate">
          <Icon icon="ep:plus" class="mr-5px" />新增供应商
        </el-button>
      </el-form-item>
    </el-form>
    <ProductLink v-if="canQuery" entry="model" label="进入模型管理" :disabled="deleting" />
  </ContentWrap>
  <ContentWrap v-if="canQuery">
    <el-alert
      v-if="error"
      :title="error"
      :closable="false"
      show-icon
      type="error"
      class="mb-12px"
    />
    <el-table v-loading="loading" :data="rows" row-key="id">
      <el-table-column label="供应商名称" prop="name" min-width="160" show-overflow-tooltip />
      <el-table-column label="协议" width="160">OpenAI 兼容</el-table-column>
      <el-table-column label="API 基础地址" prop="url" min-width="230" show-overflow-tooltip />
      <el-table-column label="API 密钥" width="115">
        <template #default="{ row }">
          <el-tag :type="row.hasKey ? 'success' : 'info'">{{
            row.hasKey ? '已配置' : '未配置'
          }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="row.status === 0 ? 'success' : 'info'">{{
            row.status === 0 ? '启用' : '停用'
          }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="备注" min-width="160" show-overflow-tooltip>
        <template #default="{ row }">{{ row.remark || '-' }}</template>
      </el-table-column>
      <el-table-column v-if="canUpdate || canDelete" label="操作" width="126" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="canUpdate"
            link
            type="primary"
            :disabled="!ready || deleting"
            @click="openEdit(row)"
            >编辑</el-button
          >
          <el-button
            v-if="canDelete"
            link
            type="danger"
            :disabled="!ready || deleting"
            @click="remove(row)"
            >删除</el-button
          >
        </template>
      </el-table-column>
      <template #empty>{{
        loading
          ? '正在读取供应商…'
          : ready
            ? '暂无模型供应商'
            : error
              ? '供应商列表不可用，请重新搜索'
              : '请搜索供应商'
      }}</template>
    </el-table>
    <Pagination
      v-if="ready"
      v-model:page="query.pageNo"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="load"
    />
  </ContentWrap>
  <ProviderForm ref="formRef" @success="load" />
</template>

<script setup lang="ts">
import type { AiCommonStatus } from '@/api/enterprise-ai/common/types'
import {
  deleteModelProvider,
  getModelProviderPage,
  type AiModelProviderVO
} from '@/api/enterprise-ai/model/provider'
import { checkPermi } from '@/utils/permission'
import ProductLink from '../components/ProductLink.vue'
import ProviderForm from './ProviderForm.vue'

defineOptions({ name: 'EnterpriseAiModelProvider' })

const message = useMessage()
const canQuery = computed(() => checkPermi(['enterprise-ai:model-provider:query']))
const canCreate = computed(() => checkPermi(['enterprise-ai:model-provider:create']))
const canUpdate = computed(() => checkPermi(['enterprise-ai:model-provider:update']))
const canDelete = computed(() => checkPermi(['enterprise-ai:model-provider:delete']))
const query = reactive({
  pageNo: 1,
  pageSize: 10,
  name: '',
  status: undefined as AiCommonStatus | undefined
})
const rows = ref<AiModelProviderVO[]>([])
const total = ref(0)
const loading = ref(false)
const ready = ref(false)
const error = ref('')
const deleting = ref(false)
const formRef = ref<InstanceType<typeof ProviderForm>>()
let generation = 0
let active = true

const clear = () => {
  ++generation
  rows.value = []
  total.value = 0
  ready.value = false
  loading.value = false
  error.value = ''
}
const load = async () => {
  clear()
  if (!active || !canQuery.value) return
  const ticket = generation
  const params = {
    pageNo: query.pageNo,
    pageSize: query.pageSize,
    name: query.name.trim() || undefined,
    status: query.status === 0 || query.status === 1 ? query.status : undefined
  }
  const isCurrent = () => active && canQuery.value && ticket === generation
  loading.value = true
  try {
    const result = await getModelProviderPage(params)
    if (!isCurrent()) return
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
    if (isCurrent()) error.value = '供应商列表读取失败，请重试。'
  } finally {
    if (ticket === generation) loading.value = false
  }
}
const search = () => {
  query.pageNo = 1
  void load()
}
const reset = () => {
  query.name = ''
  query.status = undefined
  search()
}
const isCurrentRow = (row: AiModelProviderVO) =>
  active && canQuery.value && ready.value && rows.value.includes(row)
const openCreate = () => {
  if (active && canQuery.value && canCreate.value && !deleting.value) formRef.value?.open('create')
}
const openEdit = (row: AiModelProviderVO) => {
  if (isCurrentRow(row) && canUpdate.value && !deleting.value) {
    formRef.value?.open('update', row.id)
  }
}
const remove = async (row: AiModelProviderVO) => {
  if (!isCurrentRow(row) || !canDelete.value || deleting.value) return
  const id = row.id
  const ticket = generation
  deleting.value = true
  try {
    try {
      await message.delConfirm(`确认删除供应商“${row.name}”？`)
    } catch {
      return
    }
    if (!isCurrentRow(row) || !canDelete.value || ticket !== generation) return
    // 删除仅使用确认时的供应商编号；服务端检查是否仍被模型引用。
    try {
      if (!(await deleteModelProvider(id))) {
        if (active && ticket === generation) error.value = '删除未成功，请核对后重试。'
        return
      }
      if (active && canQuery.value) {
        message.success('供应商已删除')
        await load()
      }
    } catch {
      if (active && ticket === generation) error.value = '删除失败，请重新搜索核对供应商状态。'
    }
  } finally {
    deleting.value = false
  }
}

watch(
  () => [query.name, query.status],
  () => {
    clear()
    formRef.value?.close()
  },
  { flush: 'sync' }
)
watch(
  canQuery,
  (permitted) => {
    clear()
    formRef.value?.close()
    if (permitted && active) void load()
  },
  { flush: 'sync' }
)
onMounted(load)
onDeactivated(() => {
  active = false
  clear()
  formRef.value?.close()
})
onActivated(() => {
  if (!active) {
    active = true
    void load()
  }
})
onBeforeUnmount(() => {
  active = false
  clear()
  formRef.value?.close()
})
</script>
