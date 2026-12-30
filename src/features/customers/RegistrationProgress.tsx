import { useQueryClient } from '@tanstack/react-query'
import { CircleAlert, CircleCheck, Clock3, Download, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { CopyButton } from '@/components/CopyButton'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { QRFrame } from '@/components/QRFrame'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FieldError } from '@/features/setup/FieldError'
import { formatTime, isExpired } from '@/lib/format'
import { qk, useRegistrationAction } from '@/lib/queries'
import type { PlatformTenantDetail, RegistrationAction, RegistrationAttempt } from '@/lib/types'

import { stage } from './registration'

const verification = { unknown: '待确认', unverified: '未认证', verified: '已认证' }

function guidance(attempt: RegistrationAttempt, tenant: string) {
  const official = attempt.kind === 'official'
  switch (stage(attempt)) {
    case 'awaiting_confirmation':
      if (official) return {
        Icon: Smartphone, title: '等待公众号管理员确认',
        note: '请由公众号管理员在微信确认页扫码。确认后回到本页，系统会自动接续原发起人的申请。',
      }
      return attempt.kind === 'enterprise' ? {
        Icon: Smartphone, title: '等待法人微信核验',
        note: '请法人在 24 小时内打开微信「公众平台安全助手」，找到创建小程序申请并完成身份核验。',
      } : {
        Icon: Smartphone, title: '等待本人扫码核验',
        note: '请本人在 24 小时内用登记的微信号扫码完成核验。代办时，可下载核验码交给本人。',
      }
    case 'processing':
      return { Icon: Clock3, title: '微信正在处理申请', note: '可以关闭本页，稍后从注册记录查看进度。' }
    case 'unknown':
      return { Icon: CircleAlert, title: '注册结果待核实', note: official
        ? '请先到来源公众号后台核对上一笔结果，确认后才可重新发起。'
        : '请先刷新进度并核对微信侧结果。证据不足时保留原申请，避免重复注册。' }
    case 'authorize_existing':
      return { Icon: ShieldCheck, title: '注册成功，待完成授权', note: '请让新小程序管理员补充授权，完成后刷新原申请。' }
    case 'contact_platform':
      return { Icon: ShieldCheck, title: '注册成功，归属待核对', note: '请核对授权记录和目标工作空间，避免覆盖已有归属。' }
    case 'succeeded':
      return { Icon: CircleCheck, title: '已加入「' + tenant + '」', note: '注册已完成。请另行确认微信认证与备案情况。' }
    case 'failed':
      return { Icon: CircleAlert, title: '微信注册失败', note: '请核对资料和失败原因后重新发起。' }
    case 'expired':
      return { Icon: Clock3, title: '本次核验已过期', note: '原核验入口已失效，请重新发起。' }
    case 'cancelled':
      return { Icon: CircleAlert, title: '申请已取消', note: '如仍需注册，可重新发起申请。' }
  }
}

function ResolveForm({ submit, pending }: { submit: (action: RegistrationAction) => void; pending: boolean }) {
  const [created, setCreated] = useState<boolean>()
  const [appid, setAppid] = useState('')
  const [evidence, setEvidence] = useState('')
  const [confirm, setConfirm] = useState(false)
  const validId = /^wx[a-zA-Z0-9]{16}$/.test(appid.trim())
  const ready = created !== undefined && (!created || validId) && !!evidence.trim()

  if (confirm) return <>
    <DialogBody className="space-y-3 text-sm">
      <p>{created ? <>微信已创建 <Mono>{appid.trim()}</Mono>。提交后仍需校验授权和账号归属。</>
        : '确认微信未创建小程序？原申请将结束并释放注册占用，后续需手动发起新申请。'}</p>
      <p className="break-words text-muted">核实依据 {evidence.trim()}</p>
    </DialogBody>
    <DialogFooter>
      <Button variant="outline" disabled={pending} onClick={() => setConfirm(false)}>返回修改</Button>
      <Button disabled={pending || !ready} onClick={() => submit({
        action: 'resolve', body: { created: !!created, evidence: evidence.trim(), ...(created && { appid: appid.trim() }) },
      })}>确认核实</Button>
    </DialogFooter>
  </>

  return <>
    <DialogBody className="space-y-3 text-sm">
      <fieldset className="flex gap-4">
        <legend className="mb-2 text-[13px] text-muted">核实结果</legend>
        {[true, false].map(value => <label key={String(value)} className="flex items-center gap-2">
          <input type="radio" name="created" checked={created === value} onChange={() => setCreated(value)} />
          {value ? '微信已创建' : '微信未创建'}
        </label>)}
      </fieldset>
      {created && <div>
        <Label htmlFor="appid">小程序 AppID</Label>
        <Input id="appid" value={appid} onChange={e => setAppid(e.target.value)} />
        {appid && !validId && <FieldError message="请输入 wx 开头、后接 16 位字母或数字的 AppID" />}
      </div>}
      <div>
        <Label htmlFor="evidence">核实依据</Label>
        <textarea id="evidence" maxLength={500} rows={3} value={evidence} onChange={e => setEvidence(e.target.value)}
          className="mt-1 block w-full rounded-md border border-border-strong bg-bg p-2"
          placeholder="记录微信侧核实渠道和结论，勿填写凭据或个人敏感信息" />
      </div>
    </DialogBody>
    <DialogFooter><Button disabled={!ready} onClick={() => setConfirm(true)}>下一步</Button></DialogFooter>
  </>
}

