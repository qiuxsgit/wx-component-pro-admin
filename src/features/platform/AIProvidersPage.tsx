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
const platformLabels = { '': '普通平台', toapis: 'ToAPIs · 异步生图' } as const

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
  const [platform, setPlatform] = useState<'' | 'toapis'>(item?.platform ?? '')
  const save = useSaveAIProvider()
  const normalize = (value: string) => value.trim().replace(/\/+$/, '')
  const keyRequired = !item?.key_configured || normalize(base) !== normalize(item.base_url)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const api_key = String(form.get('key') ?? '')
    const webhook_secret = String(form.get('webhook_secret') ?? '')
    const clear_webhook_secret = Boolean(form.get('clear_webhook_secret'))
    save.mutate({ id: item?.id, input: { name, base_url: base, api_key, protocol, platform, ...(webhook_secret ? { webhook_secret } : {}), ...(clear_webhook_secret ? { clear_webhook_secret: true } : {}) } }, { onSuccess: onSaved })
  }
  return <DialogContent className="w-[30rem]" closeDisabled={save.isPending}>
    <DialogHeader><DialogTitle>{item ? '编辑提供商' : '新增提供商'}</DialogTitle>
      <DialogDescription>配置用于读取模型列表和调用模型的连接。</DialogDescription></DialogHeader>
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
        <div className="space-y-1"><Label htmlFor={id + 'protocol'}>协议</Label>
          <select id={id + 'protocol'} className={aiSelectClass} defaultValue={protocol}>
            <option value={protocol}>{protocolLabel}</option>
          </select></div>
        <div className="space-y-1"><Label htmlFor={id + 'platform'}>平台</Label>
          <select id={id + 'platform'} className={aiSelectClass} value={platform} onChange={event => setPlatform(event.target.value as '' | 'toapis')}>
            <option value="">{platformLabels['']}</option><option value="toapis">{platformLabels.toapis}</option>
          </select></div>
        {platform === 'toapis' && <div className="space-y-1"><Label htmlFor={id + 'webhook'}>Webhook 签名密钥</Label>
          <Input id={id + 'webhook'} name="webhook_secret" type="password" autoComplete="new-password" placeholder={item?.webhook_secret_configured ? '已设置，留空沿用' : undefined} />
          {item?.webhook_secret_configured && <label className="flex items-center gap-2 text-xs text-muted"><input name="clear_webhook_secret" type="checkbox" />清除 Webhook 密钥</label>}
          <p className="text-xs text-muted">密钥只用于服务端回调验签，不会回显。</p></div>}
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
    <PageHeader title="提供商" description="管理模型连接的 API 基础地址、API Key 和协议。" actions={<ProviderEditor />} />
    {query.isPending && <Skeleton className="h-36" />}
    {query.isError && <ErrorBanner title="加载提供商失败" error={query.error} onRetry={() => void query.refetch()} />}
    {query.data && (items.length === 0 ? <EmptyState title="暂无提供商" /> : <Card className="overflow-hidden">
      <Table><TableHeader><TableRow><TableHead>名称</TableHead><TableHead>API 基础地址</TableHead><TableHead>协议</TableHead><TableHead>平台</TableHead>
        <TableHead>API Key</TableHead><TableHead>Webhook 密钥</TableHead><TableHead>引用 Agent</TableHead><TableHead className="text-right">操作</TableHead></TableRow></TableHeader>
        <TableBody>{items.map(item => <TableRow key={item.id}>
          <TableCell className="font-medium">{item.name}</TableCell><TableCell className="max-w-72 break-all">{item.base_url}</TableCell>
          <TableCell>{item.protocol === protocol ? protocolLabel : item.protocol}</TableCell>
          <TableCell>{platformLabels[item.platform] ?? item.platform}</TableCell>
          <TableCell><StatusPill tone={item.key_configured ? 'ok' : 'idle'} label={item.key_configured ? '已设置' : '未设置'} /></TableCell>
          <TableCell><StatusPill tone={item.webhook_secret_configured ? 'ok' : 'idle'} label={item.webhook_secret_configured ? '已设置' : '未设置'} /></TableCell>
          <TableCell>{item.references}</TableCell><TableCell><div className="flex justify-end gap-1"><ProviderEditor item={item} />
            {item.references === 0 && <DeleteProvider item={item} />}</div></TableCell>
        </TableRow>)}</TableBody>
      </Table></Card>)}
  </>
}
