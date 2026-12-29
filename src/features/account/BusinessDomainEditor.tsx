import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { parseDomains, validDomain } from '@/features/platform/domainValues'
import { domainWriteUnknown, useAuthorizer, useBusinessDomains, useChangeBusinessDomains } from '@/lib/queries'

import { DomainPicker } from './DomainPicker'

type Change = { action: 'add' | 'delete'; domains: string[] }

function matches(configured: string[], change: Change) {
  return change.domains.every(x => configured.includes(x) === (change.action === 'add'))
}

function BusinessDialog({ appid, configured, action, query, onSaved }: {
  appid: string
  configured: string[] | null
  query: ReturnType<typeof useBusinessDomains>
  action: Change['action']
  onSaved: (change: Change) => void
}) {
  const account = useAuthorizer(appid)
  const save = useChangeBusinessDomains(appid)
  const uncertain = domainWriteUnknown(save.error)
  const blocked = uncertain && (!query.isSuccess || query.isFetching || !configured)
  const [registered, setRegistered] = useState(false)
  const [draft, setDraft] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const values = parseDomains(draft)
  const deleting = action === 'delete'
  const verb = deleting ? '移除' : '新增'
  const domains = deleting ? selected.filter(x => configured?.includes(x)) : values.filter(x => !configured?.includes(x))
  const invalid = domains.some(x => !x.startsWith('https://') || !validDomain('business', x.slice(8)))

  return <DialogContent className="w-[min(36rem,calc(100vw-2rem))]" closeDisabled={save.isPending}>
    <DialogHeader>
      <DialogTitle>{verb}业务域名</DialogTitle>
      <DialogDescription>{account.data?.nick_name} · <Mono>{appid}</Mono></DialogDescription>
    </DialogHeader>
    <DialogBody className="space-y-3">
      {deleting ? <>
        <Alert tone="warn">仅移除此小程序的服务商配置，相关网页可能无法打开。</Alert>
        <Card className="max-h-60 divide-y divide-border overflow-auto">
          {configured?.map(x => <label key={x} className="flex items-center gap-2 px-3 py-2 hover:bg-raised">
            <input type="checkbox" className="accent-accent" aria-label={x} disabled={save.isPending} checked={selected.includes(x)}
              onChange={e => setSelected(e.target.checked ? [...selected, x] : selected.filter(v => v !== x))} />
            <Mono className="break-all">{x}</Mono>
          </label>)}
        </Card>
      </> : <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="business-domain">业务域名</Label>
          <DomainPicker kind="business" scheme="https" label="业务域名" configured={configured} values={[...new Set([...(configured ?? []), ...values])]}
            disabled={save.isPending} onRegistered={() => setRegistered(true)}
            onAdd={added => setDraft([...values, ...added].join('\n'))} />
        </div>
        <textarea value={draft} onChange={e => setDraft(e.target.value)} id="business-domain" rows={5}
          className="w-full rounded-md border border-border-strong bg-bg px-3 py-2 font-mono text-xs text-fg focus-visible:outline-2 focus-visible:outline-accent aria-invalid:border-bad"
          aria-invalid={invalid} spellCheck={false} placeholder="https://shop.example.com" disabled={save.isPending} />
        <p className={invalid ? 'text-xs text-bad' : 'text-xs text-muted'}>每行一个 HTTPS 域名，可用已登记域名的子域名，不能带端口或路径。</p>
        {registered && !uncertain && <Alert tone="ok">已登记到服务商，尚未保存到小程序。取消编辑不会撤销登记。</Alert>}
      </div>}
      <div aria-live="polite" className="space-y-1 rounded-md border border-border bg-raised p-3 text-[13px]">
        <h3 className="font-medium">本次变更</h3>
        {domains.length ? <div className="max-h-36 overflow-auto break-all">{verb} <Mono>{domains.join('、')}</Mono></div>
          : <p className="text-muted">暂无变更</p>}
      </div>
      {domains.length > 300 && <Alert tone="bad">每次最多提交 300 个业务域名。</Alert>}
      {blocked ? <Alert tone="warn">提交结果待核实，未能读取最新配置。
        <Button variant="link" disabled={query.isFetching} onClick={() => void query.refetch()}>刷新核对</Button>
      </Alert> : uncertain && configured && save.variables && matches(configured, save.variables)
        ? <Alert tone="ok">已核实本次变更，微信配置与提交内容一致。</Alert>
        : save.isError && <ErrorBanner title={uncertain ? '已刷新微信配置，请核对剩余变更后再保存' : '保存业务域名失败，请检查小程序授权'} error={save.error} />}
    </DialogBody>
    <DialogFooter>
      <DialogClose asChild><Button variant="outline" disabled={save.isPending}>取消</Button></DialogClose>
      <Button variant={deleting ? 'danger' : 'default'} disabled={!domains.length || invalid || domains.length > 300 || save.isPending || blocked}
        onClick={() => save.mutate({ action, domains }, { onSuccess: () => onSaved({ action, domains }) })}>
        {save.isPending ? '保存中…' : '保存到此小程序'}
      </Button>
    </DialogFooter>
  </DialogContent>
}

