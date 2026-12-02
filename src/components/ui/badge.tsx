import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * [重要] 只有四种状态色（设计 §7），不许扩充。
 * 需要"第五种状态"时，先回头想清楚它到底属于这四种里的哪一种。
 */
export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      tone: {
        ok: 'border-ok-bd bg-ok-bg text-ok',
        warn: 'border-warn-bd bg-warn-bg text-warn',
        bad: 'border-bad-bd bg-bad-bg text-bad',
        idle: 'border-idle-bd bg-idle-bg text-idle',
        /** neutral 只用于分类标签（账号类型、来源），不表达健康状态。 */
        neutral: 'border-border-strong bg-raised text-muted',
      },
    },
    defaultVariants: { tone: 'idle' },
  },
)

export type Tone = NonNullable<VariantProps<typeof badgeVariants>['tone']>

export function Badge({
  className,
  tone,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />
}
