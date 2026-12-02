import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { useMPDomains, useMPSetDomains } from '@/lib/queries'
import type { Domains } from '@/lib/types'

const FIELDS: { key: keyof Domains; label: string; hint: string; scheme: 'https' | 'wss' }[] = [
  { key: 'requestdomain', label: 'request 合法域名', hint: 'wx.request', scheme: 'https' },
  { key: 'wsrequestdomain', label: 'socket 合法域名', hint: 'wx.connectSocket', scheme: 'wss' },
  { key: 'uploaddomain', label: 'uploadFile 合法域名', hint: 'wx.uploadFile', scheme: 'https' },
  { key: 'downloaddomain', label: 'downloadFile 合法域名', hint: 'wx.downloadFile', scheme: 'https' },
]

/** 一行一个域名的文本框 ↔ 字符串数组。空行忽略，两端空白裁掉。 */
function toLines(v: string[]): string {
  return v.join('\n')
}

function fromLines(v: string): string[] {
  return v
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => s !== '')
}

/** 域名必须带协议且不含路径 —— 微信对这两点都会拒，但错误码看不出是哪一条。 */
function invalidDomains(list: string[], scheme: 'https' | 'wss'): string[] {
  return list.filter((d) => {
    if (!d.startsWith(scheme + '://')) return true
    const rest = d.slice(scheme.length + 3)
    return rest === '' || rest.includes('/')
  })
}

/**
 * 表单本体。初值由 props 一次性喂进 useState，重置靠父组件换 key 重挂 ——
 * 不用 useEffect 把服务端数据同步进 state：那种写法会在每次后台刷新时
 * 把用户改到一半的内容冲掉，且 React 明确不推荐（cascading renders）。
 */
function DomainForm({
  appid,
  configured,
  effective,
  onReload,
}: {
  appid: string
  configured: Domains
  effective: Domains | null
  onReload: () => void
}) {
  const save = useMPSetDomains(appid)
  const [draft, setDraft] = useState<Record<string, string>>(() => ({
    requestdomain: toLines(configured.requestdomain),
    wsrequestdomain: toLines(configured.wsrequestdomain),
    uploaddomain: toLines(configured.uploaddomain),
    downloaddomain: toLines(configured.downloaddomain),
  }))

  const payload: Domains = {
    requestdomain: fromLines(draft.requestdomain ?? ''),
    wsrequestdomain: fromLines(draft.wsrequestdomain ?? ''),
    uploaddomain: fromLines(draft.uploaddomain ?? ''),
    downloaddomain: fromLines(draft.downloaddomain ?? ''),
  }
  const bad = FIELDS.flatMap((f) => invalidDomains(payload[f.key], f.scheme))

  return (
    <CardContent className="space-y-4">
      {/* 两份不一致是正常状态，不说清楚会被当成"改了没生效"的 bug 报上来。 */}
      <Alert tone="idle">
        <AlertTitle>「已配置」与「已生效」是两回事</AlertTitle>
        已配置是后台设置的白名单；已生效是<strong>当前线上版本</strong>实际在用的那份。
        改完域名后要发布一个新版本，生效那份才会跟上。
      </Alert>

      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.key}>
            <Label htmlFor={f.key}>{f.label}</Label>
            <textarea
              id={f.key}
              rows={4}
              className="mt-1.5 w-full rounded-md border border-border-strong bg-bg px-3 py-2 font-mono text-[12px] text-fg focus-visible:border-accent focus-visible:outline-none"
              value={draft[f.key] ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
            />
            <p className="mt-1 text-[12px] text-faint">
              {f.hint} · 需 <Mono>{f.scheme}://</Mono>
              {effective ? <> · 已生效 {effective[f.key].length} 条</> : null}
            </p>
          </div>
        ))}
      </div>

      {!effective ? (
        <p className="text-[12px] text-faint">
          微信没有返回已生效域名 —— 多半是这个小程序还没发布过代码。
        </p>
      ) : null}

      {bad.length > 0 ? (
        <Alert tone="bad">
          这些域名格式不合法（必须带协议前缀，且不能带路径）：
          <Mono className="ml-1">{bad.join('、')}</Mono>
        </Alert>
      ) : null}

      {save.isError ? <ErrorBanner title="保存失败" error={save.error} /> : null}
      {save.isSuccess ? <Alert tone="ok">域名配置已提交微信。</Alert> : null}

      <div className="flex items-center gap-2">
        <Button
          onClick={() => save.mutate({ action: 'set', ...payload })}
          disabled={save.isPending || bad.length > 0}
        >
          {save.isPending ? '保存中…' : '保存（覆盖式）'}
        </Button>
        <Button variant="outline" onClick={onReload} disabled={save.isPending}>
          重新读取
        </Button>
      </div>
    </CardContent>
  )
}

export function DomainEditor({ appid }: { appid: string }) {
  const query = useMPDomains(appid)
  // 换 key 即重挂表单，把草稿重置回服务端的值。
  const [reloadKey, setReloadKey] = useState(0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>服务器域名</CardTitle>
        <CardDescription>
          一行一个域名。保存用的是 <Mono>set</Mono> 动作：<strong>提交什么就是什么</strong>，
          删掉某一行即从白名单移除。
        </CardDescription>
      </CardHeader>

      {query.isPending ? (
        <CardContent>
          <Skeleton className="h-56 w-full" />
        </CardContent>
      ) : query.isError ? (
        <CardContent>
          <ErrorBanner
            title="域名配置加载失败"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        </CardContent>
      ) : (
        <DomainForm
          key={`${appid}:${reloadKey}`}
          appid={appid}
          configured={
            query.data.configured ?? {
              requestdomain: [],
              wsrequestdomain: [],
              uploaddomain: [],
              downloaddomain: [],
            }
          }
          effective={query.data.effective}
          onReload={() => {
            setReloadKey((k) => k + 1)
            void query.refetch()
          }}
        />
      )}
    </Card>
  )
}
