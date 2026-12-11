<template>
  <div class="workbench">
    <header class="workbench-heading">
      <div><h1>企业智能问答</h1><p>选择助手，在当前会话中提问并查看回答。</p></div>
      <div class="heading-actions"
        ><el-button @click="refresh">刷新</el-button
        ><el-button v-if="canCleanup" @click="openCleanup">清理不可用会话</el-button></div
      >
    </header>
    <el-alert v-if="actionError" :title="actionError" type="warning" :closable="false" />
    <el-alert v-if="!permitted" title="当前无助手或会话使用权限。" type="info" :closable="false" />
    <div v-else class="workbench-layout">
      <aside class="workbench-rail" aria-label="助手和会话导航">
        <AssistantSelector
          :agents="agents"
          :selected="agentId"
          :loading="directoryLoading"
          @select="selectAgent"
        />
        <p v-if="directoryLoading" role="status" class="muted">正在读取助手…</p>
        <el-alert
          v-else-if="directoryError"
          :title="directoryError"
          type="error"
          :closable="false"
        />
        <p v-else-if="!agents.length" class="muted">暂无可用助手，可清理不可用会话。</p>
        <div class="rail-heading"
          ><h2>我的会话</h2
          ><el-button
            type="primary"
            size="small"
            :disabled="
              !currentAgent || busy || submitting || directoryLoading || listLoading || !!listError
            "
            @click="createSession"
            >新建会话</el-button
          ></div
        >
        <SessionList
          v-if="currentAgent"
          :rows="rows"
          :selected="sessionId"
          :loading="listLoading"
          :error="listError"
          :busy="busy || submitting"
          :page="listPage"
          :page-size="PAGE_SIZE"
          :total="listTotal"
          @select="selectSession"
          @rename="(row) => operate(row, 'rename')"
          @pin="(row) => operate(row, 'pin')"
          @delete="(row) => operate(row, 'delete')"
          @page="changeListPage"
        />
      </aside>
      <main class="workbench-main" aria-label="会话内容">
        <header v-if="currentAgent" class="reading-heading"
          ><el-avatar :size="40">{{ currentAgent.name.slice(0, 1) }}</el-avatar
          ><div
            ><h2>{{ currentAgent.name }}</h2
            ><p v-if="detail">{{ detail.title }}</p
            ><p v-else-if="!sessionId">欢迎使用</p></div
          ></header
        >
        <p v-if="directoryLoading || detailLoading" role="status" class="muted"
          >正在读取当前会话上下文…</p
        >
        <el-alert
          v-else-if="targetError || directoryError || listError"
          :title="targetError || directoryError || listError"
          type="warning"
          :closable="false"
        />
        <el-empty v-else-if="!currentAgent" description="请选择当前可用助手" :image-size="90" />
        <div v-else-if="!sessionId" class="welcome">
          <h2>{{ currentAgent.welcomeMessage || `欢迎使用 ${currentAgent.name}` }}</h2>
          <p v-if="currentAgent.description">{{ currentAgent.description }}</p>
          <section v-if="currentAgent.presetQuestions.length" aria-label="推荐问题"
            ><h3>推荐问题</h3
            ><ul
              ><li v-for="(question, index) in currentAgent.presetQuestions" :key="index">
                <el-button text :disabled="busy || submitting" @click="fillQuestion(question)">{{
                  question
                }}</el-button>
              </li></ul
            ></section
          >
        </div>
        <template v-else-if="detail">
          <p v-if="!detail.canSend" class="muted">当前模型暂不可用，不开放新问答。</p>
          <div class="history-heading"
            ><h3>会话消息</h3><span class="muted">第 {{ historyPage }} 页</span></div
          >
          <p v-if="historyLoading" role="status" class="muted">正在读取历史…</p>
          <el-alert v-else-if="historyError" :title="historyError" type="error" :closable="false" />
          <template v-else>
            <div ref="readingPane" class="message-scroll" @scroll="trackScroll">
              <el-empty
                v-if="!visibleMessages.length && !showLive && !temporaryQuestion"
                description="本页暂无可展示消息"
                :image-size="80"
              />
              <SessionMessageList
                :messages="visibleMessages"
                :assistant-name="currentAgent.name"
                :usage="round.finishedUsage.value"
                :regenerate-id="regenerateId"
                :is-current="isCurrentAnswer"
                @copy="copyAnswer"
                @regenerate="regenerateAnswer"
              />
              <article v-if="temporaryQuestion" class="temporary-question">
                <strong>我（提交中 / 待核对）</strong><p>{{ temporaryQuestion }}</p>
              </article>
              <article v-if="showLive && live" class="live-answer">
                <strong>{{ currentAgent.name }}</strong>
                <p v-if="pending?.kind === 'REGENERATE'" class="muted"
                  >正在重新生成，不会新增用户问题。</p
                >
                <SessionProcessingStages :stages="live.stages" />
                <SessionMessageParts access-status="AVAILABLE" :status="0" :parts="live.parts" />
                <p v-if="live.sources !== undefined" class="muted">{{
                  live.sources.length
                    ? `当前引用 ${live.sources.length} 条`
                    : '本轮暂未获得引用资料'
                }}</p>
                <p v-if="live.usage" class="muted"
                  >输入 Token：{{ live.usage.inputTokens ?? '-' }}；输出 Token：{{
                    live.usage.outputTokens ?? '-'
                  }}；合计：{{ live.usage.totalTokens ?? '-' }}</p
                >
              </article>
            </div>
            <el-pagination
              v-if="historyTotal > PAGE_SIZE"
              class="history-pagination"
              small
              layout="prev, pager, next"
              :current-page="historyPage"
              :page-size="PAGE_SIZE"
              :total="historyTotal"
              :pager-count="5"
              @current-change="changeHistoryPage"
            />
            <p v-if="historyTotal > PAGE_SIZE" class="muted"
              >第 1 页为最新消息；页内按用户轮展示，同轮优先显示当前生效版本。</p
            >
          </template>
        </template>
        <template v-if="composerVisible">
          <div
            v-if="roundNotice || activeRoundId || connected || stopping"
            class="round-actions"
            role="status"
          >
            <span>{{
              roundNotice ||
              (stopping ? '正在核对停止结果…' : connected ? '正在接收回复…' : '本轮尚未结束')
            }}</span>
            <el-button
              v-if="canResume"
              size="small"
              :disabled="busy || submitting"
              @click="continueRound"
              >继续接收</el-button
            >
            <el-button
              v-if="activeRoundId"
              size="small"
              :loading="stopping"
              :disabled="busy || submitting"
              @click="stopRound"
              >停止生成</el-button
            >
          </div>
          <SessionMessageInput
            v-model="draft"
            :disabled="busy || submitting || connected || stopping"
            :can-send="canSubmit"
            @send="submitQuestion"
          >
            <SessionKnowledgeScope
              v-model="selectedScope"
              :options="knowledgeOptions"
              :status="knowledgeStatus"
              :valid="scopeValid"
              :disabled="busy || submitting || connected || stopping"
            />
          </SessionMessageInput>
        </template>
      </main>
    </div>
    <el-dialog
      v-model="cleanupOpen"
      title="清理不可用会话"
      width="min(540px, 92vw)"
      destroy-on-close
      @close="closeCleanup"
    >
      <p class="muted">仅显示本人不可用助手下的会话。不可进入历史；删除不会删除共享知识库。</p>
      <el-button v-if="cleanupError" @click="loadCleanup">重试</el-button>
      <SessionList
        cleanup
        :rows="cleanupRows"
        :loading="cleanupLoading"
        :error="cleanupError"
        :busy="busy"
        :page="cleanupPage"
        :page-size="PAGE_SIZE"
        :total="cleanupTotal"
        empty-text="暂无不可用会话"
        @page="changeCleanupPage"
        @delete="(row) => operate(row, 'delete', true)"
      />
    </el-dialog>
  </div>
