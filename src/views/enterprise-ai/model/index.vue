<template>
  <ContentWrap>
    <el-empty v-if="!canQuery" description="暂无模型查询权限" />
    <el-form v-else :model="query" inline class="-mb-15px" @submit.prevent="search">
      <el-form-item label="模型名称">
        <el-input
          v-model="query.name"
          placeholder="请输入模型名称"
          clearable
          maxlength="255"
          class="!w-220px"
        />
      </el-form-item>
      <el-form-item label="供应商">
        <el-select
          v-model="query.providerId"
          placeholder="全部供应商"
          filterable
          clearable
          :loading="providerLoading"
          class="!w-200px"
        >
          <el-option
            v-for="provider in providers"
            :key="provider.id"
            :label="provider.name"
            :value="String(provider.id)"
          />
          <el-option
            v-if="
              query.providerId && !providers.some((item) => String(item.id) === query.providerId)
            "
            :label="`${query.providerId}（不在启用目录）`"
            :value="query.providerId"
            disabled
          />
        </el-select>
      </el-form-item>
      <el-form-item label="状态">
        <el-select v-model="query.status" placeholder="全部状态" clearable class="!w-140px">
          <el-option label="启用" :value="0" />
          <el-option label="停用" :value="1" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button native-type="submit"><Icon icon="ep:search" class="mr-5px" />搜索</el-button>
        <el-button @click="reset"><Icon icon="ep:refresh" class="mr-5px" />重置</el-button>
        <el-button v-if="canCreate" type="primary" plain :disabled="acting" @click="openCreate">
          <Icon icon="ep:plus" class="mr-5px" />新增模型
        </el-button>
      </el-form-item>
    </el-form>
    <el-alert
      v-if="canQuery && providerError"
      :title="providerError"
      type="warning"
      show-icon
      :closable="false"
      class="mt-12px"
    />
    <p
      v-if="canQuery && providersReady && !providers.length"
      role="status"
      class="mt-12px mb-0 text-12px text-[var(--el-text-color-secondary)]"
    >
      当前启用供应商目录为空，请核对供应商配置和可用状态。
    </p>
    <ProductLink v-if="canQuery" entry="provider" label="维护模型供应商" :disabled="acting" />
    <p v-if="canQuery" class="mb-0 text-12px text-[var(--el-text-color-secondary)]"
      >供应商筛选使用启用供应商目录；查看停用供应商的模型请选择全部供应商。</p
    >
  </ContentWrap>
  <ContentWrap v-if="canQuery">
    <el-alert
      v-if="error"
      :title="error"
      type="error"
      show-icon
      :closable="false"
      class="mb-12px"
    />
    <el-table v-loading="loading" :data="rows" row-key="id">
      <el-table-column label="模型名称" prop="name" min-width="150" show-overflow-tooltip />
      <el-table-column label="供应商 / 模型标识" min-width="210">
        <template #default="{ row }">
          <div class="truncate" :title="row.providerName">{{ row.providerName || '-' }}</div>
          <div
            class="truncate text-12px text-[var(--el-text-color-secondary)]"
            :title="row.model"
            >{{ row.model }}</div
          >
        </template>
      </el-table-column>
      <el-table-column label="配置能力" min-width="230">
        <template #default="{ row }">
          <div class="flex flex-wrap gap-4px">
            <el-tag size="small" :type="row.supportsStreaming ? 'success' : 'info'">{{
              row.supportsStreaming ? '流式' : '非流式'
            }}</el-tag>
            <el-tag size="small" :type="row.supportsTools ? 'success' : 'info'">{{
              row.supportsTools ? 'Tools' : '不支持 Tools'
            }}</el-tag>
            <el-tag v-if="row.inputModalities.includes('TEXT')" size="small" type="info"
              >文本</el-tag
            >
            <el-tag v-if="row.inputModalities.includes('IMAGE')" size="small" type="info"
              >图片</el-tag
            >
          </div>
        </template>
      </el-table-column>
      <el-table-column label="默认" width="110">
        <template #default="{ row }">
          <el-tag v-if="row.isDefault" :type="isAvailable(row) ? 'primary' : 'warning'">{{
            isAvailable(row) ? '默认' : '不可用默认'
          }}</el-tag>
          <span v-else>-</span>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="90">
        <template #default="{ row }">
          <el-tag :type="row.status === 0 ? 'success' : 'info'">{{
            row.status === 0 ? '启用' : '停用'
          }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="配置可用性" min-width="142">
        <template #default="{ row }">
          <el-tag
            :type="row.providerStatus !== 0 ? 'warning' : row.status === 0 ? 'success' : 'info'"
          >
            {{
              row.providerStatus === 1
                ? '供应商停用'
                : row.providerStatus !== 0
                  ? '供应商不可用'
                  : row.status === 0
                    ? '配置启用'
                    : '模型停用'
            }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="canUpdate || canDelete" label="操作" width="204" fixed="right">
        <template #default="{ row }">
          <el-button
            v-if="canUpdate"
            link
            type="primary"
            :disabled="!ready || acting"
            @click="openEdit(row)"
            >编辑</el-button
          >
          <el-button
            v-if="canUpdate && isAvailable(row) && !row.isDefault"
            link
            type="primary"
            :disabled="!ready || acting"
            @click="mutate(row, 'default')"
            >设为默认</el-button
          >
          <el-button
            v-if="canDelete"
            link
            type="danger"
            :disabled="!ready || acting"
            @click="mutate(row, 'delete')"
            >删除</el-button
          >
        </template>
      </el-table-column>
      <template #empty>{{
        loading
          ? '正在读取模型…'
          : ready
            ? '暂无模型'
            : error
              ? '模型列表不可用，请重新搜索'
              : '请搜索模型'
      }}</template>
    </el-table>
    <Pagination
      v-if="ready"
      v-model:page="query.pageNo"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="load"
    />
    <p class="mb-0 text-12px text-[var(--el-text-color-secondary)]"
      >模型能力由管理员配置，启用不代表实际连接或能力检测成功。</p
    >
  </ContentWrap>
  <ModelForm ref="formRef" @success="refresh" />
