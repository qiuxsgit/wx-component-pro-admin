import { useRef, useState } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { Pagination } from '@/components/Pagination'
import { StatusPill } from '@/components/StatusPill'
import { Badge, type Tone } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAIUsageRecord, useAIUsageRecords } from '@/lib/queries'
import type { AIPriceRates, AIUsageRecord } from '@/lib/types'

import { AIUsageFilters } from './AIUsageFilters'
import { AIUsageTokens } from './AIUsageTokens'
import { costLabel, countLabel, initialAIUsageFilter, usageSources } from './aiUsage'

const pageSize = 20
const columns = ['序号', '时间', '工作空间 / 用户', '操作 / Agent', '模型', '用量（Token）', '模型成本', '结算状态', '操作']
const recordTime = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Shanghai' })

const operationLabels: Record<string, string> = {
  chat: '对话', write: '写文案', continue: '续写', format: '排版', review: '审稿', draft: '生成草稿', compose: 'AI 成稿',
  generate_cover: '生成封面', generate_image: '生成配图',
}

const settlement: Record<AIUsageRecord['state'], { label: string; tone: Tone }> = {
  disabled: { label: '计费关闭', tone: 'idle' },
  running: { label: '进行中', tone: 'idle' },
  pending: { label: '待核对', tone: 'warn' },
  settled: { label: '已结算', tone: 'ok' },
  released: { label: '未扣点', tone: 'idle' },
  interrupted: { label: '已中断', tone: 'warn' },
}

const tokenRates: { key: keyof AIPriceRates; label: string }[] = [
  { key: 'input_miss_cost', label: '输入未命中' },
  { key: 'input_hit_cost', label: '输入命中' },
  { key: 'output_cost', label: '输出' },
  { key: 'text_input_cost', label: '文字输入' },
  { key: 'image_input_cost', label: '图片输入' },
  { key: 'cached_text_input_cost', label: '缓存文字输入' },
  { key: 'cached_image_input_cost', label: '缓存图片输入' },
  { key: 'text_output_cost', label: '文字输出' },
  { key: 'image_output_cost', label: '图片输出' },
]

const imageRates: typeof tokenRates = [
  { key: 'first_image_cost', label: '首张图片输入' },
  { key: 'input_image_cost', label: '图片输入' },
  { key: 'output_image_cost', label: '图片输出' },
]

function DetailsGrid({ fields }: { fields: [string, string][] }) {
  return (
    <dl className="grid grid-cols-3 gap-2">
      {fields.map(([label, value]) => <div key={label} className="min-w-0 rounded-md border border-border bg-bg px-2.5 py-2">
        <dt className="text-xs text-muted">{label}</dt>
        <dd className="mt-0.5 wrap-anywhere text-[13px] tabular-nums">{value || '—'}</dd>
      </div>)}
    </dl>
  )
}

function UsageDetails({ record }: { record: AIUsageRecord }) {
  const { input_tokens, output_tokens, quote } = record
  const total = input_tokens === null || output_tokens === null ? null : (BigInt(input_tokens) + BigInt(output_tokens)).toString()
  const rates = (quote?.meter === 'image_count' ? imageRates : tokenRates)
    .flatMap(({ key, label }): [string, string][] => {
      const value = quote?.[key]
      return value === undefined || value === '' ? [] : [[label, costLabel(value)]]
    })
  return (
    <div className="space-y-4">
      <section className="space-y-1.5">
        <h3 className="text-sm font-semibold">调用信息</h3>
        <DetailsGrid fields={[
          ['发生时间（北京时间）', recordTime.format(new Date(record.started_at))], ['工作空间', record.workspace_name], ['用户', record.user_name],
          ['操作', operationLabels[record.operation] ?? record.operation], ['Agent', record.agent_name || '无 Agent'], ['轮次', String(record.round_no)],
          ['模型', record.model], ['供应商', record.provider_name], ['模型请求编号', record.request_id],
        ]} />
      </section>
      <section className="space-y-1.5">
        <h3 className="flex items-center gap-2 text-sm font-semibold">用量明细 <Badge tone="neutral">{usageSources[record.source]}</Badge></h3>
        {(quote?.meter !== 'image_count' || input_tokens !== null || output_tokens !== null) && <DetailsGrid fields={[
          ['输入 Token', countLabel(input_tokens)], ['缓存命中 Token', countLabel(record.cache_hit_tokens)],
          ['缓存未命中 Token', countLabel(record.cache_miss_tokens)], ['输出 Token', countLabel(output_tokens)],
          ['其中思考 Token', countLabel(record.reasoning_tokens)], ['合计 Token', countLabel(total)],
        ]} />}
        {(record.input_images !== null || record.output_images !== null) && <DetailsGrid fields={[
          ['输入图片（张）', countLabel(record.input_images)], ['生成图片（张）', countLabel(record.output_images)],
        ]} />}
        <p className="text-xs text-muted">— 表示供应商未回传或用量无法确认。</p>
      </section>
      <section className="space-y-1.5">
        <h3 className="text-sm font-semibold">模型成本与结算</h3>
        <DetailsGrid fields={[
          ['人民币成本', costLabel(record.cost)], ['价格版本', quote?.version_id ?? ''], ['模型倍率', record.markup ?? ''],
          ['运行编号', record.run_key], ['整次运行消耗（点）', countLabel(record.charged_points)],
          ['状态', settlement[record.state].label],
        ]} />
        {rates.length > 0 && <>
          <h4 className="pt-1 text-xs font-medium text-muted">计价单价（{quote?.meter === 'image_count' ? '元/张' : '元/百万 Token'}）</h4>
          <DetailsGrid fields={rates} />
        </>}
      </section>
    </div>
  )
}

