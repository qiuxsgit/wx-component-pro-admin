import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useAIUsageOptions } from '@/lib/queries'
import type { AIUsageFilter, AIUsageOption, AIUsageSource } from '@/lib/types'

import { initialAIUsageFilter, usageSources } from './aiUsage'

function UsageSelect({ label, value, options = [], onChange }: {
  label: string
  value?: string
  options?: AIUsageOption[]
  onChange: (value: string | undefined) => void
}) {
  return (
    <label className="grid w-32 gap-1 text-xs text-muted">
      {label}
      <select className="h-8 w-full rounded-md border border-border-strong bg-bg px-2 text-[13px] text-fg focus-visible:outline-accent"
        value={value ?? ''} onChange={(event) => onChange(event.currentTarget.value || undefined)}>
        <option value="">全部</option>
        {value && !options.some(({ id }) => id === value) && <option value={value}>{value}</option>}
        {options.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
  )
}

export function AIUsageFilters({ filter, onChange, records = false }: {
  filter: AIUsageFilter
  onChange: (filter: AIUsageFilter) => void
  records?: boolean
}) {
  const { start, end } = filter
  const options = useAIUsageOptions({ start, end })
  return (
    <Card className="mb-3 px-3 py-2.5">
      <div className="flex flex-wrap items-end gap-2.5">
        <fieldset className="grid gap-1 text-xs text-muted">
          <legend>时间范围</legend>
          <div className="flex items-center gap-1.5">
            <Input className="h-8 w-31 px-2 text-[13px]" aria-label="开始日期" type="date" value={start} max={end}
              onChange={(event) => onChange({ ...filter, start: event.currentTarget.value })} />
            <span>至</span>
            <Input className="h-8 w-31 px-2 text-[13px]" aria-label="结束日期" type="date" value={end} min={start}
              onChange={(event) => onChange({ ...filter, end: event.currentTarget.value })} />
          </div>
        </fieldset>
        <UsageSelect label="工作空间" value={filter.workspace_id} options={options.data?.workspaces}
          onChange={(workspace_id) => onChange({ ...filter, workspace_id })} />
        <UsageSelect label="Agent" value={filter.agent_id} options={options.data?.agents}
          onChange={(agent_id) => onChange({ ...filter, agent_id })} />
        <UsageSelect label="用户" value={filter.user_id} options={options.data?.users}
          onChange={(user_id) => onChange({ ...filter, user_id })} />
        {records && <>
          <UsageSelect label="模型" value={filter.model} options={options.data?.models}
            onChange={(model) => onChange({ ...filter, model })} />
          <UsageSelect label="用量来源" value={filter.source} options={Object.entries(usageSources).map(([id, name]) => ({ id, name }))}
            onChange={(source) => onChange({ ...filter, source: source as AIUsageSource | undefined })} />
        </>}
        <Button className="ml-auto h-8" size="sm" variant="outline" onClick={() => onChange(initialAIUsageFilter())}>重置</Button>
      </div>
      {options.isError && <div className="mt-2 flex items-center gap-2 text-[13px] text-bad" role="alert">
        筛选选项加载失败
        <Button variant="ghost" size="sm" onClick={() => void options.refetch()}>重试</Button>
      </div>}
    </Card>
  )
}
