import { RotateCw, Search } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Pagination } from '@/components/Pagination'
import { StatusPill } from '@/components/StatusPill'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import {
  CALLER_SYSTEM,
  CALLER_UNKNOWN,
  auditActionLabel,
  auditResultView,
  callerKindLabel,
  tokenKindLabel,
} from '@/lib/enums'
import { formatTime } from '@/lib/format'
import { useTokenAudit } from '@/lib/queries'
import type { TokenAuditItem } from '@/lib/types'

const PAGE_SIZE = 50
/** Select 不接受空串作为值，用一个哨兵表示「不过滤」。 */
const ANY = '__any__'

/**
 * 一行流水。
 *
 * caller 为 unknown 时单独标注：那不是某个叫 unknown 的服务，而是
 * 「这次调用没带 X-Caller 头」。两者混在一起看，审计就答不出「谁」。
 */
function AuditRow({ r }: { r: TokenAuditItem }) {
  const result = auditResultView(r.result_code)
  const anonymous = r.caller === CALLER_UNKNOWN
  return (
    <TableRow className={r.result_code !== 0 ? 'bg-bad-bg/40' : undefined}>
      <TableCell className="whitespace-nowrap">
        <Mono className="text-muted">{formatTime(r.created_at)}</Mono>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {anonymous ? (
          <span className="text-faint" title="该次调用没有带 X-Caller 头，只能靠来源 IP 判断">
            未具名
          </span>
        ) : (
          <Mono>{r.caller}</Mono>
        )}
        <span className="ml-1.5 text-[12px] text-faint">{callerKindLabel(r.caller_kind)}</span>
      </TableCell>
      <TableCell>
        <Mono className="text-muted">{r.target_appid || '—'}</Mono>
        <span className="ml-1.5 text-[12px] text-faint">{tokenKindLabel(r.token_kind)}</span>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <Badge tone="neutral">{auditActionLabel(r.action)}</Badge>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <StatusPill tone={result.tone} label={result.label} />
      </TableCell>
      <TableCell className="max-w-72">
        <span className="block truncate text-[12px] text-bad" title={r.fail_reason}>
          {r.fail_reason}
        </span>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {/* 本服务自己取号没有外部来源，IP 那格留空比填 127.0.0.1 诚实。 */}
        <Mono className="text-[12px] text-faint">
          {r.caller_kind === CALLER_SYSTEM ? '—' : r.client_ip || '—'}
        </Mono>
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <Mono className="text-[12px] text-faint" title={r.request_id}>
          {r.request_id || '—'}
        </Mono>
      </TableCell>
    </TableRow>
  )
}

export function TokenAuditPage() {
  const [params, setParams] = useSearchParams()

  const caller = params.get('caller') ?? ''
  const appidFilter = params.get('appid') ?? ''
  const tokenKindRaw = params.get('token_kind') ?? ''
  const actionRaw = params.get('action') ?? ''
  const result = params.get('result') ?? ''
  const offset = Number(params.get('offset') ?? '0') || 0

  const [callerDraft, setCallerDraft] = useState(caller)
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

  const query = useTokenAudit({
    caller: caller || undefined,
    target_appid: appidFilter || undefined,
    token_kind: tokenKindRaw === '' ? undefined : Number(tokenKindRaw),
    action: actionRaw === '' ? undefined : Number(actionRaw),
    result: result || undefined,
    limit: PAGE_SIZE,
    offset,
  })

  return (
    <div>
      <PageHeader
        title="令牌流水"
        description={
          <>
            谁在什么时候申请了哪个账号的 <Mono>access_token</Mono>。 下游服务靠请求头{' '}
            <Mono>X-Caller</Mono> 自报家门，没带的记为<strong>未具名</strong>，只能靠来源 IP 判断。
            这里<strong>不存令牌值本身</strong>。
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

      <Card className="mb-4">
        <CardContent className="grid gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Label htmlFor="f-caller">调用方</Label>
            <form
              className="mt-1.5 flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault()
                patch({ caller: callerDraft.trim() })
              }}
            >
              <Input
                id="f-caller"
                value={callerDraft}
                onChange={(e) => setCallerDraft(e.target.value)}
                placeholder="order-service… 回车筛选"
                className="font-mono"
              />
              <Button type="submit" variant="outline" size="icon" aria-label="按调用方筛选">
                <Search />
              </Button>
            </form>
          </div>

          <div>
            <Label htmlFor="f-appid">账号 AppID</Label>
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
              <Button type="submit" variant="outline" size="icon" aria-label="按账号筛选">
                <Search />
              </Button>
            </form>
          </div>

          <div>
            <Label htmlFor="f-action">动作</Label>
            <Select
              value={actionRaw === '' ? ANY : actionRaw}
              onValueChange={(v) => patch({ action: v === ANY ? '' : v })}
            >
              <SelectTrigger id="f-action" className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>全部</SelectItem>
                <SelectItem value="1">取用</SelectItem>
                <SelectItem value="2">人工作废重取</SelectItem>
                <SelectItem value="3">向微信取号</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="f-result">结果</Label>
            <Select
              value={result === '' ? ANY : result}
              onValueChange={(v) => patch({ result: v === ANY ? '' : v })}
            >
              <SelectTrigger id="f-result" className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>全部</SelectItem>
                <SelectItem value="ok">成功</SelectItem>
                {/* 「失败」是最该看的一档：有人反复来取某个已取消授权账号的令牌。 */}
                <SelectItem value="failed">失败</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="f-tokenkind">令牌类型</Label>
            <Select
              value={tokenKindRaw === '' ? ANY : tokenKindRaw}
              onValueChange={(v) => patch({ token_kind: v === ANY ? '' : v })}
            >
              <SelectTrigger id="f-tokenkind" className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>全部</SelectItem>
                <SelectItem value="1">服务商令牌</SelectItem>
                <SelectItem value="2">授权方令牌</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {query.isError ? (
        <ErrorBanner title="令牌流水加载失败" error={query.error} onRetry={() => void query.refetch()} />
      ) : null}

      {query.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : query.data ? (
        <>
          {/*
            [重要] 生效时间段必须显示出来。服务端在不传 start/end 时会补一个最近
            24 小时的窗口 —— 不说明的话，使用者会把「这一段里没有」当成「从来没有」。
          */}
          <p className="mb-2 text-[12px] text-faint">
            时间段 <Mono>{formatTime(query.data.start)}</Mono> 至{' '}
            <Mono>{formatTime(query.data.end)}</Mono>（默认最近 24 小时）
          </p>

          {query.data.items.length === 0 ? (
            <EmptyState
              title="这一段时间内没有符合条件的流水"
              hint="默认只看最近 24 小时。换个筛选条件试试；若一条都没有，可能是下游还没开始来取令牌。"
            />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>时间</TableHead>
                    <TableHead>调用方</TableHead>
                    <TableHead>账号</TableHead>
                    <TableHead>动作</TableHead>
                    <TableHead>结果</TableHead>
                    <TableHead>失败原因</TableHead>
                    <TableHead>来源 IP</TableHead>
                    <TableHead>RequestID</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {query.data.items.map((r) => (
                    <AuditRow key={r.id} r={r} />
                  ))}
                </TableBody>
              </Table>
              <Pagination
                total={query.data.total}
                limit={query.data.limit}
                offset={query.data.offset}
                onChange={(next) => patch({ offset: String(next) })}
              />
            </Card>
          )}
        </>
      ) : null}
    </div>
  )
}
