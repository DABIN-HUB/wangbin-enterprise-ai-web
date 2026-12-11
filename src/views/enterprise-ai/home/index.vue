<template>
  <div class="enterprise-ai-home">
    <header class="home-heading"
      ><div><h1>企业 AI 工作台</h1><p>选择当前有权使用的助手，或继续本人会话。</p></div
      ><el-button @click="refresh">刷新</el-button></header
    >
    <div class="home-columns">
      <el-card shadow="never">
        <template #header><h2>我的助手</h2></template>
        <p v-if="!permitted" class="home-note">当前未开通助手工作台或使用权限。</p>
        <p v-else-if="agentLoading" role="status" class="home-note">正在读取助手…</p>
        <el-alert v-else-if="agentError" :title="agentError" type="error" :closable="false" />
        <div v-else-if="!agents.length">
          <el-empty description="暂无可用助手" :image-size="80" />
          <p class="home-note">请联系管理员核对助手发布状态和使用授权。</p>
        </div>
        <AgentList v-else :agents="agents" @select="openAgent" />
      </el-card>
      <el-card shadow="never">
        <template #header><h2>最近会话</h2></template>
        <p v-if="!permitted" class="home-note">当前无会话使用入口。</p>
        <p v-else-if="recentLoading || agentLoading" role="status" class="home-note"
          >正在读取最近会话…</p
        >
        <el-alert
          v-else-if="recentError || agentError"
          :title="recentError || '助手授权目录不可用，请刷新。'"
          type="error"
          :closable="false"
        />
        <el-empty v-else-if="!recent.length" description="暂无最近会话" :image-size="64" />
        <RecentList v-else :rows="recent" :names="names" @select="openRecent" />
      </el-card>
    </div>
    <MyUsageCard />
    <el-card shadow="never"
      ><template #header><h2>快捷入口</h2></template
      ><QuickEntryList
    /></el-card>
  </div>
</template>
<script setup lang="ts">
import { getMyAgentList, type AiAgentUseVO } from '@/api/enterprise-ai/agent'
import { getMyRecentSessions, type AiSessionMyRespVO } from '@/api/enterprise-ai/session'
import { useUserStoreWithOut } from '@/store/modules/user'
import {
  agentDirectory,
  canUse,
  captureScope,
  currentScope,
  hasSessionRoute,
  idKey,
  permissionKey,
  readOwner,
  SESSION_ROUTE,
  validSession
} from '../workbenchUi'
import AgentList from './components/AgentList.vue'
import RecentList from './components/RecentList.vue'
import QuickEntryList from './components/QuickEntryList.vue'
import MyUsageCard from './components/MyUsageCard.vue'
defineOptions({ name: 'EnterpriseAiHome' })
const router = useRouter()
const route = useRoute()
const user = useUserStoreWithOut()
const permitted = computed(() => canUse() && hasSessionRoute(router))
const agents = ref<AiAgentUseVO[]>([])
const recent = ref<AiSessionMyRespVO[]>([])
const names = computed(() => new Map(agents.value.map((agent) => [idKey(agent.id), agent.name])))
const agentLoading = ref(false)
const recentLoading = ref(false)
const agentError = ref('')
const recentError = ref('')
const agentOwner = readOwner()
const recentOwner = readOwner()
let active = false
let scope = captureScope()
const eligible = () =>
  active && route.name === 'EnterpriseAiHome' && permitted.value && currentScope(scope)
const reset = () => {
  agentOwner.invalidate()
  recentOwner.invalidate()
  agents.value = []
  recent.value = []
  agentLoading.value = false
  recentLoading.value = false
  agentError.value = ''
  recentError.value = ''
}
const refresh = async () => {
  reset()
  scope = captureScope()
  if (!eligible()) return
  const path = route.fullPath
  const a = agentOwner.begin(() => eligible() && route.fullPath === path)
  const r = recentOwner.begin(() => eligible() && route.fullPath === path)
  agentLoading.value = true
  recentLoading.value = true
  const directory = (async () => {
    try {
      const rows = agentDirectory(await getMyAgentList(a.signal))
      if (a.current()) agents.value = rows
    } catch {
      if (a.current()) agentError.value = '助手目录读取失败，请刷新。'
    } finally {
      if (a.latest()) agentLoading.value = false
    }
  })()
  const loadRecent = async () => {
    try {
      const rows = await getMyRecentSessions(6, r.signal)
      if (!r.current()) return
      if (
        !Array.isArray(rows) ||
        rows.length > 6 ||
        !rows.every(
          (row) => validSession(row) && row.accessStatus === 'AVAILABLE' && row.canSend === true
        )
      )
        throw new Error('invalid recent')
      await directory
      if (!r.current()) return
      if (agentError.value || !rows.every((row) => names.value.has(idKey(row.agentId))))
        throw new Error('directory changed')
      recent.value = rows
    } catch {
      if (r.current()) recentError.value = '最近会话读取失败，请刷新。'
    } finally {
      if (r.latest()) recentLoading.value = false
    }
  }
  await Promise.all([directory, loadRecent()])
}
const openAgent = (agent: AiAgentUseVO) => {
  if (eligible() && agents.value.includes(agent))
    void router.push({ name: SESSION_ROUTE, query: { agentId: idKey(agent.id) } })
}
const openRecent = (row: AiSessionMyRespVO) => {
  if (
    eligible() &&
    recent.value.includes(row) &&
    row.accessStatus === 'AVAILABLE' &&
    names.value.has(idKey(row.agentId))
  )
    void router.push({
      name: SESSION_ROUTE,
      query: { agentId: idKey(row.agentId), sessionId: idKey(row.id) }
    })
}
const activate = () => {
  if (!active) {
    active = true
    void refresh()
  }
}
const deactivate = () => {
  active = false
  reset()
}
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
watch(
  () => [route.fullPath, permissionKey(), user.getUser.id, user.getIsSetUser],
  () => {
    if (active) void refresh()
  },
  { flush: 'sync' }
)
</script>
<style scoped>
.enterprise-ai-home {
  display: grid;
  gap: 18px;
  min-width: 0;
  color: var(--el-text-color-primary);
}

.home-heading {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.home-heading h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
}

.home-heading p {
  margin: 6px 0 0;
  color: var(--el-text-color-regular);
}

.home-columns {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(240px, 1fr);
  gap: 16px;
  align-items: start;
}

h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.home-note {
  padding: 12px 0;
  color: var(--el-text-color-secondary);
}

@media (width < 900px) {
  .home-columns {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
