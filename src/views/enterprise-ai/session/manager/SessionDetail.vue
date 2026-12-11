<template>
  <el-drawer
    :model-value="true"
    title="会话状态详情"
    size="min(880px, 96vw)"
    @update:model-value="close"
  >
    <p v-if="detail.loading" role="status">正在读取会话详情…</p>
    <el-alert v-else-if="detail.error" :title="detail.error" type="error" :closable="false" />
    <template v-else-if="detail.data">
      <el-descriptions :column="1" border>
        <el-descriptions-item label="会话 ID">{{ idText(detail.data.id) }}</el-descriptions-item>
        <el-descriptions-item label="助手 ID">{{
          idText(detail.data.agentId)
        }}</el-descriptions-item>
        <el-descriptions-item label="员工 ID">{{
          idText(detail.data.userId)
        }}</el-descriptions-item>
        <el-descriptions-item label="部门 ID">{{
          idText(detail.data.ownerDeptId)
        }}</el-descriptions-item>
        <el-descriptions-item label="模型 ID">{{
          idText(detail.data.modelId)
        }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{
          timeText(detail.data.createTime)
        }}</el-descriptions-item>
        <el-descriptions-item label="更新时间">{{
          timeText(detail.data.updateTime)
        }}</el-descriptions-item>
      </el-descriptions>
      <h3 class="mt-20px">消息状态记录</h3>
      <el-alert v-if="messages.error" :title="messages.error" type="error" :closable="false" />
      <el-table v-loading="messages.loading" :data="messages.data?.list ?? []" row-key="id">
        <el-table-column label="消息 ID" min-width="140"
          ><template #default="{ row }">{{ idText(row.id) }}</template></el-table-column
        >
        <el-table-column label="角色" width="90"
          ><template #default="{ row }">{{
            row.role === 'USER' ? '员工' : row.role === 'ASSISTANT' ? '助手' : '未知'
          }}</template></el-table-column
        >
        <el-table-column label="状态" width="100"
          ><template #default="{ row }">{{
            statuses[row.status] ?? '未知'
          }}</template></el-table-column
        >
        <el-table-column label="父消息 ID" min-width="140"
          ><template #default="{ row }">{{
            idText(row.parentMessageId)
          }}</template></el-table-column
        >
        <el-table-column label="尝试序号" width="100"
          ><template #default="{ row }">{{ countText(row.attemptNo) }}</template></el-table-column
        >
        <el-table-column label="生效回答" width="100"
          ><template #default="{ row }">{{
            row.activeAnswer === true ? '是' : row.activeAnswer === false ? '否' : '-'
          }}</template></el-table-column
        >
        <el-table-column label="模型 ID" min-width="140"
          ><template #default="{ row }">{{ idText(row.modelId) }}</template></el-table-column
        >
        <el-table-column label="创建时间" min-width="176"
          ><template #default="{ row }">{{ timeText(row.createTime) }}</template></el-table-column
        >
        <template #empty>{{
          messages.loading
            ? '正在读取…'
            : messages.error
              ? '消息记录不可用'
              : messages.data
                ? '暂无消息记录'
                : '尚未读取'
        }}</template>
      </el-table>
      <OpsPager
        v-if="messages.data"
        :total="messages.data.total"
        :page="page"
        @change="changePage"
      />
    </template>
  </el-drawer>
</template>
<script setup lang="ts">
import { getSessionOps, type AiSessionOpsRespVO } from '@/api/enterprise-ai/session'
import {
  getSessionMessageOpsPage,
  type AiSessionMessageOpsRespVO
} from '@/api/enterprise-ai/session/message'
import type { AiOpsPage } from '@/api/enterprise-ai/common/operations'
import { idKey } from '../../workbenchUi'
import {
  checkedPage,
  countText,
  hasNextPage,
  idText,
  PAGE_SIZE,
  timeText,
  useOpsRead
} from '../../operations/opsUi'
import OpsPager from '../../operations/OpsPager.vue'
const props = defineProps<{ id: string; current: () => boolean }>()
const emit = defineEmits<{ close: [] }>()
const detail = reactive(useOpsRead<AiSessionOpsRespVO>())
const messages = reactive(useOpsRead<AiOpsPage<AiSessionMessageOpsRespVO>>())
const page = ref(1)
const statuses: Record<number, string> = { 0: '生成中', 1: '完成', 2: '失败', 3: '停止' }
const clear = () => {
  detail.clear()
  messages.clear()
}
const close = (open: boolean) => {
  if (!open) {
    clear()
    emit('close')
  }
}
const loadMessages = () => {
  const id = props.id
  const number = page.value
  void messages.run(
    () =>
      props.current() && props.id === id && idKey(detail.data?.id) === id && page.value === number,
    async (signal) =>
      checkedPage(
        await getSessionMessageOpsPage(
          { sessionId: id, pageNo: number, pageSize: PAGE_SIZE },
          signal
        ),
        (row) => !!idKey(row?.id) && idKey(row.sessionId) === id
      ),
    '消息状态读取失败，请关闭后重试。'
  )
}
const changePage = (number: number) => {
  if (
    !props.current() ||
    !messages.data ||
    !Number.isInteger(number) ||
    number < 1 ||
    number === page.value ||
    (number > page.value && !hasNextPage(messages.data.total, number - 1))
  )
    return
  page.value = number
  loadMessages()
}
onMounted(async () => {
  const id = props.id
  await detail.run(
    () => props.current() && props.id === id,
    async (signal) => {
      const result = await getSessionOps(id, signal)
      if (idKey(result?.id) !== id) throw new Error('invalid session')
      return result
    },
    '会话详情读取失败，请关闭后重试。'
  )
  if (props.current() && idKey(detail.data?.id) === id) loadMessages()
})
onBeforeUnmount(clear)
onDeactivated(clear)
</script>
