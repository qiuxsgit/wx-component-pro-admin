import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAIImageModel, useAIProviders, useAIModelBilling, useAIModelPrices, useDeleteAIModelPrice, useSaveAIImageModel } from '@/lib/queries'
import type { AIModel, AIPriceRange, AIPriceRates, AIPriceVersion } from '@/lib/types'
import { AIModelPriceEditor } from './AIModelPriceForm'
import { AIModelBillingEditor } from './AIModelBillingEditor'
import { beijingDate, clockTime, fieldsForMeter, meters, modelIdentifier, priceFields, services, weekdays } from './aiModelPricing'
import { aiSelectClass } from './AIModelPicker'

function weekdayText(mask: number) {
  if (mask === 127) return '每天'
  if (mask === 31) return '周一至周五'
  if (mask === 96) return '周六日'
  return weekdays.filter((_, index) => mask & (1 << index)).join('、')
}

function RateCells({ rates }: { rates: AIPriceRates }) {
  return priceFields.map(({ key }) => (
    <TableCell key={key} className="text-right tabular-nums whitespace-nowrap">
      ¥{rates[key].replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')}
    </TableCell>
  ))
}

function RateHeaders() {
  return priceFields.map(({ key, label }) => <TableHead key={key} className="whitespace-nowrap text-right">{label}</TableHead>)
}

function PriceWindows({ version }: { version: AIPriceVersion }) {
  if (version.meter === 'image_count' || version.meter === 'image_token' || version.tiers?.length) {
    return <OnlinePriceDetails version={version} />
  }
  const defaultApplies = version.is_current && version.enabled && version.active_window === null
  if (version.windows.length === 0) {
    return <div className="flex items-center gap-2 text-sm text-muted">
      全天使用默认档 {defaultApplies && <StatusPill tone="idle" label="此刻适用" />}
    </div>
  }
  return (
    <>
      <Table className="border border-border" aria-label="时段明细">
        <TableHeader><TableRow><TableHead>适用星期与时段</TableHead><RateHeaders /><TableHead>备注</TableHead></TableRow></TableHeader>
        <TableBody>{version.windows.map((window, index) => (
          <TableRow key={index}>
            <TableCell><div className="flex items-center gap-2 whitespace-nowrap">
              {weekdayText(window.weekdays)} {clockTime(window.start_min)}–{clockTime(window.end_min)}
              {version.active_window === index && <StatusPill tone="idle" label="此刻适用" />}
            </div></TableCell>
            <RateCells rates={window} />
            <TableCell>{window.remark || '—'}</TableCell>
          </TableRow>
        ))}</TableBody>
      </Table>
      {defaultApplies && <p className="mt-2 text-sm text-muted">此刻使用默认档</p>}
    </>
  )
}

function rangeText(label: string, range?: AIPriceRange) {
  return range && (range.min || range.max) ? `${label} ${range.min ?? 0}–${range.max ?? '不限'} ` : ''
}

function OnlinePriceDetails({ version }: { version: AIPriceVersion }) {
  const fields = fieldsForMeter(version.meter)
  return <div className="space-y-3">
    <p className="text-sm text-muted">计价时点 {version.rated_at === 'finish' ? '请求完成' : '请求发起'}</p>
    {version.tiers?.length ? <div className="grid gap-2">{version.tiers.map((tier, index) => <div key={index} className="rounded-md border border-border px-3 py-2 text-sm">
      <div className="font-medium">{services.find(service => service.value === (tier.service_tier ?? ''))?.label} · {tier.date || (tier.weekdays ? weekdayText(tier.weekdays) : '每日')}
        {tier.start_min !== undefined || tier.end_min !== undefined ? ` ${clockTime(tier.start_min ?? 0)}–${clockTime(tier.end_min ?? 0)}` : ''}
      </div>
      <div className="text-xs text-muted">{rangeText('输入', tier.input)}{rangeText('输出', tier.output)}{rangeText('像素', tier.pixels)}</div>
      <div className="text-xs text-muted">{fields.map(({ key, label }) => tier[key] ? `${label} ¥${tier[key]}` : '').filter(Boolean).join(' · ')}</div>
    </div>)}</div> : <p className="text-sm text-muted">{fields.map(({ key, label }) => version[key] ? `${label} ¥${version[key]}` : '').filter(Boolean).join(' · ')}</p>}
    {version.image_limits?.map((limit, index) => <p key={index} className="text-xs text-muted">{limit.width}×{limit.height} · {limit.quality} · 输入上限 {limit.input_tokens} · 输出上限 {limit.output_tokens}</p>)}
  </div>
}

function ImageModelEditor({ models, versions, onSaved }: { models: AIModel[]; versions: AIPriceVersion[]; onSaved: () => void }) {
  const current = useAIImageModel()
  const providers = useAIProviders()
  const save = useSaveAIImageModel()
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<string>()
  const selected = draft ?? current.data?.model_id ?? ''
  const choices = models.filter(model =>
    providers.data?.items.some(provider => provider.id === model.provider_id && provider.key_configured) &&
    ['openai', 'seedream', 'toapis'].includes(model.image_adapter) &&
    versions.some(version => version.model_id === model.id && version.enabled && version.is_current &&
      (version.meter === 'image_count' || (version.meter === 'image_token' && model.image_adapter !== 'toapis'))))
  const unavailable = selected && !choices.some(model => model.id === selected)
  const selectedModel = models.find(model => model.id === selected)
  return <Dialog open={open} onOpenChange={(next) => {
    setOpen(next)
    if (next) { setDraft(undefined); save.reset() }
  }}>
    <DialogTrigger asChild><Button variant="outline" size="sm" disabled={current.isPending || providers.isPending}>当前生图模型</Button></DialogTrigger>
    <DialogContent className="w-[32rem]" closeDisabled={save.isPending}>
      <DialogHeader><DialogTitle>当前生图模型</DialogTitle><DialogDescription>封面和正文插图共用一个生效的图片计费模型。</DialogDescription></DialogHeader>
      <DialogBody>
        {providers.isError && <ErrorBanner title="加载提供商失败" error={providers.error} onRetry={() => void providers.refetch()} />}
        {current.isError && <ErrorBanner title="读取当前生图模型失败" error={current.error} onRetry={() => void current.refetch()} />}
        {save.isError && <ErrorBanner title="保存生图模型失败" error={save.error} />}
        <Label htmlFor="current-image-model">供应商与模型</Label>
        <select id="current-image-model" className={aiSelectClass} value={selected} onChange={(event) => setDraft(event.target.value)}>
          <option value="">停用生图</option>
          {unavailable && <option value={selected} disabled>{selectedModel ? modelIdentifier(selectedModel) : '#' + selected}（不可用）</option>}
          {choices.map(model => <option key={model.id} value={model.id}>{modelIdentifier(model)}</option>)}
        </select>
        {(unavailable || choices.length === 0) && <p className="mt-2 text-sm text-muted">请检查提供商密钥、生图适配器和当前生效的图片价格。</p>}
      </DialogBody>
      <DialogFooter><DialogClose asChild><Button variant="outline" disabled={save.isPending}>取消</Button></DialogClose>
        <Button disabled={!current.isSuccess || !!unavailable || save.isPending} onClick={() => save.mutate(selected || null, { onSuccess: () => { setOpen(false); onSaved() } })}>保存生图模型</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

function DeletePrice({ version, modelName, onDeleted }: { version: AIPriceVersion; modelName: string; onDeleted: () => void }) {
  const [open, setOpen] = useState(false)
  const remove = useDeleteAIModelPrice()
  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (next) remove.reset() }}>
      <DialogTrigger asChild><Button variant="link" size="sm" className="px-1.5 text-bad">删除</Button></DialogTrigger>
      <DialogContent className="w-[30rem]" closeDisabled={remove.isPending}>
        <DialogHeader>
          <DialogTitle>删除定价版本</DialogTitle>
          <DialogDescription>删除 {modelName} 于 {beijingDate(version.effective_at).replace('T', ' ')} 生效的版本。后续调用会重新匹配剩余版本。</DialogDescription>
        </DialogHeader>
        {remove.isError && <DialogBody><ErrorBanner title="删除定价失败" error={remove.error} /></DialogBody>}
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={remove.isPending}>取消</Button></DialogClose>
          <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(version.id, {
            onSuccess: () => { setOpen(false); onDeleted() },
          })}>删除版本</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PriceRow({ number, version, models, onNotice }: {
  number: number
  version: AIPriceVersion
  models: AIModel[]
  onNotice: (message: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const model = models.find((item) => item.id === version.model_id)
  const name = model?.model_name ?? `#${version.model_id}`
  const time = beijingDate(version.effective_at).replace('T', ' ')
  return (
    <>
      <TableRow>
        <TableCell>{number}</TableCell>
        <TableCell className="px-1 text-center">
          <Button size="icon" variant="ghost" aria-expanded={expanded}
            aria-label={`${expanded ? '收起' : '展开'} ${name} ${time} 的时段`}
            onClick={() => setExpanded((value) => !value)}>
            {expanded ? <ChevronDown /> : <ChevronRight />}
          </Button>
        </TableCell>
        <TableCell><div className="font-medium">{name}</div>{model && <div className="text-xs text-muted">{modelIdentifier(model)}</div>}</TableCell>
        <TableCell className="whitespace-nowrap tabular-nums">{time}</TableCell>
        {version.meter === 'image_count' || version.meter === 'image_token' || version.tiers?.length ? <TableCell colSpan={3} className="text-right text-muted">
          {fieldsForMeter(version.meter).map(({ key, label }) => version[key] ? `${label} ¥${version[key]}` : '').filter(Boolean).join(' · ') || '展开查看'}
        </TableCell> : <RateCells rates={version} />}
        <TableCell className="whitespace-nowrap">{meters.find(item => item.value === (version.meter ?? 'text_token'))?.label}
          {version.tiers?.length ? ` · ${version.tiers.length} 档` : version.windows.length ? ` · ${version.windows.length} 个时段` : ''}</TableCell>
        <TableCell className="whitespace-nowrap"><StatusPill
          tone={version.is_current ? (version.enabled ? 'ok' : 'warn') : 'idle'}
          label={version.is_current ? (version.enabled ? '当前生效' : '定价未启用') : (version.enabled ? '启用' : '停用')} /></TableCell>
        <TableCell className="max-w-32 break-words">{version.remark || '—'}</TableCell>
        <TableCell><div className="flex justify-end gap-1">
          <AIModelPriceEditor models={models} version={version} onSaved={() => onNotice('定价版本已保存')} />
          <DeletePrice version={version} modelName={name} onDeleted={() => onNotice('定价版本已删除')} />
        </div></TableCell>
      </TableRow>
      {expanded && <TableRow className="bg-bg hover:bg-bg"><TableCell colSpan={11} className="px-6 py-3">
        <PriceWindows version={version} />
      </TableCell></TableRow>}
    </>
  )
}

export function AIModelPricesPage() {
  const models = useAIModelBilling()
  const pricing = useAIModelPrices()
  const [notice, setNotice] = useState('')
  const items = models.data?.items ?? []
  const failed = models.isError ? models : pricing.isError ? pricing : null
  return (
    <>
      <PageHeader title="AI 模型定价" description="每行是一个供应商模型的定价版本。展开可查看时段、用量档及图片规格。"
        actions={<><AIModelBillingEditor onSaved={() => setNotice('模型配置已保存')} />
          <ImageModelEditor models={items} versions={pricing.data?.items ?? []} onSaved={() => setNotice('生图模型已保存')} />
          <AIModelPriceEditor models={items} onSaved={() => setNotice('定价版本已保存')} /></>} />
      {notice && <p role="status" className="mb-4 rounded-md border border-ok-bd bg-ok-bg px-3 py-2 text-sm text-ok">{notice}</p>}
      {failed && <ErrorBanner title="加载模型定价失败" error={failed.error} onRetry={() => void failed.refetch()} />}
      {(models.isPending || pricing.isPending) && <Skeleton className="h-36" />}
      {items.length > 0 && <Card className="mb-4 overflow-hidden">
        <Table aria-label="模型加价倍率"><TableHeader><TableRow><TableHead>序号</TableHead><TableHead>提供商与模型</TableHead><TableHead>生图适配器</TableHead><TableHead>加价倍率</TableHead>
          <TableHead className="text-right">操作</TableHead></TableRow></TableHeader>
          <TableBody>{items.map((model, index) => <TableRow key={model.id}>
            <TableCell>{index + 1}</TableCell>
            <TableCell><div>{model.model_name}</div><div className="text-xs text-muted">{model.provider_name}</div></TableCell>
            <TableCell>{{ openai: 'OpenAI 兼容', seedream: '火山引擎 Seedream', toapis: 'ToAPIs', '': '未启用' }[model.image_adapter] ?? '未启用'}</TableCell>
            <TableCell>{model.markup}</TableCell>
            <TableCell className="text-right"><AIModelBillingEditor item={model} onSaved={() => setNotice('模型配置已保存')} /></TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </Card>}
      {pricing.data && models.data && <Card className="overflow-hidden">
        {pricing.data.items.length === 0 ? <div className="p-4">
          <EmptyState title="暂无定价版本" />
        </div> : <Table>
          <TableHeader><TableRow>
            <TableHead>序号</TableHead><TableHead className="w-10"><span className="sr-only">时段明细</span></TableHead>
            <TableHead>模型</TableHead><TableHead className="whitespace-nowrap">生效时间（北京时间）</TableHead>
            <RateHeaders />
            <TableHead>计量方式</TableHead><TableHead>启用</TableHead><TableHead>备注</TableHead><TableHead className="text-right">操作</TableHead>
          </TableRow></TableHeader>
          <TableBody>{pricing.data.items.map((version, index) => (
            <PriceRow key={version.id} number={index + 1} version={version} models={items} onNotice={setNotice} />
          ))}</TableBody>
        </Table>}
      </Card>}
    </>
  )
}
