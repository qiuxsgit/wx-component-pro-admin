import { RotateCw, Search } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Pagination } from '@/components/Pagination'
import { StatusPill } from '@/components/StatusPill'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  KNOWN_INFO_TYPES,
  PROCESS_FAILED,
  PROCESS_SKIPPED,
  callbackSourceLabel,
  infoTypeLabel,
  processStatusView,
} from '@/lib/enums'
import { formatTime } from '@/lib/format'
import { useCallbackEvents } from '@/lib/queries'
import type { CallbackEvent } from '@/lib/types'
import { cn } from '@/lib/utils'

import { CallbackEventDialog } from './CallbackEventDialog'

const PAGE_SIZE = 10
/** Select 不接受空串作为值，用一个哨兵表示「不过滤」。 */
const ANY = '__any__'

function EventRow({ e, rowNumber, onOpen }: { e: CallbackEvent; rowNumber: number; onOpen: (id: string) => void }) {
  const status = processStatusView(e.process_status)
  return (
    <TableRow className={e.process_status === PROCESS_FAILED ? 'bg-bad-bg/40' : undefined}>
      <TableCell className="text-muted tabular-nums">{rowNumber}</TableCell>
      <TableCell className="whitespace-nowrap">
        <Mono className="text-muted">{formatTime(e.received_at)}</Mono>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <Mono>{e.info_type || e.msg_type || '—'}</Mono>
        {infoTypeLabel(e.info_type) ? (
          <span className="ml-1.5 text-[12px] text-faint">{infoTypeLabel(e.info_type)}</span>
        ) : null}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <Badge tone="neutral">{callbackSourceLabel(e.source)}</Badge>
      </TableCell>
      <TableCell>
        <Mono className="text-muted">{e.authorizer_appid || '—'}</Mono>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <StatusPill tone={status.tone} label={status.label} />
      </TableCell>
      <TableCell className="max-w-72">
        {/*
          status=3 时这一格存的**不是错误，是决策理由**（「未配置事件下推地址」之类），
          染成红色会把一次正常的跳过说成故障。
        */}
        <span
          className={cn(
            'block truncate text-[12px]',
            e.process_status === PROCESS_SKIPPED ? 'text-faint' : 'text-bad',
          )}
          title={e.process_error}
        >
          {e.process_error}
        </span>
      </TableCell>
      <TableCell className="whitespace-nowrap text-right">
        <Button variant="ghost" size="sm" onClick={() => onOpen(e.id)}>
          详情
        </Button>
      </TableCell>
    </TableRow>
  )
}

/**
 * 失败的授权事件置顶区（设计 §12 的告警建议）。
 *
 * 为什么单独拎出来：`authorized` / `updateauthorized` 处理失败意味着该次授权的
 * refresh_token 可能永久拿不到（幂等占位在路由到 handler 之前就做了，
 * 而 /wx 恒返 success，微信不会重推）。它混在几十行流水里等于没人看得见。
 */
function FailedAuthEvents({ onOpen }: { onOpen: (id: string) => void }) {
  const authorized = useCallbackEvents({ status: PROCESS_FAILED, info_type: 'authorized', limit: 5 })
  const updated = useCallbackEvents({
    status: PROCESS_FAILED,
    info_type: 'updateauthorized',
    limit: 5,
  })

  const items = [...(authorized.data?.items ?? []), ...(updated.data?.items ?? [])]
  const total = (authorized.data?.total ?? 0) + (updated.data?.total ?? 0)
  if (total === 0) return null

  return (
    <Alert tone="bad" className="mb-4">
      <AlertTitle>有 {total} 条授权事件处理失败</AlertTitle>
      <p className="mb-2">
        授权事件失败等于该次授权的 <Mono>refresh_token</Mono> 很可能永久丢失 —— 幂等占位在路由到
        处理器之前就做了，而 <Mono>/wx</Mono> 恒返 <Mono>success</Mono>，微信不会重推。
        重放是补救入口，但授权码约 10 分钟就过期，超时后只能请商户重新授权。
      </p>
      <ul className="space-y-1">
        {items.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-2">
            <Mono className="text-muted">{formatTime(e.received_at)}</Mono>
            <Mono>{e.info_type}</Mono>
            <Mono className="text-muted">{e.authorizer_appid || '—'}</Mono>
            <Button variant="ghost" size="sm" onClick={() => onOpen(e.id)}>
              详情
            </Button>
          </li>
        ))}
      </ul>
    </Alert>
  )
}

