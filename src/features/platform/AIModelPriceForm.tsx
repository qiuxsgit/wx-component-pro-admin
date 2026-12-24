import { Plus, X } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSaveAIModelPrice } from '@/lib/queries'
import type { AIImageLimit, AIModel, AIPriceInput, AIPriceMeter, AIPriceRange, AIPriceRates, AIPriceTier, AIPriceTiming, AIPriceVersion, AIPriceWindow } from '@/lib/types'

import { beijingDate, clockTime, fieldsForMeter, meters, modelIdentifier, priceTrial, services, weekdays } from './aiModelPricing'
import { aiSelectClass } from './AIModelPicker'

const presets = [
  { label: '每天', value: 127 },
  { label: '周一至周五', value: 31 },
  { label: '周六日', value: 96 },
] as const

const zeroRates: AIPriceRates = { input_miss_cost: '0', input_hit_cost: '0', output_cost: '0' }
const initialImageLimit: AIImageLimit = { width: 1536, height: 1024, quality: 'medium', input_tokens: 0, output_tokens: 0 }

function asMinutes(value: string) {
  const [hour, minute] = value.split(':').map(Number)
  return hour * 60 + minute
}

type WindowDraft = Omit<AIPriceWindow, 'start_min' | 'end_min'> & { key: number; start: string; end: string }

function RateFields({ rates, onChange, meter = 'text_token' }: {
  rates: AIPriceRates
  onChange: (key: keyof AIPriceRates, value: string) => void
  meter?: AIPriceMeter
}) {
  const id = useId()
  return fieldsForMeter(meter).map(({ key, label, optional }) => (
    <div className="min-w-0 space-y-1" key={key}>
      <Label htmlFor={id + key}>{label}</Label>
      <Input id={id + key} inputMode="decimal" value={rates[key] ?? ''} onChange={(event) => onChange(key, event.target.value)} required={!optional} />
    </div>
  ))
}

function RangeFields({ label, range, change }: {
  label: string
  range?: AIPriceRange
  change: (range: AIPriceRange) => void
}) {
  const id = useId()
  return <div className="grid grid-cols-2 gap-2">
    <div className="space-y-1"><Label htmlFor={id + 'min'}>{label}下限</Label>
      <Input id={id + 'min'} type="number" min={0} max={Number.MAX_SAFE_INTEGER} value={range?.min || ''}
        onChange={(event) => change({ ...range, min: Number(event.target.value) || undefined })} /></div>
    <div className="space-y-1"><Label htmlFor={id + 'max'}>{label}上限</Label>
      <Input id={id + 'max'} type="number" min={1} max={Number.MAX_SAFE_INTEGER} value={range?.max || ''}
        onChange={(event) => change({ ...range, max: Number(event.target.value) || undefined })} /></div>
  </div>
}

