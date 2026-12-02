import type * as React from 'react'

/** 空态。写清楚"为什么空"，而不是只画一个灰盒子。 */
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string
  hint?: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <div className="rounded-lg border border-dashed border-border-strong px-6 py-10 text-center">
      <div className="text-sm text-muted">{title}</div>
      {hint ? (
        <div className="mx-auto mt-1.5 max-w-lg text-[13px] leading-relaxed text-faint">{hint}</div>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}
