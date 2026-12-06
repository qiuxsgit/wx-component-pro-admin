import { RotateCw } from 'lucide-react'

import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Mono } from '@/components/Mono'
import { ApiError, errorMessage } from '@/lib/api'

/**
 * 页面级失败条。
 *
 * [重要] 失败信息**不用会自动消失的 toast 承载**（设计 §12）：
 * 它必须留在屏幕上直到使用者处理，并且要保留重试入口。
 */
export function ErrorBanner({
  title = '加载失败',
  error,
  onRetry,
}: {
  title?: string
  error: unknown
  onRetry?: () => void
}) {
  const requestId = error instanceof ApiError ? error.requestId : ''
  return (
    <Alert tone="bad" className="mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <AlertTitle>{title}</AlertTitle>
          <div className="break-words">{errorMessage(error)}</div>
          {requestId ? (
            <div className="mt-1 text-faint">
              请求 ID <Mono>{requestId}</Mono>（排查服务端日志用）
            </div>
          ) : null}
        </div>
        {onRetry ? (
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            <RotateCw />
            重试
          </Button>
        ) : null}
      </div>
    </Alert>
  )
}