</template>
<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { getMyAgentList, type AiAgentUseVO } from '@/api/enterprise-ai/agent'
import {
  createMySession,
  deleteMySession,
  getMySession,
  getMySessionList,
  getMyUnavailableSessionPage,
  updateMySession,
  type AiSessionMyRespVO
} from '@/api/enterprise-ai/session'
import {
  getMySessionMessageList,
  getMyRoundState,
  type AiSessionMessageRespVO,
  type SendReqVO
} from '@/api/enterprise-ai/session/message'
import { getAgentMyKnowledge } from '@/api/enterprise-ai/agent/knowledge'
import type { RetrievableKnowledgeVO } from '@/api/enterprise-ai/knowledge/chunk'
import { useClipboard } from '@vueuse/core'
import { CACHE_KEY } from '@/hooks/web/useCache'
import { useUserStoreWithOut } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import {
  agentDirectory,
  canUse,
  captureScope,
  compareIds,
  currentScope,
  hasSessionRoute,
  idKey,
  permissionKey,
  readOwner,
  SESSION_ROUTE,
  validSession
} from '../../workbenchUi'
import AssistantSelector from '../components/AssistantSelector.vue'
import SessionList from '../SessionList.vue'
import SessionMessageList from '../SessionMessageList.vue'
import SessionMessageInput from '../components/SessionMessageInput.vue'
import SessionKnowledgeScope from '../components/SessionKnowledgeScope.vue'
import SessionProcessingStages from '../components/SessionProcessingStages.vue'
import SessionMessageParts from '../components/SessionMessageParts.vue'
import { useCurrentRound } from '../useCurrentRound'

