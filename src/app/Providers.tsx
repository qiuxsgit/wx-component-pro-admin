import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as React from 'react'
import { useEffect, useState } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'

function createClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // [重要] 不自动重试。服务端 HTTP 恒 200，失败是信封里的语义码
        // （400 参数错、401 未登录、403 未初始化）—— 重试一次也不会变对，
        // 只会让 401 触发多次跳转。传输层失败由使用者点"重试"按钮处理。
        retry: false,
        staleTime: 30_000,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  })
}

export function Providers({ children }: { children: React.ReactNode }) {
  // useState 而非模块级单例：单例会在测试之间泄漏缓存。
  const [client] = useState(createClient)
  // 保留 AppRoutes 的声明式子路由，数据路由负责拦截草稿未保存时的前进、后退和站内跳转。
  const [router] = useState(() => createBrowserRouter([{ path: '*', element: children }]))
  useEffect(() => () => router.dispose(), [router])
  return (
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}
