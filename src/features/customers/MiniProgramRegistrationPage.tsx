import { ArrowLeft, ArrowRight, Check, Plus, Search } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Pagination } from '@/components/Pagination'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatTime } from '@/lib/format'
import { usePlatformTenant, useRegistration, useRegistrations } from '@/lib/queries'
import type { PlatformTenantDetail, RegistrationAttempt, RegistrationKind } from '@/lib/types'
import { cn } from '@/lib/utils'

import { methods, selectClass, stage, statuses } from './registration'
import { RegistrationForm } from './RegistrationForm'
import { RegistrationProgress } from './RegistrationProgress'

const cards = [
  { kind: 'enterprise', ink: 'var(--chart-users)', intro: '企业和个体工商户提交资料后，由法人在微信完成核验。' },
  { kind: 'personal', ink: 'var(--chart-workspaces)', intro: '适用于个人开发者。填写微信号，由本人扫码完成身份核验。' },
  { kind: 'official', ink: 'var(--chart-authorizers)', intro: '使用已认证的公众号或服务号，由账号管理员扫码确认。' },
] as const

function MethodArt({ kind }: { kind: RegistrationKind }) {
  return <svg className="-ml-1 h-[58px]" viewBox="0 0 90 66" fill="none" aria-hidden>
    <ellipse cx="41" cy="58" rx="35" ry="5" fill="currentColor" opacity=".08" />
    <circle cx="42" cy="31" r="29" fill="currentColor" opacity=".09" />
    <g stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M7 21h6m-3-3v6m62-13h8m-4-4v8" opacity=".56" />
      <circle cx="79" cy="36" r="1.6" opacity=".45" />
      {kind === 'enterprise' && <>
        <path d="M11 56h63M20 55V17l26-9 10 6v42" fill="var(--surface)" />
        <path d="M46 9v47h10V14z" fill="currentColor" opacity=".22" />
        <path d="M26 23l13-4m-13 12 13-4m-13 12 13-4M27 56V46l10-2v12" strokeWidth="2.7" />
        <path d="M47 32l21-5v29H47z" fill="var(--surface)" /><path d="M53 37h9m-9 6h9m-9 6h9" />
      </>}
      {kind === 'personal' && <>
        <rect x="22" y="9" width="41" height="48" rx="7" transform="rotate(-9 42 33)" fill="currentColor" opacity=".22" />
        <rect x="24" y="11" width="40" height="46" rx="6" fill="var(--surface)" />
        <path d="M37 11V7h14v4" strokeWidth="3" /><circle cx="44" cy="28" r="7" fill="currentColor" fillOpacity=".16" />
        <path d="M31 47c1-13 25-13 26 0z" fill="currentColor" fillOpacity=".16" /><path d="M16 32h-4m4 6h-7" />
      </>}
      {kind === 'official' && <>
        <rect x="17" y="11" width="39" height="45" rx="6" fill="currentColor" fillOpacity=".16" transform="rotate(-9 35 34)" />
        <rect x="24" y="9" width="41" height="47" rx="6" fill="var(--surface)" />
        <path d="M32 41h23m-23 7h15" /><path d="M40 31h-8l-1 4-2-6c-3-10 14-15 20-7" fill="currentColor" fillOpacity=".16" />
        <path d="M58 34l1 4-6-3c-15 2-15-14-3-14 11 0 14 8 8 13Z" fill="var(--surface)" />
        <path d="M48 28h.3m5 0h.3" strokeWidth="2.6" />
      </>}
      <circle cx="65" cy="50" r="11" fill="currentColor" stroke="var(--surface)" strokeWidth="2" />
      <path d="M60.5 50l3 3 6-6" stroke="var(--surface)" strokeWidth="2.2" />
    </g>
  </svg>
}

