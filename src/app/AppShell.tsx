import { Activity, Boxes, Building2, ChevronDown, Globe, KeyRound, LogOut, Menu, MessageSquare, Monitor, Moon, Radio, ScanSearch, Settings, ShieldCheck, SlidersHorizontal, Sun, UserPlus, Users } from 'lucide-react'
import type * as React from 'react'
import { useState } from 'react'
import { NavLink, useMatch, useNavigate } from 'react-router-dom'

import brandMark from '@/app/brand-mark.svg?no-inline'
import { AccountRail } from '@/components/AccountRail'
import { Button } from '@/components/ui/button'
import { useLogout } from '@/lib/queries'
import type { Theme } from '@/lib/theme'
import type { AdminRole } from '@/lib/types'
import { cn } from '@/lib/utils'

const themeOptions = [
  { value: 'light', label: '亮色', icon: Sun },
  { value: 'system', label: '跟随系统', icon: Monitor },
  { value: 'dark', label: '暗色', icon: Moon },
] as const

function RailSectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-3.5 pt-5 pb-2 text-[11px] font-semibold tracking-wider text-faint uppercase">
      {children}
    </div>
  )
}

function RailLink({ to, icon, children }: { to: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition-colors',
          isActive ? 'bg-raised text-fg' : 'text-muted hover:bg-raised/60 hover:text-fg',
        )
      }
    >
      <span className="[&_svg]:size-4">{icon}</span>
      {children}
    </NavLink>
  )
}

function RailGroup({ title, icon, active, children }: {
  title: string
  icon: React.ReactNode
  active: boolean
  children: React.ReactNode
}) {
  return (
    <details key={String(active)} open={active} className="group mt-4 px-2">
      <summary className="flex cursor-pointer list-none items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-semibold text-fg hover:bg-raised [&::-webkit-details-marker]:hidden">
        {icon}
        {title}
        <ChevronDown className="ml-auto size-3.5 -rotate-90 text-muted group-open:rotate-0" aria-hidden />
      </summary>
      <nav aria-label={title} className="mt-0.5 ml-4 space-y-0.5 border-l border-border pl-2">
        {children}
      </nav>
    </details>
  )
}

/**
 * 工作台外壳：左栏常驻账号列表 + 平台区，右侧是主区（设计 §6，账号为主轴）。
 *
 * 账号区的页签按账号类型分（见 AccountLayout）：
 * 小程序五页、公众号两页 —— 本服务不做代公众号运营，给它画壳子只会误导人。
 */
