import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowRight, Info } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useOutletContext } from 'react-router-dom'

import { DescItem, DescList } from '@/components/DescList'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FieldError } from '@/features/setup/FieldError'
import { useRegistrationSources, useStartRegistration } from '@/lib/queries'
import type { AuthIdentity, PlatformTenantDetail, RegistrationKind } from '@/lib/types'

import { methods, selectClass } from './registration'
import { codeTypes, registrationSchema, type RegistrationDraft } from './registrationSchema'

const notices = {
  enterprise: '请通知法人在 24 小时内查看微信「公众平台安全助手」消息，完成身份核验。',
  personal: '普通个人小程序无法绑定微信支付商户号。请在 24 小时内完成核验。',
  official: '请由所选账号管理员扫码确认。仅复用主体资料，新小程序的微信认证需另行办理。',
}

export function RegistrationForm({ tenant, kind, cancel, open }: {
  tenant: PlatformTenantDetail
  kind: RegistrationKind
  cancel: () => void
  open: (id: string, url?: string) => void
}) {
  const { username } = useOutletContext<AuthIdentity>()
  const sources = useRegistrationSources(tenant.tenant_id, kind === 'official')
  const start = useStartRegistration(tenant.tenant_id)
  const { register, handleSubmit, getFieldState, formState } = useForm<RegistrationDraft>({
    resolver: zodResolver(registrationSchema),
    defaultValues: { kind, code_type: 1, source_appid: '' },
  })
  const [draft, setDraft] = useState<RegistrationDraft>()
  const [ack, setAck] = useState(false)
  const conflict = start.data && 'conflict' in start.data ? start.data.conflict : undefined
  const review = conflict?.kind === 'review_required' && kind === 'official' && !!conflict.attempt_id
  const source = draft?.kind === 'official' && sources.data?.items.find(s => s.appid === draft.source_appid)

  function field(name: 'name' | 'legal_persona_name' | 'legal_persona_wechat' | 'wxuser' | 'code', label: string, placeholder: string) {
    const error = getFieldState(name, formState).error
    return <div>
      <Label htmlFor={name}><span aria-hidden className="text-bad">* </span>{label}</Label>
      <div className="mt-1.5 flex gap-2">
        {name === 'code' && <select aria-label="代码类型" className={selectClass} {...register('code_type', { valueAsNumber: true })}>
          {Object.entries(codeTypes).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>}
        <Input id={name} {...register(name)} placeholder={placeholder} aria-invalid={!!error}
          maxLength={{ code: 18, name: 128, legal_persona_name: 64, legal_persona_wechat: 20, wxuser: 20 }[name]} />
      </div>
      <FieldError message={error?.message} />
    </div>
  }

  function close() {
    if (start.isPending) return
    setDraft(undefined)
    setAck(false)
    start.reset()
  }

  function submit() {
    if (!draft) return
    const official = draft.kind === 'official'
    // 在用户点击时预开标签页。被拦截时，原页仍可通过本次返回的链接前往微信。
    const tab = official ? window.open('about:blank', '_blank') : null
    if (tab) tab.opener = null
    start.mutate(official ? {
      ...draft, return_origin: window.location.origin,
      ...(review && ack ? { acknowledge_attempt_id: conflict.attempt_id } : {}),
    } : draft, {
      onError: () => tab?.close(),
      onSuccess: result => {
        if ('conflict' in result) {
          tab?.close()
          setAck(false)
          return
        }
        const url = official ? result.url : undefined
        if (url && tab && !tab.closed) {
          tab.location.replace(url)
          open(result.attempt.id)
        } else {
          tab?.close()
          open(result.attempt.id, url)
        }
      },
    })
  }

  return (
    <form autoComplete="off" onSubmit={handleSubmit(values => setDraft(values))}>
      <h2 className="mb-3 text-base font-semibold">
        {{ enterprise: '企业主体信息', personal: '个人微信信息', official: '选择来源账号' }[kind]}
      </h2>
      {kind === 'enterprise' && <>
        <div className="grid grid-cols-2 gap-x-5 gap-y-3">
          {field('name', '企业或个体工商户名称', '与营业执照登记信息一致')}
          {field('code', '企业代码', '填写对应的企业代码')}
          {field('legal_persona_name', '法人姓名', '与微信实名信息一致')}
          {field('legal_persona_wechat', '法人微信号', '请勿填写手机号或昵称')}
        </div>
        <p className="mt-2 text-[13px] text-muted">无字号个体工商户请填写「个体户」加法人姓名，例如「个体户张三」。</p>
      </>}
      {kind === 'personal' && <>
        {field('wxuser', '本人微信号', '输入要注册小程序的个人微信号')}
        <p className="mt-2 text-[13px] text-muted">提交后生成核验二维码。身份证、人脸和手机号信息由本人在微信内验证。</p>
      </>}
      {kind === 'official' && (sources.isError
        ? <ErrorBanner error={sources.error} onRetry={() => void sources.refetch()} />
        : sources.isPending ? <p>正在查询来源账号…</p>
        : sources.data.items.length === 0
          ? <p className="text-sm text-muted">暂无可用来源。请先在本空间授权已认证且具备快速注册小程序权限（权限集 27）的公众号或服务号。</p>
          : <div className="grid max-h-56 gap-2 overflow-auto">
            {sources.data.items.map(s => <label key={s.appid} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm has-checked:border-accent has-checked:bg-accent/5">
              <input type="radio" {...register('source_appid')} value={s.appid} />
              <strong>{s.nick_name || '未命名账号'}</strong>
              <span className="text-muted">{s.service_type === 2 ? '服务号' : '公众号'} · 已认证 · <Mono>{s.appid}</Mono></span>
            </label>)}
            <FieldError message={getFieldState('source_appid', formState).error?.message} />
          </div>)}
      <p className="mt-4 flex items-center gap-2 rounded-lg bg-raised px-3 py-2.5 text-[13px] text-muted"><Info className="size-4" />{notices[kind]}</p>
      <div className="mt-4 flex items-center justify-end gap-2">
        <Button variant="outline" type="button" onClick={cancel}>取消</Button>
        <Button disabled={kind === 'official' && (!sources.data?.items.length || sources.isError)}>核对信息 <ArrowRight /></Button>
      </div>

      <Dialog open={!!draft} onOpenChange={close}>
        <DialogContent className="max-w-lg" closeDisabled={start.isPending}>
          <DialogHeader>
            <DialogTitle>确认发起{methods[kind]}？</DialogTitle>
            <DialogDescription>请核对新小程序的归属和资料。提交后客户可在微信工作台查看进度。</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-4">
            <DescList>
              <DescItem label="工作空间"><strong>{tenant.name}</strong></DescItem>
              <DescItem label="经办人">{username}</DescItem>
              {draft?.kind === 'enterprise' && <>
                <DescItem label="企业名称">{draft.name}</DescItem>
                <DescItem label={codeTypes[draft.code_type]}><Mono>{draft.code.slice(0, 3)}****{draft.code.slice(-4)}</Mono></DescItem>
                <DescItem label="法人姓名">{draft.legal_persona_name}</DescItem>
                <DescItem label="法人微信号">{draft.legal_persona_wechat}</DescItem>
              </>}
              {draft?.kind === 'personal' && <DescItem label="本人微信号">{draft.wxuser}</DescItem>}
              {source && <DescItem full label="来源账号">{source.nick_name} <Mono>{source.appid}</Mono></DescItem>}
            </DescList>
            {conflict && <Alert tone="warn">
              {review ? <>
                请先到来源公众号后台核对上一笔申请（<Mono>{conflict.attempt_id}</Mono>），避免重复注册。
                <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} />我已核对上一笔注册结果</label>
              </> : '该主体已有申请，请先核对原申请，避免重复提交。'}
              {conflict.own_attempt && conflict.attempt_id && <Button type="button" variant="link" size="sm" onClick={() => open(conflict.attempt_id)}>查看原申请</Button>}
            </Alert>}
            {start.isError && <ErrorBanner title="提交失败，请核对注册记录" error={start.error} />}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={start.isPending} onClick={close}>返回修改</Button>
            <Button type="button" onClick={submit} disabled={start.isPending || (!!conflict && !(review && ack)) || (kind === 'official' && !source)}>
              {start.isPending ? '正在提交…' : '确认提交'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  )
}
