import { StatusPill } from '@/components/StatusPill'
import type { useMPSetAutoRelease } from '@/lib/queries'
import type { MPVersion } from '@/lib/types'

export function AutoRelease({
  version,
  save,
}: {
  version: MPVersion
  save: ReturnType<typeof useMPSetAutoRelease>
}) {
  if (version.stage === 'auditing') {
    return (
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <button
          type="button"
          role="switch"
          aria-label="自动发布"
          aria-checked={version.auto_release}
          className="inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-border-strong bg-raised p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-accent aria-checked:border-accent aria-checked:bg-accent disabled:opacity-50 [&[aria-checked=true]>span]:translate-x-4"
          disabled={save.isPending}
          onClick={() => save.mutate({
            version_id: version.id,
            audit_id: version.audit_id,
            auto_release: !version.auto_release,
          })}
        >
          <span className="size-3.5 rounded-full bg-fg transition-transform motion-reduce:transition-none" />
        </button>
        自动发布
      </div>
    )
  }

  if (version.audit_id === '0') return <span className="text-muted">—</span>

  switch (version.auto_release_status) {
    case 'running':
      return <StatusPill tone="warn" label="发布中" />
    case 'success':
      return <StatusPill tone="ok" label="自动发布成功" />
    case 'failed':
      return (
        <div className="max-w-56 space-y-1">
          <StatusPill tone="bad" label="自动发布失败" />
          {version.auto_release_error && (
            <p className="text-[12px] wrap-anywhere text-bad">{version.auto_release_error}</p>
          )}
        </div>
      )
    default:
      return (
        <span className="text-[13px] text-muted">
          {version.auto_release ? '已开启，未执行' : '未开启'}
        </span>
      )
  }
}
