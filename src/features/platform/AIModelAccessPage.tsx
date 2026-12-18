import { useState } from 'react'

import { CopyButton } from '@/components/CopyButton'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Pagination } from '@/components/Pagination'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toQuery } from '@/lib/api'
import { useAIModelAccess, useAIModelAccessDetail } from '@/lib/queries'
import type { AIModelAccess, AIModelAccessFilter } from '@/lib/types'

import { initialAIUsageFilter, operationLabels } from './aiUsage'

const pageSize = 20
const clock = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Shanghai' })
const states = {
  success: { label: '成功', tone: 'ok' },
  canceled: { label: '已取消', tone: 'idle' },
  timeout: { label: '超时', tone: 'warn' },
  failed: { label: '失败', tone: 'bad' },
} as const
const columns = ['序号', '发起时间', '工作空间 / 用户', '操作 / Agent', '模型 / 提供商', '访问状态', '耗时', '请求编号', '操作']

function streamText(raw: string) {
  let content = ''
  let reasoning = ''
  if (!raw.includes('data:')) return { content, reasoning }
  for (const line of raw.split('\n')) {
    if (!line.startsWith('data:')) continue
    const data = line.slice(5).trim()
    if (data === '[DONE]') break
    try {
      const delta = JSON.parse(data)?.choices?.[0]?.delta
      if (typeof delta?.content === 'string') content += delta.content
      if (typeof delta?.reasoning_content === 'string') reasoning += delta.reasoning_content
    } catch {
      // Malformed events remain visible in the raw response.
    }
  }
  return { content, reasoning }
}

function Payload({ label, value }: { label: string; value: string }) {
  const [full, setFull] = useState(false)
  const collapsed = !full && value.length > 32000
  return <section>
    <div className="flex items-center justify-between">
      <h3 className="text-sm font-medium">{label}</h3>
      <CopyButton value={value} label={'复制' + label} />
    </div>
    <pre className="max-h-80 overflow-auto rounded-md border border-border bg-bg p-3 font-mono text-xs leading-5 whitespace-pre-wrap wrap-anywhere">
      {collapsed ? value.slice(0, 32000) : value}
    </pre>
    {collapsed && <Button variant="ghost" size="sm" onClick={() => setFull(true)}>展开全部（共 {value.length} 字符）</Button>}
  </section>
}

function RequestMessages({ raw }: { raw: string }) {
  let body: { prompt?: string; messages?: { role: string; content: string | { text?: string }[] }[] }
  try {
    body = JSON.parse(raw)
  } catch {
    return null
  }
  if (body.prompt) return <Payload label="生图提示词" value={body.prompt} />
  return body.messages?.map(({ role, content }, index) => {
    const text = Array.isArray(content) ? content.map((part) => part.text).filter(Boolean).join('\n') : content
    return <Payload key={index} label={role === 'system' ? '系统指令' : '用户消息'} value={text} />
  })
}

function AccessDetail({ row }: { row: AIModelAccess }) {
  const detail = useAIModelAccessDetail(row.id)
  if (detail.isPending) return <Skeleton className="h-40" />
  if (detail.isError) return <ErrorBanner title="加载模型报文失败" error={detail.error} onRetry={() => void detail.refetch()} />
  const { endpoint, request_body, response_body, failure } = detail.data
  const { content, reasoning } = streamText(response_body ?? '')
  const fields = [
    ['开始时间', clock.format(new Date(row.started_at))], ['耗时', row.duration_ms + ' ms'], ['HTTP 状态码', row.http_status || '未收到响应'],
    ['工作空间', (row.workspace_name || '') + ' #' + row.workspace_id], ['用户', (row.user_name || '') + ' #' + row.user_id], ['公众号 AppID', row.appid],
    ['模型', row.model], ['提供商', row.provider_name], ['Agent', row.agent_name],
    ['运行编号', row.run_key], ['客户端请求编号', row.client_request_id], ['上游请求编号', row.request_id],
  ]
  return <div className="space-y-3">
    <dl className="grid grid-cols-3 gap-3 text-xs">
      {fields.map(([label, value]) => <div key={label} className="min-w-0">
        <dt className="text-muted">{label}</dt><dd className="wrap-anywhere"><Mono>{value || '—'}</Mono></dd>
      </div>)}
    </dl>
    <Mono className="block wrap-anywhere">{row.method} {endpoint}</Mono>
    {failure && <p className="text-sm wrap-anywhere text-bad">{failure}</p>}
    {row.truncated && <p className="text-sm text-warn">回复超过记录上限，仅保留前段内容。</p>}
    {request_body && <RequestMessages raw={request_body} />}
    {content && <Payload label="合并正文" value={content} />}
    {reasoning && <Payload label="合并思考" value={reasoning} />}
    {request_body ? <Payload label="请求参数" value={request_body} /> : <p className="text-sm text-muted">请求无正文</p>}
    {response_body ? <Payload label="原始回复" value={response_body} /> : <p className="text-sm text-muted">未收到回复正文</p>}
  </div>
}

