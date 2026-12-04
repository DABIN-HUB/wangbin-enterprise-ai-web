import { onScopeDispose, ref, shallowRef } from 'vue'
import type { OrgRow, OrgType } from '@/api/system/starcore/org'

export const typeLabel = { GROUP: '集团', ENTERPRISE: '企业' } satisfies Record<OrgType, string>

export type DirectoryEdit =
  { kind: 'create'; type: OrgType } | { kind: 'assign' | 'detach' | 'disable'; row: OrgRow }

export const errorText = (error: unknown) =>
  error instanceof Error && error.message ? error.message : '请求未完成，请重新读取。'

// Each server-backed surface owns its response. Never retain directory data across
// failed reads: the failure may mean the account no longer has the delegation.
export function useDirectoryRead<T>(fetchData: () => Promise<T>) {
  const data = shallowRef<T>()
  const loading = ref(false)
  const error = ref('')
  let generation = 0

  function clear() {
    generation++
    data.value = undefined
    error.value = ''
    loading.value = false
  }

  async function load() {
    clear()
    const ticket = generation
    loading.value = true
    try {
      const result = await fetchData()
      if (ticket === generation) data.value = result
    } catch (e) {
      if (ticket === generation) error.value = errorText(e)
    } finally {
      if (ticket === generation) loading.value = false
    }
  }
  onScopeDispose(clear)
  return { data, loading, error, load, clear }
}
