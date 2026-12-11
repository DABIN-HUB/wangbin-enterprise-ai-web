import dayjs from 'dayjs'
import type {
  AiOpsCount,
  AiOpsPage,
  AiRequestLogQuery,
  AiRequestStatus
} from '@/api/enterprise-ai/common/operations'
import { useUserStoreWithOut } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import { getAccessToken, getCurrentUserId } from '@/utils/auth'
import { CACHE_KEY } from '@/hooks/web/useCache'
import { captureScope, currentScope, idKey, permissionKey, readOwner } from '../workbenchUi'

export const PAGE_SIZE = 20
export const REQUEST_STATUSES = { 10: '处理中', 20: '成功', 30: '失败', 40: '取消' } as const
export const requestStatus = (status: AiRequestStatus) => REQUEST_STATUSES[status] ?? '未知'
export const requestTone = (status: AiRequestStatus) =>
  status === 20 ? 'success' : status === 30 ? 'danger' : status === 10 ? 'warning' : 'info'
export const countKey = (value: unknown): string | undefined => {
  if (typeof value === 'number' && (!Number.isSafeInteger(value) || value < 0)) return
  if (typeof value !== 'string' && typeof value !== 'number') return
  const text = String(value)
  return /^(0|[1-9]\d*)$/.test(text) ? text : undefined
}
export const countText = (value: unknown) => countKey(value) ?? '未知'
export const idText = (value: unknown) => idKey(value) || '-'
export const timeText = (value: unknown) => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(value))
    return value.replace('T', ' ')
  if (typeof value === 'number' && Number.isSafeInteger(value) && dayjs(value).isValid())
    return dayjs(value).format('YYYY-MM-DD HH:mm:ss')
  return '-'
}
export const tokenText = (tokens: unknown, known: unknown, usage: unknown) => {
  const k = countKey(known)
  const u = countKey(usage)
  const n = countKey(tokens)
  const partial = k !== undefined && u !== undefined && BigInt(k) < BigInt(u)
  return `${n === undefined ? '未知' : n + (partial ? '（已知部分）' : '')}；覆盖 ${k ?? '未知'}/${u ?? '未知'}`
}
export const defaultRange = (): [string, string] => [
  dayjs().startOf('day').subtract(6, 'day').format('YYYY-MM-DD HH:mm:ss'),
  dayjs().startOf('day').add(1, 'day').format('YYYY-MM-DD HH:mm:ss')
]
export const validRange = (range: unknown): range is [string, string] => {
  if (!Array.isArray(range) || range.length !== 2) return false
  const [start, end] = range
  if (
    ![start, end].every(
      (v) =>
        typeof v === 'string' &&
        /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v) &&
        dayjs(v).format('YYYY-MM-DD HH:mm:ss') === v
    )
  )
    return false
  const a = Date.parse(start.replace(' ', 'T') + 'Z')
  const b = Date.parse(end.replace(' ', 'T') + 'Z')
  return b > a && b - a <= 93 * 86400000
}
export type OpsKind = 'log' | 'usage' | 'session' | 'feedback' | 'my'
export interface OpsDraft {
  timeRange: [string, string] | null
  agentId: string
  modelId: string
  userId: string
  ownerDeptId: string
  sessionId: string
  requestId: string
  status?: AiRequestStatus
  type?: 'LIKE' | 'DISLIKE'
}
export const defaultDraft = (): OpsDraft => ({
  timeRange: defaultRange(),
  agentId: '',
  modelId: '',
  userId: '',
  ownerDeptId: '',
  sessionId: '',
  requestId: ''
})
export type OpsQuery = AiRequestLogQuery & { type?: 'LIKE' | 'DISLIKE' }
export const querySnapshot = (kind: OpsKind, draft: OpsDraft): OpsQuery => {
  if (!validRange(draft.timeRange))
    throw new Error('请选择有效的时间范围（最多 93 天，结束时间不包含）。')
  const query: OpsQuery = { timeRange: [...draft.timeRange] }
  if (kind === 'my') return query
  const fields = ['agentId', 'userId', 'ownerDeptId'] as const
  for (const field of [
    ...fields,
    ...(kind !== 'feedback' ? (['modelId'] as const) : []),
    ...(kind === 'log' ? (['sessionId'] as const) : [])
  ]) {
    const value = draft[field].trim()
    if (value && !idKey(value)) throw new Error('编号必须为有效的正整数。')
    if (value) query[field] = value
  }
  if (kind === 'log' && draft.requestId.trim()) {
    const value = draft.requestId.trim()
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(value)) throw new Error('请求编号格式不正确。')
    query.requestId = value
  }
  if (
    (kind === 'log' || kind === 'usage') &&
    draft.status != null &&
    Object.hasOwn(REQUEST_STATUSES, draft.status)
  )
    query.status = draft.status
  if (kind === 'feedback' && (draft.type === 'LIKE' || draft.type === 'DISLIKE'))
    query.type = draft.type
  return query
}
export const checkedPage = <T>(page: AiOpsPage<T>, validate: (row: T) => boolean = () => true) => {
  const total = countKey(page?.total)
  if (
    total === undefined ||
    !Array.isArray(page?.list) ||
    page.list.length > PAGE_SIZE ||
    BigInt(total) < BigInt(page.list.length) ||
    !page.list.every(validate)
  )
    throw new Error('invalid page')
  return page
}
export const useOpsRead = <T>() => {
  const owner = readOwner()
  const data = shallowRef<T>()
  const loading = ref(false)
  const error = ref('')
  const clear = () => {
    owner.invalidate()
    data.value = undefined
    loading.value = false
    error.value = ''
  }
  const run = async (
    eligible: () => boolean,
    loader: (signal: AbortSignal) => Promise<T>,
    failure: string
  ) => {
    clear()
    if (!eligible()) return
    const ticket = owner.begin(eligible)
    loading.value = true
    try {
      const result = await loader(ticket.signal)
      if (result == null) throw new Error('missing result')
      if (ticket.current()) data.value = result
    } catch {
      if (ticket.current()) error.value = failure
    } finally {
      if (ticket.latest()) loading.value = false
    }
  }
  return { data, loading, error, clear, run }
}

