import { useId, useState, type FormEvent } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useSaveAIModelBilling } from '@/lib/queries'
import type { AIModel, AIModelChoice } from '@/lib/types'

import { AIModelPicker, aiSelectClass } from './AIModelPicker'

export function AIModelBillingEditor({ item, onSaved }: { item?: AIModel; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild><Button size="sm" variant={item ? 'link' : 'outline'}>{item ? '编辑用量' : '配置模型用量'}</Button></DialogTrigger>
    {open && <BillingForm item={item} onSaved={() => { setOpen(false); onSaved() }} />}
  </Dialog>
}

function BillingForm({ item, onSaved }: { item?: AIModel; onSaved: () => void }) {
  const id = useId()
  const [model, setModel] = useState<AIModelChoice>(item ?? { provider_id: '', model: '', model_name: '' })
  const [hasTokenLimits, setHasTokenLimits] = useState(!item || Boolean(item.billing_limits?.input_limit))
  const save = useSaveAIModelBilling()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const { provider_id, model: modelID, model_name } = model
    save.mutate({ provider_id, model: modelID, model_name, markup: String(data.get('markup')), image: !hasTokenLimits, billing_limits: hasTokenLimits ? {
      input_limit: Number(data.get('input_limit')), output_limit: Number(data.get('output_limit')),
      output_field: String(data.get('output_field')),
    } : { input_limit: 0, output_limit: 0, output_field: '' } }, { onSuccess: onSaved })
  }
  return <DialogContent className="w-[34rem]" closeDisabled={save.isPending}>
    <DialogHeader><DialogTitle>{item ? '编辑计费用量' : '配置模型用量'}</DialogTitle>
      <DialogDescription>设置模型的扣点倍率与单次调用用量上限。</DialogDescription></DialogHeader>
    <form className="flex min-h-0 flex-col" onSubmit={submit}>
      <DialogBody className="space-y-3">
        {save.isError && <ErrorBanner title="保存用量配置失败" error={save.error} />}
        {item ? <div className="text-sm">{item.provider_name} · {item.model_name}</div> : <AIModelPicker value={model} onChange={setModel} />}
        <div className="space-y-1"><Label htmlFor={id + 'markup'}>加价倍率</Label>
          <Input id={id + 'markup'} name="markup" inputMode="decimal" defaultValue={item?.markup ?? '1.00'} required /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-accent" checked={hasTokenLimits}
          onChange={(event) => setHasTokenLimits(event.target.checked)} />设置文本 Token 上限</label>
        {hasTokenLimits && <><div className="grid grid-cols-2 gap-3">
          <div className="space-y-1"><Label htmlFor={id + 'input'}>输入 Token 上限</Label>
            <Input id={id + 'input'} name="input_limit" type="number" min={1} max={Number.MAX_SAFE_INTEGER} defaultValue={item?.billing_limits?.input_limit || ''} required /></div>
          <div className="space-y-1"><Label htmlFor={id + 'output'}>输出 Token 上限</Label>
            <Input id={id + 'output'} name="output_limit" type="number" min={1} max={Number.MAX_SAFE_INTEGER} defaultValue={item?.billing_limits?.output_limit || ''} required /></div>
        </div>
        <div className="space-y-1"><Label htmlFor={id + 'output_field'}>输出上限参数</Label>
          <select id={id + 'output_field'} className={aiSelectClass} name="output_field" defaultValue={item?.billing_limits?.output_field || 'max_tokens'}>
            <option value="max_tokens">max_tokens</option><option value="max_completion_tokens">max_completion_tokens</option>
          </select></div></>}
      </DialogBody>
      <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={save.isPending}>取消</Button></DialogClose>
        <Button disabled={save.isPending || !model.model} type="submit">保存用量</Button></DialogFooter>
    </form>
  </DialogContent>
}
