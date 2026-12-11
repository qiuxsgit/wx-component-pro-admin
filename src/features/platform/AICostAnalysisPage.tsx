import { ArrowDown } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAIUsageAnalysis } from '@/lib/queries'
import type { AIUsageAnalysis, AIUsageGroup, AIUsageGroupRow } from '@/lib/types'

import { AIUsageFilters } from './AIUsageFilters'
import { AIUsageTokens } from './AIUsageTokens'
import { costLabel, costUnits, countLabel, initialAIUsageFilter, meanCost, meanTokens } from './aiUsage'

const AIUsageTrend = lazy(() => import('./AIUsageTrend').then(({ AIUsageTrend }) => ({ default: AIUsageTrend })))

const groupLabels = { agent: 'Agent', workspace: '工作空间', user: '用户' } as const
const groups = ['agent', 'workspace', 'user'] as const
const groupNotes = {
  agent: '同一 Agent 的调用按当前筛选范围合并。',
  workspace: '同一工作空间的调用合并统计。',
  user: '每行汇总一位用户在同一工作空间使用同一 Agent 的消耗。',
}

type SortKey = 'calls' | 'input' | 'mean_cost' | 'cost'

function rank(row: AIUsageGroupRow, sort: SortKey): [bigint, bigint] {
  const cost = row.cost === null ? -1n : costUnits(row.cost)
  switch (sort) {
    case 'calls': return [BigInt(row.calls), 1n]
    case 'input': return [BigInt(row.input_tokens ?? '-1'), BigInt(row.input_count || 1)]
    case 'mean_cost': return [cost, BigInt(row.calls - row.unknown_count || 1)]
    case 'cost': return [cost, 1n]
  }
}

function descending(left: AIUsageGroupRow, right: AIUsageGroupRow, sort: SortKey) {
  const [a, b] = rank(left, sort)
  const [c, d] = rank(right, sort)
  const difference = a * d - c * b
  return difference === 0n ? 0 : difference > 0n ? -1 : 1
}

function AnalysisSummary({ summary, agentFiltered }: { summary: AIUsageAnalysis['summary']; agentFiltered: boolean }) {
  const rows = [
    { title: '模型成本', value: costLabel(summary.cost), hint: `其中估算 ${costLabel(summary.estimated_cost)}` },
    { title: '实际消耗点数', value: countLabel(summary.charged_points), hint: agentFiltered ? '按匹配的完整运行统计' : '按整次运行去重' },
    { title: '模型调用', value: countLabel(summary.calls), hint: '次 · 文本与生图' },
    { title: '成本未知', value: countLabel(summary.unknown_count), hint: '笔 · 金额待核对' },
  ]
  return (
    <dl className="mb-3 grid grid-cols-4 gap-2.5" aria-label="费用汇总">
      {rows.map(({ title, value, hint }) => <Card key={title} className="min-w-0 px-3.5 py-3">
        <dt className="text-xs font-medium text-muted">{title}</dt>
        <dd className="mt-1 wrap-anywhere text-2xl leading-tight font-semibold tracking-tight tabular-nums">{value}</dd>
        <dd className="mt-0.5 text-xs text-faint">{hint}</dd>
      </Card>)}
    </dl>
  )
}

