import { CopyButton } from '@/components/CopyButton'
import { Mono } from '@/components/Mono'
import { wechatCallbackOriginSchema } from '@/features/platform/settingsSchema'

function URLRow({ label, url }: { label: string; url: string }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-border py-2 last:border-0">
      <div className="min-w-0">
        <div className="text-[12px] text-faint">{label}</div>
        <Mono className="break-all">{url}</Mono>
      </div>
      <CopyButton value={url} />
    </div>
  )
}

export function WeChatCallbackURLs({ origin }: { origin: string }) {
  const result = wechatCallbackOriginSchema.safeParse(origin)
  if (!result.success || !result.data) return null
  return (
    <div className="rounded-md border border-border bg-bg px-3 py-2">
      <p className="mb-1 text-xs font-medium text-muted">请将以下地址同步到微信开放平台</p>
      <URLRow label="授权事件接收 URL" url={`${result.data}/wx/isv/callback`} />
      <URLRow label="消息与事件接收 URL" url={`${result.data}/wx/isv/app/$APPID$/callback`} />
      <p className="mt-2 text-xs text-faint">请原样保留 <Mono>$APPID$</Mono>，微信推送时会替换为实际 AppID。</p>
    </div>
  )
}