export function AIUsageRecordsPage() {
  const [filter, setFilter] = useState(initialAIUsageFilter)
  const [offset, setOffset] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const records = useAIUsageRecords(filter, pageSize, offset)
  const detail = useAIUsageRecord(selected)

  return (
    <div>
      <PageHeader title="消耗记录" description="按模型调用查阅用量、模型成本和点数结算。时间以北京时间显示。" />
      <AIUsageFilters records filter={filter} onChange={(next) => { setFilter(next); setOffset(0) }} />
      {records.isPending && <Skeleton className="h-48" />}
      {records.isError && <ErrorBanner title="加载消耗记录失败" error={records.error} onRetry={() => void records.refetch()} />}
      {records.data?.items.length === 0 && <EmptyState title="当前筛选范围内没有消耗记录" />}
      {records.data && records.data.items.length > 0 && (
        <Card>
          <Table className="text-[13px]">
            <TableHeader className="bg-raised"><TableRow>{columns.map((column) =>
              <TableHead key={column} scope="col" className={column === '模型成本' ? 'text-right' : 'whitespace-nowrap'}>{column}</TableHead>)}</TableRow></TableHeader>
            <TableBody>
              {records.data.items.map((record, index) => <TableRow key={record.id}>
                <TableCell className="w-11 text-muted tabular-nums">{offset + index + 1}</TableCell>
                <TableCell className="whitespace-nowrap text-muted tabular-nums">{recordTime.format(new Date(record.started_at))}</TableCell>
                <TableCell className="whitespace-nowrap">{record.workspace_name}<div className="text-xs text-muted">{record.user_name}</div></TableCell>
                <TableCell className="whitespace-nowrap">{operationLabels[record.operation] ?? record.operation}
                  <div className="text-xs text-muted">{record.agent_name || '无 Agent'} · 第 {record.round_no} 轮</div></TableCell>
                <TableCell>{record.model}<div className="text-xs text-muted">{record.provider_name || '—'}</div></TableCell>
                <TableCell><AIUsageTokens {...record} /></TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">{costLabel(record.cost)}
                  <div className="mt-0.5"><Badge tone={record.source === 'estimated' ? 'warn' : 'neutral'}>{usageSources[record.source]}</Badge></div></TableCell>
                <TableCell><StatusPill {...settlement[record.state]} /></TableCell>
                <TableCell><Button size="sm" variant="ghost" onClick={(event) => {
                  trigger.current = event.currentTarget
                  setSelected(record.id)
                }}>详情</Button></TableCell>
              </TableRow>)}
            </TableBody>
          </Table>
          <Pagination total={records.data.total} limit={pageSize} offset={offset} onChange={setOffset} />
        </Card>
      )}
      {records.data?.items.length === 0 && offset > 0 &&
        <Pagination total={records.data.total} limit={pageSize} offset={offset} onChange={setOffset} />}
      <Dialog open={selected !== null} onOpenChange={(open) => { if (!open) setSelected(null) }}>
        <DialogContent className="max-w-2xl" aria-describedby={undefined} onCloseAutoFocus={(event) => {
          event.preventDefault()
          trigger.current?.focus()
        }}>
          <DialogHeader><DialogTitle>消耗详情</DialogTitle></DialogHeader>
          <DialogBody>
            {detail.isPending && <Skeleton className="h-40" />}
            {detail.isError && <ErrorBanner title="加载消耗详情失败" error={detail.error} onRetry={() => void detail.refetch()} />}
            {detail.data && <UsageDetails record={detail.data} />}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  )
}
