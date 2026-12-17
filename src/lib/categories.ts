import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiGet, apiPost } from './api'

interface Pair { first: number; first_name: string; second: number; second_name: string }
export interface Category extends Pair { audit_status: number; audit_reason: string }
interface CategoryList { categories: Category[]; quota: number; limit: number; category_limit: number }
interface Option extends Pair { sensitive: boolean; remark: string; groups: { name: string; url: string }[][] }
export interface AuditCategory {
  first_class: string; second_class: string; third_class?: string
  first_id: number; second_id: number; third_id?: number
}
const path = (appid: string) => `/authorizers/${encodeURIComponent(appid)}/categories`
const key = (appid: string) => ['authorizers', appid, 'categories']

export function useCategories(appid: string) {
  return useQuery({ queryKey: key(appid), queryFn: () => apiGet<CategoryList>(path(appid)) })
}
export function useCategoryOptions(appid: string, enabled: boolean) {
  return useQuery({ queryKey: [...key(appid), 'options'], enabled, queryFn: () => apiGet<Option[]>(path(appid) + '/options') })
}
export function useAuditCategories(appid: string) {
  return useQuery({ queryKey: [...key(appid), 'audit'], queryFn: () => apiGet<AuditCategory[]>(path(appid) + '/audit') })
}
export function useChangeCategory(appid: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ action, pair, files }: {
      action: 'add' | 'modify' | 'delete'; pair: Pair; files: Record<string, File | undefined>
    }) => {
      const certificates = []
      for (const [key, file] of Object.entries(files)) {
        if (!file) continue
        if (file.size > 2 * 1024 * 1024) throw Error('请上传不超过 2 MB 的图片。')
        const form = new FormData()
        form.set('file', file)
        const result = await apiPost<{ media_id: string }>(path(appid) + '/file', form)
        certificates.push({ key, value: result.media_id })
      }
      return apiPost(path(appid) + '/' + action, { first: pair.first, second: pair.second, certificates })
    },
    onSuccess: () => client.invalidateQueries({ queryKey: key(appid) }),
  })
}