function Steps({ kind, attempt }: { kind: RegistrationKind; attempt?: RegistrationAttempt }) {
  const labels = [
    kind === 'official' ? '选择来源账号' : '填写资料',
    { enterprise: '法人核验', personal: '本人核验', official: '管理员确认' }[kind],
    '微信注册', '加入工作空间',
  ]
  const current = attempt ? {
    awaiting_confirmation: 1, processing: 2, partial: 3, succeeded: 4, failed: 2, expired: 1, cancelled: 1, unknown: 2,
  }[attempt.status] : 0
  return <ol className="mb-4 flex items-center border-b pb-4 text-[13px]">
    {labels.map((label, i) => <li key={label} aria-current={i === current ? 'step' : undefined}
      className={cn('flex items-center gap-2 text-muted', i < 3 && 'flex-1 after:mx-3 after:flex-1 after:border-t',
        i < current && 'text-ok', i === current && 'font-semibold text-fg')}>
      <span className={cn('grid size-6 place-items-center rounded-full bg-raised', i < current && 'bg-ok-bg', i === current && 'bg-fg text-bg')}>
        {i < current ? <Check className="size-4" /> : i + 1}
      </span>{label}
    </li>)}
  </ol>
}

const initialFilter = { kind: '', status: '', keyword: '', limit: 5, offset: 0 }

