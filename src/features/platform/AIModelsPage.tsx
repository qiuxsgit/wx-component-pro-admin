import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useAIModels, useSaveAIModel } from '@/lib/queries'
import type { AIModel, AIModelInput } from '@/lib/types'

const moneyPattern = /^(0|[1-9][0-9]{0,9})(\.[0-9]{1,8})?$/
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
    markup: item ? decimalDisplay(item.markup) : '1.00', api_key: '',
  })
  const mutation = useSaveAIModel()
  const keyRequired = !item?.key_configured || input.endpoint.trim() !== item.endpoint
  const markup = input.markup.trim()
  const markupInvalid = !moneyPattern.test(markup) || markup.startsWith('0')

  function change(key: Exclude<keyof AIModelInput, 'billing_limits'>, value: string) {
    setInput((previous) => ({ ...previous, [key]: value }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const billing_limits = {
      input_limit: Number(form.get('input_limit')),
      output_limit: Number(form.get('output_limit')),
      output_field: String(form.get('output_field') ?? ''),
    }
    if (!markupInvalid) mutation.mutate({ id: item?.id, input: { ...input, billing_limits } }, { onSuccess: onSaved })
  }

  return (
    <DialogContent className="w-[33rem]" closeDisabled={mutation.isPending}>
      <DialogHeader className="py-3">
        <DialogTitle>{item ? '编辑模型' : '新增模型'}</DialogTitle>
        <DialogDescription>填写模型的连接信息和加价倍率。</DialogDescription>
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
          <div className="space-y-1">
            <Label htmlFor="ai-model-markup">加价倍率</Label>
            <Input id="ai-model-markup" inputMode="decimal" value={input.markup} onChange={(event) => change('markup', event.target.value)} required />
            <p className="text-xs text-muted">最低 1 倍，最多八位小数。</p>
          </div>
          <fieldset className="space-y-2 border-t border-border pt-2">
            <legend className="text-sm font-medium">计费用量上限</legend>
            <p className="text-xs text-muted">使用工作空间扣点时填写，按单次模型调用计算。</p>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="ai-model-input-limit">输入 Token 上限</Label>
                <Input id="ai-model-input-limit" name="input_limit" type="number" min={1} max={Number.MAX_SAFE_INTEGER}
                  defaultValue={item?.billing_limits?.input_limit || ''} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ai-model-output-limit">输出 Token 上限</Label>
                <Input id="ai-model-output-limit" name="output_limit" type="number" min={1} max={Number.MAX_SAFE_INTEGER}
                  defaultValue={item?.billing_limits?.output_limit || ''} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ai-model-output-field">输出上限参数</Label>
              <select id="ai-model-output-field" name="output_field" defaultValue={item?.billing_limits?.output_field ?? ''}
                className="h-9 w-full rounded-md border border-border-strong bg-bg px-2 text-sm text-fg">
                <option value="">未配置</option>
                <option value="max_tokens">max_tokens</option>
                <option value="max_completion_tokens">max_completion_tokens</option>
              </select>
            </div>
          </fieldset>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={mutation.isPending}>取消</Button></DialogClose>
          <Button type="submit" disabled={mutation.isPending || markupInvalid}>保存模型</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

export function AIModelsPage() {
  const models = useAIModels()
  const [notice, setNotice] = useState('')
  return (
    <>
      <PageHeader title="AI 模型" description="管理 Agent 可选的模型、连接和加价倍率。"
        actions={<ModelEditor onSaved={() => setNotice('模型已保存')} />} />
      {notice ? <div role="status" className="mb-4 rounded-md border border-ok-bd bg-ok-bg px-3 py-2 text-sm text-ok">{notice}</div> : null}
      {models.isError ? <ErrorBanner title="加载模型配置失败" error={models.error} onRetry={() => void models.refetch()} /> : null}
      {models.isPending ? <Skeleton className="h-40" /> : null}
      {models.data ? <Card className="overflow-hidden">
        {models.data.items.length === 0 ? <div className="p-4"><EmptyState title="暂无后台配置的模型" /></div> : <Table>
          <TableHeader><TableRow>
            <TableHead>模型</TableHead>
            <TableHead className="text-right">加价倍率</TableHead><TableHead className="text-right">操作</TableHead>
          </TableRow></TableHeader>
          <TableBody>{models.data.items.map((item) => (
            <TableRow key={item.id}>
              <TableCell><div className="font-medium">{item.name}</div><div className="text-xs text-muted">{item.model}</div></TableCell>
              <TableCell className="text-right tabular-nums">{decimalDisplay(item.markup)} ×</TableCell>
              <TableCell><div className="flex justify-end gap-1">
                <ModelEditor item={item} onSaved={() => setNotice('模型已保存')} />
              </div></TableCell>
            </TableRow>
          ))}</TableBody>
        </Table>}
      </Card> : null}
    </>
  )
}
