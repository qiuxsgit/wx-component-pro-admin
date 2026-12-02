import type * as React from 'react'

import { cn } from '@/lib/utils'

/** 键值对列表。标签列固定宽度，值列左对齐 —— 多行数据能上下对齐着扫。 */
export function DescList({ className, ...props }: React.ComponentProps<'dl'>) {
  return <dl className={cn('grid gap-x-6 gap-y-3 sm:grid-cols-2', className)} {...props} />
}

export function DescItem({
  label,
  children,
  full,
}: {
  label: string
  children: React.ReactNode
  full?: boolean
}) {
  return (
    <div className={cn('min-w-0', full && 'sm:col-span-2')}>
      <dt className="mb-0.5 text-xs text-faint">{label}</dt>
      <dd className="text-[13px] break-words text-fg">{children}</dd>
    </div>
  )
}
