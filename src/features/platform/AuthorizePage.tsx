import { ExternalLink, Link2 } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'

import { CopyButton } from '@/components/CopyButton'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { QRFrame } from '@/components/QRFrame'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { FieldError } from '@/features/setup/FieldError'
import { useAuthURL } from '@/lib/queries'

/** redirect_uri 必须是可被微信回跳的绝对地址。 */
function validateRedirect(v: string): string | undefined {
  const s = v.trim()
  if (s === '') return 'redirect_uri 必填'
  try {
    const u = new URL(s)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '必须是 http/https 地址'
    return undefined
  } catch {
    return '不是合法的绝对地址'
  }
}

export function AuthorizePage() {
  const gen = useAuthURL()
  const [redirect, setRedirect] = useState(`${window.location.origin}/platform/status`)
  const [authType, setAuthType] = useState('3')
  const [kind, setKind] = useState('pc')
  const [touched, setTouched] = useState(false)

  const err = touched ? validateRedirect(redirect) : undefined

  const submit = () => {
    setTouched(true)
    if (validateRedirect(redirect)) return
    gen.mutate({ redirect_uri: redirect.trim(), auth_type: Number(authType), kind })
  }

  return (
    <div>
      <PageHeader
        title="授权新账号"
        description={
          <>
            生成一条授权页链接交给商户。商户扫码/确认后，微信会把 <Mono>auth_code</Mono>{' '}
            回跳到 <Mono>redirect_uri</Mono>，同时推一条 <Mono>authorized</Mono> 事件到本服务 ——
            <strong>账号信息与令牌由那条事件落库</strong>，不依赖回跳页面做任何事。
          </>
        }
      />

      <Card className="mb-4">
        <CardHeader>
          <CardTitle>生成授权链接</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <Label htmlFor="redirect">redirect_uri（授权后回跳地址）</Label>
            <Input
              id="redirect"
              className="mt-1.5 font-mono"
              value={redirect}
              onChange={(e) => setRedirect(e.target.value)}
              aria-invalid={Boolean(err)}
            />
            <FieldError message={err} />
            <p className="mt-1 text-[12px] text-faint">
              微信要求该域名已在开放平台配置为授权发起页域名。填本管理端的任意页面即可 ——
              授权结果不靠它传递。
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="authtype">可授权的账号类型</Label>
              <Select value={authType} onValueChange={setAuthType}>
                <SelectTrigger id="authtype" className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">1 · 只显示公众号</SelectItem>
                  <SelectItem value="2">2 · 只显示小程序</SelectItem>
                  <SelectItem value="3">3 · 都显示</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="kind">授权页形态</Label>
              <Select value={kind} onValueChange={setKind}>
                <SelectTrigger id="kind" className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pc">pc · 电脑端扫码授权页</SelectItem>
                  <SelectItem value="mobile">mobile · 微信内打开的授权页</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {gen.isError ? <ErrorBanner title="生成失败" error={gen.error} /> : null}

          <Button onClick={submit} disabled={gen.isPending}>
            <Link2 />
            {gen.isPending ? '生成中…' : '生成授权链接'}
          </Button>
        </CardContent>
      </Card>

      {gen.isSuccess ? (
        <Card>
          <CardHeader>
            <CardTitle>{gen.data.kind === 'mobile' ? '扫码授权' : '授权链接'}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {/* 有效期是这条链接最容易踩的坑：生成后放一天再发出去必然失败。 */}
            <Alert tone="warn">
              <AlertTitle>链接里的预授权码约 10 分钟后失效</AlertTitle>
              过期后商户打开会看到微信的报错页。发出去之前先确认对方在线，
              失效了回到本页重新生成一条即可。
            </Alert>

            {/*
              两种形态给的是两样东西，不是同一张卡片换个说明：
              移动端商户手上是一台手机，他要的是能扫的码；电脑端要的是能点开的链接。
              分叉依据是响应里的 kind，不是表单当前选的值 —— 生成完再动那个下拉框，
              已经生成的这张卡片不该跟着变形。
            */}
            {gen.data.kind === 'mobile' ? (
              <div className="flex flex-wrap items-start gap-3">
                {/*
                  marginSize 显式给 4：二维码规范要求四周留 4 个模块的静区，
                  而 qrcode.react 默认是 0。少了静区，紧贴卡片边缘的码在某些
                  扫码器上识别率会掉。外层 QRFrame 的白底另有缘由，见该组件。
                */}
                <QRFrame>
                  <QRCodeSVG
                    value={gen.data.url}
                    title="移动端授权二维码"
                    size={192}
                    level="M"
                    marginSize={4}
                    className="block"
                  />
                </QRFrame>
                <div className="min-w-0 flex-1 space-y-1 text-[12px] leading-relaxed text-faint">
                  <p className="text-[13px] text-fg">让商户用微信「扫一扫」打开，在微信里确认授权。</p>
                  <p>
                    这里不给链接原文是有意的：移动端链接只能在微信内打开，粘到浏览器
                    地址栏只会得到「请在微信客户端打开」—— 那不是链接坏了。
                  </p>
                  <p>商户不在跟前时，用下面的按钮复制，贴进微信会话里让他自己点开。</p>
                  <CopyButton value={gen.data.url} label="复制链接" className="-ml-3" />
                </div>
              </div>
            ) : (
              <>
                {/* Referer 校验：粘贴到地址栏打开没有 Referer，微信报「授权入口页所在域名：空」。 */}
                <Alert tone="warn">
                  <AlertTitle>必须用下面的按钮打开，不能粘到地址栏</AlertTitle>
                  微信拿请求的 <Mono>Referer</Mono> 当「授权入口页所在域名」校验，它要与开放平台
                  填的授权发起页域名（<Mono>{window.location.host}</Mono>）一致。地址栏直接打开、
                  或从别的站点跳过来都没有 Referer，会看到「授权入口页所在域名：空」的报错。
                </Alert>

                <div className="flex items-start gap-2 rounded-md border border-border bg-bg p-3">
                  <Mono className="min-w-0 flex-1 break-all">{gen.data.url}</Mono>
                  <CopyButton value={gen.data.url} />
                </div>

                <div className="flex gap-2">
                  {/*
                    这里只能是 noopener，绝不能带 noreferrer：微信授权页把请求的 Referer
                    当作「授权入口页所在域名」校验，去掉 Referer 会直接报「授权入口页所在
                    域名：空」。referrerPolicy 显式声明，避免部署侧 Nginx 下发
                    Referrer-Policy: no-referrer 时又把它剥掉（跨源只发 origin，够微信取域名）。
                  */}
                  <Button asChild variant="outline" size="sm">
                    <a
                      href={gen.data.url}
                      target="_blank"
                      rel="noopener"
                      referrerPolicy="strict-origin-when-cross-origin"
                    >
                      <ExternalLink />
                      在新窗口打开
                    </a>
                  </Button>
                </div>

                <p className="text-[12px] leading-relaxed text-faint">
                  电脑端链接在浏览器打开后显示二维码，让商户用微信扫码。
                </p>
              </>
            )}

            <p className="text-[12px] leading-relaxed text-faint">
              授权完成后，新账号会出现在左栏；若没出现，去「回调流水」看有没有失败的{' '}
              <Mono>authorized</Mono> 事件。
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  )
}
