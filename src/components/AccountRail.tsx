import { AlertTriangle } from 'lucide-react'
import { NavLink } from 'react-router-dom'

import { Mono } from '@/components/Mono'
import { StatusDot } from '@/components/StatusDot'
import { Skeleton } from '@/components/ui/skeleton'
import { accountTypeLabel, authStatusView } from '@/lib/enums'
import { useAuthorizers } from '@/lib/queries'
import { cn } from '@/lib/utils'

/**
 * 左栏账号列表。
 *
 * [重要] 刻意**不做搜索框、不做分页、不做虚拟滚动**（设计 §6）：
 * 本服务商只服务使用者自己的账号，当前是 1 个公众号 + 2 个小程序。
 * 给三行数据配一套搜索分页，维护成本全是白付的。
 */
export function AccountRail() {
  const { data, isPending, isError } = useAuthorizers()

  if (isPending) {
    return (
      <div className="space-y-1.5 px-2">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="mx-2 flex items-start gap-2 rounded-md border border-bad-bd bg-bad-bg px-2.5 py-2 text-xs text-bad">
        <AlertTriangle className="mt-px size-3.5 shrink-0" />
        <span>账号列表加载失败</span>
      </div>
    )
  }

  if (data.length === 0) {
    return (
      <p className="px-3 text-xs leading-relaxed text-faint">
        还没有授权方。商户完成授权、或用 <Mono>admin-cli import-legacy</Mono> 导入存量后出现在这里。
      </p>
    )
  }

  return (
    <ul className="space-y-0.5 px-2">
      {data.map((a) => {
        const status = authStatusView(a.auth_status)
        return (
          <li key={a.appid}>
            <NavLink
              to={`/accounts/${a.appid}`}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-md px-2.5 py-2 transition-colors',
                  isActive ? 'bg-raised text-fg' : 'text-muted hover:bg-raised/60 hover:text-fg',
                )
              }
            >
              <StatusDot tone={status.tone} title={status.label} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">
                  {a.nick_name || '（未命名）'}
                </span>
                <Mono className="block truncate text-[11px] text-faint">{a.appid}</Mono>
              </span>
              <span className="shrink-0 text-[11px] text-faint">
                {accountTypeLabel(a.account_type)}
              </span>
            </NavLink>
          </li>
        )
      })}
    </ul>
  )
}
