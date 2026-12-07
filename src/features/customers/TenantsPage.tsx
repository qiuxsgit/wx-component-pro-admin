import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Search } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Pagination } from '@/components/Pagination'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FieldError } from '@/features/setup/FieldError'
import { formatTime } from '@/lib/format'
import { useCreatePlatformTenant, usePlatformTenants } from '@/lib/queries'

import { PhoneDisplay, PhoneDisplayScope } from './PhoneDisplay'
import { TenantStatusDialog } from './TenantStatusDialog'
import { createTenantSchema, type CreateTenantInput } from './tenantSchema'

const PAGE_SIZE = 20
const MAX_OFFSET = 2 ** 20

function TenantFilters({
  query,
  status,
  onApply,
}: {
  query: string
  status: string
  onApply: (query: string, status: string) => void
}) {
  const [draftStatus, setDraftStatus] = useState(status)
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onApply(String(data.get('query') ?? '').trim(), draftStatus)
  }

  return (
    <form
      className="flex flex-wrap items-end gap-3 border-b border-border px-3 py-3"
      onSubmit={submit}
    >
      <div className="grid w-full gap-1.5 sm:w-64">
        <Label htmlFor="tenant-query">工作空间名称或所有者手机号</Label>
        <Input id="tenant-query" name="query" defaultValue={query} />
      </div>
      <div className="grid w-28 gap-1.5">
        <Label htmlFor="tenant-filter-status">状态</Label>
        <Select value={draftStatus} onValueChange={setDraftStatus}>
          <SelectTrigger id="tenant-filter-status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部</SelectItem>
            <SelectItem value="1">正常</SelectItem>
            <SelectItem value="0">已停用</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Button type="submit" variant="outline">
        <Search />
        查询
      </Button>
    </form>
  )
}

function CreateTenantDialog({ onCreated }: { onCreated: (tenantId: string) => void }) {
  const [open, setOpen] = useState(false)
  const create = useCreatePlatformTenant()
  const { register, handleSubmit, reset, formState: { errors } } = useForm<CreateTenantInput>({
    resolver: zodResolver(createTenantSchema),
    defaultValues: { name: '', owner_phone: '' },
  })

  function changeOpen(next: boolean) {
    if (create.isPending) return
    if (next) {
      create.reset()
      reset()
    }
    setOpen(next)
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button size="sm"><Plus />代建工作空间</Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>代建工作空间</DialogTitle>
          <DialogDescription>
            手机号未注册时将自动创建账号。平台代建不占用所有者的自助建工作空间额度。
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={handleSubmit((input) => create.mutate(input, {
            onSuccess: (result) => {
              setOpen(false)
              onCreated(result.tenant_id)
            },
          }))}
        >
          <DialogBody className="space-y-4">
            {create.isError ? <ErrorBanner title="代建工作空间失败" error={create.error} /> : null}
            <div className="space-y-1.5">
              <Label htmlFor="new-tenant-name">工作空间名称</Label>
              <Input
                id="new-tenant-name"
                disabled={create.isPending}
                aria-invalid={!!errors.name}
                {...register('name')}
              />
              <FieldError message={errors.name?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-tenant-owner">所有者手机号</Label>
              <Input
                id="new-tenant-owner"
                type="tel"
                autoComplete="off"
                disabled={create.isPending}
                aria-invalid={!!errors.owner_phone}
                {...register('owner_phone')}
              />
              <FieldError message={errors.owner_phone?.message} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" size="sm" type="button" disabled={create.isPending} onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button type="submit" size="sm" disabled={create.isPending}>
              {create.isPending ? '代建中…' : '确认代建'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function TenantsPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()

  const serialized = params.toString()
  const search = serialized ? '?' + serialized : ''
  const filter = params.get('q')?.trim() ?? ''
  const rawStatus = params.get('status')
  const status = rawStatus === '1' ? 1 : rawStatus === '0' ? 0 : undefined
  const requested = Number(params.get('offset') ?? 0)
  const offset = Number.isSafeInteger(requested) && requested >= 0 ? Math.min(requested, MAX_OFFSET) : 0
  const query = usePlatformTenants({ q: filter || undefined, status, limit: PAGE_SIZE, offset })
  const data = query.data
  const lastOffset = data ? Math.floor(Math.max(0, data.total - 1) / data.limit) * data.limit : offset

  useEffect(() => {
    if (!query.isFetching && offset > lastOffset) {
      setParams((previous) => {
        const next = new URLSearchParams(previous)
        if (lastOffset > 0) next.set('offset', String(lastOffset))
        else next.delete('offset')
        return next
      }, { replace: true })
    }
  }, [lastOffset, offset, query.isFetching, setParams])

  function setOffset(next: number) {
    const updated = new URLSearchParams(params)
    if (next > 0) updated.set('offset', String(next))
    else updated.delete('offset')
    setParams(updated)
  }

  function setFilters(nextQuery: string, nextStatus: string) {
    const updated = new URLSearchParams()
    if (nextQuery) updated.set('q', nextQuery)
    if (nextStatus !== 'all') updated.set('status', nextStatus)
    setParams(updated)
  }

  function openCreatedTenant(id: string) {
    void navigate({ pathname: '/customers/tenants/' + encodeURIComponent(id), search })
  }

  return (
    <div>
      <PageHeader title="工作空间" actions={<CreateTenantDialog onCreated={openCreatedTenant} />} />
      <Card>
        <TenantFilters key={filter + ':' + status} query={filter} status={String(status ?? 'all')} onApply={setFilters} />
        {query.isError ? (
          <div className="p-3">
            <ErrorBanner title="加载工作空间失败" error={query.error} onRetry={() => void query.refetch()} />
          </div>
        ) : null}
        {query.isPending ? <Skeleton className="m-3 h-24" /> : null}
        {data && data.items.length === 0 && offset <= lastOffset ? (
          <div className="p-3"><EmptyState title="没有符合条件的工作空间" /></div>
        ) : null}
        {data && data.items.length > 0 ? (
          <PhoneDisplayScope key={serialized}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>工作空间名称</TableHead>
                  <TableHead>所有者手机号</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead>创建方式</TableHead>
                  <TableHead>创建时间</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((tenant) => (
                  <TableRow key={tenant.tenant_id}>
                    <TableCell className="min-w-40">
                      <Button asChild variant="link" size="sm" className="h-auto whitespace-normal px-0 text-left">
                        <Link to={{ pathname: '/customers/tenants/' + encodeURIComponent(tenant.tenant_id), search }}>
                          {tenant.name}
                        </Link>
                      </Button>
                    </TableCell>
                    <TableCell>
                      <PhoneDisplay accountId={tenant.owner_account_id} maskedPhone={tenant.owner_phone} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <StatusPill tone={tenant.status === 1 ? 'ok' : 'idle'} label={tenant.status === 1 ? '正常' : '已停用'} />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-muted">
                      {tenant.creator_account_id === null ? '平台代建' : '自助创建'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Mono className="text-muted">{formatTime(tenant.created_at)}</Mono>
                    </TableCell>
                    <TableCell className="text-right">
                      <TenantStatusDialog id={tenant.tenant_id} name={tenant.name} status={tenant.status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </PhoneDisplayScope>
        ) : null}
        {data && offset <= lastOffset ? (
          <Pagination total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
        ) : null}
      </Card>
    </div>
  )
}
