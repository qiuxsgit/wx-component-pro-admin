import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * 常驻提示条。**失败信息只能用它，不能用会自动消失的 toast**（设计 §12）——
 * 发布类操作失败的信息必须能留在屏幕上直到使用者处理。
 */
export const alertVariants = cva('rounded-md border px-3.5 py-3 text-[13px] leading-relaxed', {
  variants: {
    tone: {
      ok: 'border-ok-bd bg-ok-bg text-ok',
      warn: 'border-warn-bd bg-warn-bg text-warn',
      bad: 'border-bad-bd bg-bad-bg text-bad',
      idle: 'border-border bg-raised text-muted',
    },
  },
  defaultVariants: { tone: 'idle' },
})

export function Alert({
  className,
  tone,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return <div role="alert" className={cn(alertVariants({ tone }), className)} {...props} />
}

export function AlertTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('mb-1 font-semibold', className)} {...props} />
}
