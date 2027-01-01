import { RefreshCcwDot, Rocket, Undo2, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { StatusPill } from '@/components/StatusPill'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { errorMessage } from '@/lib/api'
import { formatTime } from '@/lib/format'
import { auditStatusLabel, slotActions, stageView } from '@/lib/mpslots'
import { useMPRelease, useMPSetAutoRelease, useMPSlots, useMPSync, useMPVersions, useMPWithdrawAudit } from '@/lib/queries'
import type { MPVersion } from '@/lib/types'

import { AuditDialog } from './AuditDialog'
import { AuditScreenshots } from './AuditScreenshots'
import { AutoRelease } from './AutoRelease'
import { CommitDialog } from './CommitDialog'
import { QRCodeCard } from './QRCodeCard'
import { RevertDialog } from './RevertDialog'
import { VersionTable } from './VersionTable'

const PAGE_SIZE = 20
const PUBLISH_TIMEOUT_MS = 60_000

function PublishTimeoutHint({ startedAt }: { startedAt: string }) {
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    const delay = Date.parse(startedAt) + PUBLISH_TIMEOUT_MS - Date.now()
    const timer = setTimeout(() => setExpired(true), Math.max(0, delay))
    return () => clearTimeout(timer)
  }, [startedAt])

  return expired && (
    <p className="text-[12px] text-warn">发布已超过 60 秒，请同步审核并核对微信侧线上版本。</p>
  )
}

function Slot({
  title,
  version,
  timestamp,
  emptyText,
  children,
  actions,
}: {
  title: string
  version: MPVersion | null
  timestamp: string | null | undefined
  emptyText: string
  children?: ReactNode
  actions: ReactNode
}) {
  const stage = version ? stageView(version) : null
  return (
    <Card role="region" aria-label={title} className="flex min-w-0 flex-col">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>{title}</CardTitle>
          {stage && stage.label !== title && <StatusPill tone={stage.tone} label={stage.label} />}
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        {version ? (
          <div className="space-y-1">
            <div className="text-sm">
              <Mono className="text-[14px]">{version.user_version || '（无版本号）'}</Mono>
            </div>
            {version.user_desc ? (
              <div className="text-[13px] wrap-anywhere text-muted">{version.user_desc}</div>
            ) : null}
            <div className="text-[12px] text-faint">
              <Mono>{formatTime(timestamp ?? version.created_at)}</Mono>
            </div>
            {version.audit_reason ? (
              <div className="mt-1 rounded-md border border-bad-bd bg-bad-bg px-2 py-1.5 text-[12px] text-bad">
                {version.audit_reason}
              </div>
            ) : null}
            <AuditScreenshots
              base={version.authorizer_appid}
              versionId={version.id}
              auditId={version.audit_id}
              count={version.audit_screenshot_count ?? 0}
            />
          </div>
        ) : (
          <p className="text-[13px] text-faint">{emptyText}</p>
        )}
        {children}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">{actions}</div>
      </CardContent>
    </Card>
  )
}