type TierDraft = AIPriceTier & { key: number }
function TierFields({ tier, meter, index, change, remove }: {
  tier: TierDraft
  meter: AIPriceMeter
  index: number
  change: (patch: Partial<AIPriceTier>) => void
  remove: () => void
}) {
  const id = useId()
  return <fieldset className="min-w-0 space-y-3 rounded-md border border-border px-3 pb-3">
    <legend className="px-1 text-sm font-medium">计费档 {index + 1}</legend>
    <div className="grid grid-cols-[repeat(4,minmax(0,1fr))_auto] items-end gap-2">
      <div className="space-y-1"><Label htmlFor={id + 'service'}>实际服务档</Label>
        <select id={id + 'service'} className={aiSelectClass} value={tier.service_tier ?? ''} onChange={(event) => change({ service_tier: event.target.value })}>
          {services.map(service => <option key={service.value} value={service.value}>{service.label}</option>)}
        </select></div>
      <div className="space-y-1"><Label htmlFor={id + 'date'}>指定日期</Label>
        <Input id={id + 'date'} type="date" value={tier.date ?? ''} onChange={(event) => change({ date: event.target.value, weekdays: undefined })} /></div>
      <div className="space-y-1"><Label htmlFor={id + 'start'}>开始</Label>
        <Input id={id + 'start'} type="time" value={tier.start_min === undefined ? '' : clockTime(tier.start_min)}
          onInput={(event) => change({ start_min: event.currentTarget.value ? asMinutes(event.currentTarget.value) : undefined })} /></div>
      <div className="space-y-1"><Label htmlFor={id + 'end'}>结束</Label>
        <Input id={id + 'end'} type="time" value={tier.end_min === undefined ? '' : clockTime(tier.end_min)}
          onInput={(event) => change({ end_min: event.currentTarget.value ? asMinutes(event.currentTarget.value) : undefined })} /></div>
      <Button type="button" size="icon" variant="ghost" aria-label={`移除计费档 ${index + 1}`} onClick={remove}><X /></Button>
    </div>
    {!tier.date && <div className="flex flex-wrap gap-2 text-sm">{weekdays.map((day, i) => <label key={day} className="inline-flex items-center gap-1">
      <input type="checkbox" className="accent-accent" checked={Boolean((tier.weekdays ?? 0) & (1 << i))}
        onChange={() => change({ weekdays: (tier.weekdays ?? 0) ^ (1 << i) })} />{day}</label>)}</div>}
    {meter !== 'image_count' && <><RangeFields label="输入 Token" range={tier.input} change={(input) => change({ input })} />
      <RangeFields label="输出 Token" range={tier.output} change={(output) => change({ output })} /></>}
    {meter !== 'text_token' && <RangeFields label="输出图片像素" range={tier.pixels} change={(pixels) => change({ pixels })} />}
    <div className="grid grid-cols-3 gap-2"><RateFields rates={tier} meter={meter} onChange={(key, value) => change({ [key]: value })} /></div>
  </fieldset>
}

