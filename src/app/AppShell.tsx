import { Bot, Boxes, Building2, ChartLine, Cpu, FileText, Globe, KeyRound, LayoutDashboard, ListOrdered, Logs, LogOut, MessageSquare, Monitor, Moon, Radio, ScanSearch, ScrollText, ShieldCheck, SlidersHorizontal, Sparkles, Sun, UserRound, Users, Wallet } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'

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

const navigation = [
  { label: '客户管理', links: [
    { to: '/customers/accounts', label: '客户账号', icon: Users },
    { to: '/customers/tenants', label: '工作空间', icon: Building2 },
  ] },
  { label: '平台运维', links: [
    { to: '/platform/templates', label: '代码模板库', icon: Boxes },
    { to: '/platform/callback-events', label: '回调流水', icon: Radio },
    { to: '/platform/token-audit', label: '令牌流水', icon: KeyRound },
    { to: '/platform/reconcile', label: '对账', icon: ScanSearch },
  ] },
  { label: 'AI 管理', links: [
    { to: '/platform/ai-providers', label: '提供商', icon: Cpu },
    { to: '/platform/ai-agent', label: 'Agents', icon: Bot },
    { to: '/platform/ai-assets/persona', label: '人设', icon: UserRound },
    { to: '/platform/ai-assets/work', label: '工作内容', icon: FileText },
    { to: '/platform/ai-assets/rule', label: '规则', icon: ScrollText },
    { to: '/platform/ai-assets/skill', label: '技能', icon: Sparkles },
    { to: '/platform/ai-assets/common', label: '公共指令', icon: ScrollText },
    { to: '/platform/ai-assets/output', label: '输出约定', icon: FileText },
    { to: '/platform/ai-assets/tool', label: '工具说明', icon: Boxes },
    { to: '/platform/ai-assets/scene', label: '场景补充', icon: MessageSquare },
    { to: '/platform/ai-usage', label: '消耗记录', icon: Logs },
    { to: '/platform/ai-cost-analysis', label: '成本分析', icon: ChartLine },
  ] },
  { label: '平台设置', links: [
    { to: '/platform/settings', label: '系统设置', icon: SlidersHorizontal },
    { to: '/platform/mcp-tokens', label: 'Agent MCP', icon: KeyRound },
    { to: '/platform/ai-model-prices', label: 'AI 模型定价', icon: ListOrdered },
    { to: '/platform/ai-credit-settings', label: 'AI 计费', icon: Wallet },
    { to: '/platform/sms-providers', label: '短信供应商', icon: MessageSquare },
    { to: '/platform/public-site', label: '官网设置', icon: Globe },
  ] },
]

const adminLink = { to: '/platform/admin-users', label: '平台管理员', icon: ShieldCheck }

function RailLink({ to, icon: Icon, label }: { to: string; icon: LucideIcon; label: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) => cn(
        'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px]',
        isActive ? 'bg-raised font-semibold text-fg' : 'text-muted hover:bg-raised/60 hover:text-fg',
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {label}
    </NavLink>
  )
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
  const page = [...navigation.flatMap((group) => group.links), adminLink]
    .find(({ to }) => pathname === to || pathname.startsWith(to + '/'))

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

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-2.5 py-3">
          <nav aria-label="首页">
            <RailLink to="/" icon={LayoutDashboard} label="数据看板" />
          </nav>
          {navigation.map(({ label, links }) => (
            <nav key={label} aria-label={label} className="space-y-0.5">
              <div className="px-2.5 pb-0.5 text-xs font-semibold text-muted">{label}</div>
              {links.map((link) => <RailLink key={link.to} {...link} />)}
              {label === '平台设置' && role === 'owner' ? <RailLink {...adminLink} /> : null}
            </nav>
          ))}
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
