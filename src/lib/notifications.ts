import { createContext } from 'react'
import { z } from 'zod'

import { ApiError, toQuery } from './api'
import { ACCOUNT_TYPE_MP } from './enums'
import type { AuthorizerDetail, NotificationKind, NotificationLists } from './types'

export const NotificationAccount = createContext<AuthorizerDetail | null>(null)
export function isServiceAccount(account: AuthorizerDetail) {
  return account.account_type === ACCOUNT_TYPE_MP && account.service_type === 2 && account.verify_type === 0
}

export type NotificationScope = { tid: string; appid: string; kind: NotificationKind }
const routes = {
  mp_subscribe: 'subscribe-messages',
  oa_subscribe: 'subscription-notices',
  oa_template: 'template-messages',
}

export function notificationPath({ tid, appid, kind }: NotificationScope, path: string, filters = {}) {
  return (
    '/authorizers/' +
    encodeURIComponent(appid) +
    '/' +
    routes[kind] +
    '/' +
    path +
    toQuery({ tenant_id: tid, ...filters })
  )
}

const required = z.string().trim().min(1)
const schemas = {
  templates: z.object({
    template_id: required,
    title: z.string(),
    content: z.string(),
    example: z.string().default(''),
    type: z.int().optional(),
    primary_industry: z.string().optional(),
    deputy_industry: z.string().optional(),
    enums: z.record(z.string(), z.array(z.string()).nullable()).optional(),
  }),
  categories: z.object({ id: z.int(), name: z.string() }),
  'public-templates': z.object({ tid: required, title: z.string(), type: z.int(), category_id: z.int() }),
  keywords: z.object({ kid: z.int(), name: z.string(), rule: z.string(), example: z.string() }),
  targets: z.object({ appid: required, name: z.string(), ownership: required }),
}

export function readList<K extends keyof NotificationLists>(path: K, data: unknown) {
  const result = z.object({ items: z.array(schemas[path]), total: z.int().nonnegative() }).safeParse(data)
  if (!result.success) throw new Error('返回的列表格式异常，请刷新后重试')
  return result.data as { items: NotificationLists[K][]; total: number }
}

// 只有可识别的明确拒绝才允许修改后再次提交。
export function rejected(error: unknown) {
  if (!(error instanceof ApiError) || error.subCode === 50203) return false
  if (error.code === 502) return error.subCode === 50200
  return [400, 401, 403, 404, 409, 429].includes(error.code)
}

export function templateFields(content: string) {
  const fields: { key: string; label: string }[] = []
  for (const line of content.split(/\r?\n/)) {
    if (!line.trim()) continue
    const match = /^([^{}]*?)\s*\{\{([a-zA-Z][a-zA-Z0-9_]*)\.DATA\}\}\s*$/.exec(line)
    if (!match || fields.some((item) => item.key === match[2])) return []
    fields.push({
      key: match[2],
      label:
        match[1]
          .trim()
          .replace(/[:：]$/, '')
          .trim() || match[2],
    })
  }
  return fields
}

export function exampleRows(example: string, labels: string[]): string[] {
  const values = new Map<string, string>()
  for (const line of example.split(/\r?\n/)) {
    const split = line.search(/[:：]/)
    if (split < 1) continue
    const name = line.slice(0, split).trim()
    values.set(name, values.has(name) ? '' : line.slice(split + 1).trim())
  }
  return labels.map(label => labels.indexOf(label) === labels.lastIndexOf(label) ? values.get(label) || '—' : '—')
}
