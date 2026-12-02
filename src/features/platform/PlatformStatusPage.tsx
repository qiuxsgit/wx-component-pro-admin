import { RotateCw } from 'lucide-react'
import * as React from 'react'

import { CopyButton } from '@/components/CopyButton'
import { ErrorBanner } from '@/components/ErrorBanner'
import { InlineConfirm } from '@/components/InlineConfirm'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { StatusPill } from '@/components/StatusPill'
import { Alert, AlertTitle } from '@/components/ui/alert'
import type { Tone } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatTime, formatTimeWithRelative, isExpired } from '@/lib/format'
import { usePlatformStatus, useRefreshComponentToken } from '@/lib/queries'

function SignalCard({
  label,
  tone,
  status,
  detail,
  action,
}: {
  label: string
  tone: Tone
  status: string
  detail?: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <Card>
      <CardContent className="pt-4">
        <div className="mb-2 text-xs text-faint">{label}</div>
        <StatusPill tone={tone} label={status} />
        {detail ? <div className="mt-2 text-[13px] text-muted">{detail}</div> : null}
        {action}
      </CardContent>
    </Card>
  )
}

/**
 * 强制刷新服务商令牌。
 *
 * 存在的理由：40001 自愈只在本服务真去调了微信并被拒之后才触发。缓存里躺着一个
 * 已失效的 component_access_token 时，本服务自己不一定会撞上它（它主要被 Java
 * 侧拿去用），于是坏值能一直待到过期 —— 最长两小时。这个按钮是不等业务先失败
 * 就能主动清掉它的入口。
 *
 * 就地二次确认而非弹窗，与模板库的删除同一手法：它会先清掉旧令牌再取新的，
 * 一次误点的代价不该只是一次点击。
 */
function RefreshTokenAction({ ticketReady }: { ticketReady: boolean }) {
  const refresh = useRefreshComponentToken()

  return (
    <div className="mt-3 border-t border-border pt-3">
      <InlineConfirm
        icon={<RotateCw className={refresh.isPending ? 'animate-spin' : undefined} />}
        label="强制刷新令牌"
        confirmLabel="确认刷新"
        successText="已重新签发"
        state={refresh}
        onReset={() => refresh.reset()}
        onConfirm={(done) => refresh.mutate(undefined, { onSettled: done })}
        warning={
          <>
            会先清掉当前令牌再向微信重取。
            {ticketReady
              ? '取号失败时旧令牌也已不在，需等下一次 ticket 推送（最长约 10 分钟）。'
              : '当前尚未收到 ticket，现在刷新必定失败 —— 先等 ticket 到达。'}
          </>
        }
      />
    </div>
  )
}

export function PlatformStatusPage() {
  const { data, isPending, isError, error, refetch, isFetching, dataUpdatedAt } =
    usePlatformStatus()

  if (isPending) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-28 w-full" />
        ))}
      </div>
    )
  }

  if (isError) {
    return <ErrorBanner title="服务商状态加载失败" error={error} onRetry={() => void refetch()} />
  }

  const tokenExpired = isExpired(data.component_token_expires_at)
  const neverGotTicket = data.ticket_received_at === null

  return (
    <div>
      <PageHeader
        title="服务商状态"
        description={
          <>
            本页只回答「通不通」，不展示任何凭据的值 —— 服务商三项密钥连掩码都不会离开服务端。
            每 30 秒自动刷新。
          </>
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            <RotateCw className={isFetching ? 'animate-spin' : undefined} />
            刷新
          </Button>
        }
      />

      {neverGotTicket ? (
        <Alert tone="warn" className="mb-4">
          <AlertTitle>正在等待微信推送 component_verify_ticket</AlertTitle>
          <p>
            初始化完成 <strong>不等于</strong> 服务可用。<Mono>component_access_token</Mono>
            依赖 ticket，而 ticket 只能等微信主动推送，<strong>最长约 10 分钟</strong>一次。
            在它到达之前，<Mono>/inner</Mono> 的取令牌接口会返回 1001（ticket 未就绪），这是正常的。
          </p>
          <p className="mt-1.5">
            若十几分钟后仍是这个状态，检查三件事：微信开放平台后台填的授权事件接收 URL 是否指向
            本服务的 <Mono>/wx/isv/callback</Mono>；该 URL 是否公网可达；填的 Token 与
            EncodingAESKey 是否与初始化时填的一致。
          </p>
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <SignalCard
          label="初始化"
          tone={data.initialized ? 'ok' : 'bad'}
          status={data.initialized ? '已初始化' : '未初始化'}
          detail={
            <span className="inline-flex items-center gap-1">
              <Mono>{data.component_appid || '—'}</Mono>
              {data.component_appid ? <CopyButton value={data.component_appid} label="" /> : null}
            </span>
          }
        />

        <SignalCard
          label="ticket 推送"
          tone={neverGotTicket ? 'warn' : data.ticket_stale ? 'warn' : 'ok'}
          status={neverGotTicket ? '尚未收到' : data.ticket_stale ? '推送迟到' : '正常'}
          detail={
            neverGotTicket ? (
              '微信每 10 分钟推一次'
            ) : (
              <Mono>{formatTimeWithRelative(data.ticket_received_at)}</Mono>
            )
          }
        />

        <SignalCard
          label="服务商令牌"
          tone={data.component_token_expires_at === null ? 'idle' : tokenExpired ? 'warn' : 'ok'}
          status={
            data.component_token_expires_at === null
              ? '尚未签发'
              : tokenExpired
                ? '已过期，下次取用时刷新'
                : '有效'
          }
          detail={
            data.component_token_expires_at === null ? (
              '首次有请求取令牌时签发'
            ) : (
              <>
                到期 <Mono>{formatTimeWithRelative(data.component_token_expires_at)}</Mono>
              </>
            )
          }
          action={<RefreshTokenAction ticketReady={!neverGotTicket} />}
        />

        <SignalCard
          label="MySQL"
          tone={data.db_ok ? 'ok' : 'bad'}
          status={data.db_ok ? '连接正常' : '连接失败'}
        />

        <SignalCard
          label="缓存"
          tone={data.cache_ok ? 'ok' : 'bad'}
          status={data.cache_ok ? '连接正常' : '连接失败'}
          detail="令牌缓存、回调幂等、主键取号都依赖它"
        />
      </div>

      <p className="mt-4 text-xs text-faint">
        数据快照时间 <Mono>{formatTime(new Date(dataUpdatedAt).toISOString())}</Mono>
      </p>
    </div>
  )
}
