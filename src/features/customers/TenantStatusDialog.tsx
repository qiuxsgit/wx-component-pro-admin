import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { useUpdatePlatformTenant } from '@/lib/queries'

export function TenantStatusDialog({
  id,
  name,
  status,
}: {
  id: string
  name: string
  status: number
}) {
  const [open, setOpen] = useState(false)
  const update = useUpdatePlatformTenant()
  const disabling = status === 1
  const action = disabling ? '停用' : '启用'

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (update.isPending) return
        update.reset()
        setOpen(next)
      }}
    >
      <DialogTrigger asChild>
        <Button variant={disabling ? 'outline' : 'default'} size="sm">
          {action}工作空间
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{action}工作空间</DialogTitle>
          <DialogDescription>
            {disabling
              ? '成员将无法访问此工作空间。微信回调、令牌刷新和事件转发照常运行。'
              : '工作空间成员将恢复对此工作空间的访问。'}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <p className="mb-3 text-sm text-fg">{name}</p>
          {update.isError ? <ErrorBanner title={action + '工作空间失败'} error={update.error} /> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" size="sm" disabled={update.isPending} onClick={() => setOpen(false)}>
            取消
          </Button>
          <Button
            variant={disabling ? 'danger' : 'default'}
            size="sm"
            disabled={update.isPending}
            onClick={() =>
              update.mutate({ id, status: disabling ? 0 : 1 }, { onSuccess: () => setOpen(false) })
            }
          >
            {update.isPending ? action + '中…' : '确认' + action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