defineOptions({ name: 'EnterpriseAiSessionMy' })
const PAGE_SIZE = 20
const router = useRouter()
const route = useRoute()
const user = useUserStoreWithOut()
const permitted = computed(() => canUse() && hasSessionRoute(router))
const canCleanup = computed(
  () => checkPermi(['enterprise-ai:session:use']) && hasSessionRoute(router)
)
const agents = ref<AiAgentUseVO[]>([])
const agentId = ref('')
const sessionId = ref('')
const currentAgent = computed(() => agents.value.find((agent) => idKey(agent.id) === agentId.value))
const rows = ref<AiSessionMyRespVO[]>([])
const detail = ref<Extract<AiSessionMyRespVO, { accessStatus: 'AVAILABLE' }>>()
const messages = ref<AiSessionMessageRespVO[]>([])
const listPage = ref(1)
const listTotal = ref(0)
const historyPage = ref(1)
const historyTotal = ref(0)
const directoryLoading = ref(false)
const listLoading = ref(false)
const detailLoading = ref(false)
const historyLoading = ref(false)
const directoryError = ref('')
const listError = ref('')
const targetError = ref('')
const historyError = ref('')
const actionError = ref('')
const busy = ref(false)
const cleanupOpen = ref(false)
const cleanupRows = ref<AiSessionMyRespVO[]>([])
const cleanupPage = ref(1)
const cleanupTotal = ref(0)
const cleanupLoading = ref(false)
const cleanupError = ref('')
const owner = readOwner()
const cleanupOwner = readOwner()
let active = false
let scope = captureScope()
let intent = 0
let confirming = false
let viewPath = ''
let contextEpoch = 0
let boundAgent = ''
const actorKey = () => JSON.stringify([user.getUser.deptId, [...user.getRoles].sort()])
let boundActor = actorKey()
const draft = ref('')
const selectedScope = ref<string[] | null>(null)
const knowledgeStatus = ref<'idle' | 'loading' | 'ready' | 'error' | 'denied'>('idle')
const knowledgeOptions = ref<RetrievableKnowledgeVO[]>([])
const submitting = ref(false)
const readingPane = ref<HTMLElement>()
const followBottom = ref(true)
const round = useCurrentRound(async () => {
  historyPage.value = 1
  await refresh()
})
const {
  live,
  pending,
  connected,
  stopping,
  notice: roundNotice,
  activeId: activeRoundId,
  canResume
} = round
const composerVisible = computed(
  () =>
    !!currentAgent.value &&
    !directoryLoading.value &&
    !detailLoading.value &&
    !listLoading.value &&
    !historyLoading.value &&
    !directoryError.value &&
    !listError.value &&
    !targetError.value &&
    !historyError.value &&
    (!sessionId.value || !!detail.value)
)
const scopeValid = computed(
  () =>
    selectedScope.value === null ||
    selectedScope.value.length === 0 ||
    (knowledgeStatus.value === 'ready' &&
      selectedScope.value.length <= 100 &&
      new Set(selectedScope.value).size === selectedScope.value.length &&
      selectedScope.value.every((id) => knowledgeOptions.value.some((row) => idKey(row.id) === id)))
)
const canSubmit = computed(
  () =>
    composerVisible.value &&
    scopeValid.value &&
    !busy.value &&
    !submitting.value &&
    (!sessionId.value || (detail.value?.canSend === true && round.canSend.value))
)
const regenerateId = computed(() =>
  composerVisible.value && detail.value?.canSend && !busy.value && !submitting.value
    ? round.regenerateId.value
    : ''
)
const showLive = computed(
  () =>
    historyPage.value === 1 &&
    !!live.value?.messageId &&
    (connected.value || !!round.state.value) &&
    (live.value.cursor !== '0' ||
      !messages.value.some((item) => idKey(item.id) === live.value?.messageId))
)
const visibleMessages = computed(() =>
  messages.value.filter(
    (item) => !(showLive.value && live.value?.messageId && idKey(item.id) === live.value.messageId)
  )
)
const temporaryQuestion = computed(() =>
  historyPage.value === 1 &&
  pending.value?.kind === 'SEND' &&
  pending.value?.question &&
  !pending.value.userMessageId &&
  !messages.value.some(
    (item) =>
      item.role === 'ASSISTANT' &&
      idKey(item.id) === pending.value?.messageId &&
      messages.value.some(
        (parent) => parent.role === 'USER' && idKey(parent.id) === idKey(item.parentMessageId)
      )
  )
    ? pending.value.question
    : ''
)
const fillQuestion = (question: string) => {
  if (
    composerVisible.value &&
    !busy.value &&
    !submitting.value &&
    typeof question === 'string' &&
    question.length <= 16000
  )
    draft.value = question
}
const trackScroll = () => {
  const pane = readingPane.value
  if (pane) followBottom.value = pane.scrollHeight - pane.scrollTop - pane.clientHeight <= 48
}
watch(
  [visibleMessages, live, pending],
  async () => {
    if (!followBottom.value) return
    await nextTick()
    const pane = readingPane.value
    if (pane && followBottom.value) pane.scrollTop = pane.scrollHeight
  },
  { deep: true, flush: 'post' }
)
let handoff:
  | {
      agent: string
      session: string
      path: string
      scope: ReturnType<typeof captureScope>
      actor: string
      question: string
      knowledge: string[] | null
    }
  | undefined
const inScope = () =>
  active && route.name === SESSION_ROUTE && currentScope(scope) && boundActor === actorKey()
