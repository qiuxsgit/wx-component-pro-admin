import { useQueryClient } from '@tanstack/react-query'
import { Building2, ShieldCheck, Users } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { qk, usePlatformDashboard } from '@/lib/queries'
import type { DashboardData, DashboardDays } from '@/lib/types'
import { cn } from '@/lib/utils'

const DashboardTrend = lazy(() => import('./DashboardTrend').then(({ DashboardTrend }) => ({ default: DashboardTrend })))

const metrics = [
  { label: '注册用户', metric: 'users', icon: Users, style: 'dashboard-users' },
  { label: '工作空间', metric: 'workspaces', icon: Building2, style: 'dashboard-workspaces' },
  { label: '当前已授权账号', metric: 'authorizers', icon: ShieldCheck, style: 'dashboard-authorizers' },
] as const

const categories = [
  { label: '小程序', metric: 'mini_programs', style: 'dashboard-users' },
  { label: '小游戏', metric: 'mini_games', style: 'dashboard-workspaces' },
  { label: '公众号（订阅号）', metric: 'official_accounts', style: 'dashboard-authorizers' },
  { label: '服务号', metric: 'service_accounts', style: 'dashboard-service' },
  { label: '待识别', metric: 'unknown', style: 'dashboard-unknown' },
] as const

const trends = [
  { title: '注册趋势', unit: '新增用户', metric: 'users', color: '--chart-users', style: 'dashboard-users' },
  { title: '工作空间创建趋势', unit: '新建工作空间', metric: 'workspaces', color: '--chart-workspaces', style: 'dashboard-workspaces' },
  { title: '账号授权趋势', unit: '首次授权账号', metric: 'authorizers', color: '--chart-authorizers', style: 'dashboard-authorizers' },
] as const

export function DashboardPage() {
  const [days, setDays] = useState<DashboardDays>(30)
  const query = usePlatformDashboard(days)
  const client = useQueryClient()
  const otherRange = client.getQueryState<DashboardData>([...qk.platformDashboard, days === 30 ? 7 : 30])
  const overview = otherRange?.data && otherRange.dataUpdatedAt > query.dataUpdatedAt ? otherRange.data : query.data
  const series = query.data?.series

  return (
    <div className="mx-auto max-w-[98.75rem]">
      <h1 className="mb-4 text-[1.4375rem] leading-tight font-semibold tracking-tight">数据看板</h1>
      {!overview && query.isError ? (
        <ErrorBanner title="加载数据看板失败" error={query.error} onRetry={() => void query.refetch()} />
      ) : null}
      <dl className="grid grid-cols-3 gap-2.5" aria-label="平台总量">
        {metrics.map(({ label, metric, icon: Icon, style }) => (
          <div key={metric} className={cn('dashboard-kpi rounded-lg border px-3.5 pt-2.5 pb-3.5', style)}>
            <dt className="flex items-center justify-between text-sm font-medium">
              {label}
              <span className="dashboard-kpi-icon rounded-md p-1.5"><Icon className="size-4" aria-hidden /></span>
            </dt>
            <dd className="min-h-9 text-[2rem] leading-tight font-semibold tracking-tight tabular-nums">
              {overview ? overview.totals[metric].toLocaleString('zh-CN') : query.isPending ? <Skeleton className="mt-1 h-8 w-20" /> : '—'}
            </dd>
          </div>
        ))}
      </dl>

      <section className="mt-2.5 rounded-lg border border-border bg-surface px-3.5 py-3" aria-labelledby="dashboard-composition">
        <h2 id="dashboard-composition" className="text-sm font-semibold">已授权账号构成</h2>
        <dl className="mt-2 flex divide-x divide-border">
          {categories.filter(({ metric }) => metric !== 'unknown' || (overview?.account_types.unknown ?? 0) > 0)
            .map(({ label, metric, style }) => (
              <div key={metric} className={cn('min-w-0 flex-1 pl-4 first:pl-0', style)}>
                <dt className="flex items-center gap-1.5 text-[13px] text-muted">
                  <span className="size-1.5 rounded-full bg-(--dashboard-series)" aria-hidden />{label}
                </dt>
                <dd className="mt-0.5 text-[1.375rem] leading-tight font-semibold tabular-nums">
                  {overview ? overview.account_types[metric].toLocaleString('zh-CN') : query.isPending ? <Skeleton className="h-6 w-14" /> : '—'}
                </dd>
              </div>
            ))}
        </dl>
      </section>

      <section className="mt-4" aria-labelledby="dashboard-trends">
        <div className="mb-2 flex min-h-10 items-center justify-between gap-3">
          <div>
            <h2 id="dashboard-trends" className="text-base font-semibold">新增趋势</h2>
            {series?.length ? (
              <p className="mt-0.5 text-xs text-muted"><Mono>{series[0].date}</Mono> 至 <Mono>{series.at(-1)?.date}</Mono> · 按北京时间统计</p>
            ) : null}
          </div>
          <div role="group" aria-label="趋势时间范围" className="flex rounded-md border border-border bg-surface p-0.5">
            {([7, 30] as const).map((range) => (
              <Button
                key={range}
                size="sm"
                variant="ghost"
                aria-pressed={days === range}
                className="h-7 px-2.5 text-xs text-muted aria-pressed:bg-raised aria-pressed:font-semibold aria-pressed:text-fg"
                onClick={() => setDays(range)}
              >
                近 {range} 天
              </Button>
            ))}
          </div>
        </div>
        {query.isError && overview ? (
          <ErrorBanner title="加载趋势失败" error={query.error} onRetry={() => void query.refetch()} />
        ) : null}
        {query.isPending ? (
          <div className="grid grid-cols-3 gap-2.5" aria-label="正在加载趋势">
            {trends.map(({ title }) => <Skeleton key={title} className="h-44" />)}
          </div>
        ) : null}
        {series?.length && !query.isError ? (
          <div className="grid grid-cols-3 gap-2.5">
            {trends.map((trend) => (
              <Suspense key={trend.metric} fallback={<Skeleton className="h-44" />}>
                <DashboardTrend trend={trend} series={series} className={trend.style} />
              </Suspense>
            ))}
          </div>
        ) : null}
      </section>
    </div>
  )
}