function List({ title, values }: { title: string; values: string[] | null }) {
  return <div className="min-w-0 space-y-2">
    <h3 className="text-[13px] font-medium text-muted">{title}</h3>
    {!values ? <Alert tone="idle">微信未返回{title}</Alert>
      : values.length ? <ul className="space-y-1">{values.map(x => <li key={x}><Mono className="break-all">{x}</Mono></li>)}</ul>
        : <EmptyState title="无域名" />}
  </div>
}

export function BusinessDomainEditor({ appid }: { appid: string }) {
  const { search } = useLocation()
  const query = useBusinessDomains(appid)
  const [action, setAction] = useState<Change['action']>()
  const [saved, setSaved] = useState<Change>()
  const data = query.data
  const configured = data?.configured
  const effective = data?.effective
  const verified = query.isSuccess && configured && saved && matches(configured, saved)

  return <Card>
    <CardHeader className="flex flex-wrap items-start justify-between gap-3">
      <div className="space-y-1">
        <CardTitle>业务域名</CardTitle>
        <CardDescription>供小程序 web-view 打开网页，仅支持 HTTPS。</CardDescription>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>刷新微信状态</Button>
        {(['delete', 'add'] as const).map(op => (
          <Dialog key={op} open={action === op} onOpenChange={open => setAction(open ? op : undefined)}>
            <DialogTrigger asChild>
              <Button variant={op === 'add' ? 'default' : 'outline'}
                disabled={!query.isSuccess || query.isFetching || (op === 'delete' && !configured?.length)}>
                {op === 'add' ? '新增' : '移除'}业务域名
              </Button>
            </DialogTrigger>
            {action === op && data && <BusinessDialog query={query} action={op} appid={appid} configured={data.configured}
              onSaved={change => { setSaved(change); setAction(undefined) }} />}
          </Dialog>
        ))}
      </div>
    </CardHeader>
    <CardContent className="space-y-3">
      {query.isPending && <Skeleton className="h-28" />}
      {query.isError && <ErrorBanner title="业务域名读取失败，请检查小程序授权" error={query.error} onRetry={() => void query.refetch()} />}
      {saved && (verified ? <Alert tone="ok">微信已接受业务域名配置，请核对生效列表。</Alert>
        : <Alert tone="warn">微信已接受，配置待核实。请刷新微信状态。</Alert>)}
      {data && <>
        {configured && effective && (configured.some(x => !effective.includes(x))
          ? <Alert tone="warn">部分业务域名尚未生效。
            <Link className="text-accent hover:underline" to={{ pathname: '../versions', search }}>查看版本与发布</Link>
          </Alert>
          : effective.some(x => !configured.includes(x)) && <Alert tone="idle">生效列表包含服务商配置以外的域名。</Alert>)}
        <div className="grid grid-cols-2 gap-4 border-t border-border pt-3">
          <List title="服务商配置" values={data.configured} />
          <List title="生效域名" values={data.effective} />
        </div>
      </>}
    </CardContent>
  </Card>
}
