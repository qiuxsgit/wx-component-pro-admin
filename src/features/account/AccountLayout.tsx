import { NavLink, Outlet, useParams } from 'react-router-dom'

import { ErrorBanner } from '@/components/ErrorBanner'
import { EmptyState } from '@/components/EmptyState'
import { Mono } from '@/components/Mono'
import { StatusPill } from '@/components/StatusPill'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError } from '@/lib/api'
import { ACCOUNT_TYPE_MINI, accountTypeLabel, authStatusView } from '@/lib/enums'
import { useAuthorizer } from '@/lib/queries'
import { cn } from '@/lib/utils'

function TabLink({ to, end, children }: { to: string; end?: boolean; children: string }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) =>
        cn(
          '-mb-px border-b-2 px-3 py-2 text-[13px] font-medium transition-colors',
          isActive
            ? 'border-accent text-fg'
            : 'border-transparent text-muted hover:text-fg',
        )
      }
    >
      {children}
    </NavLink>
  )
}

/**
 * 账号区外壳：账号身份 + 分页签。
 *
 * 版本、审核、域名与隐私页签仅供小程序使用。
 */
export function AccountLayout() {
  const { appid = '' } = useParams()
  const { data, isPending, isError, error, refetch } = useAuthorizer(appid)

  if (isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 w-80" />
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  if (isError) {
    if (error instanceof ApiError && error.code === 404) {
      return (
        <EmptyState
          title="这个 appid 没有账号信息"
          hint={
            <>
              <Mono>{appid}</Mono> 在 <Mono>authorizer</Mono> 表里没有记录。
              授权落库时账号信息那一步失败的话只有令牌表有记录，账号信息要等一次授权事件、
              或 <Mono>admin-cli sync-authorizers</Mono> 对账后补拉才会有。
            </>
          }
        />
      )
    }
    return <ErrorBanner title="账号信息加载失败" error={error} onRetry={() => void refetch()} />
  }

  const status = authStatusView(data.auth_status)

  return (
    <div>
      <div className="mb-5 flex items-start gap-3">
        {data.head_img ? (
          <img
            src={data.head_img}
            alt=""
            className="size-11 shrink-0 rounded-md border border-border object-cover"
            // 微信的头像 CDN 偶尔挂，挂了就别留一个破图标。
            onError={(e) => {
              e.currentTarget.style.display = 'none'
            }}
          />
        ) : null}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-base font-semibold text-fg">
              {data.nick_name || '（未命名）'}
            </h1>
            <Badge tone="neutral">{accountTypeLabel(data.account_type)}</Badge>
            <StatusPill tone={status.tone} label={status.label} />
          </div>
          <Mono className="mt-0.5 block text-faint">{data.appid}</Mono>
        </div>
      </div>

      <nav className="mb-5 flex flex-wrap items-center gap-1 border-b border-border">
        <TabLink to={`/accounts/${appid}`} end>
          概览
        </TabLink>
        {data.account_type === ACCOUNT_TYPE_MINI ? (
          <>
            <TabLink to={`/accounts/${appid}/versions`}>版本与发布</TabLink>
            <TabLink to={`/accounts/${appid}/audits`}>审核记录</TabLink>
            <TabLink to={`/accounts/${appid}/domain`}>域名</TabLink>
            <TabLink to={`/accounts/${appid}/privacy`}>隐私</TabLink>
          </>
        ) : null}
        <TabLink to={`/accounts/${appid}/funcinfo`}>权限集</TabLink>
        {/*
          下推对公众号与小程序都适用。
        */}
        <TabLink to={`/accounts/${appid}/dispatch`}>事件下推</TabLink>
      </nav>

      <Outlet context={data.account_type} />
    </div>
  )
}
