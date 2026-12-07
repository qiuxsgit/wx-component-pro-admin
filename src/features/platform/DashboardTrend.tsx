import { LineChart, type LineSeriesOption } from 'echarts/charts'
import { GridComponent, type GridComponentOption, TooltipComponent, type TooltipComponentOption } from 'echarts/components'
import { type ComposeOption, type EChartsType, graphic, init, use as registerCharts } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useId, useRef, useState } from 'react'

import type { DashboardCounts, DashboardData } from '@/lib/types'
import { cn } from '@/lib/utils'

registerCharts([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

type Options = ComposeOption<LineSeriesOption | GridComponentOption | TooltipComponentOption>
type Trend = { title: string; unit: string; color: string; metric: keyof DashboardCounts }

function chartOptions(trend: Trend, series: DashboardData['series'], chart: EChartsType): Options {
  const styles = getComputedStyle(chart.getDom())
  const color = (property: string) => styles.getPropertyValue(property).trim()
  const line = color(trend.color)
  const muted = color('--text-muted')
  const border = color('--border')
  return {
    animation: false,
    grid: { left: 8, right: 6, top: 10, bottom: 6, outerBoundsMode: 'same' },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: series.map(({ date }) => date.slice(5).replace('-', '/')),
      axisLine: { lineStyle: { color: border } },
      axisTick: { show: false },
      axisLabel: { color: muted, fontSize: 11, hideOverlap: true, showMaxLabel: true },
    },
    yAxis: {
      type: 'value',
      min: 0,
      minInterval: 1,
      splitNumber: 3,
      axisLabel: { color: muted, fontSize: 11 },
      splitLine: { lineStyle: { color: border } },
    },
    tooltip: {
      trigger: 'axis',
      confine: true,
      backgroundColor: color('--surface'),
      borderColor: border,
      textStyle: { color: color('--text'), fontSize: 12 },
      axisPointer: { lineStyle: { color: line } },
    },
    series: [{
      name: trend.unit,
      type: 'line',
      data: series.map((day) => day[trend.metric]),
      showSymbol: false,
      lineStyle: { color: line, width: 2 },
      itemStyle: { color: line },
      areaStyle: { color: new graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: line + '33' },
        { offset: 1, color: line + '04' },
      ]) },
    }],
  }
}

function TrendChart({ trend, series, titleId }: { trend: Trend; series: DashboardData['series']; titleId: string }) {
  const container = useRef<HTMLDivElement>(null)
  const chart = useRef<EChartsType>(null)
  const selected = useRef(-1)
  const [announcement, setAnnouncement] = useState('')
  const helpId = useId()

  useEffect(() => {
    const element = container.current!
    const instance = init(element)
    chart.current = instance
    const apply = () => instance.setOption(chartOptions(trend, series, instance))
    apply()
    const size = new ResizeObserver(() => instance.resize())
    size.observe(element)
    const theme = new MutationObserver(apply)
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => {
      size.disconnect()
      theme.disconnect()
      instance.dispose()
      chart.current = null
    }
  }, [series, trend])

  function showPoint(index: number) {
    selected.current = Math.max(0, Math.min(series.length - 1, index))
    const day = series[selected.current]
    chart.current?.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: selected.current })
    setAnnouncement(`${day.date}，${trend.unit} ${day[trend.metric]}`)
  }

  return (
    <>
      <div
        ref={container}
        role="group"
        tabIndex={0}
        aria-labelledby={titleId}
        aria-describedby={helpId}
        className="h-[9.125rem] rounded"
        onFocus={() => showPoint(series.length - 1)}
        onBlur={() => {
          chart.current?.dispatchAction({ type: 'hideTip' })
          setAnnouncement('')
        }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          showPoint(selected.current + (event.key === 'ArrowLeft' ? -1 : 1))
        }}
      />
      <p id={helpId} className="sr-only">使用左右方向键查看每天的数据。</p>
      <p role="status" className="sr-only">{announcement}</p>
    </>
  )
}

export function DashboardTrend({ trend, series, className }: { trend: Trend; series: DashboardData['series']; className: string }) {
  const titleId = useId()
  const count = series.reduce((sum, day) => sum + day[trend.metric], 0)

  return (
    <article className={cn('rounded-lg border border-border bg-surface px-3 pt-2.5 pb-1.5', className)}>
      <h3 id={titleId} className="flex items-center gap-1.5 text-sm font-semibold">
        <span className="size-1.5 rounded-full bg-(--dashboard-series)" aria-hidden />
        {trend.title}
      </h3>
      <p className="mt-0.5 text-xs text-muted">
        <strong className="text-(--dashboard-series) tabular-nums">{count.toLocaleString('zh-CN')}</strong> {trend.unit}
        {count === 0 ? ' · 该区间暂无新增' : null}
      </p>
      <TrendChart trend={trend} series={series} titleId={titleId} />
    </article>
  )
}
