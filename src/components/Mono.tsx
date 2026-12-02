import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * 等宽片段。
 *
 * [重要] appid、版本号、时间戳、错误码、审核单号一律用它（设计 §7）。
 * 这些是要用眼睛逐字符比对的内容，等宽对齐后差异一眼可见 —— 是功能不是审美。
 */
export function Mono({ className, ...props }: React.ComponentProps<'span'>) {
  return <span className={cn('font-mono text-[13px] tracking-tight', className)} {...props} />
}