export function AIModelAccessPage() {
  const [defaults] = useState(initialAIUsageFilter)
  const [filter, setFilter] = useState<AIModelAccessFilter>(defaults)
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<AIModelAccess | null>(null)
  const records = useAIModelAccess(filter, pageSize, offset)
  function search(next: AIModelAccessFilter) {
    setOffset(0)
    setFilter(next)
    if (offset === 0 && toQuery({ ...next }) === toQuery({ ...filter })) void records.refetch()
  }
  return <div>
    <PageHeader title="模型访问记录" description="按北京时间查看每次模型请求和回复。详情含用户输入和模型原文，请谨慎复制。" />
    <Card className="mb-3 px-3 py-2.5">
      <form className="flex flex-wrap items-end gap-2 text-xs text-muted" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const value = (key: string) => String(data.get(key) ?? '').trim()
        search({ start: value('start'), end: value('end'), state: value('state'), model: value('model'),
          workspace_id: value('workspace_id'), user_id: value('user_id'), request: value('request') })
      }} onReset={() => search(defaults)}>
        <label className="grid gap-1">开始日期<Input required type="date" name="start" defaultValue={defaults.start} className="h-8 w-32" /></label>
        <label className="grid gap-1">结束日期<Input required type="date" name="end" defaultValue={defaults.end} className="h-8 w-32" /></label>
        <label className="grid gap-1">访问状态
          <select name="state" className="h-8 rounded-md border border-border-strong bg-bg px-2 text-fg">
            <option value="">全部</option>
            {Object.entries(states).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}
          </select>
        </label>
        <label className="grid gap-1">工作空间 ID<Input name="workspace_id" pattern="[0-9]+" className="h-8 w-24" /></label>
        <label className="grid gap-1">用户 ID<Input name="user_id" pattern="[0-9]+" className="h-8 w-24" /></label>
        <label className="grid gap-1">模型<Input name="model" className="h-8 w-36" placeholder="完整型号" /></label>
        <label className="grid flex-1 gap-1">运行或请求编号<Input name="request" className="h-8 min-w-44" placeholder="运行、客户端或上游编号" /></label>
        <Button size="sm" type="submit">查询</Button>
        <Button size="sm" type="reset" variant="outline">重置</Button>
      </form>
    </Card>
    {records.isPending && <Skeleton className="h-48" />}
    {records.isError && <ErrorBanner title="加载模型访问记录失败" error={records.error} onRetry={() => void records.refetch()} />}
    {records.data && <Card>
      {!records.data.items.length ? <EmptyState title="当前筛选范围内没有模型访问记录" /> :
        <Table className="text-[13px]">
          <TableHeader className="bg-raised"><TableRow>{columns.map((col) => <TableHead key={col}>{col}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{records.data.items.map((row, index) => <TableRow key={row.id}>
            <TableCell className="w-11 text-muted">{offset + index + 1}</TableCell>
            <TableCell><Mono className="whitespace-nowrap">{clock.format(new Date(row.started_at))}</Mono></TableCell>
            <TableCell>{row.workspace_name || '#' + row.workspace_id}<div className="text-xs text-muted">{row.user_name || '#' + row.user_id}</div></TableCell>
            <TableCell>{operationLabels[row.operation] ?? row.operation} · 第 {row.round_no} 轮<div className="text-xs text-muted">{row.agent_name || '无 Agent'}</div></TableCell>
            <TableCell className="max-w-52 wrap-anywhere">{row.model}<div className="text-xs text-muted">{row.provider_name}</div></TableCell>
            <TableCell><StatusPill {...states[row.state]} /> <Mono>{row.http_status || '—'}</Mono></TableCell>
            <TableCell className="whitespace-nowrap tabular-nums">{row.duration_ms} ms</TableCell>
            <TableCell><Mono className="block max-w-40 truncate" title={row.request_id}>{row.request_id || '—'}</Mono></TableCell>
            <TableCell><Button size="sm" variant="ghost" onClick={() => setSelected(row)}>详情</Button></TableCell>
          </TableRow>)}</TableBody>
        </Table>}
      <Pagination total={records.data.total} limit={pageSize} offset={offset} onChange={setOffset} />
    </Card>}
    <Dialog open={!!selected} onOpenChange={(open) => { if (!open) setSelected(null) }}>
      <DialogContent aria-describedby={undefined}>
        {selected && <>
          <DialogHeader><DialogTitle>模型访问详情 · {operationLabels[selected.operation] ?? selected.operation} · 第 {selected.round_no} 轮 <StatusPill {...states[selected.state]} /></DialogTitle></DialogHeader>
          <DialogBody><AccessDetail row={selected} /></DialogBody>
        </>}
      </DialogContent>
    </Dialog>
  </div>
}
