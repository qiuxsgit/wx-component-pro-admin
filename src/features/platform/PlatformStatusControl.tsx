import { ChevronDown, RotateCw } from 'lucide-react'

import { CopyButton } from '@/components/CopyButton'
import { ErrorBanner } from '@/components/ErrorBanner'
import { InlineConfirm } from '@/components/InlineConfirm'
import { Mono } from '@/components/Mono'
import { StatusPill } from '@/components/StatusPill'
import { Alert, AlertTitle } from '@/components/ui/alert'
import type { Tone } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { formatTime, formatTimeWithRelative, isExpired } from '@/lib/format'
import { usePlatformStatus, useRefreshComponentToken } from '@/lib/queries'
import type { PlatformStatus } from '@/lib/types'

type Status = { tone: Tone; label: string }

function getSignals(data: PlatformStatus) {
  const ticket: Status = data.ticket_received_at === null
    ? { tone: 'warn', label: '尚未收到' }
    : data.ticket_stale ? { tone: 'warn', label: '推送迟到' } : { tone: 'ok', label: '正常' }
  const token: Status = data.component_token_expires_at === null
    ? { tone: 'idle', label: '尚未签发' }
    : isExpired(data.component_token_expires_at) ? { tone: 'warn', label: '已过期' } : { tone: 'ok', label: '有效' }
  const overall: Status = !data.initialized || !data.db_ok || !data.cache_ok
    ? { tone: 'bad', label: '异常' }
    : ticket.tone !== 'ok' || token.tone !== 'ok'
      ? { tone: 'warn', label: '待就绪' }
      : { tone: 'ok', label: '正常' }
  return { ticket, token, overall }
}

function RefreshTokenAction({ ticketReady }: { ticketReady: boolean }) {
  const refresh = useRefreshComponentToken()
  return (
    <InlineConfirm
      icon={<RotateCw className={refresh.isPending ? 'animate-spin' : undefined} />}
      label="强制刷新令牌"
      confirmLabel="确认刷新"
      successText="已重新签发"
      state={refresh}
      onReset={() => refresh.reset()}
      onConfirm={(done) => refresh.mutate(undefined, { onSettled: done })}
      warning={
        ticketReady
          ? '会先清掉当前令牌再向微信重取。失败后可能需要等待下一次票据推送。'
          : '尚未收到微信票据，当前无法重新签发。强制刷新会先清掉当前令牌。'
      }
    />
  )
}

export function PlatformStatusControl() {
  const query = usePlatformStatus()
  const data = query.data
  const signals = data && !query.isError ? getSignals(data) : undefined
  const overall: Status = signals?.overall
    ?? { tone: 'idle', label: query.isError ? '状态不可用' : '正在检查' }
  const rows = data && signals ? [
    {
      label: '初始化',
      status: { tone: data.initialized ? 'ok' : 'bad', label: data.initialized ? '已初始化' : '未初始化' },
      detail: data.component_appid ? (
        <span className="inline-flex items-center gap-1">
          <Mono>{data.component_appid}</Mono>
          <CopyButton value={data.component_appid} label="" />
        </span>
      ) : null,
    },
    {
      label: '微信票据',
      status: signals.ticket,
      detail: data.ticket_received_at ? <>最近收到 <Mono>{formatTimeWithRelative(data.ticket_received_at)}</Mono></> : null,
    },
    {
      label: '服务商令牌',
      status: signals.token,
      detail: data.component_token_expires_at
        ? <>到期 <Mono>{formatTimeWithRelative(data.component_token_expires_at)}</Mono></>
        : '首次取令牌时签发',
    },
    { label: 'MySQL', status: { tone: data.db_ok ? 'ok' : 'bad', label: data.db_ok ? '连接正常' : '连接失败' } },
    { label: 'Redis 缓存', status: { tone: data.cache_ok ? 'ok' : 'bad', label: data.cache_ok ? '连接正常' : '连接失败' } },
  ] satisfies { label: string; status: Status; detail?: React.ReactNode }[] : []

  return (
    <div className="flex shrink-0 items-center gap-2.5">
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm" className="gap-1.5">
            服务商状态
            <StatusPill {...overall} />
            <ChevronDown className="size-3.5 text-muted" aria-hidden />
          </Button>
        </DialogTrigger>
        <DialogContent className="w-[min(39rem,calc(100vw-2rem))]">
          <DialogHeader>
            <DialogTitle>服务商状态</DialogTitle>
            <DialogDescription>运行状态每 30 秒更新。</DialogDescription>
          </DialogHeader>
          <DialogBody>
            {query.isPending ? <Skeleton className="h-32" /> : null}
            {query.isError ? (
              <ErrorBanner title="状态不可用" error={query.error} onRetry={() => void query.refetch()} />
            ) : null}
            {data && signals ? (
              <>
                {data.ticket_received_at === null ? (
                  <Alert tone="warn" className="mb-3">
                    <AlertTitle>正在等待微信推送票据</AlertTitle>
                    <p>微信通常每 10 分钟推送一次。长时间未收到时，请检查 <Mono>/wx/isv/callback</Mono> 是否公网可达，以及回调凭据是否与微信开放平台一致。</p>
                  </Alert>
                ) : null}
                <dl className="divide-y divide-border border-y border-border">
                  {rows.map(({ label, status, detail }) => (
                    <div key={label} className="grid min-h-10 grid-cols-[7rem_6rem_1fr] items-center gap-2 py-1.5 text-[13px]">
                      <dt>{label}</dt>
                      <dd><StatusPill {...status} /></dd>
                      <dd className="text-xs text-muted">{detail}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-3 flex items-start justify-between gap-3">
                  <p className="py-1.5 text-xs text-muted">检查时间 <Mono>{formatTime(new Date(query.dataUpdatedAt).toISOString())}</Mono></p>
                  <div className="flex flex-wrap items-start justify-end gap-2">
                    <Button variant="outline" size="sm" onClick={() => void query.refetch()} disabled={query.isFetching}>刷新状态</Button>
                    <RefreshTokenAction ticketReady={data.ticket_received_at !== null} />
                  </div>
                </div>
              </>
            ) : null}
          </DialogBody>
        </DialogContent>
      </Dialog>
      {signals ? (
        <>
          <span className="flex items-center gap-1.5 border-l border-border pl-2.5 text-xs text-muted">微信票据 <StatusPill {...signals.ticket} /></span>
          <span className="flex items-center gap-1.5 border-l border-border pl-2.5 text-xs text-muted">服务商令牌 <StatusPill {...signals.token} /></span>
        </>
      ) : null}
    </div>
  )
}
