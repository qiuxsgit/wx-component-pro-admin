import { AlertTriangle, RotateCw } from 'lucide-react'

import { CopyButton } from '@/components/CopyButton'
import { DescItem, DescList } from '@/components/DescList'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { StatusPill } from '@/components/StatusPill'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { errorMessage } from '@/lib/api'
import { AUTH_INFO_TYPES, callbackSourceLabel, infoTypeLabel, processStatusView } from '@/lib/enums'
import { formatTime } from '@/lib/format'
import { useCallbackEvent, useReplayCallbackEvent } from '@/lib/queries'

/** payload 是 JSON；能解就缩进展示，解不开就原样给，绝不吞掉内容。 */
function prettyJSON(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}

export function CallbackEventDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data, isPending, isError, error, refetch } = useCallbackEvent(id)
  const replay = useReplayCallbackEvent()

  const open = id !== null

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          replay.reset()
          onClose()
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>回调流水详情</DialogTitle>
          <DialogDescription>
            {id ? (
              <>
                ID <Mono>{id}</Mono>
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {isPending ? <Skeleton className="h-64 w-full" /> : null}
          {isError ? <ErrorBanner error={error} onRetry={() => void refetch()} /> : null}

          {data ? (
            <>
              <DescList>
                <DescItem label="接收时间">
                  <Mono>{formatTime(data.received_at)}</Mono>
                </DescItem>
                <DescItem label="处理状态">
                  <StatusPill {...processStatusView(data.process_status)} />
                </DescItem>
                <DescItem label="来源">{callbackSourceLabel(data.source)}</DescItem>
                <DescItem label="InfoType">
                  <Mono>{data.info_type || '—'}</Mono>
                  {infoTypeLabel(data.info_type) ? (
                    <span className="ml-1.5 text-faint">{infoTypeLabel(data.info_type)}</span>
                  ) : null}
                </DescItem>
                <DescItem label="MsgType">
                  <Mono>{data.msg_type || '—'}</Mono>
                </DescItem>
                <DescItem label="授权方 AppID">
                  <Mono>{data.authorizer_appid || '—'}</Mono>
                </DescItem>
                <DescItem label="幂等键" full>
                  <Mono className="break-all">{data.idempotency_key}</Mono>
                </DescItem>
              </DescList>

              {data.process_error ? (
                <Alert tone="bad">
                  <AlertTitle>处理错误</AlertTitle>
                  <Mono className="break-all whitespace-pre-wrap">{data.process_error}</Mono>
                </Alert>
              ) : null}

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs text-faint">payload（解密后的全量内容）</span>
                  <CopyButton value={data.payload} />
                </div>
                {/* [重要] payload 按设计存全量明文，含 component_verify_ticket 等凭据。
                    这是唯一把它带出服务端的端点，界面上必须标明，别让人顺手截图发群。 */}
                <Alert tone="warn" className="mb-2">
                  内含 ticket 等凭据原文（建表时就做过的取舍：完整流水才能支撑审计与重放）。
                  <strong>不要截图外发。</strong>
                </Alert>
                <pre className="max-h-72 overflow-auto rounded-md border border-border bg-bg p-3 font-mono text-[12px] leading-relaxed text-fg">
                  {prettyJSON(data.payload)}
                </pre>
              </div>
            </>
          ) : null}
        </DialogBody>

        <DialogFooter className="flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-1.5 text-left text-xs leading-relaxed text-faint">
            <AlertTriangle className="mt-px size-3.5 shrink-0" />
            <span>
              重放跳过验签与幂等，直接从原始密文再走一遍解密与路由。
              {data && AUTH_INFO_TYPES.includes(data.info_type) ? (
                <strong className="text-warn">
                  {' '}
                  这条是授权事件，它携带的 authorization_code 只有约 10 分钟有效期，
                  超时重放必定失败 —— 这不是 bug。
                </strong>
              ) : (
                ' 对 unauthorized 与 component_verify_ticket 最有用。'
              )}
            </span>
          </p>
          <div className="flex shrink-0 items-center gap-2">
            {/* 结果用行内文案而不是 toast：失败原因必须留在屏幕上（设计 §12）。 */}
            {replay.isSuccess ? <span className="text-[13px] text-ok">重放成功</span> : null}
            {replay.isError ? (
              <span className="text-[13px] text-bad">{errorMessage(replay.error)}</span>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              disabled={!data || replay.isPending}
              onClick={() => data && replay.mutate(data.id)}
            >
              <RotateCw className={replay.isPending ? 'animate-spin' : undefined} />
              重放
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