const eligible = () => inScope() && permitted.value
const cleanupEligible = () => inScope() && canCleanup.value
const clearView = (preserveRound = false) => {
  copyOwner.invalidate()
  if (preserveRound) round.pause()
  else {
    contextEpoch++
    boundAgent = ''
    round.reset()
    draft.value = ''
    selectedScope.value = null
    submitting.value = false
    followBottom.value = true
  }
  knowledgeOptions.value = []
  knowledgeStatus.value = 'idle'
  if (confirming) ElMessageBox.close()
  intent++
  owner.invalidate()
  agents.value = []
  agentId.value = ''
  sessionId.value = ''
  rows.value = []
  detail.value = undefined
  messages.value = []
  listTotal.value = 0
  historyTotal.value = 0
  directoryLoading.value = false
  listLoading.value = false
  detailLoading.value = false
  historyLoading.value = false
  directoryError.value = ''
  listError.value = ''
  targetError.value = ''
  historyError.value = ''
}
const clearCleanup = () => {
  cleanupOwner.invalidate()
  cleanupRows.value = []
  cleanupTotal.value = 0
  cleanupLoading.value = false
  cleanupError.value = ''
}
const closeCleanup = () => {
  cleanupOpen.value = false
  clearCleanup()
  if (confirming) ElMessageBox.close()
}
const validPage = <T,>(page: { list: T[]; total: number }) =>
  Array.isArray(page?.list) &&
  Number.isSafeInteger(page.total) &&
  page.total >= page.list.length &&
  page.list.length <= PAGE_SIZE
const matching = (row: AiSessionMyRespVO, agent: string) =>
  validSession(row) && row.accessStatus === 'AVAILABLE' && idKey(row.agentId) === agent
