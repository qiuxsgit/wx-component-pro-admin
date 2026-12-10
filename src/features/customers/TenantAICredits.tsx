import { useId, useState, type FormEvent } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Pagination } from '@/components/Pagination'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatTime } from '@/lib/format'
import { useAdjustAICredits, useAICredits, useReconcileAICredits } from '@/lib/queries'
import type { AICreditEntry, AICreditUsage } from '@/lib/types'

const states = {
  settled: { label: '已结算', tone: 'ok' },
  released: { label: '已退回', tone: 'idle' },
  pending: { label: '待结算', tone: 'warn' },
  running: { label: '处理中', tone: 'idle' },
} as const

const operations: Record<string, string> = { write: '写文案', continue: '续写', format: '排版', review: '审稿', draft: '生成初稿' }
const usageFields = [
  { key: 'input_hit', label: '命中输入' },
  { key: 'input_miss', label: '未命中输入' },
  { key: 'output', label: '输出' },
] as const

function Adjustment({ tenantId, available, reduce, onDone }: {
  tenantId: string
  available: string
  reduce: boolean
  onDone: (message: string) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const [requestKey, setRequestKey] = useState('')
  const save = useAdjustAICredits(tenantId)
  const title = reduce ? '调减点数' : '发放点数'
  const delta = /^[1-9]\d{0,18}$/.test(amount) ? BigInt(amount) * (reduce ? -1n : 1n) : 0n
  const after = BigInt(available) + delta
  const valid = delta !== 0n && after >= 0n && after <= 9_223_372_036_854_775_807n && reason.trim() !== ''

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (valid) save.mutate({ points: delta.toString(), reason: reason.trim(), request_key: requestKey }, {
      onSuccess: () => { setOpen(false); onDone(reduce ? '点数已调减' : '点数已发放') },
    })
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      setOpen(next)
      if (next) { setAmount(''); setReason(''); setRequestKey(crypto.randomUUID()); save.reset() }
    }}>
      <DialogTrigger asChild><Button size="sm" variant={reduce ? 'outline' : 'default'} disabled={reduce && available === '0'}>{title}</Button></DialogTrigger>
      <DialogContent className="w-[30rem]" closeDisabled={save.isPending}>
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>调整本工作空间的可用余额。</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-col">
          <DialogBody className="space-y-3">
            {save.isError && <ErrorBanner title="调整点数失败" error={save.error} />}
            <div className="space-y-1"><Label htmlFor={id + 'points'}>点数</Label>
              <Input id={id + 'points'} value={amount} inputMode="numeric" required onChange={(event) => setAmount(event.currentTarget.value)} />
            </div>
            <div className="space-y-1"><Label htmlFor={id + 'reason'}>原因</Label>
              <Input id={id + 'reason'} value={reason} required maxLength={255} onChange={(event) => setReason(event.currentTarget.value)} />
            </div>
            <p className="text-sm text-muted">调整后可用余额为 {after >= 0n ? after.toString() + ' 点' : '—'}</p>
            {after < 0n && <p className="text-sm text-bad">调减点数超出可用余额。</p>}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline" disabled={save.isPending}>取消</Button></DialogClose>
            <Button type="submit" disabled={!valid || save.isPending}>{reduce ? '确认调减' : '确认发放'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function EntryDetails({ tenantId, entry }: { tenantId: string; entry: AICreditEntry }) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const save = useReconcileAICredits(tenantId)
  const pending = entry.state === 'pending'

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const usage = entry.stages.flatMap((stage, index) => {
      if (!stage.needs_review) return []
      const values: AICreditUsage = {
        input_hit: Number(form.get(index + '-input_hit')),
        input_miss: Number(form.get(index + '-input_miss')),
        output: Number(form.get(index + '-output')),
      }
      return [{ index, usage: values }]
    })
    if (reason.trim() && usage.every((stage) => Object.values(stage.usage).every((value) => Number.isSafeInteger(value) && value >= 0))) {
      save.mutate({ entry: entry.id, reason: reason.trim(), usage }, { onSuccess: () => setOpen(false) })
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      setOpen(next)
      if (next) { setReason(''); save.reset() }
    }}>
      <DialogTrigger asChild><Button variant="link" size="sm">{pending ? '核对用量' : '查看'}</Button></DialogTrigger>
      <DialogContent className="w-[38rem]" closeDisabled={save.isPending}>
        <DialogHeader>
          <DialogTitle>{pending ? '待结算用量' : '模型用量详情'}</DialogTitle>
          <DialogDescription>{operations[entry.operation] ?? entry.operation} · {entry.model_name} · {states[entry.state].label}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex min-h-0 flex-col">
          <DialogBody className="space-y-3">
            {save.isError && <ErrorBanner title="核对用量失败" error={save.error} />}
            <p className="text-sm text-muted">点值 ¥{entry.point_value} · 倍率 {entry.markup} × · 冻结 {entry.held} 点</p>
            {entry.stages.map((stage, index) => (
              <fieldset className="rounded-md border border-border px-3 py-2" key={index}>
                <legend className="px-1 text-sm font-medium">{operations[stage.operation] ?? stage.operation}</legend>
                <p className="text-xs text-muted">{stage.quote.window?.remark || (stage.quote.window ? '时段档' : '默认档')} · 价格版本 {stage.quote.version_id}</p>
                <p className="text-xs text-muted">每百万 Token 未命中 ¥{stage.quote.input_miss_cost}，命中 ¥{stage.quote.input_hit_cost}，输出 ¥{stage.quote.output_cost}</p>
                {stage.usage?.cache_unknown && <p className="text-xs text-muted">上游仅返回输入总量，输入按较高单价计。</p>}
                {stage.request_id && <p className="break-all text-xs text-muted">上游请求编号 {stage.request_id}</p>}
                {stage.client_request_id && <p className="break-all text-xs text-muted">发起请求编号 {stage.client_request_id}</p>}
                {stage.usage === null ? <p className="mt-2 text-sm text-muted">未收到最终用量，本步骤免扣点。</p> : (
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {usageFields.map(({ key, label }) => pending && stage.needs_review ? (
                      <div key={key} className="space-y-1"><Label htmlFor={id + index + key}>{label}</Label>
                        <Input id={id + index + key} name={index + '-' + key} type="number" min={0} step={1}
                          defaultValue={stage.usage?.[key]} required />
                      </div>
                    ) : <span className="text-sm" key={key}>{label} {stage.usage?.[key]}</span>)}
                  </div>
                )}
              </fieldset>
            ))}
            {entry.reason && <p className="text-sm text-muted">{entry.reason}</p>}
            {pending && <div className="space-y-1"><Label htmlFor={id + 'receipt'}>核对凭证</Label>
              <Input id={id + 'receipt'} value={reason} required maxLength={255} onChange={(event) => setReason(event.currentTarget.value)} />
            </div>}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline" disabled={save.isPending}>{pending ? '取消' : '关闭'}</Button></DialogClose>
            {pending && <Button type="submit" disabled={save.isPending || !reason.trim()}>确认结算</Button>}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function TenantAICredits({ tenantId }: { tenantId: string }) {
  const [offset, setOffset] = useState(0)
  const [kind, setKind] = useState('')
  const [notice, setNotice] = useState('')
  const limit = 20
  const query = useAICredits(tenantId, kind, offset, limit)
  if (query.isPending) return <div className="p-4"><Skeleton className="h-32" /></div>
  if (query.isError) return <div className="p-4"><ErrorBanner title="加载 AI 额度失败" error={query.error} onRetry={() => void query.refetch()} /></div>
  const { balance, items, total } = query.data

  return (
    <div>
      <div className="flex items-center justify-between p-4">
        <h2 className="text-sm font-semibold">AI 额度</h2>
        <div className="flex gap-2">
          <Adjustment tenantId={tenantId} available={balance.available} reduce onDone={setNotice} />
          <Adjustment tenantId={tenantId} available={balance.available} reduce={false} onDone={setNotice} />
        </div>
      </div>
      {notice && <p role="status" className="mx-4 mb-3 rounded border border-ok-bd bg-ok-bg px-3 py-2 text-sm text-ok">{notice}</p>}
      <dl className="mx-4 grid grid-cols-3 divide-x divide-border rounded-md border border-border">
        {([['可用点数', balance.available], ['冻结点数', balance.frozen], ['累计消耗', balance.charged]] as const).map(([label, value]) => (
          <div className="px-4 py-3" key={label}><dt className="text-sm text-muted">{label}</dt><dd className="text-xl font-semibold tabular-nums">{value} 点</dd></div>
        ))}
      </dl>
      <div className="flex items-center gap-2 px-4 py-3"><label className="text-sm text-muted" htmlFor="credit-entry-kind">记录类型</label>
        <select id="credit-entry-kind" className="h-8 rounded border border-border-strong bg-bg px-2 text-sm" value={kind}
          onChange={(event) => { setKind(event.currentTarget.value); setOffset(0) }}>
          <option value="">全部</option><option value="adjust">额度调整</option><option value="run">模型用量</option>
        </select>
      </div>
      {items.length === 0 ? <div className="pb-4"><EmptyState title="暂无额度记录" /></div> : (
        <>
          <Table>
            <TableHeader><TableRow><TableHead>时间</TableHead><TableHead>类型</TableHead><TableHead>说明</TableHead>
              <TableHead className="text-right">点数</TableHead><TableHead>状态</TableHead><TableHead>详情</TableHead>
            </TableRow></TableHeader>
            <TableBody>{items.map((entry) => (
              <TableRow key={entry.id}>
                <TableCell className="whitespace-nowrap">{formatTime(new Date(entry.created_at * 1000).toISOString())}</TableCell>
                <TableCell>{entry.kind === 'adjust' ? '额度调整' : '模型用量'}</TableCell>
                <TableCell>{entry.kind === 'adjust' ? entry.reason : operations[entry.operation] ?? entry.operation}</TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">{entry.kind === 'adjust' && !entry.points.startsWith('-') ? '+' : ''}
                  {entry.state === 'pending' || entry.state === 'running' ? '冻结 ' + entry.held : entry.points} 点</TableCell>
                <TableCell><StatusPill {...states[entry.state]} /></TableCell>
                <TableCell>{entry.kind === 'run' && <EntryDetails tenantId={tenantId} entry={entry} />}</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
          <Pagination total={total} limit={limit} offset={offset} onChange={setOffset} />
        </>
      )}
    </div>
  )
}
