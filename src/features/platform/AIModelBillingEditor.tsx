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
    <DialogTrigger asChild><Button size="sm" variant={item ? 'link' : 'outline'}>{item ? '编辑模型' : '配置计费模型'}</Button></DialogTrigger>
    {open && <BillingForm item={item} onSaved={() => { setOpen(false); onSaved() }} />}
  </Dialog>
}

function BillingForm({ item, onSaved }: { item?: AIModel; onSaved: () => void }) {
  const id = useId()
  const [model, setModel] = useState<AIModelChoice>(item ?? { provider_id: '', model: '', model_name: '' })
  const [adapter, setAdapter] = useState<AIModel['image_adapter'] | undefined>(item?.image_adapter)
  const save = useSaveAIModelBilling()
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const { provider_id, model: modelID, model_name } = model
    save.mutate({ provider_id, model: modelID.trim(), model_name: model_name.trim(), image_adapter: adapter, markup: String(data.get('markup')) }, { onSuccess: onSaved })
  }
  return <DialogContent className="w-[34rem]" closeDisabled={save.isPending}>
    <DialogHeader><DialogTitle>{item ? '编辑计费模型' : '配置计费模型'}</DialogTitle>
      <DialogDescription>设置模型成本换算为工作空间点数时使用的加价倍率。</DialogDescription></DialogHeader>
    <form className="flex min-h-0 flex-col" onSubmit={submit}>
      <DialogBody className="space-y-3">
        {save.isError && <ErrorBanner title="保存模型配置失败" error={save.error} />}
        {item ? <div className="text-sm">{item.provider_name} · {item.model_name}</div> : <AIModelPicker allowManual value={model} onChange={setModel} />}
        <div className="space-y-1"><Label htmlFor={id + 'adapter'}>生图适配器</Label>
          <select id={id + 'adapter'} className={aiSelectClass} value={adapter ?? ''}
            onChange={event => setAdapter(event.target.value as AIModel['image_adapter'])}>
            <option value="">{adapter === undefined ? '新模型不启用，已有模型保持原配置' : '不启用生图'}</option>
            <option value="openai">OpenAI 兼容</option>
            <option value="seedream">火山引擎 Seedream</option>
            <option value="toapis">ToAPIs（仅按张）</option>
          </select></div>
        <div className="space-y-1"><Label htmlFor={id + 'markup'}>加价倍率</Label>
          <Input id={id + 'markup'} name="markup" inputMode="decimal" defaultValue={item?.markup ?? '1.00'} required /></div>
      </DialogBody>
      <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={save.isPending}>取消</Button></DialogClose>
        <Button disabled={save.isPending || !model.model.trim()} type="submit">保存</Button></DialogFooter>
    </form>
  </DialogContent>
}
