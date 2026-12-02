import { useState } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatTime } from '@/lib/format'
import { useMPHistoryVersions, useMPRevert } from '@/lib/queries'

export function RevertDialog({
  appid,
  open,
  onOpenChange,
}: {
  appid: string
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const history = useMPHistoryVersions(appid, open)
  const revert = useMPRevert(appid)
  const [selected, setSelected] = useState('')

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) revert.reset()
        onOpenChange(v)
      }}
    >
      <DialogContent className="w-[min(44rem,calc(100vw-2rem))]">
        <DialogHeader>
          <DialogTitle>回退线上版本</DialogTitle>
          <DialogDescription>
            列表来自微信侧的可回退版本。回退会立刻改变线上运行的代码。
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <Alert tone="warn">
            <AlertTitle>回退是对线上用户立即生效的操作</AlertTitle>
            微信侧对回退次数有限制，且回退后原线上版会变成"已被顶替"。
            不选具体版本时，微信按"退回上一个版本"处理。
          </Alert>

          {history.isPending ? (
            <Skeleton className="h-40 w-full" />
          ) : history.isError ? (
            <ErrorBanner
              title="历史版本加载失败"
              error={history.error}
              onRetry={() => void history.refetch()}
            />
          ) : history.data.length === 0 ? (
            <EmptyState
              title="微信侧没有可回退的历史版本"
              hint="只发布过一次的小程序没有可回退的目标。"
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10" />
                  <TableHead>版本号</TableHead>
                  <TableHead>说明</TableHead>
                  <TableHead>提交时间</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {history.data.map((v) => (
                  <TableRow key={v.user_version + v.commit_time}>
                    <TableCell>
                      <input
                        type="radio"
                        name="revert-target"
                        value={v.user_version}
                        checked={selected === v.user_version}
                        onChange={() => setSelected(v.user_version)}
                        aria-label={`回退到 ${v.user_version}`}
                      />
                    </TableCell>
                    <TableCell>
                      <Mono>{v.user_version || '—'}</Mono>
                    </TableCell>
                    <TableCell className="text-[13px]">{v.user_desc || '—'}</TableCell>
                    <TableCell>
                      <Mono className="text-muted">
                        {formatTime(new Date(v.commit_time * 1000).toISOString())}
                      </Mono>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {revert.isError ? <ErrorBanner title="回退失败" error={revert.error} /> : null}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={revert.isPending}>
            取消
          </Button>
          <Button
            variant="danger"
            disabled={revert.isPending}
            onClick={() =>
              revert.mutate(selected, {
                onSuccess: () => {
                  onOpenChange(false)
                  setSelected('')
                },
              })
            }
          >
            {revert.isPending
              ? '回退中…'
              : selected
                ? `回退到 ${selected}`
                : '回退到上一个版本'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
