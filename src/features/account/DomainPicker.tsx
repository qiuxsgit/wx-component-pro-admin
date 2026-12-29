import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ComponentDomainDialog } from '@/features/platform/ComponentDomainDialog'
import { domainUnion, validDomain } from '@/features/platform/domainValues'
import { useComponentDomains } from '@/lib/queries'
import type { ComponentDomains, DomainKind } from '@/lib/types'

type Props = {
  label: string
  kind: DomainKind
  scheme: 'https' | 'wss'
  values: string[]
  configured: string[] | null
  disabled: boolean
  onAdd: (values: string[]) => void
  onRegistered: () => void
}

export function DomainPicker(props: Props) {
  const [open, setOpen] = useState(false)
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button type="button" variant="link" size="sm" className="h-6 shrink-0 px-0 text-xs"
        aria-label={'从服务商选择' + props.label} disabled={props.disabled}>从服务商选择</Button>
    </DialogTrigger>
    {open && <PickerBody {...props} onAdd={values => { props.onAdd(values); setOpen(false) }} />}
  </Dialog>
}

function PickerBody({ label, kind, scheme, values, configured, onAdd, onRegistered }: Props) {
  const query = useComponentDomains(kind)
  const [search, setSearch] = useState('')
  const [chosen, setChosen] = useState<string[]>([])
  const [registered, setRegistered] = useState<string[]>([])
  const [registration, setRegistration] = useState<{ snapshot: ComponentDomains; entries: string[] }>()
  const [busy, setBusy] = useState(false)
  const registerButton = useRef<HTMLButtonElement>(null)
  const missingButton = useRef<HTMLButtonElement>(null)
  const searchBox = useRef<HTMLInputElement>(null)
  const returnTo = useRef<'missing' | 'register' | 'search'>('search')

  useEffect(() => {
    if (registration) document.getElementById('entries')?.focus()
    else if (returnTo.current === 'missing') missingButton.current?.focus()
    else if (returnTo.current === 'register') registerButton.current?.focus()
    else searchBox.current?.focus()
  }, [registration])

  const data = query.isSuccess && !query.isFetching ? query.data : undefined
  const all = data ? domainUnion(data) : []
  const prefix = scheme + '://'
  const current = values.map(x => x.toLowerCase()).filter(x => x.startsWith(prefix)).map(x => x.slice(prefix.length))
  const existing = new Set(configured?.map(x => x.toLowerCase()))
  const missing = data?.testing && data.published ? current.filter(x => !existing.has(prefix + x) && validDomain(kind, x)
    && !all.some(domain => x === domain || (kind === 'business' && x.endsWith('.' + domain)))) : []
  const term = search.trim().toLowerCase()
  const visible = all.filter(x => x.includes(term))
  const selected = chosen.filter(x => all.includes(x) && !current.includes(x))

  const backToDraft = registered.length > 0 && !selected.length

  return <DialogContent className="w-[min(36rem,calc(100vw-2rem))]" closeDisabled={busy}
    onEscapeKeyDown={event => {
      if (registration && !busy) { event.preventDefault(); setRegistration(undefined) }
    }}>
    {registration ? <ComponentDomainDialog inline kind={kind} operation="add" snapshot={registration.snapshot}
      initialValues={registration.entries} onBusyChange={setBusy} onClose={() => setRegistration(undefined)}
      onSaved={entries => {
        setRegistered(entries)
        setChosen([...new Set([...chosen, ...entries])])
        onRegistered()
        returnTo.current = 'search'
        setRegistration(undefined)
      }} /> : <>
      <DialogHeader>
        <DialogTitle>选择{label}</DialogTitle>
        <DialogDescription>加入草稿时自动补齐 {prefix}。两版登记不同的域名请核对，实际可用性以微信为准。</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-3">
        <div className="flex items-center gap-2">
          <Input type="search" ref={searchBox} placeholder="搜索域名" aria-label="搜索域名" value={search} onChange={e => setSearch(e.target.value)} />
          {data?.testing && <Button type="button" size="sm" variant="outline" ref={registerButton} onClick={() => {
            returnTo.current = 'register'
            setRegistration({ snapshot: data, entries: term ? [term] : [] })
          }}><Plus />登记新域名</Button>}
        </div>
        {!!registered.length && <Alert tone="ok" className="break-all">已登记到服务商，尚未保存到小程序。<Mono>{registered.join('、')}</Mono></Alert>}
        {(query.isFetching || query.isPending) && <Skeleton className="h-28" />}
        {query.isError && <ErrorBanner title="服务商域名读取失败，请检查授权或返回手动编辑" error={query.error} onRetry={() => void query.refetch()} />}
        {data && <>
          {(!data.testing || !data.published) && <Alert tone="warn">
            微信未返回{!data.testing ? '测试版' : '全网发布版'}，仅展示已知登记。
            <Button type="button" variant="link" onClick={() => void query.refetch()}>刷新核对</Button>
          </Alert>}
          {!!missing.length && <Alert tone="warn" className="break-all">
            草稿中未匹配的域名 <Mono>{missing.join('、')}</Mono>
            <Button type="button" size="sm" variant="link" ref={missingButton} onClick={() => {
              returnTo.current = 'missing'
              setRegistration({ snapshot: data, entries: missing })
            }}>登记未匹配域名</Button>
          </Alert>}
          <Card className="max-h-72 divide-y divide-border overflow-y-auto">
            {visible.length ? visible.map(domain => {
              const added = current.includes(domain)
              const testing = data.testing?.includes(domain)
              const published = data.published?.includes(domain)
              return <label key={domain} className="flex items-center gap-2 px-3 py-2.5 hover:bg-raised has-[:checked:enabled]:bg-raised">
                <input type="checkbox" className="accent-accent" aria-label={domain} checked={added || chosen.includes(domain)}
                  disabled={added} onChange={e => setChosen(e.target.checked ? [...chosen, domain] : chosen.filter(x => x !== domain))} />
                <Mono className="mr-auto break-all">{domain}</Mono>
                {added && <span className="shrink-0 text-xs text-muted">已添加</span>}
                <Badge tone={testing && published ? 'neutral' : 'warn'}>{testing && published ? '两版已登记'
                  : testing ? published === false ? '仅测试版' : '测试版已登记'
                    : testing === false ? '仅全网发布版' : '全网发布版已登记'}</Badge>
              </label>
            }) : <EmptyState title={term ? '没有匹配的域名' : '暂无可选域名'} />}
          </Card>
        </>}
      </DialogBody>
      <DialogFooter>
        {backToDraft ? <DialogClose asChild><Button type="button">返回草稿</Button></DialogClose> : <>
          <DialogClose asChild><Button type="button" variant="outline">取消</Button></DialogClose>
          <Button type="button" disabled={!selected.length} onClick={() => onAdd(selected.map(x => prefix + x))}>
            加入草稿{selected.length ? '（' + selected.length + '）' : ''}
          </Button>
        </>}
      </DialogFooter>
    </>}
  </DialogContent>
}