function WindowFields({ index, window, change, remove }: {
  index: number
  window: WindowDraft
  change: (patch: Partial<WindowDraft>) => void
  remove: () => void
}) {
  const id = useId()
  return (
    <fieldset className="min-w-0 space-y-2 rounded-md border border-border px-3 pb-3">
      <legend className="px-1 text-sm font-medium">时段 {index + 1}</legend>
      <div className="flex flex-wrap items-center gap-x-2 text-sm">
        {weekdays.map((day, i) => (
          <label className="inline-flex items-center gap-1 whitespace-nowrap" key={day}>
            <input type="checkbox" className="accent-accent" checked={Boolean(window.weekdays & (1 << i))}
              onChange={() => change({ weekdays: window.weekdays ^ (1 << i) })} />
            {day}
          </label>
        ))}
        <div className="flex">
          {presets.map(({ label, value }) => (
            <Button type="button" size="sm" variant="link" className="px-2" key={label}
              onClick={() => change({ weekdays: value })}>{label}</Button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-[repeat(6,minmax(0,1fr))_auto] items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor={id + 'start'}>开始</Label>
          <Input id={id + 'start'} type="time" value={window.start} onInput={(event) => change({ start: event.currentTarget.value })} required />
        </div>
        <div className="space-y-1">
          <Label htmlFor={id + 'end'}>结束</Label>
          <Input id={id + 'end'} type="time" value={window.end} onInput={(event) => change({ end: event.currentTarget.value })} required />
        </div>
        <RateFields rates={window} onChange={(key, value) => change({ [key]: value })} />
        <div className="space-y-1">
          <Label htmlFor={id + 'remark'}>备注</Label>
          <Input id={id + 'remark'} maxLength={255} value={window.remark} onChange={(event) => change({ remark: event.target.value })} />
        </div>
        <Button type="button" size="icon" variant="ghost" aria-label={`移除时段 ${index + 1}`} onClick={remove}><X /></Button>
      </div>
    </fieldset>
  )
}

function PriceForm({ models, version, onSaved }: {
  models: AIModel[]
  version?: AIPriceVersion
  onSaved: () => void
}) {
  const id = useId()
  const [modelId, setModelId] = useState(version?.model_id ?? '')
  const [effective, setEffective] = useState(() => beijingDate(version?.effective_at ?? Date.now()))
  const [rates, setRates] = useState<AIPriceRates>(version ?? zeroRates)
  const [meter, setMeter] = useState<AIPriceMeter>(version?.meter ?? 'text_token')
  const [ratedAt, setRatedAt] = useState<AIPriceTiming>(version?.rated_at ?? 'start')
  const [serviceTier, setServiceTier] = useState(version?.service_tier ?? '')
  const [tiers, setTiers] = useState<TierDraft[]>(() => (version?.tiers ?? []).map((tier, key) => ({ ...tier, key })))
  const [imageLimits, setImageLimits] = useState<AIImageLimit[]>(version?.image_limits?.length ? version.image_limits : [initialImageLimit])
  const [trial, setTrial] = useState({ input: 1000, output: 1000 })
  const [enabled, setEnabled] = useState(version?.enabled ?? true)
  const [remark, setRemark] = useState(version?.remark ?? '')
  const [windows, setWindows] = useState<WindowDraft[]>(() => (version?.windows ?? []).map(({ start_min, end_min, ...window }, key) => ({
    ...window, key, start: clockTime(start_min), end: clockTime(end_min),
  })))
  const nextWindow = useRef(windows.length)
  const nextTier = useRef(tiers.length)
  const save = useSaveAIModelPrice()
  const selectedModel = models.find(model => model.id === modelId)
  const countOnly = selectedModel?.image_adapter === 'toapis'
  const trialAmount = selectedModel && priceTrial(rates, meter, meter === 'image_count' ? { input: 0, output: 1 } : trial, selectedModel.markup)

  function rateInput(source: AIPriceRates) {
    return Object.fromEntries(fieldsForMeter(meter).map(({ key }) => [key, (source[key] ?? '').trim()]))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { input_miss_cost, input_hit_cost, output_cost } = rates
    const input: AIPriceInput = {
      input_miss_cost: input_miss_cost.trim(), input_hit_cost: input_hit_cost.trim(), output_cost: output_cost.trim(),
      ...rateInput(rates), meter, rated_at: ratedAt, service_tier: meter === 'text_token' ? serviceTier : '',
      model_id: modelId, effective_at: (effective.length === 16 ? effective + ':00' : effective) + '+08:00',
      enabled, remark: remark.trim(),
      windows: (meter === 'text_token' && tiers.length === 0 ? windows : []).map((window) => ({
        input_miss_cost: window.input_miss_cost.trim(), input_hit_cost: window.input_hit_cost.trim(),
        output_cost: window.output_cost.trim(), weekdays: window.weekdays, remark: window.remark.trim(),
        start_min: asMinutes(window.start), end_min: asMinutes(window.end),
      })),
      tiers: tiers.map(({ service_tier, date, weekdays, start_min, end_min, input, output, pixels, ...tier }) => ({
        ...zeroRates, ...rateInput(tier), service_tier, date, weekdays, start_min, end_min, input, output, pixels,
      })),
      image_limits: meter === 'image_token' ? imageLimits : undefined,
    }
    save.mutate({ id: version?.id, input }, { onSuccess: onSaved })
  }

  function addWindow() {
    const key = nextWindow.current++
    setWindows((previous) => [...previous, { ...zeroRates, key, weekdays: 127, start: '', end: '', remark: '' }])
  }

  function addTier() {
    const key = nextTier.current++
    if (tiers.length === 0 && meter === 'text_token' && windows.length > 0) {
      const converted = windows.map(({ start, end, weekdays, input_miss_cost, input_hit_cost, output_cost }) => ({
        input_miss_cost, input_hit_cost, output_cost,
        key: nextTier.current++, weekdays, start_min: asMinutes(start), end_min: asMinutes(end),
      }))
      setTiers([{ ...zeroRates, ...rateInput(rates), key }, ...converted])
      return
    }
    setTiers(previous => [...previous, { ...zeroRates, ...rateInput(rates), key }])
  }

  return (
    <DialogContent className="w-[min(54rem,calc(100vw-2rem))]" closeDisabled={save.isPending}>
      <DialogHeader>
        <DialogTitle>{version ? '编辑定价版本' : '新建定价版本'}</DialogTitle>
        <DialogDescription>按供应商及模型配置在线接口价格。{meter === 'image_count' ? '单位为人民币元 / 张。' : 'Token 单价为人民币元 / 百万 Token。'}</DialogDescription>
      </DialogHeader>
      <form className="flex min-h-0 flex-col" onSubmit={submit}>
        <DialogBody className="space-y-4">
          {save.isError && <ErrorBanner title="保存定价失败" error={save.error} />}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor={id + 'model'}>模型</Label>
              <select id={id + 'model'} className="h-9 w-full rounded-md border border-border-strong bg-bg px-2 text-sm text-fg"
                value={modelId} onChange={(event) => setModelId(event.target.value)} required>
                <option value="">请选择模型</option>
                {models.map((model) => (
                  <option key={model.id} value={model.id}>{model.model_name} · {modelIdentifier(model)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor={id + 'effective'}>生效时间（北京时间）</Label>
              <Input id={id + 'effective'} type="datetime-local" step={1} value={effective}
                onInput={(event) => setEffective(event.currentTarget.value)} required />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1"><Label htmlFor={id + 'meter'}>计量方式</Label>
              <select id={id + 'meter'} className={aiSelectClass} value={meter}
                onChange={(event) => { setMeter(event.target.value as AIPriceMeter); setTiers([]) }}>
                {meters.map(item => <option disabled={countOnly && item.value === 'image_token'} key={item.value} value={item.value}>{item.label}</option>)}
              </select></div>
            <div className="space-y-1"><Label htmlFor={id + 'rated'}>计价时点</Label>
              <select id={id + 'rated'} className={aiSelectClass} value={ratedAt} onChange={(event) => setRatedAt(event.target.value as AIPriceTiming)}>
                <option value="start">请求发起</option><option value="finish">请求完成</option>
              </select></div>
            {meter === 'text_token' && <div className="space-y-1"><Label htmlFor={id + 'requested'}>请求服务档</Label>
              <select id={id + 'requested'} className={aiSelectClass} value={serviceTier} onChange={(event) => setServiceTier(event.target.value)}>
                {services.map(item => <option key={item.value} value={item.value}>{item.value ? item.label : '由供应商决定'}</option>)}
              </select></div>}
          </div>
          {tiers.length === 0 && <fieldset className="rounded-md border border-border px-3 pb-3">
            <legend className="px-1 text-sm font-medium">默认档</legend>
            <p className="mb-2 text-xs text-muted">未匹配时段时使用，可填写闲时价。</p>
            <div className="grid grid-cols-3 gap-3">
              <RateFields rates={rates} meter={meter} onChange={(key, value) => setRates((previous) => ({ ...previous, [key]: value }))} />
            </div>
          </fieldset>}
          {meter === 'text_token' && tiers.length === 0 && <><div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-medium">时段档</h3>
              <p className="text-xs text-muted">结束时刻不计入。跨零点时按调用当天的星期匹配。</p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={addWindow}><Plus />添加时段</Button>
          </div>
          {windows.map((window, index) => (
            <WindowFields key={window.key} window={window} index={index}
              change={(patch) => setWindows((previous) => previous.map((entry) => entry.key === window.key ? { ...entry, ...patch } : entry))}
              remove={() => setWindows((previous) => previous.filter((entry) => entry.key !== window.key))} />
          ))}</>}
          <div className="flex items-center justify-between gap-3">
            <div><h3 className="text-sm font-medium">在线计费档</h3>
              <p className="text-xs text-muted">可按日期、服务档与用量区间选价。区间下限不含、上限包含，留空表示不限。</p></div>
            <Button type="button" size="sm" variant="outline" onClick={addTier}><Plus />添加计费档</Button>
          </div>
          {tiers.map((tier, index) => <TierFields key={tier.key} tier={tier} index={index} meter={meter}
            change={(patch) => setTiers(previous => previous.map(entry => entry.key === tier.key ? { ...entry, ...patch } : entry))}
            remove={() => setTiers(previous => previous.filter(entry => entry.key !== tier.key))} />)}
          {meter === 'image_token' && <fieldset className="space-y-2 rounded-md border border-border px-3 pb-3">
            <legend className="px-1 text-sm font-medium">图片规格用量上限</legend>
            <p className="text-xs text-muted">首行作为生成时使用的规格。</p>
            {imageLimits.map((limit, index) => <div key={index} className="grid grid-cols-[repeat(5,minmax(0,1fr))_auto] items-end gap-2">
              {([
                { key: 'width', label: '宽度' }, { key: 'height', label: '高度' }, { key: 'quality', label: '质量' },
                { key: 'input_tokens', label: '文字输入 Token 上限' }, { key: 'output_tokens', label: '图片输出 Token 上限' },
              ] as const).map(({ key, label }) => <div className="space-y-1" key={key}>
                <Label htmlFor={id + key + index}>{label}</Label>
                <Input id={id + key + index} type={key === 'quality' ? 'text' : 'number'} min={1} value={limit[key] || ''} required
                  onChange={(event) => setImageLimits(previous => previous.map((item, i) => i === index ? {
                    ...item, [key]: key === 'quality' ? event.target.value : Number(event.target.value),
                  } : item))} />
              </div>)}
              <Button type="button" size="icon" variant="ghost" disabled={imageLimits.length === 1} aria-label={`移除图片规格 ${index + 1}`}
                onClick={() => setImageLimits(previous => previous.filter((_, i) => index !== i))}><X /></Button>
            </div>)}
            <Button type="button" size="sm" variant="outline" onClick={() => setImageLimits(previous => [...previous, { ...initialImageLimit }])}><Plus />添加图片规格</Button>
          </fieldset>}
          {tiers.length === 0 && selectedModel && <fieldset className="rounded-md border border-border px-3 pb-3">
            <legend className="px-1 text-sm font-medium">默认档试算</legend>
            {meter !== 'image_count' && <div className="grid grid-cols-2 gap-3">
              {(['input', 'output'] as const).map((key) => <div key={key} className="space-y-1"><Label htmlFor={id + 'trial' + key}>{key === 'input' ? '未缓存输入 Token' : '输出 Token'}</Label>
                <Input id={id + 'trial' + key} type="number" min={0} max={Number.MAX_SAFE_INTEGER} value={trial[key]}
                  onChange={(event) => setTrial(previous => ({ ...previous, [key]: Number(event.target.value) }))} /></div>)}
            </div>}
            <p className="mt-2 text-sm text-muted">{meter === 'image_count' ? '生成一张 · ' : ''}含倍率成本 {trialAmount === null ? '—' : `¥${trialAmount}`}</p>
          </fieldset>}
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" className="accent-accent" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
            启用此版本
          </label>
          <div className="space-y-1">
            <Label htmlFor={id + 'remark'}>备注</Label>
            <Input id={id + 'remark'} maxLength={255} value={remark} onChange={(event) => setRemark(event.target.value)} />
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={save.isPending}>取消</Button></DialogClose>
          {countOnly && meter === 'image_token' && <p className="text-sm text-bad">ToAPIs 生图仅支持按张计费。</p>}
          <Button type="submit" disabled={save.isPending || (countOnly && meter === 'image_token')}>保存版本</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

export function AIModelPriceEditor({ models, version, onSaved }: {
  models: AIModel[]
  version?: AIPriceVersion
  onSaved: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {version ? <Button variant="link" size="sm" className="px-1.5">编辑</Button>
          : <Button size="sm" disabled={models.length === 0}><Plus />新建版本</Button>}
      </DialogTrigger>
      {open && <PriceForm models={models} version={version} onSaved={() => { setOpen(false); onSaved() }} />}
    </Dialog>
  )
}
