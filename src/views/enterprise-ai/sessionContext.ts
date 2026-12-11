import { getSessionEpoch, isCurrentSession } from '@/store/modules/user'
import { getTenantId, getVisitTenantId } from '@/utils/auth'

// 页面请求归属同时包含登录会话及框架当前租户；不用于计算资源权限。
export const captureAiSession = () => ({
  epoch: getSessionEpoch(),
  tenantId: getTenantId(),
  visitTenantId: getVisitTenantId()
})

export const isCurrentAiSession = (context: ReturnType<typeof captureAiSession>) =>
  isCurrentSession(context.epoch) &&
  context.tenantId === getTenantId() &&
  context.visitTenantId === getVisitTenantId()
