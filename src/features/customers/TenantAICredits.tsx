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
import type { AICreditEntry, AICreditStage, AICreditStageUsage } from '@/lib/types'
import { fieldsForMeter, services } from '../platform/aiModelPricing'

const states = {
  settled: { label: '已结算', tone: 'ok' },
  released: { label: '已退回', tone: 'idle' },
  pending: { label: '待结算', tone: 'warn' },
  running: { label: '处理中', tone: 'idle' },
} as const

const operations: Record<string, string> = {
  chat: '对话', write: '写文案', continue: '续写', format: '排版', review: '审稿', draft: '生成初稿', compose: 'AI 成稿',
  generate_cover: '生成封面', generate_image: '生成配图',
}
const usageFields = [
  { key: 'input_hit', label: '命中输入' },
  { key: 'input_miss', label: '未命中输入' },
  { key: 'output', label: '输出' },
] as const

const imageCountFields = [{ key: 'input_images', label: '输入图片' }, { key: 'output_images', label: '输出图片' }] as const
const imageTokenFields = [
  { key: 'text_input', label: '文字输入 Token' }, { key: 'image_input', label: '图片输入 Token' },
  { key: 'cached_text_input', label: '缓存文字输入 Token' }, { key: 'cached_image_input', label: '缓存图片输入 Token' },
  { key: 'text_output', label: '文字输出 Token' }, { key: 'image_output', label: '图片输出 Token' },
] as const

function stageMeter(stage: AICreditStage) {
  return stage.quote.meter ?? stage.price_snapshot?.meter
}

function stageUsageFields(stage: AICreditStage) {
  if (stageMeter(stage) === 'image_count') return imageCountFields
  if (stageMeter(stage) === 'image_token') return imageTokenFields
  return usageFields
}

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
  const imageReview = pending && entry.stages.length === 1 && !!entry.stages[0].image_spec
  const singleImage = imageReview && stageMeter(entry.stages[0]) === 'image_count'
  const [release, setRelease] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const receipt = { entry: entry.id, reason: reason.trim() }
    if (!receipt.reason) return
    const onSuccess = () => setOpen(false)
    if (imageReview && release) {
      save.mutate({ ...receipt, release: true }, { onSuccess })
      return
    }
    const form = new FormData(event.currentTarget)
    const usage = entry.stages.flatMap((stage, index): AICreditStageUsage[] => {
      if (!stage.needs_review) return []
      const read = (key: string) => Number(form.get(index + '-' + key))
      const service_tier = String(form.get(index + '-service-tier') || '')
      if (stageMeter(stage) === 'image_count') {
        const image_usage = imageReview ? { output_images: 1 } : { input_images: read('input_images'), output_images: read('output_images') }
        return [{ index, image_usage, service_tier }]
      }
      if (stageMeter(stage) === 'image_token') {
        return [{ index, service_tier, image_usage: {
          output_images: 1, text_input: read('text_input'), image_input: read('image_input'), cached_text_input: read('cached_text_input'),
          cached_image_input: read('cached_image_input'), text_output: read('text_output'), image_output: read('image_output'),
        } }]
      }
      return [{ index, service_tier, usage: { input_hit: read('input_hit'), input_miss: read('input_miss'), output: read('output') } }]
    })
    if (usage.every((stage) => Object.values(stage.usage ?? stage.image_usage ?? {}).every((value) => Number.isSafeInteger(value) && value >= 0))) {
      save.mutate({ ...receipt, usage }, { onSuccess })
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      setOpen(next)
      if (next) { setReason(''); setRelease(false); save.reset() }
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
            {imageReview && <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={release} disabled={save.isPending} onChange={event => setRelease(event.target.checked)} />
              已确认上游未收费，释放冻结点数
            </label>}
            {entry.stages.map((stage, index) => (
              <fieldset className="rounded-md border border-border px-3 py-2" key={index}>
                <legend className="px-1 text-sm font-medium">{operations[stage.operation] ?? stage.operation}</legend>
                <p className="text-xs text-muted">{stage.model_name ?? entry.model_name} · {stage.markup ?? entry.markup} × · 价格版本 {stage.quote.version_id}</p>
                <p className="text-xs text-muted">{stage.quote.tier ? '已匹配在线计费档' : stage.quote.window?.remark || (stage.quote.window ? '时段档' : '默认档')}
                  {stage.service_tier && ` · ${services.find(service => service.value === stage.service_tier)?.label ?? stage.service_tier}`}</p>
                <p className="text-xs text-muted">{fieldsForMeter(stageMeter(stage)).map(({ key, label }) => stage.quote[key] ? `${label} ¥${stage.quote[key]}` : '').filter(Boolean).join(' · ')}</p>
                {stage.usage?.cache_unknown && <p className="text-xs text-muted">上游仅返回输入总量，输入按较高单价计。</p>}
                {stage.request_id && <p className="break-all text-xs text-muted">上游请求编号 {stage.request_id}</p>}
                {stage.client_request_id && <p className="break-all text-xs text-muted">发起请求编号 {stage.client_request_id}</p>}
                {!release && pending && stage.needs_review && stage.price_snapshot?.tiers?.some(tier => tier.service_tier) && <div className="mt-2 space-y-1">
                  <Label htmlFor={id + index + 'service'}>核对服务档</Label>
                  <select id={id + index + 'service'} name={index + '-service-tier'} defaultValue={stage.service_tier ?? ''} className="h-9 w-full rounded-md border border-border-strong bg-bg px-2 text-sm">
                    {services.map(service => <option value={service.value} key={service.value}>{service.label}</option>)}
                  </select>
                </div>}
                {!release && singleImage && <p className="mt-2 text-sm">输出图片 1 张</p>}
                {!release && !singleImage && (!imageReview && stage.usage === null && !stage.image_usage ? <p className="mt-2 text-sm text-muted">未收到最终用量，本步骤免扣点。</p> : (
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {stageUsageFields(stage).map(({ key, label }) => pending && stage.needs_review ? (
                      <div key={key} className="space-y-1"><Label htmlFor={id + index + key}>{label}</Label>
                        <Input id={id + index + key} name={index + '-' + key} type="number" min={key === 'image_output' ? 1 : 0} step={1}
                          defaultValue={usageValue(stage, key)} required />
                      </div>
                    ) : <span className="text-sm" key={key}>{label} {usageValue(stage, key)}</span>)}
                  </div>
                ))}
              </fieldset>
            ))}
            {entry.reason && <p className="text-sm text-muted">{entry.reason}</p>}
            {pending && <div className="space-y-1"><Label htmlFor={id + 'receipt'}>核对凭证</Label>
              <Input id={id + 'receipt'} value={reason} required maxLength={255} onChange={(event) => setReason(event.currentTarget.value)} />
            </div>}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline" disabled={save.isPending}>{pending ? '取消' : '关闭'}</Button></DialogClose>
            {pending && <Button type="submit" disabled={save.isPending || !reason.trim()}>{release ? '确认释放' : '确认结算'}</Button>}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function usageValue(stage: AICreditStage, key: string) {
  const values = stage.image_usage ?? stage.usage
  return values ? (values as unknown as Record<string, number>)[key] ?? 0 : 0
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
