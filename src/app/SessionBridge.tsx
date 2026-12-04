import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

import { setSessionHandlers } from '@/lib/api'
import { qk } from '@/lib/queries'

/**
 * 把 api 层的两个全局会话信号接到路由上。
 *
 * [重要] 401 与 403 不能混为一谈（设计 §5.1）：
 *   - 401 = 没登录/会话过期 → 登录页
 *   - 40304 = 系统尚未初始化 → 初始化向导。此时库里根本没有管理员账号，
 *     送去登录页等于送到一个永远登不进去的地方
 *
 * api.ts 刻意不 import 路由，所以这层桥接放在组件里。
 */
export function SessionBridge() {
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()

  // 用 ref 读当前路径：把 location 放进下面那个 effect 的依赖里，
  // 会让每次导航都重装一遍全局回调，没必要。写 ref 也必须在 effect 里做
  // （渲染期改 ref 在并发渲染下会读到撕裂的值）。
  const locationRef = useRef(location)
  useEffect(() => {
    locationRef.current = location
  }, [location])

  useEffect(() => {
    setSessionHandlers({
      onUnauthorized: () => {
        const cur = locationRef.current
        if (cur.pathname === '/login' || cur.pathname === '/setup') return
        qc.removeQueries({ queryKey: qk.platformAdminUsers })
        qc.removeQueries({ queryKey: qk.me })
        navigate('/login', { replace: true, state: { from: cur.pathname + cur.search } })
      },
      onNotInitialized: () => {
        if (locationRef.current.pathname === '/setup') return
        void qc.invalidateQueries({ queryKey: qk.setupStatus })
        navigate('/setup', { replace: true })
      },
    })
    return () => setSessionHandlers({})
  }, [navigate, qc])

  return null
}