const refresh = async () => {
  const sameContext =
    viewPath === route.fullPath && currentScope(scope) && boundActor === actorKey()
  const previousAgent = boundAgent
  clearView(sameContext)
  if (!sameContext) closeCleanup()
  if (
    handoff &&
    (!currentScope(handoff.scope) ||
      route.fullPath !== handoff.path ||
      handoff.actor !== actorKey())
  )
    handoff = undefined
  viewPath = route.fullPath
  scope = captureScope()
  boundActor = actorKey()
  if (!eligible()) return
  const path = route.fullPath
  const read = owner.begin(() => eligible() && route.fullPath === path)
  const requestedAgent = route.query.agentId === undefined ? undefined : idKey(route.query.agentId)
  const requestedSession =
    route.query.sessionId === undefined ? undefined : idKey(route.query.sessionId)
  directoryLoading.value = true
  let stage: 'directory' | 'detail' | 'list' | 'history' = 'directory'
  try {
    const directory = agentDirectory(await getMyAgentList(read.signal))
    if (!read.current()) return
    agents.value = directory
    directoryLoading.value = false
    stage = 'detail'
    if (requestedAgent === '' || requestedSession === '') {
      targetError.value = '会话或助手定位无效，请重新选择。'
      return
    }
    let selected = requestedAgent
    let target: AiSessionMyRespVO | undefined
    if (requestedSession !== undefined) {
      sessionId.value = requestedSession
      if (selected && !directory.some((agent) => idKey(agent.id) === selected)) {
        targetError.value = '指定助手不可用，请重新选择或清理旧会话。'
        return
      }
      detailLoading.value = true
      target = await getMySession(requestedSession, read.signal)
      if (!read.current()) return
      detailLoading.value = false
      if (
        !validSession(target) ||
        idKey(target.id) !== requestedSession ||
        target.accessStatus !== 'AVAILABLE' ||
        (selected && idKey(target.agentId) !== selected)
      ) {
        targetError.value = '指定会话不可用或不属于当前助手。'
        return
      }
      selected = idKey(target.agentId)
      if (target.canSend !== true) {
        agents.value = directory.filter((agent) => idKey(agent.id) !== selected)
        targetError.value = '指定会话的助手暂不可用，可通过清理入口查看安全会话信息。'
        return
      }
    }
    if (selected === undefined) selected = directory[0] ? idKey(directory[0].id) : ''
    if (!selected) return
    if (!directory.some((agent) => idKey(agent.id) === selected)) {
      targetError.value = '指定助手不可用，请重新选择或清理旧会话。'
      return
    }
    if (sameContext && previousAgent && previousAgent !== selected) {
      contextEpoch++
      round.reset()
      draft.value = ''
      selectedScope.value = null
      submitting.value = false
    }
    agentId.value = selected
    boundAgent = selected
    stage = 'list'
    listLoading.value = true
    let page = await getMySessionList(
      { agentId: selected, pageNo: listPage.value, pageSize: PAGE_SIZE },
      read.signal
    )
    if (!read.current()) return
    if (!validPage(page)) throw new Error('invalid page')
    const lastPage = Math.max(1, Math.ceil(page.total / PAGE_SIZE))
    if (listPage.value > lastPage) {
      listPage.value = lastPage
      page = await getMySessionList(
        { agentId: selected, pageNo: lastPage, pageSize: PAGE_SIZE },
        read.signal
      )
      if (!read.current()) return
    }
    if (
      !validPage(page) ||
      !page.list.every((row) => matching(row, selected!) && row.canSend === true)
    ) {
      agents.value = []
      agentId.value = ''
      throw new Error('directory changed')
    }
    rows.value = page.list
    listTotal.value = page.total
    listLoading.value = false
    if (checkPermi(['enterprise-ai:knowledge:retrieve'])) {
      knowledgeStatus.value = 'loading'
      try {
        const options = await getAgentMyKnowledge(selected, read.signal)
        if (!read.current()) return
        if (
          !Array.isArray(options) ||
          !options.every(
            (row) =>
              idKey(row?.id) &&
              typeof row.name === 'string' &&
              Number.isSafeInteger(row.topK) &&
              row.topK > 0 &&
              row.topK <= 100 &&
              typeof row.hasReadyDocuments === 'boolean'
          ) ||
          new Set(options.map((row) => idKey(row.id))).size !== options.length
        )
          throw new Error('invalid knowledge directory')
        knowledgeOptions.value = options
        knowledgeStatus.value = 'ready'
      } catch {
        if (!read.current()) return
        knowledgeStatus.value = 'error'
      }
    } else knowledgeStatus.value = 'denied'
    if (!target || target.accessStatus !== 'AVAILABLE') return
    detail.value = target
    stage = 'history'
    historyLoading.value = true
    const roundState = await getMyRoundState(
      requestedSession!,
      round.pending.value?.key,
      read.signal
    )
    if (!read.current()) return
    round.validate(roundState, requestedSession!)
    const history = await getMySessionMessageList(
      { sessionId: requestedSession!, pageNo: historyPage.value, pageSize: PAGE_SIZE },
      read.signal
    )
    if (!read.current()) return
    if (
      !validPage(history) ||
      !history.list.every(
        (item) =>
          idKey(item.id) &&
          idKey(item.sessionId) === requestedSession &&
          (item.role === 'USER' || item.role === 'ASSISTANT') &&
          [0, 1, 2, 3].includes(item.status) &&
          (item.accessStatus === 'RESTRICTED' ||
            (item.accessStatus === 'AVAILABLE' && Array.isArray(item.parts)))
      )
    )
      throw new Error('invalid history')
    // Keep every attempt on the bounded page, with the effective answer first within its parent round.
    messages.value = [...history.list].sort((a, b) => {
      const group = (item: AiSessionMessageRespVO) =>
        (item.role === 'ASSISTANT' && idKey(item.parentMessageId)) || idKey(item.id)
      return (
        compareIds(group(a), group(b)) ||
        Number(b.role === 'USER') - Number(a.role === 'USER') ||
        Number(b.activeAnswer === true) - Number(a.activeAnswer === true) ||
        compareIds(idKey(a.id), idKey(b.id))
      )
    })
    historyTotal.value = history.total
    round.reconcile(roundState, history.list)
    if (
      handoff &&
      handoff.path === path &&
      handoff.session === requestedSession &&
      handoff.agent === selected &&
      handoff.actor === actorKey() &&
      currentScope(handoff.scope)
    ) {
      const submission = handoff
      handoff = undefined
      draft.value = submission.question
      selectedScope.value = submission.knowledge
      if (round.canSend.value && scopeValid.value && read.current())
        startSend(submission.question, submission.knowledge)
      else actionError.value = '会话已创建，但当前范围或发送状态无法确认，请核对后明确发送。'
    }
  } catch {
    if (!read.current()) return
    if (stage === 'directory') directoryError.value = '助手目录读取失败，请刷新。'
    else if (stage === 'detail') targetError.value = '指定会话不可用或读取失败，请重新选择。'
    else if (stage === 'list') {
      listError.value = '会话目录读取失败或授权已变化，请刷新。'
      detail.value = undefined
    } else {
      detail.value = undefined
      messages.value = []
      historyTotal.value = 0
      rows.value = []
      listTotal.value = 0
      agents.value = []
      agentId.value = ''
      historyError.value = '历史读取失败或授权已变化，请刷新。'
      targetError.value = historyError.value
    }
  } finally {
    if (read.latest()) {
      if (!read.current()) {
        handoff = undefined
        clearView()
        closeCleanup()
      } else if (
        directoryError.value ||
        targetError.value ||
        listError.value ||
        historyError.value ||
        !currentAgent.value
      ) {
        round.clearPrivate()
        draft.value = ''
        selectedScope.value = null
        knowledgeOptions.value = []
        knowledgeStatus.value = 'idle'
        handoff = undefined
      }
      directoryLoading.value = false
      listLoading.value = false
      detailLoading.value = false
      historyLoading.value = false
    }
  }
}
const captureRoundContext = () => {
  const path = route.fullPath
  const epoch = contextEpoch
  const captured = captureScope()
  return () =>
    eligible() && currentScope(captured) && route.fullPath === path && contextEpoch === epoch
}
const startSend = (question: string, knowledge: string[] | null) => {
  if (!sessionId.value || !detail.value?.canSend || !round.canSend.value || !eligible()) return
  let clientRequestId: string
  try {
    clientRequestId = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
      byte.toString(16).padStart(2, '0')
    ).join('')
  } catch {
    actionError.value = '无法生成安全请求标识，未发送问题。'
    return
  }
  const req: SendReqVO = {
    sessionId: sessionId.value,
    content: question,
    clientRequestId,
    scopeKnowledgeIds: knowledge
  }
  draft.value = ''
  historyPage.value = 1
  followBottom.value = true
  round.send(req, captureRoundContext())
}
const submitQuestion = async () => {
  if (!canSubmit.value || !eligible() || !draft.value.trim() || draft.value.length > 16000) return
  const question = draft.value
  const knowledge = selectedScope.value === null ? null : [...selectedScope.value]
  const agent = agentId.value
  const session = sessionId.value
  const current = captureRoundContext()
  const submittedEpoch = contextEpoch
  submitting.value = true
  actionError.value = ''
  try {
    historyPage.value = 1
    await refresh()
    if (
      !current() ||
      agentId.value !== agent ||
      sessionId.value !== session ||
      !composerVisible.value ||
      !scopeValid.value
    )
      return
    if (session) {
      if (!round.canSend.value) return
      startSend(question, knowledge)
      return
    }
    const id = idKey(await createMySession({ agentId: agent }))
    if (!current() || agentId.value !== agent || sessionId.value) return
    if (!id) throw new Error('invalid create receipt')
    const target = { name: SESSION_ROUTE, query: { agentId: agent, sessionId: id } }
    handoff = {
      agent,
      session: id,
      path: router.resolve(target).fullPath,
      scope: captureScope(),
      actor: actorKey(),
      question,
      knowledge
    }
    await router.push(target)
    if (handoff && route.fullPath !== handoff.path) {
      handoff = undefined
      actionError.value = '会话已创建，但未进入新会话，未发送问题。请刷新目录。'
    }
  } catch {
    if (current()) {
      handoff = undefined
      actionError.value = '会话创建或提交前核对未完成，请刷新确认，不要直接重复创建。'
    }
  } finally {
    if (submittedEpoch === contextEpoch) submitting.value = false
  }
}
const continueRound = () => {
  if (composerVisible.value && !busy.value && !submitting.value && eligible()) {
    if (historyPage.value !== 1) {
      const current = captureRoundContext()
      const message = idKey(round.state.value?.activeMessageId)
      historyPage.value = 1
      void refresh().then(() => {
        if (
          current() &&
          composerVisible.value &&
          round.canResume.value &&
          idKey(round.state.value?.activeMessageId) === message
        )
          round.resume(sessionId.value, current)
      })
    } else round.resume(sessionId.value, captureRoundContext())
  }
}
const stopRound = () => {
  if (composerVisible.value && !busy.value && !submitting.value && eligible())
    void round.stop(sessionId.value, captureRoundContext())
}
const isCurrentAnswer = (item: AiSessionMessageRespVO) =>
  eligible() &&
  composerVisible.value &&
  messages.value.includes(item) &&
  idKey(item.sessionId) === sessionId.value &&
  item.role === 'ASSISTANT' &&
  item.accessStatus === 'AVAILABLE' &&
  item.status !== 0