export function AppShell({ username, role, brandName, brandIcon, onBrandIconError, theme, onThemeChange, children }: {
  username: string
  role: AdminRole
  brandName: string
  brandIcon?: string
  onBrandIconError: () => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
  children: React.ReactNode
}) {
  const navigate = useNavigate()
  const customersActive = useMatch('/customers/*') !== null
  const adminUsersActive = useMatch('/platform/admin-users') !== null
  const systemSettingsActive = useMatch('/platform/settings') !== null
  const publicSiteActive = useMatch('/platform/public-site') !== null
  const templatesActive = useMatch('/platform/templates') !== null
  const settingsActive = systemSettingsActive || publicSiteActive
  const responsiveNav = settingsActive || templatesActive
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const logout = useLogout()

  const onLogout = () => {
    logout.mutate(undefined, {
      // 无论服务端销毁成不成功都离开：Cookie 已被清，留在页面上只会一路 401。
      onSettled: () => navigate('/login', { replace: true }),
    })
  }

  return (
    <div className={cn('flex min-h-dvh bg-bg', responsiveNav && 'max-sm:flex-col')}>
      <aside className={cn(
        'flex w-64 shrink-0 flex-col border-r border-border bg-surface',
        adminUsersActive && 'max-sm:w-[42vw]',
        responsiveNav && 'max-sm:w-full max-sm:border-r-0 max-sm:border-b',
      )}>
        <div className="flex items-center gap-2.5 px-3.5 py-4">
          <img
            src={brandIcon ?? brandMark}
            alt=""
            width={28}
            height={28}
            className="size-7 shrink-0 object-contain"
            onError={brandIcon ? onBrandIconError : undefined}
          />
          <span className="min-w-0 truncate text-[13px] font-semibold text-fg" title={brandName}>{brandName}</span>
          {responsiveNav ? (
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto sm:hidden"
              aria-label="管理端导航"
              aria-expanded={mobileNavOpen}
              aria-controls="sidebar-navigation"
              onClick={() => setMobileNavOpen((open) => !open)}
            >
              <Menu />
            </Button>
          ) : null}
        </div>

        <div id="sidebar-navigation" className={cn(responsiveNav && !mobileNavOpen && 'max-sm:hidden')}>
          <RailSectionTitle>账号</RailSectionTitle>
          <AccountRail />

          <RailGroup title="客户管理" icon={<Users className="size-4" aria-hidden />} active={customersActive}>
            <RailLink to="/customers/accounts" icon={<Users />}>
              客户账号
            </RailLink>
            <RailLink to="/customers/tenants" icon={<Building2 />}>
              租户管理
            </RailLink>
          </RailGroup>

          <RailSectionTitle>平台</RailSectionTitle>
          <nav className={cn('space-y-0.5 px-2', responsiveNav && 'max-sm:grid max-sm:grid-cols-2')}>
            <RailLink to="/platform/status" icon={<Activity />}>
              服务商状态
            </RailLink>
            <RailLink to="/platform/authorize" icon={<UserPlus />}>
              授权新账号
            </RailLink>
            <RailLink to="/platform/templates" icon={<Boxes />}>
              代码模板库
            </RailLink>
            <RailLink to="/platform/callback-events" icon={<Radio />}>
              回调流水
            </RailLink>
            <RailLink to="/platform/token-audit" icon={<KeyRound />}>
              令牌流水
            </RailLink>
            <RailLink to="/platform/reconcile" icon={<ScanSearch />}>
              对账
            </RailLink>
            <RailLink to="/platform/sms-providers" icon={<MessageSquare />}>
              短信供应商
            </RailLink>
            {role === 'owner' ? (
              <RailLink to="/platform/admin-users" icon={<ShieldCheck />}>
                平台管理员
              </RailLink>
            ) : null}
          </nav>
        </div>

        <div className={cn(templatesActive && !mobileNavOpen && 'max-sm:hidden')}>
          <RailGroup title="平台设置" icon={<Settings className="size-4" aria-hidden />} active={settingsActive}>
            <RailLink to="/platform/settings" icon={<SlidersHorizontal />}>
              系统设置
            </RailLink>
            <RailLink to="/platform/public-site" icon={<Globe />}>
              官网设置
            </RailLink>
          </RailGroup>
        </div>

        <div className={cn('mt-auto flex flex-wrap items-center gap-1 border-t border-border px-2.5 py-2.5', templatesActive && !mobileNavOpen && 'max-sm:hidden')}>
          <span className="min-w-12 flex-1 truncate text-[12px] text-muted" title={username}>
            {username}
          </span>
          <div role="group" aria-label="外观主题" className="inline-flex shrink-0 rounded-full border border-border bg-raised p-0.5">
            {themeOptions.map(({ value, label, icon: Icon }) => (
              <Button
                key={value}
                type="button"
                variant="ghost"
                size="icon"
                className="size-6 rounded-full aria-pressed:bg-accent aria-pressed:text-accent-fg aria-pressed:hover:bg-accent-hover sm:size-7"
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
            className="shrink-0 max-sm:size-7"
            onClick={onLogout}
            disabled={logout.isPending}
            aria-label="退出登录"
            title="退出登录"
          >
            <LogOut />
          </Button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <div className="px-3 py-6 sm:px-4">{children}</div>
      </main>
    </div>
  )
}
