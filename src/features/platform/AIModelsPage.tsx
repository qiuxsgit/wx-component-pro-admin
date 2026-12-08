import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useActivateAIModel, useAIModels, useSaveAIModel } from '@/lib/queries'
import type { AIModel, AIModelInput } from '@/lib/types'

const moneyPattern = /^(0|[1-9][0-9]{0,9})(\.[0-9]{1,8})?$/
const decimalScale = 100_000_000n

function scaled(value: string) {
  const body = value.trim()
  if (!moneyPattern.test(body)) return null
  const [whole, fraction = ''] = body.split('.')
  return BigInt(whole) * decimalScale + BigInt(fraction.padEnd(8, '0'))
}

function pricePreview(cost: bigint | null, markup: bigint | null) {
  if (cost === null || markup === null || markup < decimalScale) return '—'
  const digits = (cost * markup).toString().padStart(17, '0')
  return `¥${digits.slice(0, -16)}.${digits.slice(-16).replace(/0+$/, '').padEnd(2, '0')}`
}

function decimalDisplay(value: string) {
  if (!value.includes('.')) return value + '.00'
  const [whole, fraction] = value.split('.')
  return whole + '.' + fraction.replace(/0+$/, '').padEnd(2, '0')
}

const connectionFields = [
  { key: 'name', label: '模型名称', type: 'text' },
  { key: 'model', label: '模型 ID', type: 'text' },
  { key: 'endpoint', label: '接口地址', type: 'url', placeholder: 'https://api.example.com/v1/chat/completions' },
] as const
const costFields = [
  { key: 'input_cost', label: '输入成本' },
  { key: 'output_cost', label: '输出成本' },
] as const

function ModelEditor({ item, onSaved }: { item?: AIModel; onSaved: () => void }) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {item ? <Button variant="link" size="sm" aria-label={`编辑${item.name}`}>编辑</Button>
          : <Button size="sm"><Plus />新增模型</Button>}
      </DialogTrigger>
      {open ? <ModelForm item={item} onSaved={() => {
        setOpen(false)
        onSaved()
      }} /> : null}
    </Dialog>
  )
}