</template>

<script setup lang="ts">
import type { AiCommonStatus } from '@/api/enterprise-ai/common/types'
import {
  deleteModel,
  getModelPage,
  setDefaultModel,
  type AiModelVO
} from '@/api/enterprise-ai/model'
import {
  getModelProviderSimpleList,
  type AiModelProviderSimpleVO
} from '@/api/enterprise-ai/model/provider'
import { checkPermi } from '@/utils/permission'
import ModelForm from './ModelForm.vue'
import ProductLink from '../components/ProductLink.vue'

defineOptions({ name: 'EnterpriseAiModel' })
const message = useMessage()
const canQuery = computed(() => checkPermi(['enterprise-ai:model:query']))
const canCreate = computed(() => checkPermi(['enterprise-ai:model:create']))
const canUpdate = computed(() => checkPermi(['enterprise-ai:model:update']))
const canDelete = computed(() => checkPermi(['enterprise-ai:model:delete']))
const query = reactive({
  pageNo: 1,
  pageSize: 10,
  name: '',
  providerId: undefined as string | undefined,
  status: undefined as AiCommonStatus | undefined
})
const rows = ref<AiModelVO[]>([])
const providers = ref<AiModelProviderSimpleVO[]>([])
const total = ref(0)
const loading = ref(false)
const ready = ref(false)
const error = ref('')
const providerLoading = ref(false)
const providersReady = ref(false)
const providerError = ref('')
const acting = ref(false)
const formRef = ref<InstanceType<typeof ModelForm>>()
let generation = 0
let providerGeneration = 0
let active = true