const dialogTitles = {
  cancel: '取消本次注册？', resolve: '核实结果', history: '操作记录', authorize_existing: '补充小程序授权', contact_platform: '核对账号归属',
}

export function RegistrationProgress({ tenant, attempt, url, onLaunch, restart }: {
  tenant: PlatformTenantDetail
  attempt: RegistrationAttempt
  url?: string
  onLaunch: () => void
  restart: () => void
}) {
  const { tenant_id: tid } = tenant
  const { id, kind, status, appid, can_resume, expires_at } = attempt
  const current = stage(attempt)
  const { Icon, title, note } = guidance(attempt, tenant.name)
  const [dialog, setDialog] = useState<keyof typeof dialogTitles>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const qc = useQueryClient()
  const action = useRegistrationAction(tid, id)
  const { mutate, isPending } = action
  const resumed = useRef(false)
  const waiting = status === 'awaiting_confirmation'
  const official = kind === 'official'
  const canResolve = status === 'unknown' && !official && !appid
  const finished = status === 'failed' || status === 'expired' || status === 'cancelled'
  const account = status === 'succeeded' && appid && tenant.authorizers.some(a => a.appid === appid)
    ? '/customers/tenants/' + encodeURIComponent(tid) + '/authorizers/' + encodeURIComponent(appid) : undefined

  useEffect(() => {
    if (official && can_resume && !resumed.current && !isPending) {
      resumed.current = true
      mutate({ action: 'resume' })
    }
  }, [official, can_resume, mutate, isPending])

  useEffect(() => {
    void qc.invalidateQueries({ queryKey: qk.registrations(tid) })
    if (status === 'succeeded') void qc.invalidateQueries({ queryKey: qk.platformTenant(tid) })
  }, [qc, tid, status, current])

  const [elapsed, setElapsed] = useState('')
  useEffect(() => {
    if (!waiting || isExpired(expires_at)) return
    const timer = window.setTimeout(() => setElapsed(expires_at), Date.parse(expires_at) - Date.now())
    return () => window.clearTimeout(timer)
  }, [waiting, expires_at])
  const expired = elapsed === expires_at || isExpired(expires_at)
  const qr = waiting && kind === 'personal' && !expired && attempt.authorize_url

  function download() {
    if (!canvas.current || isExpired(expires_at)) return
    const link = document.createElement('a')
    link.download = '个人注册核验码-' + id + '.png'
    link.href = canvas.current.toDataURL('image/png')
    link.click()
  }

  function submit(input: RegistrationAction) {
    mutate(input, { onSuccess: () => setDialog(undefined) })
  }

  const failure = action.isError && <ErrorBanner title="办理失败" error={action.error} />

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_285px] gap-6">
      <div className="flex min-h-[165px] items-center gap-5">
        {qr ? <QRFrame className="shrink-0">
          <QRCodeCanvas ref={canvas} role="img" aria-label="本人核验码" value={qr} size={512} marginSize={4} style={{ width: 156, height: 156 }} />
        </QRFrame> : <div className="grid size-15 shrink-0 place-items-center rounded-2xl bg-raised text-muted">
          <Icon className="size-8" />
        </div>}
        <div className="min-w-0 space-y-2 text-[13px] text-muted">
          <h2 className="text-lg font-semibold text-fg">{title}</h2>
          <p className="max-w-[480px] leading-relaxed">{note}</p>
          {attempt.message && <p className="break-words text-fg">{attempt.message}</p>}
          {attempt.request_id && <p>请求 ID <Mono>{attempt.request_id}</Mono></p>}
          {waiting && <p className="text-warn">{expired ? '核验时间已到，请刷新进度核对微信结果。'
            : <>核验截止 <Mono>{formatTime(expires_at)}</Mono></>}</p>}
          {appid && <p>AppID <Mono>{appid}</Mono><CopyButton value={appid} /></p>}
          {appid && <p>微信认证 {verification[attempt.verification] || '待确认'}</p>}
          <div className="flex flex-wrap gap-2 pt-2">
            {qr && <Button size="sm" onClick={download}><Download />下载核验码</Button>}
            {official && waiting && !can_resume && !expired && <>
              {url && <Button asChild size="sm"><a href={url} onClick={onLaunch} target="_blank" rel="noreferrer">打开微信确认页</a></Button>}
              <Button size="sm" variant="outline" disabled={isPending} onClick={() => setDialog('cancel')}>取消申请</Button>
            </>}
            {canResolve && <Button size="sm" disabled={isPending} onClick={() => setDialog('resolve')}>核实结果</Button>}
            {(current === 'authorize_existing' || current === 'contact_platform') &&
              <Button size="sm" onClick={() => setDialog(current)}>{current === 'authorize_existing' ? '补充授权' : '核对归属'}</Button>}
            {account && <>
              <Button asChild size="sm"><Link to={account}>查看小程序</Link></Button>
              <Button asChild size="sm" variant="outline"><Link to={account + '/filing'}>认证与备案</Link></Button>
            </>}
            {!finished && status !== 'succeeded' && <Button size="sm" variant="outline" disabled={isPending}
              onClick={() => submit({ action: can_resume ? 'resume' : 'refresh' })}>
              <RefreshCw />{can_resume ? '继续注册' : '刷新进度'}
            </Button>}
            {(finished || (official && (status === 'unknown' || status === 'partial'))) &&
              <Button size="sm" variant={finished ? 'default' : 'outline'} onClick={restart}>重新发起</Button>}
          </div>
          {action.isSuccess && action.variables.action === 'refresh' && <p role="status">已刷新进度</p>}
          {!dialog && failure}
        </div>
      </div>
      <aside className="border-l pl-5 text-[13px]">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-[15px] font-semibold">办理信息</h3>
          <Button variant="link" size="sm" className="px-0" onClick={() => setDialog('history')}>操作记录</Button>
        </div>
        <dl className="grid grid-cols-[68px_1fr] gap-y-2 [&_dd]:break-all [&_dt]:text-muted">
          <dt>注册编号</dt><dd><Mono>{id}</Mono></dd>
          <dt>{{ enterprise: '企业名称', personal: '微信号', official: '来源账号' }[kind]}</dt>
          <dd>{attempt.source_name || '—'}{attempt.source_appid && <Mono className="block">{attempt.source_appid}</Mono>}</dd>
          <dt>发起人</dt><dd>{attempt.actor_name || '—'}</dd>
          <dt>发起时间</dt><dd><Mono>{formatTime(attempt.created_at)}</Mono></dd>
          <dt>工作空间</dt><dd>{tenant.name}</dd>
        </dl>
      </aside>

      <Dialog open={!!dialog} onOpenChange={() => { if (!isPending) setDialog(undefined) }}>
        {dialog && <DialogContent className="max-w-lg" closeDisabled={isPending}>
          <DialogHeader>
            <DialogTitle>{dialogTitles[dialog]}</DialogTitle>
            <DialogDescription>{tenant.name} · 注册编号 <Mono>{id}</Mono>{appid && <> · <Mono>{appid}</Mono></>}</DialogDescription>
          </DialogHeader>
          {dialog === 'resolve' && canResolve && <ResolveForm submit={submit} pending={isPending} />}
          {dialog === 'cancel' && <>
            <DialogBody className="text-sm">取消后原确认链接失效，仍可查看本次记录。</DialogBody>
            <DialogFooter>
              <Button variant="outline" disabled={isPending} onClick={() => setDialog(undefined)}>继续等待</Button>
              <Button variant="danger" disabled={isPending || !waiting || can_resume || expired} onClick={() => submit({ action: 'cancel' })}>确认取消</Button>
            </DialogFooter>
          </>}
          {dialog === 'history' && <DialogBody className="space-y-3 text-sm">
            {attempt.events?.length ? attempt.events.map(event =>
              <div key={event.created_at + event.actor_name + event.message} className="break-words">
                <Mono className="text-muted">{formatTime(event.created_at)}</Mono> {event.actor_name} <span>{event.message}</span>
              </div>) : '暂无操作记录'}
          </DialogBody>}
          {dialog === 'authorize_existing' && <DialogBody className="text-sm leading-relaxed">
            请由客户工作空间所有者或有账号授权权限的成员，在微信工作台的「添加微信账号」中发起授权。请新小程序管理员核对上方 AppID 后扫码，完成后回到本页刷新进度。
          </DialogBody>}
          {dialog === 'contact_platform' && <DialogBody className="space-y-3 text-sm leading-relaxed">
            <p>请对照上方 AppID，在回调流水核实授权事件，再核对工作空间的账号列表。若已有其他归属，请联系原空间所有者确认后处理，再刷新本申请。</p>
            <Link className="text-accent hover:underline" to={appid ? '/platform/callback-events?appid=' + encodeURIComponent(appid) : '/platform/callback-events'}>查看回调流水</Link>
          </DialogBody>}
          {failure && <div className="px-5">{failure}</div>}
        </DialogContent>}
      </Dialog>
    </div>
  )
}
