import { RotateCw } from 'lucide-react'
import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { QRFrame } from '@/components/QRFrame'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useMPQRCode } from '@/lib/queries'

function QRCodeImage({ appid, versionID }: { appid: string; versionID: string }) {
  const { data, isPending, isError, error, refetch, isFetching } = useMPQRCode(appid, versionID)

  if (isPending) return <Skeleton className="size-40" />
  if (isError) {
    return <ErrorBanner title="二维码获取失败" error={error} onRetry={() => void refetch()} />
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <QRFrame>
        <img src={data} alt="体验版二维码" className="block size-36" />
      </QRFrame>
      <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
        <RotateCw className={isFetching ? 'animate-spin' : undefined} />
        刷新二维码
      </Button>
    </div>
  )
}

export function QRCodeCard({
  appid,
  versionID,
  enabled,
}: {
  appid: string
  versionID: string | undefined
  enabled: boolean
}) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="link" size="sm" className="h-auto self-start px-0" disabled={!enabled}>
          体验二维码
        </Button>
      </DialogTrigger>
      {open && versionID && (
        <DialogContent className="w-80">
          <DialogHeader>
            <DialogTitle>体验二维码</DialogTitle>
            <DialogDescription>用微信扫码打开当前体验版。</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <QRCodeImage appid={appid} versionID={versionID} />
          </DialogBody>
        </DialogContent>
      )}
    </Dialog>
  )
}