function Ranking({ group, rows }: { group: AIUsageGroup; rows: AIUsageGroupRow[] }) {
  const [sort, setSort] = useState<SortKey>('cost')
  const columns = group === 'user' ? ['user', 'workspace', 'agent'] as const : [group]
  const ranked = [...rows].sort((left, right) => descending(left, right, sort))

  function sortable(key: SortKey, label: string, align: 'left' | 'right' = 'right') {
    return (
      <TableHead scope="col" className={align === 'right' ? 'text-right' : undefined} aria-sort={sort === key ? 'descending' : undefined}>
        <button type="button" onClick={() => setSort(key)} className="inline-flex items-center gap-1 whitespace-nowrap hover:text-fg">
          {label}{sort === key && <ArrowDown className="size-3 text-accent" aria-hidden />}
        </button>
      </TableHead>
    )
  }

  return (
    <Table className="text-[13px]">
      <TableHeader className="bg-raised"><TableRow>
        {columns.map((column) => <TableHead className="whitespace-nowrap" scope="col" key={column}>{groupLabels[column]}</TableHead>)}
        {sortable('calls', '调用次数')}
        <TableHead scope="col" className="whitespace-nowrap">Token 用量</TableHead>
        {sortable('input', '单次 Token', 'left')}
        {sortable('mean_cost', '单次成本')}
        {sortable('cost', '总成本')}
        <TableHead scope="col" className="text-right whitespace-nowrap">成本未知</TableHead>
      </TableRow></TableHeader>
      <TableBody>{ranked.map((row) => <TableRow key={columns.map((column) => row[`${column}_id`]).join('/') }>
        {columns.map((column) => <TableCell className="whitespace-nowrap font-medium" key={column}>
          {row[`${column}_name`] || (column === 'agent' && row.agent_id === '0' ? '无 Agent' : '—')}
        </TableCell>)}
        <TableCell className="text-right tabular-nums">{countLabel(row.calls)}</TableCell>
        <TableCell><AIUsageTokens {...row} /></TableCell>
        <TableCell><AIUsageTokens input_tokens={meanTokens(row.input_tokens, row.input_count)}
          output_tokens={meanTokens(row.output_tokens, row.output_count)}
          cache_hit_tokens={meanTokens(row.cache_hit_tokens, row.cache_hit_count)} output_images={null} /></TableCell>
        <TableCell className="whitespace-nowrap text-right tabular-nums">{costLabel(meanCost(row.cost, row.calls - row.unknown_count))}</TableCell>
        <TableCell className="whitespace-nowrap text-right tabular-nums">
          <strong>{costLabel(row.cost)}</strong>
          <div className="text-xs text-muted">估算 {costLabel(row.estimated_cost)}</div>
        </TableCell>
        <TableCell className="text-right tabular-nums">{countLabel(row.unknown_count)}</TableCell>
      </TableRow>)}</TableBody>
    </Table>
  )
}

export function AICostAnalysisPage() {
  const [filter, setFilter] = useState(initialAIUsageFilter)
  const [group, setGroup] = useState<AIUsageGroup>('agent')
  const analysis = useAIUsageAnalysis(filter, group)

  return (
    <div>
      <PageHeader title="成本分析" description="查看日消耗曲线，按工作空间、Agent 和用户追踪模型成本。" />
      <AIUsageFilters filter={filter} onChange={setFilter} />
      {analysis.data && <>
        <AnalysisSummary summary={analysis.data.summary} agentFiltered={Boolean(filter.agent_id)} />
        <Suspense fallback={<Skeleton className="mb-3 h-72" />}>
          <AIUsageTrend days={analysis.data.days} />
        </Suspense>
      </>}
      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2.5">
          <div>
            <h2 className="text-sm font-semibold">消耗排行</h2>
            <p className="mt-0.5 text-xs text-muted">{groupNotes[group]}</p>
          </div>
          <div role="group" aria-label="分组" className="flex shrink-0 gap-0.5 rounded-md border border-border bg-bg p-0.5">
            {groups.map((value) => <Button key={value} type="button" size="sm" variant="ghost"
              className="h-7 px-2.5 text-xs text-muted aria-pressed:bg-raised aria-pressed:text-fg"
              aria-pressed={group === value} onClick={() => setGroup(value)}>{groupLabels[value]}</Button>)}
          </div>
        </div>
        {analysis.isPending && <Skeleton className="m-3 h-36" />}
        {analysis.isError && <div className="p-3"><ErrorBanner title="加载成本分析失败" error={analysis.error} onRetry={() => void analysis.refetch()} /></div>}
        {analysis.data?.groups.length === 0 && <div className="p-3"><EmptyState title="当前筛选范围内没有消耗" /></div>}
        <div hidden={!analysis.data?.groups.length}>
          <Ranking group={group} rows={analysis.data?.groups ?? []} />
        </div>
      </Card>
    </div>
  )
}
