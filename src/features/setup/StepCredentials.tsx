import { zodResolver } from '@hookform/resolvers/zod'
import type * as React from 'react'
import { useForm } from 'react-hook-form'

import { CopyButton } from '@/components/CopyButton'
import { Mono } from '@/components/Mono'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import { FieldError } from './FieldError'
import { credentialsSchema, type CredentialValues } from './schema'

/**
 * 两个回调地址按当前 origin 拼出来。
 *
 * 这是同源部署的直接推论：浏览器现在访问的域名，就是 Nginx 反代 /wx 的那个域名。
 * 服务端没有提供"我的外部地址是什么"的接口（它自己也不一定知道 —— 反代之后
 * Host 头是可以被改的），由浏览器这一侧给出反而更可靠。
 */
function callbackURLs() {
  const origin = window.location.origin
  return {
    component: `${origin}/wx/isv/callback`,
    // $APPID$ 是微信的占位符，原样填进后台，微信推送时会替换成实际 appid。
    authorizer: `${origin}/wx/isv/app/$APPID$/callback`,
  }
}

function URLRow({ label, url }: { label: string; url: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2 last:border-0">
      <div className="min-w-0">
        <div className="text-[12px] text-faint">{label}</div>
        <Mono className="break-all">{url}</Mono>
      </div>
      <CopyButton value={url} />
    </div>
  )
}

export function StepCredentials({
  submitting,
  failure,
  onBack,
  onSubmit,
}: {
  submitting: boolean
  failure: React.ReactNode
  onBack: () => void
  onSubmit: (v: CredentialValues) => void
}) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CredentialValues>({
    resolver: zodResolver(credentialsSchema),
    defaultValues: { component_appid: '', app_secret: '', token: '', encoding_aes_key: '' },
  })

  const urls = callbackURLs()

  return (
    <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
      <p className="text-[13px] leading-relaxed text-muted">
        来自微信开放平台「第三方平台」的详情页。三项密钥会以 AES-256-GCM 加密后入库，
        主密钥取自环境变量 <Mono>CONFIG_ENCRYPTION_KEY</Mono>。
      </p>

      <div>
        <Label htmlFor="component_appid">AppID</Label>
        <Input
          id="component_appid"
          className="mt-1.5 font-mono"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(errors.component_appid)}
          {...register('component_appid')}
        />
        <FieldError message={errors.component_appid?.message} />
      </div>

      <div>
        <Label htmlFor="app_secret">AppSecret</Label>
        <Input
          id="app_secret"
          type="password"
          className="mt-1.5 font-mono"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(errors.app_secret)}
          {...register('app_secret')}
        />
        <FieldError message={errors.app_secret?.message} />
      </div>

      <div>
        <Label htmlFor="token">Token</Label>
        <Input
          id="token"
          className="mt-1.5 font-mono"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(errors.token)}
          {...register('token')}
        />
        <FieldError message={errors.token?.message} />
      </div>

      <div>
        <Label htmlFor="encoding_aes_key">EncodingAESKey</Label>
        <Input
          id="encoding_aes_key"
          className="mt-1.5 font-mono"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(errors.encoding_aes_key)}
          {...register('encoding_aes_key')}
        />
        <FieldError message={errors.encoding_aes_key?.message} />
      </div>

      <div className="rounded-md border border-border bg-bg px-3 py-2">
        <div className="mb-1 text-[12px] font-medium text-muted">
          需要回填到微信开放平台后台的两个地址（只读）
        </div>
        <URLRow label="授权事件接收 URL" url={urls.component} />
        <URLRow label="消息与事件接收 URL" url={urls.authorizer} />
        <p className="mt-2 text-[12px] leading-relaxed text-faint">
          按你当前访问的域名拼出。地址里没有 <Mono>.do</Mono> 后缀 —— 那是 Java 老服务的
          Spring 遗留，本服务去掉了。
        </p>
      </div>

      <Alert tone="warn">
        <AlertTitle>AppID / AppSecret 在这一步无法校验</AlertTitle>
        校验它们需要 <Mono>component_access_token</Mono>，而它依赖 ticket，最长 10 分钟后才到。
        本步只能验出 EncodingAESKey 的格式。<strong>填错的代价很高</strong>：初始化完成后
        <Mono> /setup </Mono>即 404，本轮也没有改凭据的端点，只能清空
        <Mono> system_config </Mono>表并重启全部实例后重来。提交前请逐字符核对。
      </Alert>

      {failure}

      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={onBack} disabled={submitting}>
          上一步
        </Button>
        <Button type="submit" className="flex-1" disabled={submitting}>
          {submitting ? '正在初始化…' : '完成初始化'}
        </Button>
      </div>
    </form>
  )
}
