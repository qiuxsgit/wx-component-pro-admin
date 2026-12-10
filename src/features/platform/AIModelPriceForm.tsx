import { Plus, X } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSaveAIModelPrice } from '@/lib/queries'
import type { AIModel, AIPriceInput, AIPriceRates, AIPriceVersion, AIPriceWindow } from '@/lib/types'

import { beijingDate, clockTime, modelIdentifier, priceFields, weekdays } from './aiModelPricing'

const presets = [
  { label: '每天', value: 127 },
  { label: '周一至周五', value: 31 },
  { label: '周六日', value: 96 },
] as const

const zeroRates: AIPriceRates = { input_miss_cost: '0', input_hit_cost: '0', output_cost: '0' }

function asMinutes(value: string) {
  const [hour, minute] = value.split(':').map(Number)
  return hour * 60 + minute
}

type WindowDraft = Omit<AIPriceWindow, 'start_min' | 'end_min'> & { key: number; start: string; end: string }

function RateFields({ rates, onChange }: {
  rates: AIPriceRates
  onChange: (key: keyof AIPriceRates, value: string) => void
}) {
  const id = useId()
  return priceFields.map(({ key, label }) => (
    <div className="min-w-0 space-y-1" key={key}>
      <Label htmlFor={id + key}>{label}</Label>
      <Input id={id + key} inputMode="decimal" value={rates[key]} onChange={(event) => onChange(key, event.target.value)} required />
    </div>
  ))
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
  const [enabled, setEnabled] = useState(version?.enabled ?? true)
  const [remark, setRemark] = useState(version?.remark ?? '')
  const [windows, setWindows] = useState<WindowDraft[]>(() => (version?.windows ?? []).map(({ start_min, end_min, ...window }, key) => ({
    ...window, key, start: clockTime(start_min), end: clockTime(end_min),
  })))
  const nextWindow = useRef(windows.length)
  const save = useSaveAIModelPrice()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { input_miss_cost, input_hit_cost, output_cost } = rates
    const input: AIPriceInput = {
      input_miss_cost: input_miss_cost.trim(), input_hit_cost: input_hit_cost.trim(), output_cost: output_cost.trim(),
      model_id: modelId, effective_at: (effective.length === 16 ? effective + ':00' : effective) + '+08:00',
      enabled, remark: remark.trim(),
      windows: windows.map((window) => ({
        input_miss_cost: window.input_miss_cost.trim(), input_hit_cost: window.input_hit_cost.trim(),
        output_cost: window.output_cost.trim(), weekdays: window.weekdays, remark: window.remark.trim(),
        start_min: asMinutes(window.start), end_min: asMinutes(window.end),
      })),
    }
    save.mutate({ id: version?.id, input }, { onSuccess: onSaved })
  }

  function addWindow() {
    const key = nextWindow.current++
    setWindows((previous) => [...previous, { ...zeroRates, key, weekdays: 127, start: '', end: '', remark: '' }])
  }

  return (
    <DialogContent className="w-[min(54rem,calc(100vw-2rem))]" closeDisabled={save.isPending}>
      <DialogHeader>
        <DialogTitle>{version ? '编辑定价版本' : '新建定价版本'}</DialogTitle>
        <DialogDescription>单价单位为人民币元 / 百万 Token。</DialogDescription>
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
                  <option key={model.id} value={model.id}>{model.name} · {modelIdentifier(model, models)}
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
          <fieldset className="rounded-md border border-border px-3 pb-3">
            <legend className="px-1 text-sm font-medium">默认档</legend>
            <p className="mb-2 text-xs text-muted">未匹配时段时使用，可填写闲时价。</p>
            <div className="grid grid-cols-3 gap-3">
              <RateFields rates={rates} onChange={(key, value) => setRates((previous) => ({ ...previous, [key]: value }))} />
            </div>
          </fieldset>
          <div className="flex items-center justify-between gap-3">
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
          ))}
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
          <Button type="submit" disabled={save.isPending}>保存版本</Button>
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
