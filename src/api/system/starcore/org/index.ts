import request from '@/config/axios'

export type OrgType = 'GROUP' | 'ENTERPRISE'

export interface LoginSubject {
  userId: string
  loginTenantId: string
}

export interface OrgRow {
  id: string
  type: OrgType
  name: string
  groupId: string | null
  enabled: boolean
  version: number
}

export type OrgQuery = { pageNo: number; pageSize: number; name?: string } & (
  { type: 'GROUP'; groupId?: never } | { type: 'ENTERPRISE'; groupId?: string }
)

export interface OrgHistoryRow {
  action: 'CREATE' | 'AFFILIATION' | 'DISABLE'
  fromGroupId: string | null
  toGroupId: string | null
  reason: string | null
  changedAt: string
}

export interface CreateOrg {
  type: OrgType
  name: string
}

export interface ChangeAffiliation {
  enterpriseId: string
  groupId: string | null // required: only an explicit null detaches the enterprise
  version: number
  reason: string
}

export interface DisableOrg {
  id: string
  version: number
  reason: string
}

const base = '/system/starcore/org'

export const getSubject = async () => {
  const subject = await request.get<LoginSubject>({ url: `${base}/subject`, silent: true })
  if (
    typeof subject?.userId !== 'string' ||
    !subject.userId ||
    typeof subject.loginTenantId !== 'string' ||
    !subject.loginTenantId
  ) {
    throw new Error('未能确认登录主体。')
  }
  return subject
}

async function readPage<T>(url: string, params: object): Promise<PageResult<T[]>> {
  const page = await request.get<PageResult<T[]>>({ url, params, silent: true })
  if (!Array.isArray(page?.list) || !Number.isSafeInteger(page.total) || page.total < 0) {
    throw new Error('服务端未返回有效的分页数据。')
  }
  return page
}

export const getOrgPage = async (params: OrgQuery) => {
  const page = await readPage<OrgRow>(`${base}/page`, params)
  // Rows are also the only source of mutation targets and versions. Never treat
  // a missing affiliation as null or an unknown enabled flag as a usable row.
  if (
    !page.list.every(
      (row) =>
        row?.type === params.type &&
        typeof row.id === 'string' &&
        row.id &&
        typeof row.name === 'string' &&
        typeof row.enabled === 'boolean' &&
        (row.groupId === null || typeof row.groupId === 'string') &&
        (!params.groupId || row.groupId === params.groupId) &&
        Number.isInteger(row.version) &&
        row.version >= 1
    )
  ) {
    throw new Error('目录数据不完整，请重新读取。')
  }
  return page
}

export const createOrg = (data: CreateOrg) =>
  request.post<string>({ url: `${base}/create`, data, silent: true })

export const changeAffiliation = (data: ChangeAffiliation) =>
  request.put<boolean>({ url: `${base}/affiliation`, data, silent: true })

export const disableOrg = (data: DisableOrg) =>
  request.put<boolean>({ url: `${base}/disable`, data, silent: true })

export const getHistory = (params: { id: string; pageNo: number; pageSize: number }) =>
  readPage<OrgHistoryRow>(`${base}/history`, params)