export function AccountVersionsPage() {
  const { appid = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const offset = Number(params.get('offset') ?? '0') || 0

  const slots = useMPSlots(appid)
  const versions = useMPVersions(appid, false, PAGE_SIZE, offset)
  const withdraw = useMPWithdrawAudit(appid)
  const release = useMPRelease(appid)
  const saveAutoRelease = useMPSetAutoRelease(appid)
  const sync = useMPSync(appid)

  const [auditTrial, setAuditTrial] = useState<MPVersion | null>(null)
  const [revertOpen, setRevertOpen] = useState(false)

  if (slots.isPending) {
    return (
      <div className="grid grid-cols-4 gap-3">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    )
  }
  if (slots.isError) {
    return <ErrorBanner title="版本状态加载失败" error={slots.error} onRetry={() => void slots.refetch()} />
  }

  const { trial, auditing, approved, released } = slots.data
  const can = slotActions(slots.data)
  const publishing = approved?.auto_release_status === 'running'

  return (
    <div>
      <PageHeader
        title="版本与发布"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => sync.mutate()}
            disabled={sync.isPending}
          >
            <RefreshCcwDot className={sync.isPending ? 'animate-spin' : undefined} />
            同步审核
          </Button>
        }
      />

      {sync.isSuccess ? (
        <Alert tone={sync.data.audit_applied ? 'ok' : 'idle'} className="mb-4">
          <AlertTitle>
            {sync.data.audit_applied ? '已更新本地审核状态' : '本地审核状态未更新'}
          </AlertTitle>
          {sync.data.audit ? (
            <div>
              微信侧最近一次审核：<Mono>{sync.data.audit.audit_id}</Mono> ·{' '}
              {auditStatusLabel(sync.data.audit.status)}
              {sync.data.audit.reason ? ` · ${sync.data.audit.reason}` : ''}
            </div>
          ) : (
            <div>微信侧没有审核记录。</div>
          )}
        </Alert>
      ) : null}
      {sync.isError ? <ErrorBanner title="同步审核失败" error={sync.error} /> : null}
      {saveAutoRelease.isError && (
        <ErrorBanner title="自动发布设置保存失败" error={saveAutoRelease.error} />
      )}

      <div className="mb-5 grid grid-cols-4 gap-3">
        <Slot
          title="体验版"
          version={trial}
          timestamp={trial?.committed_at}
          emptyText="还没有体验版。"
          actions={
            <>
              <CommitDialog
                appid={appid}
                trialVersion={trial?.user_version ?? null}
                trigger={
                  <Button size="sm" className="px-2" disabled={!can.canCommit}>
                    提交代码
                  </Button>
                }
              />
              <Button
                size="sm"
                variant="outline"
                className="px-2"
                onClick={() => setAuditTrial(trial)}
                disabled={!can.canSubmitAudit}
                title={auditing ? '已有进行中的审核' : undefined}
              >
                提交审核
              </Button>
            </>
          }
        >
          <QRCodeCard key={trial?.id} appid={appid} versionID={trial?.id} enabled={can.canViewQRCode} />
        </Slot>

        <Slot
          title="审核中"
          version={auditing}
          timestamp={auditing?.updated_at}
          emptyText="当前没有进行中的审核。"
          actions={
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => withdraw.mutate()}
                disabled={!can.canWithdrawAudit || withdraw.isPending}
                title={can.canWithdrawAudit ? '微信限制每天最多撤回 3 次' : undefined}
              >
                <X />
                撤回审核
              </Button>
              {withdraw.isError && (
                <span className="text-[12px] text-bad">{errorMessage(withdraw.error)}</span>
              )}
            </>
          }
        >
          {auditing && <AutoRelease version={auditing} save={saveAutoRelease} />}
        </Slot>

        <Slot
          title="待发布"
          version={approved}
          timestamp={approved?.audited_at}
          emptyText="当前没有待发布版本。"
          actions={
            <>
              <Button
                size="sm"
                onClick={() => {
                  if (approved) release.mutate({ version_id: approved.id, audit_id: approved.audit_id })
                }}
                disabled={!can.canRelease || release.isPending}
              >
                <Rocket />
                发布版本
              </Button>
              {release.isError && (
                <span className="text-[12px] text-bad">{errorMessage(release.error)}</span>
              )}
            </>
          }
        >
          {approved && <AutoRelease version={approved} save={saveAutoRelease} />}
          {publishing && <PublishTimeoutHint key={approved.updated_at} startedAt={approved.updated_at} />}
        </Slot>

        <Slot
          title="线上版"
          version={released}
          timestamp={released?.released_at}
          emptyText="还没有线上版本。"
          actions={
            <Button
              size="sm"
              variant="outline"
              onClick={() => setRevertOpen(true)}
              disabled={!can.canRevert}
            >
              <Undo2 />
              回退版本
            </Button>
          }
        >
          {released?.auto_release_status === 'success' && (
            <AutoRelease version={released} save={saveAutoRelease} />
          )}
        </Slot>
      </div>

      <h2 className="mb-3 text-sm font-semibold text-fg">版本记录</h2>
      {versions.isError ? (
        <ErrorBanner
          title="版本记录加载失败"
          error={versions.error}
          onRetry={() => void versions.refetch()}
        />
      ) : versions.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <VersionTable
          page={versions.data}
          saveAutoRelease={saveAutoRelease}
          emptyTitle="还没有版本记录"
          emptyHint="提交代码后可在这里查看版本记录。"
          onOffsetChange={(next) => {
            const merged = new URLSearchParams(params)
            merged.set('offset', String(next))
            setParams(merged, { replace: true })
          }}
        />
      )}

      <AuditDialog appid={appid} trial={auditTrial} onClose={() => setAuditTrial(null)} />
      <RevertDialog appid={appid} open={revertOpen} onOpenChange={setRevertOpen} />
    </div>
  )
}
