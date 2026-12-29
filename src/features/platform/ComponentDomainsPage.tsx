import { Globe, Plus, RotateCw, Search, Server, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'

import { CopyButton } from '@/components/CopyButton'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useComponentDomains } from '@/lib/queries'
import type { ComponentDomainChange, ComponentDomains, DomainKind, DomainPublishInput } from '@/lib/types'

import { ComponentDomainDialog, DownloadDomainFile } from './ComponentDomainDialog'
import { domainKinds, domainLimits, domainNames, domainUnion, publishPreview, versionDiff } from './domainValues'
import { PublishDomainsDialog } from './PublishDomainsDialog'

type Edit = {
  action: ComponentDomainChange['action']
  values?: string[]
  snapshot: ComponentDomains
}

function registration(present?: boolean) {
  if (present === undefined) return <Badge>未知</Badge>
  return present ? <Badge tone="ok">已登记</Badge> : <Badge>未登记</Badge>
}

export function ComponentDomainsPage() {
  const server = useComponentDomains('server')
  const business = useComponentDomains('business')
  const [kind, setKind] = useState<DomainKind>('server')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [selected, setSelected] = useState<string[]>([])
  const [edit, setEdit] = useState<Edit | null>(null)
  const [publish, setPublish] = useState<DomainPublishInput>()
  const [notice, setNotice] = useState('')
  const origin = useRef<HTMLElement | null>(null)
  const activeTab = useRef<HTMLButtonElement>(null)
  const queries = { server, business }
  const query = queries[kind]
  const data = query.isSuccess ? query.data : undefined
  const busy = server.isFetching || business.isFetching
  const preview = publishPreview(server.isSuccess ? server.data : undefined, business.isSuccess ? business.data : undefined)
  const union = data ? domainUnion(data) : []
  const testing = data?.testing ? new Set(data.testing) : undefined
  const published = data?.published ? new Set(data.published) : undefined
  const limit = domainLimits[kind]
  const term = search.trim().toLowerCase()
  const rows = union.filter(name => name.includes(term) && (filter === 'all'
    || (filter === 'diff' && testing && published && testing.has(name) !== published.has(name))
    || (filter === 'testing' && testing?.has(name)) || (filter === 'published' && published?.has(name))))

  function reset() {
    setSelected([])
    setFilter('all')
    setSearch('')
    setNotice('')
  }

  function open(action: Edit['action'], values?: string[]) {
    if (!data) return
    origin.current = document.activeElement as HTMLElement
    setEdit({ action, values, snapshot: data })
  }

  async function refresh(forPublish = false) {
    setNotice('')
    setSelected([])
    const first = await server.refetch()
    const second = await business.refetch()
    if (!first.isSuccess || !second.isSuccess) return
    const latest = publishPreview(first.data, second.data)
    if (forPublish && latest.snapshots) setPublish(latest.snapshots)
    else if (!latest.reason) setNotice(forPublish ? '两类域名均无变化。' : '已刷新微信状态。')
  }

  return <>
    <PageHeader title={<span className="text-2xl">服务商域名</span>} description="分别保存到测试版，核对两类域名后统一发布。" actions={<>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => refresh()}><RotateCw className={busy ? 'animate-spin' : ''} />刷新</Button>
      {kind === 'business' && <DownloadDomainFile />}
      <Button size="sm" variant="outline" disabled={busy || !testing} onClick={() => open('add')}><Plus />登记域名</Button>
      <Button size="sm" disabled={busy || !preview.snapshots} onClick={() => refresh(true)}>发布至全网</Button>
    </>} />
    <Tabs value={kind} onValueChange={value => { setKind(value as DomainKind); reset() }}>
      <TabsList aria-label="域名类型" className="gap-3">
        {domainKinds.map(key => {
          const q = queries[key]
          const diff = q.isSuccess && versionDiff(q.data)
          return <TabsTrigger key={key} ref={key === kind ? activeTab : undefined} className="inline-flex items-center gap-1.5" value={key}>
            {key === 'server' ? <Server className="size-4" /> : <Globe className="size-4" />}{domainNames[key]}
            {q.isSuccess && <Badge tone="neutral">{domainUnion(q.data).length}</Badge>}
            {diff && !!(diff.added.length + diff.removed.length) && <Badge tone="warn">待发布</Badge>}
          </TabsTrigger>
        })}
      </TabsList>
      <TabsContent value={kind} className="space-y-3">
        {notice && <Alert tone="ok" role="status">{notice}</Alert>}
        {preview.reason && <Alert tone="warn">{preview.reason}</Alert>}
        {domainKinds.map(key => queries[key].error && <ErrorBanner key={key} title={domainNames[key] + '读取失败，请核对微信授权'}
          error={queries[key].error} onRetry={busy ? undefined : () => refresh()} />)}
        {!!data?.invalid?.length && <Alert tone="bad">微信返回无效域名：{data.invalid.join('、')}</Alert>}
        {query.isPending ? <Skeleton className="h-48 w-full" /> : data && <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="flex items-center gap-2">
              <div className="relative w-64">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted" />
                <Input type="search" aria-label="搜索域名" placeholder="搜索域名" className="pl-8 text-[13px]" value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <select aria-label="按版本筛选" value={filter} onChange={e => setFilter(e.target.value)}
                className="h-9 rounded-md border border-border-strong bg-bg px-2.5 text-[13px] text-fg focus-visible:outline-2 focus-visible:outline-accent">
                <option value="all">全部版本</option>
                <option value="diff" disabled={!testing || !published}>仅看差异</option>
                <option value="testing" disabled={!testing}>测试版</option>
                <option value="published" disabled={!published}>全网发布版</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              {!!selected.length && <Button size="sm" variant="danger" disabled={busy || !testing} onClick={() => open('delete', selected)}><Trash2 />移除所选（{selected.length}）</Button>}
              <Button size="sm" variant="outline" disabled={busy || !testing} onClick={() => open('set')}>覆盖列表</Button>
            </div>
          </div>
          {rows.length ? <Table className="table-fixed" aria-label={domainNames[kind]}>
            <TableHeader className="bg-raised"><TableRow>
              <TableHead className="w-16">序号</TableHead>
              <TableHead><label className="flex items-center gap-2.5">
                <input className="accent-accent" type="checkbox" aria-label="全选当前结果" checked={rows.every(name => selected.includes(name))}
                  onChange={e => setSelected(e.target.checked ? [...new Set([...selected, ...rows])] : selected.filter(name => !rows.includes(name)))} />域名
              </label></TableHead>
              <TableHead className="w-40">测试版</TableHead>
              <TableHead className="w-40">全网发布版</TableHead>
              <TableHead className="w-20">操作</TableHead>
            </TableRow></TableHeader>
            <TableBody>{rows.map((name, index) => <TableRow key={name}>
              <TableCell className="text-[13px] text-muted">{index + 1}</TableCell>
              <TableCell><div className="flex items-center gap-2.5">
                <label className="flex min-w-0 items-center gap-2.5">
                  <input className="accent-accent" type="checkbox" checked={selected.includes(name)}
                    onChange={e => setSelected(e.target.checked ? [...selected, name] : selected.filter(x => x !== name))} />
                  <Mono className="break-all">{name}</Mono>
                </label>
                <CopyButton value={name} label="复制" className="px-1" />
              </div></TableCell>
              <TableCell>{registration(testing?.has(name))}</TableCell>
              <TableCell>{registration(published?.has(name))}</TableCell>
              <TableCell><Button size="icon" variant="ghost" disabled={busy || !testing} className="size-7" aria-label={'移除 ' + name} title="移除" onClick={() => open('delete', [name])}><Trash2 /></Button></TableCell>
            </TableRow>)}</TableBody>
          </Table> : union.length ? <EmptyState title="没有匹配的域名" hint="请调整搜索条件或版本筛选。" />
            : testing && published ? <EmptyState title="暂无登记域名" hint="点击右上角「登记域名」添加。" />
              : <EmptyState title="版本信息不完整" hint="请刷新核对微信状态。" />}
          <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2.5 text-[13px] text-muted">
            <span>共 {rows.length} 条</span>
            <div className="flex gap-4"><span>测试版 {testing?.size ?? '未知'} / {limit}</span><span>全网发布版 {published?.size ?? '未知'} / {limit}</span></div>
          </div>
        </Card>}
        <p className="text-xs text-muted">{kind === 'business' ? '登记前，请将微信校验文件放到对应网站的根目录。' : '微信每月允许修改服务器域名 50 次，可批量登记或移除。'}</p>
      </TabsContent>
    </Tabs>
    {edit && <ComponentDomainDialog kind={kind} operation={edit.action} snapshot={edit.snapshot} initialValues={edit.values}
      onClose={() => setEdit(null)} returnFocus={() => (origin.current?.isConnected ? origin.current : activeTab.current)?.focus()}
      onSaved={(_, __, both) => {
        reset()
        setNotice(domainNames[kind] + '已更新至' + (both ? '测试版和全网发布版。' : '测试版。'))
        setEdit(null)
      }} />}
    {publish && <PublishDomainsDialog snapshots={publish} onClose={() => setPublish(undefined)}
      returnFocus={() => activeTab.current?.focus()} onPublished={message => { setNotice(message); setPublish(undefined) }} />}
  </>
}