function ModelForm({ item, onSaved }: { item?: AIModel; onSaved: () => void }) {
  const [input, setInput] = useState<AIModelInput>({
    name: item?.name ?? '', model: item?.model ?? '', endpoint: item?.endpoint ?? '',
    input_cost: item ? decimalDisplay(item.input_cost) : '',
    output_cost: item ? decimalDisplay(item.output_cost) : '',
    markup: item ? decimalDisplay(item.markup) : '1.00', api_key: '',
  })
  const mutation = useSaveAIModel()
  const keyRequired = !item?.key_configured || input.endpoint.trim() !== item.endpoint
  const markup = scaled(input.markup)
  const inputRate = scaled(input.input_cost)
  const outputRate = scaled(input.output_cost)
  const priceInvalid = inputRate === null || outputRate === null || markup === null || markup < decimalScale

  function change(key: keyof AIModelInput, value: string) {
    setInput((previous) => ({ ...previous, [key]: value }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!priceInvalid) mutation.mutate({ id: item?.id, input }, { onSuccess: onSaved })
  }

  return (
    <DialogContent className="w-[33rem]" closeDisabled={mutation.isPending}>
      <DialogHeader className="py-3">
        <DialogTitle>{item ? '编辑模型' : '新增模型'}</DialogTitle>
        <DialogDescription>填写模型的连接信息和以人民币计价的 Token 成本。</DialogDescription>
      </DialogHeader>
      <form className="flex min-h-0 flex-col" onSubmit={submit}>
        <DialogBody className="space-y-2 py-3">
          {mutation.isError ? <ErrorBanner title="保存模型失败" error={mutation.error} /> : null}
          {connectionFields.map((field) => (
            <div className="space-y-1" key={field.key}>
              <Label htmlFor={`ai-model-${field.key}`}>{field.label}</Label>
              <Input id={`ai-model-${field.key}`} type={field.type} placeholder={'placeholder' in field ? field.placeholder : undefined}
                value={input[field.key]} onChange={(event) => change(field.key, event.target.value)} required />
            </div>
          ))}
          <div className="space-y-1">
            <Label htmlFor="ai-model-key">API Key</Label>
            <Input id="ai-model-key" type="password" autoComplete="new-password" placeholder={!keyRequired ? '已设置，留空沿用' : undefined}
              value={input.api_key} onChange={(event) => change('api_key', event.target.value)} required={keyRequired} />
            <p className="text-xs text-muted">更改接口地址时，请重新填写 API Key。</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {costFields.map(({ key, label }) => (
              <div key={key} className="space-y-1">
                <Label htmlFor={`ai-model-${key}`}>{label}</Label>
                <Input id={`ai-model-${key}`} inputMode="decimal" value={input[key]} onChange={(event) => change(key, event.target.value)} required />
                <p className="text-xs text-muted">元 / 百万 Token</p>
              </div>
            ))}
          </div>
          <div className="space-y-1">
            <Label htmlFor="ai-model-markup">加价倍率</Label>
            <Input id="ai-model-markup" inputMode="decimal" value={input.markup} onChange={(event) => change('markup', event.target.value)} required />
            <p className="text-xs text-muted">最低 1 倍。价格最多填写八位小数。</p>
          </div>
          <div className="rounded-md border border-border bg-bg p-3 text-sm" aria-live="polite">
            <h3 className="mb-1 font-medium">计价单价预览 / 百万 Token</h3>
            <dl className="space-y-1 tabular-nums">
              <div className="flex justify-between gap-3"><dt className="text-muted">输入</dt><dd>{pricePreview(inputRate, markup)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">输出</dt><dd>{pricePreview(outputRate, markup)}</dd></div>
            </dl>
          </div>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={mutation.isPending}>取消</Button></DialogClose>
          <Button type="submit" disabled={mutation.isPending || priceInvalid}>保存模型</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

function ActivateModel({ item, onActivated }: { item: AIModel; onActivated: () => void }) {
  const [open, setOpen] = useState(false)
  const activate = useActivateAIModel()
  return (
    <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (next) activate.reset() }}>
      <DialogTrigger asChild>
        <Button variant="link" size="sm" aria-label={`设为当前模型 ${item.name}`} disabled={!item.key_configured}>设为当前模型</Button>
      </DialogTrigger>
      <DialogContent className="w-[30rem]" closeDisabled={activate.isPending}>
        <DialogHeader>
          <DialogTitle>切换公众号编辑模型</DialogTitle>
          <DialogDescription>切换后，新发起的 AI 操作将使用 {item.name}。</DialogDescription>
        </DialogHeader>
        {activate.isError ? <DialogBody><ErrorBanner title="切换模型失败" error={activate.error} /></DialogBody> : null}
        <DialogFooter>
          <DialogClose asChild><Button variant="outline" disabled={activate.isPending}>取消</Button></DialogClose>
          <Button disabled={activate.isPending} onClick={() => activate.mutate(item.id, {
            onSuccess: () => { setOpen(false); onActivated() },
          })}>确认切换</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function AIModelsPage() {
  const models = useAIModels()
  const [notice, setNotice] = useState('')
  return (
    <>
      <PageHeader title="AI 模型" description="为公众号编辑器配置模型、Token 成本和每个模型的加价倍率。"
        actions={<ModelEditor onSaved={() => setNotice('模型已保存')} />} />
      {notice ? <div role="status" className="mb-4 rounded-md border border-ok-bd bg-ok-bg px-3 py-2 text-sm text-ok">{notice}</div> : null}
      {models.isError ? <ErrorBanner title="加载模型配置失败" error={models.error} onRetry={() => void models.refetch()} /> : null}
      {models.isPending ? <Skeleton className="h-40" /> : null}
      {models.data ? <Card className="overflow-hidden">
        {!models.data.active_id && models.data.current_model ? <p className="border-b border-border bg-bg px-4 py-3 text-sm text-muted">
          当前使用服务端配置的模型 {models.data.current_model}。在此选择模型后，新任务将切换。
        </p> : null}
        {models.data.items.length === 0 ? <div className="p-4"><EmptyState title="暂无后台配置的模型" /></div> : <Table>
          <TableHeader><TableRow>
            <TableHead>模型</TableHead><TableHead>公众号编辑器</TableHead>
            <TableHead className="text-right">输入成本 / 百万 Token</TableHead>
            <TableHead className="text-right">输出成本 / 百万 Token</TableHead>
            <TableHead className="text-right">加价倍率</TableHead><TableHead className="text-right">操作</TableHead>
          </TableRow></TableHeader>
          <TableBody>{models.data.items.map((item) => {
            const active = item.id === models.data.active_id
            return <TableRow key={item.id}>
              <TableCell><div className="font-medium">{item.name}</div><div className="text-xs text-muted">{item.model}</div></TableCell>
              <TableCell><StatusPill tone={active ? 'ok' : 'idle'} label={active ? '当前模型' : '未使用'} /></TableCell>
              <TableCell className="text-right tabular-nums">¥{decimalDisplay(item.input_cost)}</TableCell>
              <TableCell className="text-right tabular-nums">¥{decimalDisplay(item.output_cost)}</TableCell>
              <TableCell className="text-right tabular-nums">{decimalDisplay(item.markup)} ×</TableCell>
              <TableCell><div className="flex justify-end gap-1">
                <ModelEditor item={item} onSaved={() => setNotice('模型已保存')} />
                {!active ? <ActivateModel item={item} onActivated={() => setNotice(`已切换到 ${item.name}`)} /> : null}
              </div></TableCell>
            </TableRow>
          })}</TableBody>
        </Table>}
      </Card> : null}
    </>
  )
}
