import { LineChart, type LineSeriesOption } from 'echarts/charts'
import { GridComponent, type GridComponentOption, TooltipComponent, type TooltipComponentOption } from 'echarts/components'
import { type ComposeOption, type EChartsType, graphic, init, use as registerCharts } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useId, useRef, useState } from 'react'

import { Card } from '@/components/ui/card'
import type { AIUsageDay } from '@/lib/types'

import { costLabel, countLabel } from './aiUsage'

registerCharts([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

type Options = ComposeOption<LineSeriesOption | GridComponentOption | TooltipComponentOption>
const axisNumber = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 14 })

function daySummary(day: AIUsageDay) {
  const cost = day.cost ?? (day.calls === 0 ? '0' : null)
  return [
    day.date,
    `模型成本 ${cost === null ? '未知' : costLabel(cost)}`,
    `其中估算 ${costLabel(day.estimated_cost)}`,
    `${countLabel(day.calls)} 次调用 · ${countLabel(day.unknown_count)} 笔成本未知`,
  ]
}

function chartOptions(days: AIUsageDay[], chart: EChartsType): Options {
  const styles = getComputedStyle(chart.getDom())
  const color = (property: string) => styles.getPropertyValue(property).trim()
  const line = color('--chart-users')
  const muted = color('--text-muted')
  const border = color('--border')
  const warning = color('--warn')
  return {
    animation: false,
    grid: { left: 12, right: 10, top: 12, bottom: 8, outerBoundsMode: 'same' },
    xAxis: {
      type: 'category', boundaryGap: false, data: days.map(({ date }) => date.slice(5)),
      axisLine: { lineStyle: { color: border } }, axisTick: { show: false },
      axisLabel: { color: muted, fontSize: 11, hideOverlap: true, showMaxLabel: true },
    },
    yAxis: {
      type: 'value', min: 0, splitNumber: 4,
      axisLabel: { color: muted, fontSize: 11, formatter: (value: number) => `¥${axisNumber.format(value)}` },
      splitLine: { lineStyle: { color: border } },
    },
    tooltip: {
      trigger: 'axis', confine: true, renderMode: 'richText',
      backgroundColor: color('--surface'), borderColor: border,
      textStyle: { color: color('--text'), fontSize: 12 }, axisPointer: { lineStyle: { color: line } },
      formatter: (params) => {
        const point = Array.isArray(params) ? params[0] : params
        return point ? daySummary(days[point.dataIndex]).join('\n') : ''
      },
    },
    series: [{
      name: '已知模型成本',
      type: 'line',
      data: days.map((day) => day.cost !== null ? Number(day.cost) : day.calls === 0 ? 0 : '-'),
      showSymbol: days.length <= 31,
      symbolSize: 5,
      lineStyle: { color: line, width: 2 },
      itemStyle: { color: line },
      areaStyle: { color: new graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: line + '30' }, { offset: 1, color: line + '04' },
      ]) },
    }, {
      type: 'line', showSymbol: true, symbolSize: 7, lineStyle: { opacity: 0 }, emphasis: { disabled: true },
      data: days.map((day) => ({ value: 0, symbol: day.cost === null && day.calls > 0 ? 'emptyCircle' : 'none' })),
      itemStyle: { color: warning },
    }],
  }
}

export function AIUsageTrend({ days }: { days: AIUsageDay[] }) {
  const container = useRef<HTMLDivElement>(null)
  const chart = useRef<EChartsType>(null)
  const selected = useRef(-1)
  const [announcement, setAnnouncement] = useState('')
  const titleId = useId()
  const helpId = useId()

  useEffect(() => {
    const element = container.current
    if (!element) return
    const instance = init(element)
    chart.current = instance
    const apply = () => instance.setOption(chartOptions(days, instance))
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
  }, [days])

  function showPoint(index: number) {
    selected.current = Math.max(0, Math.min(days.length - 1, index))
    const day = days[selected.current]
    chart.current?.dispatchAction({ type: 'showTip', seriesIndex: 1, dataIndex: selected.current })
    setAnnouncement(daySummary(day).join('，'))
  }

  return (
    <Card className="mb-3 px-3.5 py-3">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold" id={titleId}>日消耗曲线</h2>
          <p className="mt-0.5 text-xs text-muted">按北京时间统计 · 人民币</p>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="w-3.5 rounded-full border-t-2 border-(--chart-users)" aria-hidden />已知模型成本
          </span>
          {days.some((day) => day.cost === null && day.calls > 0) && <span className="flex items-center gap-1.5">
            <span className="size-2 rounded-full border border-warn" aria-hidden />成本未知
          </span>}
        </div>
      </div>
      {days.length === 0 ? <p className="py-6 text-center text-sm text-muted">该时间范围内暂无趋势数据</p> : <>
        <div ref={container} role="group" tabIndex={0} aria-labelledby={titleId} aria-describedby={helpId}
          className="h-60 rounded-md focus-visible:outline-accent"
          onFocus={() => showPoint(days.length - 1)}
          onBlur={() => {
            chart.current?.dispatchAction({ type: 'hideTip' })
            setAnnouncement('')
          }}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            showPoint(selected.current + (event.key === 'ArrowLeft' ? -1 : 1))
          }} />
        <p id={helpId} className="sr-only">使用左右方向键查看每天的模型成本。</p>
        <p role="status" className="sr-only">{announcement}</p>
      </>}
    </Card>
  )
}
