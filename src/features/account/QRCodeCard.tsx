import { RotateCw } from 'lucide-react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { QRFrame } from '@/components/QRFrame'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMPQRCode } from '@/lib/queries'

/**
 * 体验版二维码。图片由微信返回，白色衬底的缘由见 QRFrame。
 */
export function QRCodeCard({ appid, enabled }: { appid: string; enabled: boolean }) {
  const { data, isPending, isError, error, refetch, isFetching } = useMPQRCode(appid, enabled)

  if (!enabled) return null
  if (isPending) return <Skeleton className="size-40" />
  if (isError) {
    return <ErrorBanner title="二维码获取失败" error={error} onRetry={() => void refetch()} />
  }

  return (
    <div className="flex items-start gap-3">
      <QRFrame>
        <img src={data} alt="体验版二维码" className="block size-36" />
      </QRFrame>
      <div className="text-[12px] leading-relaxed text-faint">
        <p>用微信扫码打开体验版。</p>
        <p className="mt-1">重新上传代码后二维码内容会变，记得刷新。</p>
        <Button
          variant="ghost"
          size="sm"
          className="mt-1 -ml-3"
          onClick={() => void refetch()}
          disabled={isFetching}
        >
          <RotateCw className={isFetching ? 'animate-spin' : undefined} />
          刷新二维码
        </Button>
      </div>
    </div>
  )
}