const clear = () => {
  ++generation
  rows.value = []
  total.value = 0
  ready.value = false
  loading.value = false
  error.value = ''
}
const clearProviders = () => {
  ++providerGeneration
  providers.value = []
  providersReady.value = false
  providerLoading.value = false
  providerError.value = ''
}
const loadProviders = async () => {
  clearProviders()
  if (!active || !canQuery.value) return
  const ticket = providerGeneration
  const current = () => active && canQuery.value && ticket === providerGeneration
  providerLoading.value = true
  try {
    const result = await getModelProviderSimpleList()
    if (current()) {
      if (!Array.isArray(result)) throw new Error('invalid provider directory')
      providers.value = result
      providersReady.value = true
    }
  } catch {
    if (current()) providerError.value = '启用供应商目录读取失败，请重新搜索。'
  } finally {
    if (ticket === providerGeneration) providerLoading.value = false
  }
}
const load = async () => {
  clear()
  if (!active || !canQuery.value) return
  const ticket = generation
  const params = {
    pageNo: query.pageNo,
    pageSize: query.pageSize,
    name: query.name.trim() || undefined,
    providerId: query.providerId || undefined,
    status: query.status === 0 || query.status === 1 ? query.status : undefined
  }
  const current = () => active && canQuery.value && ticket === generation
  loading.value = true
  try {
    const result = await getModelPage(params)
    if (!current()) return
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
    if (current()) error.value = '模型列表读取失败，请重试。'
  } finally {
    if (ticket === generation) loading.value = false
  }
}
const refresh = () => {
  void loadProviders()
  void load()
}
const search = () => {
  query.pageNo = 1
  refresh()
}
const reset = () => {
  query.name = ''
  query.providerId = undefined
  query.status = undefined
  search()
}
const isAvailable = (row: AiModelVO) => row.status === 0 && row.providerStatus === 0
const isCurrentRow = (row: AiModelVO) =>
  active && canQuery.value && ready.value && rows.value.includes(row)
const openCreate = () => {
  if (active && canQuery.value && canCreate.value && !acting.value)
    void formRef.value?.open('create')
}
const openEdit = (row: AiModelVO) => {
  if (isCurrentRow(row) && canUpdate.value && !acting.value)
    void formRef.value?.open('update', row.id)
}
const mutate = async (row: AiModelVO, action: 'default' | 'delete') => {
  const permitted = () =>
    action === 'delete' ? canDelete.value : canUpdate.value && isAvailable(row) && !row.isDefault
  if (!isCurrentRow(row) || !permitted() || acting.value) return
  const id = row.id
  const ticket = generation
  acting.value = true
  try {
    try {
      if (action === 'delete') await message.delConfirm(`确认删除模型“${row.name}”？`)
      else await message.confirm(`确认将“${row.name}”设为本企业默认对话模型？`)
    } catch {
      return
    }
    if (!isCurrentRow(row) || ticket !== generation || !permitted()) return
    try {
      const confirmed = action === 'delete' ? await deleteModel(id) : await setDefaultModel(id)
      if (confirmed !== true) throw new Error('operation not confirmed')
      if (active && canQuery.value) {
        message.success(action === 'delete' ? '模型已删除' : '默认模型已设置')
        refresh()
      }
    } catch {
      if (active && canQuery.value && ticket === generation) {
        clear()
        error.value = '操作未确认，请重新搜索核对模型状态后再试。'
      }
    }
  } finally {
    acting.value = false
  }
}
watch(
  () => [query.name, query.providerId, query.status],
  () => {
    clear()
    formRef.value?.close()
  },
  { flush: 'sync' }
)
watch(
  canQuery,
  (allowed) => {
    clear()
    clearProviders()
    formRef.value?.close()
    if (allowed && active) refresh()
  },
  { flush: 'sync' }
)
const deactivate = () => {
  active = false
  clear()
  clearProviders()
  formRef.value?.close()
}
onMounted(refresh)
onDeactivated(deactivate)
onActivated(() => {
  if (!active) {
    active = true
    refresh()
  }
})
onBeforeUnmount(deactivate)
</script>
