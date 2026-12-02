import { KeyRound, RotateCw, Trash2 } from 'lucide-react'
import { useState } from 'react'

import { CopyButton } from '@/components/CopyButton'
import { ErrorBanner } from '@/components/ErrorBanner'
import { InlineConfirm } from '@/components/InlineConfirm'
import { Mono } from '@/components/Mono'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { formatTimeWithRelative } from '@/lib/format'
import {
  useAuthorizerEndpoint,
  useDeleteEndpoint,
  useRotateEndpointSecret,
  useSaveEndpoint,
} from '@/lib/queries'
import type { AuthorizerEndpoint } from '@/lib/types'

/**
 * 刚生成的明文密钥。
 *
 * [重要] 它**内联展开在卡片里**，不用 toast —— 「失败信息不用会自动消失的 toast」
 * 那条规则的底层理由是「重要信息不能自己跑掉」，这里同样成立，
 * 而且这个还要留时间给人复制。关掉之后服务端再也拿不出来（库里只有密文）。
 */
function SecretReveal({ secret, onDismiss }: { secret: string; onDismiss: () => void }) {
  return (
    <Alert tone="warn">
      <AlertTitle>这是签名密钥，只显示这一次</AlertTitle>
      <p className="mb-2">
        把它配到下游服务里用于校验 <Mono>X-Wxc-Signature</Mono>。
        <strong>关闭后无法再次查看</strong> —— 服务端只存密文，找不回来只能重置，
        而重置会让下游手里的旧密钥立刻失效。
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Mono className="min-w-0 break-all rounded border border-warn-bd bg-bg px-2 py-1.5">
          {secret}
        </Mono>
        <CopyButton value={secret} label="复制密钥" />
        <Button variant="ghost" size="sm" onClick={onDismiss}>
          我已保存，关闭
        </Button>
      </div>
    </Alert>
  )
}

/**
 * 接收地址与启用开关的表单。
 *
 * 初值由 props 一次性喂进 useState，重置靠父组件换 key 重挂 —— 不用 useEffect
 * 把服务端数据同步进 state：那种写法会在每次后台刷新时把用户改到一半的内容冲掉
 * （与 DomainEditor / PrivacyEditor 同一手法）。
 */
function EndpointForm({
  appid,
  current,
  onReveal,
}: {
  appid: string
  current: AuthorizerEndpoint | null
  onReveal: (secret: string) => void
}) {
  const save = useSaveEndpoint(appid)
  const [url, setUrl] = useState(current?.url ?? '')
  const [enabled, setEnabled] = useState(current?.enabled ?? true)

  const trimmed = url.trim()
  // http:// 给橙色提示但**不阻止保存**：下游大概率在内网，那是功能不是漏洞。
  const plainHTTP = trimmed.toLowerCase().startsWith('http://')

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor="ep-url">接收地址</Label>
        <Input
          id="ep-url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://your-service.internal/wx/callback"
          className="mt-1.5 font-mono"
        />
        <p className="mt-1 text-[12px] text-faint">
          本服务会把解密后的<strong>明文 XML 原文</strong>
          POST 到这里，并把下游的回复加密交回微信。内网地址是允许的。
        </p>
      </div>

      {plainHTTP ? (
        <Alert tone="warn">
          用的是 <Mono>http://</Mono>：密钥不会走网络，但<strong>消息明文会以明文传输</strong>
          （含用户的 openid 与消息内容）。内网链路可以接受，跨公网请换 <Mono>https://</Mono>。
        </Alert>
      ) : null}

      <label className="flex items-start gap-2.5">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => setEnabled(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-accent"
        />
        <span className="text-[13px] leading-snug text-fg">
          启用下推
          <span className="ml-1.5 text-[12px] text-faint">
            关掉即临时停推但保留配置与密钥（下游维护窗口用）。停推期间的消息会落成
            「跳过」状态，配好之后可在回调流水里逐条回放补投。
          </span>
        </span>
      </label>

      {save.isError ? <ErrorBanner title="保存失败" error={save.error} /> : null}
      {save.isSuccess && !save.data?.secret ? (
        <Alert tone="ok">配置已保存。</Alert>
      ) : null}

      <div className="flex items-center gap-2">
        <Button
          onClick={() =>
            save.mutate(
              { url: trimmed, enabled },
              {
                onSuccess: (data) => {
                  // 只有首次创建才带明文密钥；后续更新根本没有这个键。
                  if (data.secret) onReveal(data.secret)
                },
              },
            )
          }
          disabled={save.isPending || trimmed === ''}
        >
          {save.isPending ? '保存中…' : current ? '保存' : '保存并生成密钥'}
        </Button>
        {current ? null : (
          <span className="text-[12px] text-faint">首次保存会生成签名密钥，明文只显示一次。</span>
        )}
      </div>
    </div>
  )
}

