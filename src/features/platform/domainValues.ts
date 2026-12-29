import type { ComponentDomains, DomainKind, DomainPublishInput } from '@/lib/types'

export const domainKinds = ['server', 'business'] as const
export const domainNames = { server: '服务器域名', business: '业务域名' }
export const domainLimits = { server: 1000, business: 300 }

export function parseDomains(text: string) {
  return [...new Set(text.toLowerCase().split(/[;；\s]+/).filter(Boolean))]
}

export function parseComponentDomains(kind: DomainKind, text: string) {
  const scheme = kind === 'server' ? /^(https|wss):\/\// : /^https:\/\//
  return [...new Set(parseDomains(text).map(value => value.replace(scheme, '').replace(/\/$/, '')))]
}

// 服务商存裸域名，只有服务器域名允许显式端口。
export function validDomain(kind: DomainKind, value: string) {
  const [host, port, extra] = value.split(':')
  if (!host || host.length > 253 || extra !== undefined) return false
  if (port !== undefined && (kind === 'business' || !/^\d+$/.test(port) || +port < 1 || +port > 65535)) return false
  const labels = host.split('.')
  return labels.length >= 2 && !/^\d+$/.test(labels[labels.length - 1])
    && labels.every(label => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
}

export function domainUnion(snapshot: ComponentDomains) {
  return [...new Set([...(snapshot.testing ?? []), ...(snapshot.published ?? [])])]
}

export function difference(before: string[], after: string[]) {
  const from = new Set(before)
  const to = new Set(after)
  return { added: [...to].filter(x => !from.has(x)), removed: [...from].filter(x => !to.has(x)) }
}

export function versionDiff({ testing, published }: ComponentDomains) {
  return testing && published ? difference(published, testing) : null
}

export function publishPreview(server?: ComponentDomains, business?: ComponentDomains) {
  if (!server || !business) return { reason: '' }
  const snapshots = {} as DomainPublishInput
  let pending = false
  for (const kind of domainKinds) {
    const { testing, published } = kind === 'server' ? server : business
    if (!testing || !published) return { reason: `${domainNames[kind]}：微信未返回${!testing ? '测试版' : '全网发布版'}，请刷新核对后再发布。` }
    if (!testing.length && published.length) return { reason: `${domainNames[kind]}测试版列表为空，清空全网域名请使用批量移除。` }
    snapshots[kind] = { testing, published }
    const diff = difference(published, testing)
    pending ||= !!(diff.added.length || diff.removed.length)
  }
  return { reason: '', snapshots: pending ? snapshots : undefined }
}
