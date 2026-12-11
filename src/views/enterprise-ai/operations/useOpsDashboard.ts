import type { AiOpsPage, AiOpsPageParam } from '@/api/enterprise-ai/common/operations'
import {
  checkedPage,
  defaultRange,
  hasNextPage,
  PAGE_SIZE,
  useOpsRead,
  useOpsScope,
  type OpsQuery
} from './opsUi'

export const useOpsDashboard = <T>(
  permission: string,
  routeName: string,
  loader: (query: OpsQuery & AiOpsPageParam, signal: AbortSignal) => Promise<AiOpsPage<T>>,
  validate: (row: T) => boolean,
  resetExtra: () => void = () => {},
  loadExtra: (query: OpsQuery, current: () => boolean) => void = () => {},
  closeDetail: () => void = () => {}
) => {
  const list = reactive(useOpsRead<AiOpsPage<T>>())
  const page = ref(1)
  const applied = shallowRef<OpsQuery>({ timeRange: defaultRange() })
  const reset = () => {
    list.clear()
    resetExtra()
    closeDetail()
    page.value = 1
    applied.value = { timeRange: defaultRange() }
  }
  const loadPage = () => {
    closeDetail()
    const query = applied.value
    const number = page.value
    void list.run(
      () => scope.current() && applied.value === query && page.value === number,
      async (signal) =>
        checkedPage(
          await loader({ ...query, pageNo: number, pageSize: PAGE_SIZE }, signal),
          validate
        ),
      '列表读取失败，请重新查询。'
    )
  }
  const reload = () => {
    const query = applied.value
    loadPage()
    loadExtra(query, () => scope.current() && applied.value === query)
  }
  const scope = useOpsScope(permission, routeName, reset, reload)
  const search = (query: OpsQuery) => {
    if (!scope.current()) return
    applied.value = query
    page.value = 1
    reload()
  }
  const changePage = (number: number) => {
    if (
      !scope.current() ||
      !list.data ||
      !Number.isInteger(number) ||
      number < 1 ||
      number === page.value ||
      (number > page.value && !hasNextPage(list.data.total, number - 1))
    )
      return
    page.value = number
    loadPage()
  }
  return { list, page, applied, search, changePage, ...scope }
}
