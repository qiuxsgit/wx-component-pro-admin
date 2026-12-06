import { RefreshCcwDot, Rocket, Send, Undo2, Upload, X } from 'lucide-react'
import type * as React from 'react'
import { useState } from 'react'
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
import { slotActions, stageView } from '@/lib/mpslots'
import { auditStatusLabel } from '@/lib/mpslots'
import { useMPRelease, useMPSlots, useMPSync, useMPVersions, useMPWithdrawAudit } from '@/lib/queries'
import type { MPVersion } from '@/lib/types'

import { AuditDialog } from './AuditDialog'
import { CommitDialog } from './CommitDialog'
import { QRCodeCard } from './QRCodeCard'
import { RevertDialog } from './RevertDialog'
import { VersionTable } from './VersionTable'

const PAGE_SIZE = 20

/** 一个槽位的外壳。空槽位显示"为什么空"，而不是一个灰盒子。 */
function Slot({
  title,
  hint,
  version,
  emptyText,
  children,
  actions,
}: {
  title: string
  hint: string
  version: MPVersion | null
  emptyText: string
  children?: React.ReactNode
  actions: React.ReactNode
}) {
  const stage = version ? stageView(version) : null
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>{title}</CardTitle>
          {stage ? <StatusPill tone={stage.tone} label={stage.label} /> : null}
        </div>
        <p className="text-[12px] leading-relaxed text-faint">{hint}</p>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        {version ? (
          <div className="space-y-1">
            <div className="text-sm">
              <Mono className="text-[14px]">{version.user_version || '（无版本号）'}</Mono>
            </div>
            {version.user_desc ? (
              <div className="text-[13px] text-muted">{version.user_desc}</div>
            ) : null}
            <div className="text-[12px] text-faint">
              <Mono>
                {formatTime(
                  version.released_at ?? version.audited_at ?? version.committed_at ?? version.created_at,
                )}
              </Mono>
            </div>
            {version.audit_reason ? (
              <div className="mt-1 rounded-md border border-bad-bd bg-bad-bg px-2 py-1.5 text-[12px] text-bad">
                {version.audit_reason}
              </div>
            ) : null}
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
  const sync = useMPSync(appid)

  const [auditOpen, setAuditOpen] = useState(false)
  const [revertOpen, setRevertOpen] = useState(false)

  if (slots.isPending) {
    return (
      <div className="grid gap-3 lg:grid-cols-3">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    )
  }
  if (slots.isError) {
    return <ErrorBanner title="版本状态加载失败" error={slots.error} onRetry={() => void slots.refetch()} />
  }

  const can = slotActions(slots.data)

  return (
    <div>
      <PageHeader
        title="版本与发布"
        description={
          <>
            体验版、审核中、线上版是<strong>三个并行的槽位</strong>，不是流程的三个阶段：
            审核期间可以再传体验版，线上版与体验版可以长期不同步。
            审核结果由微信推送，本服务收到即更新，不需要在这里反复刷新。
          </>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => sync.mutate()}
            disabled={sync.isPending}
            title="回调丢失时的手工补救：向微信查最近一次审核状态并回填"
          >
            <RefreshCcwDot className={sync.isPending ? 'animate-spin' : undefined} />
            与微信校准
          </Button>
        }
      />

      {/* 校准结果用行内条呈现，不用会消失的 toast（设计 §12）。 */}
      {sync.isSuccess ? (
        <Alert tone={sync.data.audit_applied ? 'ok' : 'idle'} className="mb-4">
          <AlertTitle>
            {sync.data.audit_applied ? '已按微信侧状态回填本地记录' : '本地记录与微信侧一致，无需改动'}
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
      {sync.isError ? <ErrorBanner title="校准失败" error={sync.error} /> : null}

      <div className="mb-5 grid gap-3 lg:grid-cols-3">
        <Slot
          title="体验版"
          hint="本地最后一次上传的代码。微信不提供把体验版查回来的接口，所以这一格来自本地记账。"
          version={slots.data.trial}
          emptyText="还没有上传过代码。"
          actions={
            <>
              <CommitDialog
                key={appid}
                appid={appid}
                trialVersion={slots.data.trial?.user_version ?? null}
                trigger={
                  <Button size="sm" disabled={!can.canCommit}>
                    <Upload />
                    {slots.data.trial ? '重新上传' : '上传代码'}
                  </Button>
                }
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAuditOpen(true)}
                disabled={!can.canSubmitAudit}
                title={
                  can.canSubmitAudit
                    ? undefined
                    : slots.data.auditing
                      ? '已有进行中的审核，微信不允许并发提审'
                      : '还没有可提审的体验版'
                }
              >
                <Send />
                提交审核
              </Button>
            </>
          }
        >
          <QRCodeCard appid={appid} enabled={can.canViewQRCode} />
        </Slot>

        <Slot
          title="审核中"
          hint="微信审核结果通过回调推送，到达即自动更新这一格。"
          version={slots.data.auditing}
          emptyText="当前没有进行中的审核。"
          actions={
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => withdraw.mutate()}
                disabled={!can.canWithdrawAudit || withdraw.isPending}
                title={can.canWithdrawAudit ? '微信限制每天最多撤回 3 次' : '当前没有进行中的审核'}
              >
                <X />
                撤回审核
              </Button>
              {withdraw.isError ? (
                <span className="self-center text-[12px] text-bad">
                  {errorMessage(withdraw.error)}
                </span>
              ) : null}
            </>
          }
        >
          {slots.data.approved ? (
            <div className="rounded-md border border-ok-bd bg-ok-bg px-2 py-1.5 text-[12px] text-ok">
              有一个版本已审核通过待发布：
              <Mono>{slots.data.approved.user_version || '（无版本号）'}</Mono>
            </div>
          ) : null}
        </Slot>

        <Slot
          title="线上版"
          hint="当前对用户生效的版本。"
          version={slots.data.released}
          emptyText="还没有发布过任何版本。"
          actions={
            <>
              <Button
                size="sm"
                onClick={() => release.mutate()}
                disabled={!can.canRelease || release.isPending}
                title={can.canRelease ? undefined : '没有审核通过待发布的版本'}
              >
                <Rocket />
                发布
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setRevertOpen(true)}
                disabled={!can.canRevert}
                title={can.canRevert ? undefined : '还没有线上版，无从回退'}
              >
                <Undo2 />
                回退
              </Button>
              {release.isError ? (
                <span className="self-center text-[12px] text-bad">
                  {errorMessage(release.error)}
                </span>
              ) : null}
            </>
          }
        />
      </div>

      <h2 className="mb-3 text-sm font-semibold text-fg">版本历史</h2>
      {versions.isError ? (
        <ErrorBanner
          title="版本历史加载失败"
          error={versions.error}
          onRetry={() => void versions.refetch()}
        />
      ) : versions.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <VersionTable
          page={versions.data}
          emptyTitle="还没有版本记录"
          emptyHint="每次上传代码都会在这里留一条流水，阶段随提审、发布、回退推进。"
          onOffsetChange={(next) => {
            const merged = new URLSearchParams(params)
            merged.set('offset', String(next))
            setParams(merged, { replace: true })
          }}
        />
      )}

      <AuditDialog
        appid={appid}
        trial={slots.data.trial}
        open={auditOpen}
        onOpenChange={setAuditOpen}
      />
      <RevertDialog appid={appid} open={revertOpen} onOpenChange={setRevertOpen} />
    </div>
  )
}
