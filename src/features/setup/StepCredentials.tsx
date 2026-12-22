import { zodResolver } from '@hookform/resolvers/zod'
import type * as React from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { WeChatCallbackURLs } from '@/components/WeChatCallbackURLs'
import { Mono } from '@/components/Mono'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import { FieldError } from './FieldError'
import { credentialsSchema, type CredentialValues } from './schema'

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
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CredentialValues>({
    resolver: zodResolver(credentialsSchema),
    defaultValues: {
      component_appid: '', app_secret: '', token: '', encoding_aes_key: '',
      wechat_callback_origin: window.location.protocol === 'https:'
        ? window.location.origin.replace(/^https:\/\/admin\./, 'https://wx.')
        : '',
    },
  })

  const callbackOrigin = useWatch({ control, name: 'wechat_callback_origin' })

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

      <div className="space-y-1.5">
        <Label htmlFor="wechat_callback_origin">微信回调根地址</Label>
        <Input
          id="wechat_callback_origin"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://wx.example.com"
          aria-invalid={Boolean(errors.wechat_callback_origin)}
          {...register('wechat_callback_origin')}
        />
        <p className="text-xs text-muted">填写接收微信推送的 HTTPS 根地址。初始化后可在系统设置中修改。</p>
        <FieldError message={errors.wechat_callback_origin?.message} />
        <WeChatCallbackURLs origin={callbackOrigin} />
      </div>

      <Alert tone="warn">
        <AlertTitle>AppID / AppSecret 在这一步无法校验</AlertTitle>
        校验它们需要 <Mono>component_access_token</Mono>，而它依赖 ticket，最长 10 分钟后才到。
        本步只能验出 EncodingAESKey 的格式。<strong>填错的代价很高</strong>：初始化完成后
        向导将关闭。提交前请逐字符核对凭据。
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
