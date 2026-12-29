import { Bot, ChevronRight, LayoutDashboard, LogOut, MessagesSquare, Monitor, Moon, Settings, Sun, Users, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, matchPath, NavLink, useLocation, useNavigate } from 'react-router-dom'

import brandMark from '@/app/brand-mark.svg?no-inline'
import { Button } from '@/components/ui/button'
import { PlatformStatusControl } from '@/features/platform/PlatformStatusControl'
import { useLogout } from '@/lib/queries'
import type { Theme } from '@/lib/theme'
import type { AdminRole } from '@/lib/types'
import { cn } from '@/lib/utils'

const themeOptions = [
  { value: 'light', label: '亮色', icon: Sun },
  { value: 'system', label: '跟随系统', icon: Monitor },
  { value: 'dark', label: '暗色', icon: Moon },
] as const

type MenuLink = { to: string; label: string; match?: string; ownerOnly?: boolean }
type MenuGroup = { label: string; icon: LucideIcon; links: MenuLink[] }

const navigation: MenuGroup[] = [
  { label: '客户管理', icon: Users, links: [
    { to: '/customers/accounts', label: '客户账号' },
    { to: '/customers/tenants', label: '工作空间' },
  ] },
  { label: '微信服务', icon: MessagesSquare, links: [
    { to: '/platform/templates', label: '代码模板库' },
    { to: '/platform/domains', label: '服务商域名' },
    { to: '/platform/reconcile', label: '授权对账' },
    { to: '/platform/callback-events', label: '回调流水' },
    { to: '/platform/token-audit', label: '令牌流水' },
  ] },
  { label: 'AI 配置', icon: Bot, links: [
    { to: '/platform/ai-agent', label: 'Agents' },
    { to: '/platform/ai-assets/persona', label: '提示词库', match: '/platform/ai-assets' },
    { to: '/platform/ai-providers', label: '模型提供商' },
  ] },
  { label: 'AI 用量与计费', icon: Wallet, links: [
    { to: '/platform/ai-model-access', label: '模型访问记录' },
    { to: '/platform/ai-usage', label: '消耗记录' },
    { to: '/platform/ai-cost-analysis', label: '成本分析' },
    { to: '/platform/ai-model-prices', label: '模型定价' },
    { to: '/platform/ai-credit-settings', label: '计费设置' },
  ] },
  { label: '平台设置', icon: Settings, links: [
    { to: '/platform/settings', label: '系统设置' },
    { to: '/platform/file-storage', label: '文件存储' },
    { to: '/platform/public-site', label: '官网设置' },
    { to: '/platform/sms-providers', label: '短信供应商' },
    { to: '/platform/mcp-tokens', label: 'MCP 令牌' },
    { to: '/platform/admin-users', label: '平台管理员', ownerOnly: true },
  ] },
]

const rowClass = 'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium hover:bg-raised hover:text-fg'

function MenuGroups({ page, role }: { page?: MenuLink; role: AdminRole }) {
  const active = page && navigation.find(group => group.links.includes(page))
  const [open, setOpen] = useState(active)

  return navigation.map(group => {
    const { icon: Icon, label, links } = group
    const expanded = open === group
    return (
      <nav key={label} aria-label={label}>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setOpen(expanded ? undefined : group)}
          className={cn(rowClass, active === group || expanded ? 'text-fg' : 'text-muted')}
        >
          <Icon className="size-4" aria-hidden />
          {label}
          <ChevronRight className={cn('ml-auto size-3.5 transition-transform', expanded && 'rotate-90')} aria-hidden />
        </button>
        {expanded && (
          <div className="my-1 ml-[1.125rem] space-y-0.5 border-l border-border pl-2">
            {links.filter(link => !link.ownerOnly || role === 'owner').map(link => (
              <Link
                key={link.to}
                to={link.to}
                aria-current={page === link ? 'page' : undefined}
                className="block rounded-md px-2.5 py-1.5 text-[13px] text-muted hover:bg-raised/60 hover:text-fg aria-[current=page]:bg-raised aria-[current=page]:font-semibold aria-[current=page]:text-fg"
              >
                {link.label}
              </Link>
            ))}
          </div>
        )}
      </nav>
    )
  })
}

export function AppShell({ username, role, brandName, brandIcon, onBrandIconError, theme, onThemeChange, children }: {
  username: string
  role: AdminRole
  brandName: string
  brandIcon?: string
  onBrandIconError: () => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
  children: ReactNode
}) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const logout = useLogout()
  const page = navigation.flatMap(group => group.links)
    .find(link => (!link.ownerOnly || role === 'owner') && matchPath({ path: link.match ?? link.to, end: false }, pathname))

  return (
    <div className="flex min-h-dvh min-w-[64rem] bg-bg">
      <aside className="sticky top-0 flex h-dvh w-[12.375rem] shrink-0 flex-col self-start border-r border-border bg-surface">
        <NavLink to="/" aria-label={brandName + '首页'} className="flex h-[3.25rem] shrink-0 items-center gap-2.5 border-b border-border px-3.5">
          <img
            src={brandIcon ?? brandMark}
            alt=""
            width={26}
            height={26}
            className="size-[1.625rem] shrink-0 object-contain"
            onError={brandIcon ? onBrandIconError : undefined}
          />
          <span className="min-w-0 truncate text-[13px] font-semibold text-fg" title={brandName}>{brandName}</span>
        </NavLink>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
          <nav aria-label="首页" className="mb-2 border-b border-border pb-2">
            <NavLink to="/" className={cn(rowClass, 'text-muted aria-[current=page]:bg-raised aria-[current=page]:text-fg')}>
              <LayoutDashboard className="size-4" aria-hidden />
              数据看板
            </NavLink>
          </nav>
          <MenuGroups key={pathname} page={page} role={role} />
        </div>

        <div className="flex shrink-0 items-center gap-1 border-t border-border px-2 py-2.5">
          <span className="min-w-0 flex-1 truncate text-[12px] text-muted" title={username}>{username}</span>
          <div role="group" aria-label="外观主题" className="inline-flex shrink-0 rounded-full border border-border bg-raised p-0.5">
            {themeOptions.map(({ value, label, icon: Icon }) => (
              <Button
                key={value}
                type="button"
                variant="ghost"
                size="icon"
                className="size-6 rounded-full aria-pressed:bg-accent aria-pressed:text-accent-fg aria-pressed:hover:bg-accent-hover"
                onClick={() => onThemeChange(value)}
                aria-label={label}
                aria-pressed={theme === value}
                title={label}
              >
                <Icon aria-hidden />
              </Button>
            ))}
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            onClick={() => logout.mutate(undefined, { onSettled: () => navigate('/login', { replace: true }) })}
            disabled={logout.isPending}
            aria-label="退出登录"
            title="退出登录"
          >
            <LogOut />
          </Button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-[3.25rem] items-center justify-between gap-4 border-b border-border bg-surface px-[1.375rem]">
          <PlatformStatusControl />
          <span className="truncate text-xs font-semibold text-muted">{pathname === '/' ? '首页' : page?.label}</span>
        </header>
        <main className="px-[1.375rem] pt-5 pb-8">{children}</main>
      </div>
    </div>
  )
}
