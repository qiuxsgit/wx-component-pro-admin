import { useId, useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAIProviderModels, useAIProviders } from '@/lib/queries'
import type { AIModelChoice } from '@/lib/types'

export const aiSelectClass = 'h-9 w-full min-w-0 rounded-md border border-border-strong bg-bg px-2 text-sm text-fg'

export function AIModelPicker({ value, onChange, allowManual }: { allowManual?: boolean; value: AIModelChoice; onChange: (value: AIModelChoice) => void }) {
  const id = useId()
  const [manual, setManual] = useState(false)
  const providers = useAIProviders()
  const models = useAIProviderModels(manual ? '' : value.provider_id)
  const options = models.data?.items ?? []
  const showSaved = value.model && !options.some(option => option.id === value.model)
  return <div className="space-y-2">
    <div className="grid grid-cols-2 gap-3">
      <div className="min-w-0 space-y-1">
        <Label htmlFor={id + 'provider'}>提供商</Label>
        <select id={id + 'provider'} className={aiSelectClass} required value={value.provider_id}
          onChange={event => onChange({ provider_id: event.target.value, model: '', model_name: '' })}>
          <option value="">请选择提供商</option>
          {providers.data?.items.map(provider => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
        </select>
      </div>
      <div className="min-w-0 space-y-1">
        {manual ? <>
          <Label htmlFor={id + 'model'}>模型 ID</Label>
          <Input id={id + 'model'} required disabled={!value.provider_id} value={value.model}
            onChange={event => onChange({ ...value, model: event.target.value, model_name: event.target.value })} />
        </> : <>
          <Label htmlFor={id + 'model'}>模型</Label>
          <select id={id + 'model'} className={aiSelectClass} required value={value.model}
            disabled={!value.provider_id || !value.model && !options.length}
            onChange={event => {
              const model = event.target.value
              onChange({ ...value, model, model_name: options.find(item => item.id === model)?.display_name ?? model })
            }}>
            <option value="">请选择模型</option>
            {showSaved && <option value={value.model}>{value.model_name || value.model}</option>}
            {options.map(model => <option key={model.id} value={model.id}>{model.display_name || model.id}</option>)}
          </select>
        </>}
      </div>
    </div>
    {allowManual && <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={manual} onChange={event => {
        setManual(event.target.checked)
        onChange({ ...value, model: '', model_name: '' })
      }} />手动输入模型 ID
    </label>}
    {providers.isPending && <p className="text-xs text-muted" role="status">正在加载提供商…</p>}
    {providers.isError && <ErrorBanner title="加载提供商失败" error={providers.error} onRetry={() => void providers.refetch()} />}
    {providers.data?.items.length === 0 && <p className="text-xs text-muted">请先在「提供商」页面添加连接。</p>}
    {value.provider_id && models.isFetching && <p className="text-xs text-muted" role="status">正在获取模型列表…</p>}
    {models.isError && <ErrorBanner title="加载模型列表失败" error={models.error} onRetry={() => void models.refetch()} />}
    {models.data?.items.length === 0 && <p className="text-xs text-muted">该提供商未返回可用模型。</p>}
  </div>
}