export function CallbackEventsPage() {
  const [params, setParams] = useSearchParams()
  const [openId, setOpenId] = useState<string | null>(null)

  const infoType = params.get('info_type') ?? ''
  const appidFilter = params.get('appid') ?? ''
  const statusRaw = params.get('status') ?? ''
  const offset = Number(params.get('offset') ?? '0') || 0

  const [appidDraft, setAppidDraft] = useState(appidFilter)

  const patch = (next: Record<string, string>) => {
    const merged = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v === '') merged.delete(k)
      else merged.set(k, v)
    }
    // 换筛选条件必须回第一页，否则会停在一个空页上以为没数据。
    if (!('offset' in next)) merged.delete('offset')
    setParams(merged, { replace: true })
  }

  const query = useCallbackEvents({
    info_type: infoType || undefined,
    authorizer_appid: appidFilter || undefined,
    status: statusRaw === '' ? undefined : Number(statusRaw),
    limit: PAGE_SIZE,
    offset,
  })
  const page = query.data

  return (
    <div>
      <PageHeader
        title="回调流水"
        description={
          <>
            微信推送到 <Mono>/wx</Mono> 的全部回调，验签解密后逐条落库。
            状态<strong>跳过</strong>表示已落库但明确不处理（未注册的类型、或该授权方
            没配事件下推地址），理由写在「错误」那一列 —— 那一格此时不是错误而是决策理由。
          </>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            <RotateCw className={query.isFetching ? 'animate-spin' : undefined} />
            刷新
          </Button>
        }
      />

      <FailedAuthEvents onOpen={setOpenId} />

      <Card className="mb-4">
        <CardContent className="grid gap-3 pt-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="f-infotype">InfoType</Label>
            <Select
              value={infoType === '' ? ANY : infoType}
              onValueChange={(v) => patch({ info_type: v === ANY ? '' : v })}
            >
              <SelectTrigger id="f-infotype" className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>全部</SelectItem>
                {KNOWN_INFO_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.value} · {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="f-status">处理状态</Label>
            <Select
              value={statusRaw === '' ? ANY : statusRaw}
              onValueChange={(v) => patch({ status: v === ANY ? '' : v })}
            >
              <SelectTrigger id="f-status" className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>全部</SelectItem>
                <SelectItem value="0">已接收</SelectItem>
                <SelectItem value="1">成功</SelectItem>
                <SelectItem value="2">失败</SelectItem>
                {/* 「跳过」是找漏配下推的入口：筛出来看 process_error 写的是哪一条理由。 */}
                <SelectItem value="3">跳过</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="f-appid">授权方 AppID</Label>
            <form
              className="mt-1.5 flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault()
                patch({ appid: appidDraft.trim() })
              }}
            >
              <Input
                id="f-appid"
                value={appidDraft}
                onChange={(e) => setAppidDraft(e.target.value)}
                placeholder="wx… 回车筛选"
                className="font-mono"
              />
              <Button type="submit" variant="outline" size="icon" aria-label="筛选">
                <Search />
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>

      {query.isError ? (
        <ErrorBanner title="回调流水加载失败" error={query.error} onRetry={() => void query.refetch()} />
      ) : null}

      {query.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : page && page.items.length === 0 ? (
        <EmptyState
          title="没有符合条件的流水"
          hint="换个筛选条件试试。若一条都没有，通常是微信侧还没把回调 URL 指到本服务。"
        />
      ) : page ? (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-px">序号</TableHead>
                <TableHead>接收时间</TableHead>
                <TableHead>类型</TableHead>
                <TableHead>来源</TableHead>
                <TableHead>授权方</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>错误</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {page.items.map((e, index) => (
                <EventRow key={e.id} e={e} rowNumber={page.offset + index + 1} onOpen={setOpenId} />
              ))}
            </TableBody>
          </Table>
          <Pagination
            total={page.total}
            limit={page.limit}
            offset={page.offset}
            onChange={(next) => patch({ offset: String(next) })}
          />
        </Card>
      ) : null}

      <CallbackEventDialog id={openId} onClose={() => setOpenId(null)} />
    </div>
  )
}
