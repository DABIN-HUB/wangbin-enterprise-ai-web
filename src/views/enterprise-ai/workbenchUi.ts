import type { AiAgentUseVO } from '@/api/enterprise-ai/agent'
import type { AiSessionMyRespVO } from '@/api/enterprise-ai/session'
import { useUserStoreWithOut } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import { captureAiSession, isCurrentAiSession } from './sessionContext'
import type { Router } from 'vue-router'

export const SESSION_ROUTE = 'EnterpriseAiSessionMy'
export const idKey = (value: unknown): string => {
  if (typeof value === 'number' && !Number.isSafeInteger(value)) return ''
  if (typeof value !== 'number' && typeof value !== 'string') return ''
  const key = String(value)
  return /^[1-9]\d{0,18}$/.test(key) && (key.length < 19 || key <= '9223372036854775807') ? key : ''
}
export const revisionKey = (value: unknown) => value === 0 || value === '0' || !!idKey(value)
export const canUse = () =>
  checkPermi(['enterprise-ai:agent:use']) && checkPermi(['enterprise-ai:session:use'])
export const hasSessionRoute = (router: Router) => router.hasRoute(SESSION_ROUTE)
export const agentDirectory = (rows: AiAgentUseVO[]) => {
  if (
    !Array.isArray(rows) ||
    !rows.every(
      (row) => idKey(row?.id) && typeof row.name === 'string' && Array.isArray(row.presetQuestions)
    ) ||
    new Set(rows.map((row) => idKey(row.id))).size !== rows.length
  )
    throw new Error('invalid directory')
  return rows
}
export const validSession = (row: AiSessionMyRespVO) =>
  !!idKey(row?.id) &&
  typeof row.title === 'string' &&
  typeof row.canDelete === 'boolean' &&
  (row.accessStatus === 'RESTRICTED'
    ? row.canSend === false && row.canUpdate === false && row.agentId == null
    : row.accessStatus === 'AVAILABLE' &&
      !!idKey(row.agentId) &&
      revisionKey(row.revision) &&
      typeof row.pinned === 'boolean' &&
      typeof row.canSend === 'boolean' &&
      typeof row.canUpdate === 'boolean')
export const permissionKey = () => JSON.stringify([...useUserStoreWithOut().getPermissions].sort())
export const captureScope = () => ({
  session: captureAiSession(),
  permissions: permissionKey(),
  user: useUserStoreWithOut().getUser.id
})
export const currentScope = (scope: ReturnType<typeof captureScope>) =>
  isCurrentAiSession(scope.session) &&
  scope.permissions === permissionKey() &&
  scope.user === useUserStoreWithOut().getUser.id &&
  useUserStoreWithOut().getIsSetUser

/** Each read surface owns its cancellation and commits only its current intent. */
export const readOwner = () => {
  let generation = 0
  let controller: AbortController | undefined
  const invalidate = () => {
    generation++
    controller?.abort()
    controller = undefined
  }
  const begin = (eligible: () => boolean) => {
    invalidate()
    const ticket = generation
    controller = new AbortController()
    return {
      signal: controller.signal,
      latest: () => ticket === generation,
      current: () => ticket === generation && eligible()
    }
  }
  return { invalidate, begin }
}
export const compareIds = (a: string, b: string) =>
  a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)
