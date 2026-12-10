import { ChevronDown, ChevronRight } from 'lucide-react'
import { useState } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAIModelBilling, useAIModelPrices, useDeleteAIModelPrice } from '@/lib/queries'
import type { AIModel, AIPriceRates, AIPriceVersion } from '@/lib/types'
import { AIModelPriceEditor } from './AIModelPriceForm'
import { AIModelBillingEditor } from './AIModelBillingEditor'
import { beijingDate, clockTime, modelIdentifier, priceFields, weekdays } from './aiModelPricing'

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

function PriceRow({ version, models, onNotice }: {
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
        <TableCell className="px-1 text-center">
          <Button size="icon" variant="ghost" aria-expanded={expanded}
            aria-label={`${expanded ? '收起' : '展开'} ${name} ${time} 的时段`}
            onClick={() => setExpanded((value) => !value)}>
            {expanded ? <ChevronDown /> : <ChevronRight />}
          </Button>
        </TableCell>
        <TableCell><div className="font-medium">{name}</div>{model && <div className="text-xs text-muted">{modelIdentifier(model)}</div>}</TableCell>
        <TableCell className="whitespace-nowrap tabular-nums">{time}</TableCell>
        <RateCells rates={version} />
        <TableCell className="whitespace-nowrap">{version.windows.length ? `${version.windows.length} 个时段` : '全天同价'}</TableCell>
        <TableCell className="whitespace-nowrap"><StatusPill
          tone={version.is_current ? (version.enabled ? 'ok' : 'warn') : 'idle'}
          label={version.is_current ? (version.enabled ? '当前生效' : '定价未启用') : (version.enabled ? '启用' : '停用')} /></TableCell>
        <TableCell className="max-w-32 break-words">{version.remark || '—'}</TableCell>
        <TableCell><div className="flex justify-end gap-1">
          <AIModelPriceEditor models={models} version={version} onSaved={() => onNotice('定价版本已保存')} />
          <DeletePrice version={version} modelName={name} onDeleted={() => onNotice('定价版本已删除')} />
        </div></TableCell>
      </TableRow>
      {expanded && <TableRow className="bg-bg hover:bg-bg"><TableCell colSpan={10} className="px-6 py-3">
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
      <PageHeader title="AI 模型定价" description="每行是一个模型的定价版本，单价为元 / 百万 Token。展开可查看时段档。"
        actions={<><AIModelBillingEditor onSaved={() => setNotice('用量配置已保存')} />
          <AIModelPriceEditor models={items} onSaved={() => setNotice('定价版本已保存')} /></>} />
      {notice && <p role="status" className="mb-4 rounded-md border border-ok-bd bg-ok-bg px-3 py-2 text-sm text-ok">{notice}</p>}
      {failed && <ErrorBanner title="加载模型定价失败" error={failed.error} onRetry={() => void failed.refetch()} />}
      {(models.isPending || pricing.isPending) && <Skeleton className="h-36" />}
      {items.length > 0 && <Card className="mb-4 overflow-hidden">
        <Table aria-label="模型计费用量"><TableHeader><TableRow><TableHead>提供商与模型</TableHead><TableHead>加价倍率</TableHead>
          <TableHead>输入 Token 上限</TableHead><TableHead>输出 Token 上限</TableHead><TableHead className="text-right">操作</TableHead></TableRow></TableHeader>
          <TableBody>{items.map(model => <TableRow key={model.id}>
            <TableCell><div>{model.model_name}</div><div className="text-xs text-muted">{model.provider_name}</div></TableCell>
            <TableCell>{model.markup}</TableCell><TableCell>{model.billing_limits?.input_limit || '—'}</TableCell>
            <TableCell>{model.billing_limits?.output_limit || '—'}</TableCell>
            <TableCell className="text-right"><AIModelBillingEditor item={model} onSaved={() => setNotice('用量配置已保存')} /></TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </Card>}
      {pricing.data && models.data && <Card className="overflow-hidden">
        {pricing.data.items.length === 0 ? <div className="p-4">
          <EmptyState title="暂无定价版本" />
        </div> : <Table>
          <TableHeader><TableRow>
            <TableHead className="w-10"><span className="sr-only">时段明细</span></TableHead>
            <TableHead>模型</TableHead><TableHead className="whitespace-nowrap">生效时间（北京时间）</TableHead>
            <RateHeaders />
            <TableHead>时段</TableHead><TableHead>启用</TableHead><TableHead>备注</TableHead><TableHead className="text-right">操作</TableHead>
          </TableRow></TableHeader>
          <TableBody>{pricing.data.items.map((version) => (
            <PriceRow key={version.id} version={version} models={items} onNotice={setNotice} />
          ))}</TableBody>
        </Table>}
      </Card>}
    </>
  )
}
