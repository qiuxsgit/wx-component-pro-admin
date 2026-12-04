import { useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import type * as React from 'react'
import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'

import { ErrorBanner } from '@/components/ErrorBanner'
import { ApiError } from '@/lib/api'
import { qk, useSessionQuery, useSetupStatusQuery } from '@/lib/queries'
import type { AuthIdentity } from '@/lib/types'

function codeOf(err: unknown): number {
  return err instanceof ApiError ? err.code : -1
}

function BootScreen() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-muted">
      <Loader2 className="mr-2 size-4 animate-spin" />
      <span className="text-sm">正在检查服务状态…</span>
    </div>
  )
}

function BootError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl items-center px-6">
      <div className="w-full">
        <ErrorBanner title="无法连接管理端服务" error={error} onRetry={onRetry} />
        <p className="text-[13px] leading-relaxed text-faint">
          这一步只调用 <code className="font-mono">GET /api/admin/v1/setup/status</code>
          ，它连未初始化时也应当回话。持续失败通常意味着 Go 服务没起来，或 Nginx 没把
          <code className="font-mono"> /api/admin/v1 </code>反代过去。
        </p>
      </div>
    </div>
  )
}

/**
 * 收到 403（系统尚未初始化）时的去处。
 *
 * [重要] 不能直接 Navigate 到 /setup 了事：setup 状态是 staleTime: Infinity 缓存的，
 * 而 403 恰恰说明那份缓存已经不成立了（典型场景：运维照恢复流程清空了
 * system_config 并重启）。不先作废缓存，/setup 那道门会拿着旧的
 * initialized:true 再把人踢回 /login —— 两个页面之间来回弹，谁也进不去。
 */
function ToSetup() {
  const qc = useQueryClient()
  useEffect(() => {
    void qc.invalidateQueries({ queryKey: qk.setupStatus })
  }, [qc])
  return <Navigate to="/setup" replace />
}

/**
 * 受保护区域的入口门。顺序固定：先问初始化，再问会话。
 *
 * [重要] 顺序不能反 —— 未初始化时库里根本没有管理员账号，
 * 先问会话只会得到 401 并把人送进一个永远登不进去的登录页（设计 §5.1）。
 */
export function RequireSession({ children }: { children: (identity: AuthIdentity) => React.ReactNode }) {
  const location = useLocation()
  const qc = useQueryClient()
  const setup = useSetupStatusQuery()
  const session = useSessionQuery(setup.data?.initialized === true)
  const role = session.data?.role

  useEffect(() => {
    if (role === 'admin') qc.removeQueries({ queryKey: qk.platformAdminUsers })
  }, [qc, role])

  if (setup.isPending) return <BootScreen />
  if (setup.isError) return <BootError error={setup.error} onRetry={() => void setup.refetch()} />
  if (!setup.data.initialized) return <Navigate to="/setup" replace />

  if (session.isPending) return <BootScreen />
  if (session.isError) {
    const code = codeOf(session.error)
    if (code === 401) {
      return (
        <Navigate
          to="/login"
          replace
          state={{ from: location.pathname + location.search }}
        />
      )
    }
    if (code === 403 && session.error instanceof ApiError && session.error.subCode === 40304) {
      return <ToSetup />
    }
    return <BootError error={session.error} onRetry={() => void session.refetch()} />
  }

  return <>{children(session.data)}</>
}

/** setup 向导只在未初始化时存在；已初始化时服务端整组 404，页面留着只会误导。 */
export function RequireUninitialized({ children }: { children: React.ReactNode }) {
  const setup = useSetupStatusQuery()

  if (setup.isPending) return <BootScreen />
  if (setup.isError) return <BootError error={setup.error} onRetry={() => void setup.refetch()} />
  if (setup.data.initialized) return <Navigate to="/login" replace />
  return <>{children}</>
}

/**
 * 登录页：未初始化就该去向导；已登录就没必要再登一次。
 *
 * 登录成功后的跳转也由这里统一做（useLogin 会把身份写进 qk.me，本门随即放行）——
 * 页面自己再 navigate 一次会与本门竞态，谁先谁后不确定，`from` 就可能丢。
 */
export function RequireAnonymous({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const setup = useSetupStatusQuery()
  const session = useSessionQuery(setup.data?.initialized === true)

  if (setup.isPending) return <BootScreen />
  if (setup.isError) return <BootError error={setup.error} onRetry={() => void setup.refetch()} />
  if (!setup.data.initialized) return <Navigate to="/setup" replace />
  if (session.isSuccess) {
    const state = location.state as { from?: string } | null
    return <Navigate to={state?.from ?? '/platform/status'} replace />
  }
  return <>{children}</>
}