// Auth/tenant ownership is shared by all read surfaces on a page; their read generations are independent.
export const useOpsScope = (
  permission: string,
  routeName: string,
  reset: () => void,
  load: () => void
) => {
  const route = useRoute()
  const user = useUserStoreWithOut()
  const identityInvalidated = ref(false)
  const permitted = computed(
    () => !identityInvalidated.value && user.getIsSetUser && checkPermi([permission])
  )
  const actorKey = () => JSON.stringify([user.getUser.deptId, [...user.getRoles].sort()])
  let active = false
  let scope = captureScope()
  let actor = actorKey()
  let path = route.fullPath
  const current = () =>
    active &&
    route.name === routeName &&
    route.fullPath === path &&
    permitted.value &&
    !!getAccessToken() &&
    String(getCurrentUserId()) === String(scope.user) &&
    currentScope(scope) &&
    actor === actorKey()
  const refreshContext = () => {
    reset()
    scope = captureScope()
    actor = actorKey()
    path = route.fullPath
    if (current()) load()
  }
  const activate = () => {
    if (active) return
    active = true
    refreshContext()
  }
  const deactivate = () => {
    active = false
    reset()
  }
  const checkStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === CACHE_KEY.USER ||
      event.key === CACHE_KEY.TenantId ||
      event.key === CACHE_KEY.VisitTenantId ||
      (event.key === 'ACCESS_TOKEN' && event.newValue === null)
    ) {
      // Another tab may have changed authorization while this store still holds the old actor.
      identityInvalidated.value = true
      reset()
    } else if (active && !current()) reset()
  }
  const checkFocus = () => {
    if (active && !current()) reset()
  }
  onMounted(() => {
    window.addEventListener('storage', checkStorage)
    window.addEventListener('focus', checkFocus)
    activate()
  })
  onActivated(activate)
  onDeactivated(deactivate)
  onBeforeUnmount(() => {
    window.removeEventListener('storage', checkStorage)
    window.removeEventListener('focus', checkFocus)
    deactivate()
  })
  watch(
    () => [route.fullPath, permissionKey(), user.getUser.id, user.getIsSetUser, actorKey()],
    () => {
      if (!active) return
      reset()
      // User store fields may be assigned together; wait for the final actor before starting a read.
      void nextTick(() => {
        if (active && route.name === routeName) refreshContext()
      })
    },
    { flush: 'sync' }
  )
  return { current, permitted }
}
export const hasNextPage = (total: AiOpsCount, page: number) => {
  const exact = countKey(total)
  return (
    exact !== undefined && BigInt(exact) > BigInt(page) * BigInt(PAGE_SIZE) && page < 2147483647
  )
}