/** 签名密钥卡片：平时只显示掩码，重置后内联展开明文。 */
function SecretCard({
  appid,
  current,
  onReveal,
}: {
  appid: string
  current: AuthorizerEndpoint
  onReveal: (secret: string) => void
}) {
  const rotate = useRotateEndpointSecret(appid)

  return (
    <div className="space-y-3">
      <div>
        <div className="text-[12px] text-faint">当前密钥（掩码）</div>
        <Mono className="mt-1 block break-all text-muted">{current.secret_masked}</Mono>
      </div>

      <InlineConfirm
        label="重置密钥"
        confirmLabel="确认重置"
        icon={<KeyRound />}
        warning={
          <>
            重置后<strong>旧密钥立刻失效</strong>，下游在改配之前收到的每一条下推都会验签失败
            （表现是它把请求当伪造的丢掉，而本服务这边只看到「下游返回非 2xx」）。
            新密钥明文只显示这一次。
          </>
        }
        successText="密钥已重置，明文见下方。"
        state={rotate}
        onReset={() => rotate.reset()}
        onConfirm={(done) =>
          rotate.mutate(undefined, {
            onSuccess: (data) => onReveal(data.secret),
            onSettled: done,
          })
        }
      />
    </div>
  )
}

/** 删除配置。与「停用」刻意分开：删会连带删掉密钥，下游得重新配一遍。 */
function DeleteEndpoint({ appid }: { appid: string }) {
  const del = useDeleteEndpoint(appid)

  return (
    <InlineConfirm
      label="删除配置"
      confirmLabel="确认删除"
      icon={<Trash2 />}
      warning={
        <>
          删除会连带删掉<strong>签名密钥</strong>，下游得重新配一遍。
          只是临时停推的话，用上面的「启用下推」开关，配置与密钥都会留着。
        </>
      }
      successText="配置已删除，该授权方的消息不再转发。"
      state={del}
      onReset={() => del.reset()}
      onConfirm={(done) => del.mutate(undefined, { onSettled: done })}
    />
  )
}

/**
 * 「事件下推」的配置区：接收地址 + 签名密钥 + 删除。
 *
 * 三块放一张卡里而不是三张：它们是同一份配置的三个面，拆开会让「有没有配」
 * 这件事在页面上出现三次不同的空态。
 */
export function EndpointEditor({ appid }: { appid: string }) {
  const query = useAuthorizerEndpoint(appid)
  // 换 key 即重挂表单，把草稿重置回服务端的值。
  const [reloadKey, setReloadKey] = useState(0)
  const [revealed, setRevealed] = useState<string | null>(null)

  const reveal = (secret: string) => {
    setRevealed(secret)
    setReloadKey((k) => k + 1)
  }

  if (query.isPending) {
    return (
      <Card>
        <CardContent className="pt-6">
          <Skeleton className="h-40 w-full" />
        </CardContent>
      </Card>
    )
  }

  if (query.isError) {
    return (
      <Card>
        <CardContent className="pt-6">
          <ErrorBanner
            title="下推配置加载失败"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        </CardContent>
      </Card>
    )
  }

  const current = query.data ?? null

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle>接收地址</CardTitle>
              <CardDescription>
                {current
                  ? `最后更新 ${formatTimeWithRelative(current.updated_at)}`
                  : '这个账号还没有配置事件下推 —— 它的业务消息目前只落库，不转发。'}
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setReloadKey((k) => k + 1)
                void query.refetch()
              }}
              disabled={query.isFetching}
            >
              <RotateCw className={query.isFetching ? 'animate-spin' : undefined} />
              重新读取
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {revealed ? (
            <div className="mb-4">
              <SecretReveal secret={revealed} onDismiss={() => setRevealed(null)} />
            </div>
          ) : null}
          <EndpointForm
            key={`${appid}:${reloadKey}`}
            appid={appid}
            current={current}
            onReveal={reveal}
          />
        </CardContent>
      </Card>

      {current ? (
        <Card>
          <CardHeader>
            <CardTitle>签名密钥</CardTitle>
            <CardDescription>
              下游用它校验 <Mono>X-Wxc-Signature</Mono>。平时只显示掩码 ——
              明文只在生成的那一次给。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <SecretCard appid={appid} current={current} onReveal={reveal} />
            <DeleteEndpoint appid={appid} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
