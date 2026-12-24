import { Plus } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'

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
import { useAIProviders, useSaveAIProvider } from '@/lib/queries'
import type { AIProvider } from '@/lib/types'

import { AIConfigDelete } from './AIConfigDelete'
import { aiSelectClass } from './AIModelPicker'

const protocol = 'openai-compatible'
const protocolLabel = 'OpenAI 兼容 · Chat Completions'

function ProviderEditor({ item }: { item?: AIProvider }) {
  const [open, setOpen] = useState(false)
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>{item ? <Button variant="link" size="sm" aria-label={`编辑${item.name}`}>编辑</Button>
      : <Button size="sm"><Plus />新增提供商</Button>}</DialogTrigger>
    {open && <ProviderForm item={item} onSaved={() => setOpen(false)} />}
  </Dialog>
}

function ProviderForm({ item, onSaved }: { item?: AIProvider; onSaved: () => void }) {
  const id = useId()
  const [name, setName] = useState(item?.name ?? '')
  const [base, setBase] = useState(item?.base_url ?? '')
  const save = useSaveAIProvider()
  const normalize = (value: string) => value.trim().replace(/\/+$/, '')
  const keyRequired = !item?.key_configured || normalize(base) !== normalize(item.base_url)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const api_key = String(form.get('key') ?? '')
    save.mutate({ id: item?.id, input: { name, base_url: base, api_key, protocol } }, { onSuccess: onSaved })
  }
  return <DialogContent className="w-[30rem]" closeDisabled={save.isPending}>
    <DialogHeader><DialogTitle>{item ? '编辑提供商' : '新增提供商'}</DialogTitle>
      <DialogDescription>可仅用于生图。生图适配器在「模型定价」中配置。</DialogDescription></DialogHeader>
    <form className="flex min-h-0 flex-col" onSubmit={submit}>
      <DialogBody className="space-y-3">
        {save.isError && <ErrorBanner title="保存提供商失败" error={save.error} />}
        <div className="space-y-1"><Label htmlFor={id + 'name'}>提供商名称</Label>
          <Input id={id + 'name'} value={name} maxLength={80} required onChange={event => setName(event.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor={id + 'base'}>API 基础地址</Label>
          <Input id={id + 'base'} type="url" value={base} placeholder="https://api.example.com/v1" required onChange={event => setBase(event.target.value)} /></div>
        <div className="space-y-1"><Label htmlFor={id + 'key'}>API Key</Label>
          <Input id={id + 'key'} name="key" type="password" autoComplete="new-password" required={keyRequired}
            placeholder={keyRequired ? undefined : '已设置，留空沿用'} />
          {item && <p className="text-xs text-muted">更改 API 基础地址时，请重新填写 API Key。</p>}
        </div>
        <div className="space-y-1"><Label htmlFor={id + 'protocol'}>文本协议</Label>
          <select id={id + 'protocol'} className={aiSelectClass} defaultValue={protocol}>
            <option value={protocol}>{protocolLabel}</option>
          </select></div>
      </DialogBody>
      <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={save.isPending}>取消</Button></DialogClose>
        <Button type="submit" disabled={save.isPending || !name.trim()}>保存提供商</Button></DialogFooter>
    </form>
  </DialogContent>
}

function DeleteProvider({ item }: { item: AIProvider }) {
  const remove = useSaveAIProvider()
  return <AIConfigDelete name={item.name} pending={remove.isPending} error={remove.error} reset={remove.reset}
    remove={onSuccess => remove.mutate({ id: item.id }, { onSuccess })} />
}

export function AIProvidersPage() {
  const query = useAIProviders()
  const items = query.data?.items ?? []
  return <>
    <PageHeader title="提供商" description="管理模型连接的 API 基础地址、API Key 和文本协议。" actions={<ProviderEditor />} />
    {query.isPending && <Skeleton className="h-36" />}
    {query.isError && <ErrorBanner title="加载提供商失败" error={query.error} onRetry={() => void query.refetch()} />}
    {query.data && (items.length === 0 ? <EmptyState title="暂无提供商" /> : <Card className="overflow-hidden">
      <Table><TableHeader><TableRow><TableHead>序号</TableHead><TableHead>名称</TableHead><TableHead>API 基础地址</TableHead><TableHead>文本协议</TableHead>
        <TableHead>API Key</TableHead><TableHead>引用数</TableHead><TableHead className="text-right">操作</TableHead></TableRow></TableHeader>
        <TableBody>{items.map((item, index) => <TableRow key={item.id}>
          <TableCell>{index + 1}</TableCell>
          <TableCell className="font-medium">{item.name}</TableCell><TableCell className="max-w-72 break-all">{item.base_url}</TableCell>
          <TableCell>{item.protocol === protocol ? protocolLabel : item.protocol}</TableCell>
          <TableCell><StatusPill tone={item.key_configured ? 'ok' : 'idle'} label={item.key_configured ? '已设置' : '未设置'} /></TableCell>
          <TableCell>{item.references}</TableCell><TableCell><div className="flex justify-end gap-1"><ProviderEditor item={item} />
            {item.references === 0 && <DeleteProvider item={item} />}</div></TableCell>
        </TableRow>)}</TableBody>
      </Table></Card>)}
  </>
}
