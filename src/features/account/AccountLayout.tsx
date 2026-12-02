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
 * [重要] 页签按账号类型分（设计 §6）：小程序五页，公众号只有「概览 / 权限集」两页。
 * 公众号那三页不是"没做"，是**本服务不做代公众号运营**（菜单、素材、模板消息都归
 * 老服务或将来的别处）—— 给它画一个点不动的壳子只会误导人。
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
              存量导入（<Mono>admin-cli import-legacy</Mono>）只写令牌表，账号信息要等一次授权事件、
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
            <TabLink to={`/accounts/${appid}/settings`}>域名与隐私</TabLink>
          </>
        ) : null}
        <TabLink to={`/accounts/${appid}/funcinfo`}>权限集</TabLink>
        {/*
          [重要] 「事件下推」**无条件渲染**，不跟 account_type 走：上面那三页是小程序专属，
          而下推对公众号与小程序都适用 —— 公众号私信正是主要场景。
        */}
        <TabLink to={`/accounts/${appid}/dispatch`}>事件下推</TabLink>
      </nav>

      <Outlet />
    </div>
  )
}