function Records({ tid, selected, open }: { tid: string; selected: string; open: (id: string) => void }) {
  const [filter, setFilter] = useState(initialFilter)
  const records = useRegistrations(tid, { ...filter, keyword: filter.keyword.trim() })
  return <section className="mt-[22px]">
    <div className="mb-3 flex items-center gap-2">
      <h2 className="mr-auto text-lg font-semibold">注册记录
        {records.data && <span className="ml-2 text-[13px] font-normal text-muted">{records.data.total} 条</span>}
      </h2>
      <div className="relative">
        <Search className="absolute top-2.5 left-2.5 size-4 text-muted" />
        <Input aria-label="搜索注册记录" maxLength={128} placeholder="搜索主体、AppID 或编号" className="w-56 pl-8 text-[13px]"
          value={filter.keyword} onChange={e => setFilter({ ...filter, keyword: e.target.value, offset: 0 })} />
      </div>
      <select aria-label="注册方式" className={selectClass} value={filter.kind}
        onChange={e => setFilter({ ...filter, kind: e.target.value, offset: 0 })}>
        <option value="">全部方式</option>
        {Object.entries(methods).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
      <select aria-label="注册状态" className={selectClass} value={filter.status}
        onChange={e => setFilter({ ...filter, status: e.target.value, offset: 0 })}>
        <option value="">全部状态</option>
        {Object.entries(statuses).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
      </select>
    </div>
    {records.isError ? <ErrorBanner error={records.error} onRetry={() => void records.refetch()} />
      : records.isPending ? <Skeleton className="h-36" />
      : <Card className="overflow-hidden">
        <Table className="text-[13px] whitespace-nowrap">
          <TableHeader className="bg-raised">
            <TableRow>
              {['序号', '注册主体 / 来源', '注册方式', '当前进度', '发起人', '发起时间', '操作'].map(label =>
                <TableHead key={label} className="h-10 text-muted first:text-center last:text-right">{label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {records.data.items.map((item, index) => <TableRow key={item.id} className={item.id === selected ? 'bg-accent/5' : ''}>
              <TableCell className="w-14 text-center text-muted">{filter.offset + index + 1}</TableCell>
              <TableCell>
                <div title={item.source_name} className="max-w-[clamp(140px,15vw,260px)] truncate text-sm font-medium">{item.source_name || '—'}</div>
                <Mono className="text-xs text-muted">{item.appid || item.id}</Mono>
              </TableCell>
              <TableCell>{methods[item.kind]}</TableCell>
              <TableCell><StatusPill {...statuses[stage(item)]} /></TableCell>
              <TableCell>{item.actor_name || '—'}</TableCell>
              <TableCell><Mono>{formatTime(item.created_at)}</Mono></TableCell>
              <TableCell className="text-right">
                <Button variant="link" size="sm" className="px-0" onClick={() => open(item.id)}>
                  {item.status === 'awaiting_confirmation' ? '继续办理' : item.status === 'processing' ? '查看进度' : '查看详情'}
                </Button>
              </TableCell>
            </TableRow>)}
            {!records.data.items.length && <TableRow><TableCell colSpan={7} className="py-6 text-center text-muted">
              没有匹配的注册记录
              <Button variant="link" size="sm" onClick={() => setFilter(initialFilter)}>清空筛选</Button>
            </TableCell></TableRow>}
          </TableBody>
        </Table>
        <Pagination {...filter} total={records.data.total} onChange={offset => setFilter({ ...filter, offset })} />
      </Card>}
  </section>
}

function Registration({ tenant }: { tenant: PlatformTenantDetail }) {
  const { attemptId = '' } = useParams()
  const { search } = useLocation()
  const navigate = useNavigate()
  const top = useRef<HTMLDivElement>(null)
  const base = '/customers/tenants/' + encodeURIComponent(tenant.tenant_id)
  const home = base + '/mini-program-registration'
  const [form, setForm] = useState<RegistrationKind>()
  const [confirmation, setConfirmation] = useState<{ id: string; url: string }>()
  const detail = useRegistration(tenant.tenant_id, attemptId)
  const attempt = detail.isError ? undefined : detail.data
  const kind = attemptId ? attempt?.kind : form

  function showForm(next?: RegistrationKind) {
    setForm(next)
    if (attemptId) navigate({ pathname: home, search })
  }

  function open(id: string, url?: string) {
    setForm(undefined)
    if (url) setConfirmation({ id, url })
    if (id !== attemptId) navigate({ pathname: home + '/' + encodeURIComponent(id), search })
    else void detail.refetch()
    top.current?.scrollIntoView?.({ block: 'start' })
  }

  return <div ref={top} className="-mx-1.5 scroll-mt-16">
    <Link className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-accent" to={{ pathname: base, search }}>
      <ArrowLeft className="size-4" />{tenant.name}
    </Link>
    <div className="mt-1 mb-4 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <h1 className="text-2xl font-semibold">{kind ? methods[kind] : '注册小程序'}</h1>
        {attempt && <StatusPill {...statuses[stage(attempt)]} />}
      </div>
      {(attemptId || form) && <Button variant="link" size="sm" onClick={() => showForm()}><Plus />发起其他注册</Button>}
    </div>
    {detail.isError ? <ErrorBanner error={detail.error} onRetry={() => void detail.refetch()} />
      : kind ? <Card className="rounded-xl p-[18px] shadow-sm">
        <Steps kind={kind} attempt={attempt} />
        {attempt ? <RegistrationProgress key={attempt.id} tenant={tenant} attempt={attempt}
          url={confirmation?.id === attempt.id ? confirmation.url : undefined} onLaunch={() => setConfirmation(undefined)}
          restart={() => showForm(kind)} />
          : <RegistrationForm tenant={tenant} kind={kind} open={open} cancel={() => showForm()} />}
      </Card>
      : attemptId ? <Skeleton className="h-52" />
      : <>
        <p className="-mt-2 mb-4 text-sm text-muted">选择注册方式，新小程序将加入「{tenant.name}」工作空间。</p>
        <div className="grid grid-cols-3 gap-3">
          {cards.map(card => <button type="button" key={card.kind} onClick={() => showForm(card.kind)}
            style={{ color: card.ink, background: 'linear-gradient(128deg, color-mix(in srgb, currentColor 6%, var(--surface)), var(--surface) 82%)' }}
            className="relative flex min-h-[165px] cursor-pointer flex-col items-start rounded-[10px] border px-4 py-3.5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-current hover:shadow-md">
            <MethodArt kind={card.kind} />
            <ArrowRight className="absolute top-4 right-4 size-7 rounded-full bg-current/10 p-1.5" />
            <strong className="mt-1.5 mb-1 text-lg text-fg">{methods[card.kind]}</strong>
            <span className="text-[13px] leading-relaxed text-muted">{card.intro}</span>
          </button>)}
        </div>
      </>}
    <Records tid={tenant.tenant_id} selected={attemptId} open={open} />
  </div>
}

export function MiniProgramRegistrationPage() {
  const { tid = '' } = useParams()
  const tenant = usePlatformTenant(tid)
  if (tenant.isError) return <ErrorBanner error={tenant.error} onRetry={() => void tenant.refetch()} />
  if (tenant.isPending) return <Skeleton className="h-52" />
  if (tenant.data.status !== 1) return <EmptyState title="该工作空间已停用，无法办理注册" />
  return <Registration key={tid} tenant={tenant.data} />
}