const regenerateAnswer = async (item: AiSessionMessageRespVO) => {
  const message = idKey(item.id)
  const parent = idKey(item.parentMessageId)
  const session = sessionId.value
  if (
    !eligible() ||
    !message ||
    !parent ||
    !session ||
    !messages.value.includes(item) ||
    item.role !== 'ASSISTANT' ||
    item.status === 0 ||
    idKey(item.sessionId) !== session ||
    regenerateId.value !== message
  )
    return
  const current = captureRoundContext()
  const submittedEpoch = contextEpoch
  submitting.value = true
  actionError.value = ''
  try {
    historyPage.value = 1
    await refresh()
    if (!current() || sessionId.value !== session || !composerVisible.value) return
    if (
      !detail.value?.canSend ||
      round.regenerateId.value !== message ||
      !messages.value.some(
        (row) =>
          idKey(row.id) === message &&
          row.role === 'ASSISTANT' &&
          row.status !== 0 &&
          idKey(row.parentMessageId) === parent
      )
    ) {
      actionError.value = '当前重新生成资格已变化，请核对最新会话记录。'
      return
    }
    const clientRequestId = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
      byte.toString(16).padStart(2, '0')
    ).join('')
    followBottom.value = true
    round.regenerate({ sessionId: session, messageId: message, clientRequestId }, parent, current)
  } catch {
    if (current()) actionError.value = '重新生成提交前核对未完成，请刷新。'
  } finally {
    if (submittedEpoch === contextEpoch) submitting.value = false
  }
}
const { copy } = useClipboard({ legacy: true })
const copyOwner = readOwner()
const copyAnswer = async (item: AiSessionMessageRespVO) => {
  if (
    !eligible() ||
    !composerVisible.value ||
    item.role !== 'ASSISTANT' ||
    item.accessStatus !== 'AVAILABLE' ||
    item.status === 0 ||
    !messages.value.includes(item)
  )
    return
  const session = sessionId.value
  const page = historyPage.value
  const current = captureRoundContext()
  const read = copyOwner.begin(
    () =>
      current() &&
      sessionId.value === session &&
      historyPage.value === page &&
      messages.value.includes(item)
  )
  try {
    const result = await getMySessionMessageList(
      { sessionId: session, pageNo: page, pageSize: PAGE_SIZE },
      read.signal
    )
    if (!read.current()) return
    const refreshed = result.list.find(
      (row) =>
        idKey(row.id) === idKey(item.id) &&
        idKey(row.sessionId) === session &&
        row.role === 'ASSISTANT'
    )
    if (
      !validPage(result) ||
      !refreshed ||
      refreshed.accessStatus !== 'AVAILABLE' ||
      refreshed.status === 0 ||
      !Array.isArray(refreshed.parts)
    )
      throw new Error('copy authorization unavailable')
    const text = refreshed.parts
      .filter((part) => part.partType === 'text' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('\n')
    if (text && read.current()) await copy(text)
  } catch {
    if (read.current()) {
      messages.value = []
      round.clearPrivate()
      actionError.value = '无法确认当前回答的复制权限，请刷新核对。'
      await refresh()
    }
  }
}
const navigate = async (agent: string, session?: string) => {
  if (!eligible() || !idKey(agent)) return
  const target = {
    name: SESSION_ROUTE,
    query: { agentId: agent, ...(session ? { sessionId: session } : {}) }
  }
  if (router.resolve(target).fullPath === route.fullPath) {
    await refresh()
    return
  }
  handoff = undefined
  clearView()
  try {
    await router.push(target)
  } finally {
    if (
      eligible() &&
      !directoryLoading.value &&
      !agents.value.length &&
      route.fullPath !== router.resolve(target).fullPath
    )
      void refresh()
  }
}
const selectAgent = (id: string) => {
  if (eligible() && agents.value.some((agent) => idKey(agent.id) === id)) void navigate(id)
}
const selectSession = (row: AiSessionMyRespVO) => {
  if (eligible() && rows.value.includes(row) && matching(row, agentId.value))
    void navigate(agentId.value, idKey(row.id))
}
const changeListPage = (page: number) => {
  if (eligible() && page !== listPage.value) {
    listPage.value = page
    void refresh()
  }
}
const changeHistoryPage = (page: number) => {
  if (eligible() && page !== historyPage.value) {
    historyPage.value = page
    void refresh()
  }
}
const loadCleanup = async () => {
  clearCleanup()
  if (!cleanupEligible() || !cleanupOpen.value) return
  const path = route.fullPath
  const requestScope = captureScope()
  const read = cleanupOwner.begin(
    () =>
      cleanupEligible() &&
      currentScope(requestScope) &&
      cleanupOpen.value &&
      route.fullPath === path
  )
  cleanupLoading.value = true
  try {
    let page = await getMyUnavailableSessionPage(
      { pageNo: cleanupPage.value, pageSize: PAGE_SIZE },
      read.signal
    )
    if (!read.current()) return
    if (!validPage(page)) throw new Error('invalid cleanup')
    const lastPage = Math.max(1, Math.ceil(page.total / PAGE_SIZE))
    if (cleanupPage.value > lastPage) {
      cleanupPage.value = lastPage
      page = await getMyUnavailableSessionPage(
        { pageNo: lastPage, pageSize: PAGE_SIZE },
        read.signal
      )
      if (!read.current()) return
    }
    if (!validPage(page) || !page.list.every((row) => validSession(row) && row.canSend === false))
      throw new Error('invalid cleanup')
    cleanupRows.value = page.list
    cleanupTotal.value = page.total
  } catch {
    if (read.current()) cleanupError.value = '不可用会话读取失败，请重试。'
  } finally {
    if (read.latest()) cleanupLoading.value = false
  }
}
const openCleanup = () => {
  if (cleanupEligible()) {
    cleanupPage.value = 1
    cleanupOpen.value = true
    void loadCleanup()
  }
}
const changeCleanupPage = (page: number) => {
  if (cleanupEligible() && cleanupOpen.value) {
    cleanupPage.value = page
    void loadCleanup()
  }
}
const createSession = async () => {
  if (
    submitting.value ||
    !eligible() ||
    !currentAgent.value ||
    busy.value ||
    listLoading.value ||
    listError.value
  )
    return
  const targetAgent = agentId.value
  const targetIntent = intent
  const targetScope = captureScope()
  const path = route.fullPath
  const current = () =>
    eligible() && currentScope(targetScope) && targetIntent === intent && route.fullPath === path
  busy.value = true
  actionError.value = ''
  try {
    const id = idKey(await createMySession({ agentId: targetAgent }))
    if (!current()) return
    if (!id) throw new Error('invalid create receipt')
    await navigate(targetAgent, id)
  } catch {
    if (current()) {
      actionError.value = '新建结果未确认，请刷新会话目录后再操作。'
      await refresh()
    }
  } finally {
    busy.value = false
  }
}
const operate = async (
  row: AiSessionMyRespVO,
  operation: 'rename' | 'pin' | 'delete',
  cleanup = false
) => {
  const allowed = () =>
    (cleanup ? cleanupEligible() : eligible()) &&
    (cleanup
      ? cleanupOpen.value && cleanupRows.value.includes(row)
      : rows.value.includes(row) && matching(row, agentId.value)) &&
    (operation === 'delete'
      ? row.canDelete === true
      : !cleanup && row.accessStatus === 'AVAILABLE' && row.canUpdate === true)
  if (!allowed() || busy.value || submitting.value) return
  const target = { id: idKey(row.id), revision: row.revision, pinned: row.pinned, title: row.title }
  const targetAgent = agentId.value
  const targetSession = sessionId.value
  const targetIntent = intent
  const targetScope = captureScope()
  const path = route.fullPath
  const current = () =>
    (cleanup ? cleanupEligible() : eligible()) &&
    currentScope(targetScope) &&
    targetIntent === intent &&
    route.fullPath === path
  busy.value = true
  actionError.value = ''
  let title = ''
  confirming = operation !== 'pin'
  try {
    if (operation === 'delete')
      await ElMessageBox.confirm(
        `删除「${target.title}」？将从本人会话目录移除，不删除共享知识库。`,
        '删除会话',
        { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' }
      )
    else if (operation === 'rename') {
      const result = await ElMessageBox.prompt('输入新的会话标题（1—50 字符）', '重命名会话', {
        inputValue: target.title,
        inputValidator: (value) =>
          (!!value?.trim() &&
            value.trim().length <= 50 &&
            !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value.trim())) ||
          '请输入有效标题'
      })
      title = result.value.trim()
    }
  } catch {
    busy.value = false
    return
  } finally {
    confirming = false
  }
  try {
    if (!current() || !allowed()) return
    const receipt =
      operation === 'delete'
        ? await deleteMySession(target.id)
        : operation === 'rename'
          ? await updateMySession({ id: target.id, revision: target.revision!, title })
          : await updateMySession({
              id: target.id,
              revision: target.revision!,
              pinned: !target.pinned
            })
    if (!current()) return
    if (receipt !== true) throw new Error('unknown receipt')
    ElMessage.success(
      operation === 'delete'
        ? '会话已删除'
        : operation === 'rename'
          ? '标题已更新'
          : '置顶状态已更新'
    )
    if (cleanup && cleanupOpen.value) await loadCleanup()
    if (!current()) return
    if (operation === 'delete' && target.id === targetSession && targetAgent)
      await navigate(targetAgent)
    else await refresh()
  } catch {
    if (current()) {
      actionError.value = '操作结果未确认，请核对重新读取的会话状态，勿直接重试。'
      if (cleanup && cleanupOpen.value) await loadCleanup()
      if (current()) await refresh()
    }
  } finally {
    busy.value = false
  }
}
const activate = () => {
  if (!active) {
    active = true
    window.addEventListener('storage', storageChanged)
    window.addEventListener('focus', checkIdentity)
    void refresh()
  }
}
const checkIdentity = () => {
  if (active && (!currentScope(scope) || boundActor !== actorKey())) {
    handoff = undefined
    void refresh()
  }
}
const storageChanged = (event: StorageEvent) => {
  if (
    event.key === null ||
    event.key === CACHE_KEY.USER ||
    event.key === CACHE_KEY.TenantId ||
    event.key === CACHE_KEY.VisitTenantId ||
    event.key === 'ACCESS_TOKEN'
  ) {
    if (event.key === null || (event.key === 'ACCESS_TOKEN' && event.newValue === null)) {
      handoff = undefined
      viewPath = ''
      clearView()
      closeCleanup()
    } else checkIdentity()
  }
}
const deactivate = () => {
  active = false
  window.removeEventListener('storage', storageChanged)
  window.removeEventListener('focus', checkIdentity)
  handoff = undefined
  viewPath = ''
  clearView()
  closeCleanup()
  actionError.value = ''
}
onMounted(activate)
onActivated(activate)
onDeactivated(deactivate)
onBeforeUnmount(deactivate)
watch(
  () => [route.fullPath, permissionKey(), user.getUser.id, user.getIsSetUser, actorKey()],
  () => {
    if (!active) return
    listPage.value = 1
    historyPage.value = 1
    actionError.value = ''
    closeCleanup()
    void refresh()
  },
  { flush: 'sync' }
)
</script>
<style scoped>
.workbench {
  display: grid;
  gap: 16px;
  min-width: 0;
  color: var(--el-text-color-primary);
}

.workbench-heading {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.workbench-heading h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}

.workbench-heading p {
  margin: 5px 0 0;
  color: var(--el-text-color-secondary);
}

.heading-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.heading-actions :deep(.el-button) {
  margin-left: 0;
}

.workbench-layout {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.workbench-rail,
.workbench-main {
  min-width: 0;
  padding: 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
  border-radius: 8px;
}

.workbench-rail {
  display: grid;
  gap: 12px;
}

.rail-heading,
.history-heading {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

h2,
h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.reading-heading {
  display: flex;
  gap: 12px;
  align-items: center;
  padding-bottom: 14px;
  margin-bottom: 18px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.reading-heading div {
  min-width: 0;
  overflow-wrap: anywhere;
}

.reading-heading p {
  margin: 5px 0 0;
  color: var(--el-text-color-secondary);
}

.welcome {
  max-width: 670px;
  padding: 18px 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.welcome h2 {
  font-size: 20px;
  line-height: 1.6;
}

.welcome p {
  line-height: 1.7;
}

.welcome section {
  margin-top: 22px;
}

.welcome ul {
  display: grid;
  gap: 8px;
  padding: 0;
  list-style: none;
}

.welcome li {
  padding: 10px 12px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.muted {
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.history-heading {
  margin-bottom: 12px;
}

.history-pagination {
  justify-content: center;
  margin-top: 16px;
}

.message-scroll {
  max-height: 56vh;
  min-height: 120px;
  overflow-y: auto;
  overflow-anchor: none;
}

.temporary-question,
.live-answer {
  padding: 14px;
  margin-top: 12px;
  overflow-wrap: anywhere;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.temporary-question {
  width: fit-content;
  max-width: 90%;
  margin-left: auto;
  white-space: pre-wrap;
  background: var(--el-fill-color-light);
}

.round-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 10px 0;
  margin-top: 12px;
  font-size: 13px;
  border-top: 1px solid var(--el-border-color-lighter);
}

@media (width < 900px) {
  .workbench-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .workbench-rail {
    max-height: 480px;
    overflow-y: auto;
  }
}
</style>
