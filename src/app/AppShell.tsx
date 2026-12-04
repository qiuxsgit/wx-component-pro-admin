import { Activity, Boxes, Globe, KeyRound, LogOut, MessageSquare, Moon, Radio, ScanSearch, Sun, UserPlus } from 'lucide-react'
import type * as React from 'react'
import { NavLink, useNavigate } from 'react-router-dom'

import brandMark from '@/app/brand-mark.svg?no-inline'
import { AccountRail } from '@/components/AccountRail'
import { Button } from '@/components/ui/button'
import { useLogout } from '@/lib/queries'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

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

/**
 * 工作台外壳：左栏常驻账号列表 + 平台区，右侧是主区（设计 §6，账号为主轴）。
 *
 * 账号区的页签按账号类型分（见 AccountLayout）：
 * 小程序五页、公众号两页 —— 本服务不做代公众号运营，给它画壳子只会误导人。
 */
export function AppShell({ username, children }: { username: string; children: React.ReactNode }) {
  const [theme, toggleTheme] = useTheme()
  const navigate = useNavigate()
  const logout = useLogout()

  const onLogout = () => {
    logout.mutate(undefined, {
      // 无论服务端销毁成不成功都离开：Cookie 已被清，留在页面上只会一路 401。
      onSettled: () => navigate('/login', { replace: true }),
    })
  }

  return (
    <div className="flex min-h-dvh bg-bg">
      <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-surface">
        <div className="flex items-center gap-2.5 px-3.5 py-4">
          <img src={brandMark} alt="" width={28} height={28} className="shrink-0" />
          <div>
            <div className="text-[13px] font-semibold text-fg">wx-component-pro</div>
            <div className="text-[11px] text-faint">微信第三方平台 · 管理端</div>
          </div>
        </div>

        <RailSectionTitle>账号</RailSectionTitle>
        <AccountRail />

        <RailSectionTitle>平台</RailSectionTitle>
        <nav className="space-y-0.5 px-2">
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
          <RailLink to="/platform/public-site" icon={<Globe />}>
            官网设置
          </RailLink>
        </nav>

        <div className="mt-auto flex items-center gap-1 border-t border-border px-2.5 py-2.5">
          <span className="min-w-0 flex-1 truncate text-[12px] text-muted" title={username}>
            {username}
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? '切换到明色主题' : '切换到深色主题'}
            title={theme === 'dark' ? '切换到明色主题' : '切换到深色主题'}
          >
            {theme === 'dark' ? <Sun /> : <Moon />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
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
        <div className="px-4 py-6">{children}</div>
      </main>
    </div>
  )
}
