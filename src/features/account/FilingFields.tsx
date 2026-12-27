import { Check } from 'lucide-react'

import { Input } from '@/components/ui/input'
import { fieldError, mask, type Field } from '@/lib/mpFilingFields'
import { cn } from '@/lib/utils'

export function FilingSteps({ titles, current }: { titles: string[]; current: number }) {
  return <ol className="flex items-center gap-3 py-2 text-[13px]">
    {titles.map((title, i) => <li className="flex flex-1 items-center gap-2 last:flex-none" key={title}
      aria-current={i === current ? 'step' : undefined}>
      <span className={cn('grid size-6 place-items-center rounded-full border',
        i < current ? 'border-ok-bd bg-ok-bg text-ok' : i === current ? 'border-fg bg-fg text-surface' : 'text-muted')}>
        {i < current ? <Check className="size-4" /> : i + 1}
      </span>
      <span className={i === current ? 'font-semibold' : 'text-muted'}>{title}</span>
      {i < titles.length - 1 && <span className="h-px flex-1 bg-border" />}
    </li>)}
  </ol>
}

export function FilingFields({ fields, validate, changed }: { fields: Field[]; validate: boolean; changed: () => void }) {
  return <div className="grid grid-cols-2 gap-x-5 gap-y-3">{fields.map(f => {
    const invalid = fieldError(f)
    const masked = mask(String(f.value))
    const props = { 'aria-label': f.title, 'aria-invalid': validate && !!invalid }
    return <label key={f.key} data-invalid={!!invalid} className="min-w-0 space-y-1 text-[13px]">
      <span className="block">{!f.optional && !f.readOnly && <b className="text-bad">* </b>}{f.title}</span>
      {f.choices ? <select {...props} multiple={f.multiple}
        className="min-h-9 w-full rounded-md border border-border-strong bg-bg px-2 py-1 text-sm text-fg focus:border-accent aria-[invalid=true]:border-bad"
        value={f.multiple ? (Array.isArray(f.value) ? f.value.map(String) : []) : String(f.value || '')}
        onChange={e => {
          const selected = e.currentTarget.selectedOptions
          const option = f.choices?.find(o => String(o.value) === e.target.value)
          f.write(f.multiple ? Array.from(selected, o => Number(o.value)) : option?.value ?? '')
          changed()
        }}>
        {!f.multiple && <option value="" disabled={!f.optional}>请选择{f.title}</option>}
        {f.choices.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
      </select> : <Input {...props} autoComplete="off" value={String(f.value ?? '')} readOnly={f.readOnly} placeholder={f.hint}
        onFocus={e => { if (masked) e.target.select() }}
        onChange={e => {
          const v = e.target.value
          if (f.numeric && /\D/.test(v) || masked && /[*•＊]/.test(v)) return
          f.write(f.numeric ? (v ? Number(v) : '') : v)
          changed()
        }} />}
      {validate && invalid ? <span className="block text-xs text-bad" role="alert">{invalid}</span>
        : masked ? <span className="block text-xs text-muted">已隐藏部分内容，修改时请整项替换</span>
        : f.multiple && <span className="block text-xs text-muted">{f.hint}，按住 Ctrl 或 ⌘ 可多选</span>}
    </label>
  })}</div>
}
