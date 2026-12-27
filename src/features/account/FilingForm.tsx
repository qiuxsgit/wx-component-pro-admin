import { ArrowLeft, ArrowRight, FolderOpen, Plus } from 'lucide-react'
import { useRef, useState } from 'react'

import { DescItem, DescList } from '@/components/DescList'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardFooter } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FileSlot, MaterialList } from '@/features/customers/TenantMaterials'
import { ApiError, errorMessage } from '@/lib/api'
import { formatTime } from '@/lib/format'
import { clearLegalPersonRefs, combinedCustomerType, hintStep, invoices, kinds, label, materialQuery, missingStep, profiles, requiresAuthorization, states,
  type Category, type Dictionaries, type Draft, type Overview } from '@/lib/mpFiling'
import { appFields, authFields, firstError, profileFields, type Field } from '@/lib/mpFilingFields'
import { useFilingDictionaries, useFilingOverview } from '@/lib/queries'
import { FilingFields, FilingSteps } from './FilingFields'
import { useFilingDraft } from './useFilingDraft'

type Props = { tid: string; appid: string; overview: Overview; initial: Draft; exit: (message?: string) => void }
const actionTitles: Record<string, string> = { verify: '发起管理员核验', submit: '确认提交', refill: '确认补件并重提' }

function Review({ tid, appid, draft, submit, busy, go, subjects }: {
  subjects?: Dictionaries['subjects']; tid: string; appid: string; draft: Draft; submit: (action: string) => void; busy: boolean; go: (step: number) => void
}) {
  const result = useFilingOverview(tid, appid, draft)
  if (result.isPending || result.isFetching) return <p>正在核对最新申请…</p>
  if (result.isError) return <ErrorBanner error={result.error} onRetry={() => void result.refetch()} />
  const { current, wechat, blocked } = result.data
  if (current?.id !== draft.id || current.revision !== draft.revision || !current.draft || !result.data.manage)
    return <Alert tone="warn">申请状态或版本已变化，请返回办理首页核对最新进度。</Alert>
  const subject = subjects?.find(o => o.type === current.draft?.form.icp_subject.base_info.type)
  if (draft.kind === 'combined' && (!subject || combinedCustomerType(subject.name) !== current.draft.form.auth_data.customer_type))
    return <Alert tone="warn">认证主体类型与单位性质不符。请核对主体资料，点击下一步即可同步认证类型。
      <Button variant="link" onClick={() => go(1)}>核对主体</Button></Alert>
  const missing = missingStep(current.draft, wechat, subjects)
  if (missing) return <Alert tone="warn">需要补充{['', '主体资料', '联系人或负责人信息和证件', '办理材料'][missing]}。
    部分资料尚未提供或已从资料库删除，请重新填写或上传。
    <Button variant="link" onClick={() => go(missing)}>补充资料</Button></Alert>
  const action = current.actions?.find(a => a in actionTitles)
  const { kind, refs, form: { auth_data: auth, icp_subject: sub, icp_applets: app } } = current.draft
  const attachments = Object.keys(refs).filter(k => !profiles[k]).map(label)
  return <div className="space-y-5"><h2>请核对申请信息</h2>
    <DescList>
      <DescItem label="办理事项">{kinds[kind]} · {states[draft.state]}</DescItem>
      <DescItem label="小程序">{wechat.nickname} <Mono>{appid}</Mono></DescItem>
      <DescItem label="主体">{wechat.subject || sub.base_info.name || '暂未获取'} {sub.organize_info.certificate_number}</DescItem>
      {kind !== 'icp' && <>
        <DescItem label="申请名称">{auth.account_name}</DescItem>
        <DescItem label="认证联系人">{auth.contact_info.name} {auth.contact_info.email} {auth.contact_info.mobile}</DescItem>
        <DescItem label="认证费用">{current.paid ? '已支付，无需再次支付' : '商家在微信内自行支付'} · {invoices[auth.invoice_info?.invoice_type || 1]}</DescItem>
      </>}
      {(kind === 'combined' || kind === 'icp') && <>
        <DescItem label="主体负责人">{sub.principal_info.name} {sub.principal_info.mobile}</DescItem>
        <DescItem label="小程序负责人">{app.principal_info.name} {app.principal_info.mobile}</DescItem>
        <DescItem label="经营和服务内容">{app.base_info.comment}</DescItem>
      </>}
      <DescItem label="已关联材料">{attachments.join('、') || '未关联证明材料'}</DescItem>
    </DescList>
    <Alert tone={action ? 'idle' : 'warn'}>{blocked[kind] || (action === 'verify' ? '微信会通知小程序管理员核验身份。核验通过后，请再次核对并确认提交。'
      : action ? '确认后将把申请信息与材料提交至微信。请留意微信通知。' : '请返回办理首页查看核验或办理进度。')}</Alert>
    {action && <div className="flex justify-end"><Button disabled={busy} onClick={() => submit(action)}>{actionTitles[action]}</Button></div>}
  </div>
}

export function FilingForm({ appid, tid, overview, initial, exit }: Props) {
  const { act, draft, busy, status, stale, error, change, run, update, attach, failedUpdate, retry, cancelUpdate, blocker, stay } = useFilingDraft(tid, appid, initial)
  const locked = busy || stale || !!failedUpdate
  const [validate, setValidate] = useState(false)
  const [picker, setPicker] = useState('')
  const [reload, setReload] = useState(false)
  const [extra, setExtra] = useState(false)
  const area = useRef<HTMLDivElement>(null)
  const [pickerTrigger, setPickerTrigger] = useState<HTMLElement>()
  const { kind, step } = draft
  const { wechat: wx, current, view } = overview
  const auth = kind !== 'icp'
  const filing = kind === 'combined' || kind === 'icp'
  const keys: (keyof Dictionaries)[] = []
  if (filing && (kind === 'combined' || step < 4 || wx.principal_type === undefined)) keys.push('subjects')
  if (filing && step <= 2) keys.push('certificates')
  if (filing && step === 1) keys.push('districts')
  if (filing && step === 3) keys.push('services', 'approvals')
  if (auth && step === 3 && wx.principal_type === 0) keys.push('identities')
  const { data: dict, pending, failure } = useFilingDictionaries(tid, appid, keys)
  const feedback = pending || !!failure
  const next = structuredClone(draft)
  const { refs, form: f } = next
  const { icp_subject: sub, icp_applets: app, auth_data: authData } = f
  const subjectName = dict.subjects?.find(o => o.type === sub.base_info.type)?.name
  const personal = wx.principal_type === 0 || subjectName === '个人'
  const titles = ['主体资料', filing ? '负责人信息' : '认证联系人', filing ? auth ? '认证与备案信息' : '备案信息' : '认证信息', '核对提交']
  const rename = kind === 'auth' && !!wx.verified && draft.state !== 'refill'
  const approvals = app.base_info.nrlx_details ?? []
  const approvalTypes = dict.approvals ?? []
  const noApproval = approvalTypes.find(o => o.name === '以上都不涉及')?.type
  const proof = (slot: string) => Object.keys(refs).some(k => k === slot || k.startsWith(slot + ':'))
  const required = new Set<string>()
  if (step === 1 && !personal) required.add('license')
  if (step === 2 && filing) {
    for (const prefix of ['subject', 'applet'] as const) {
      required.add(prefix + '_front')
      required.add(prefix + '_back')
      if (!personal && requiresAuthorization(f, prefix)) required.add(prefix + '_authorization')
    }
  }
  if (step === 3 && auth && authData.auth_identification) required.add('auth_ident_material')
  if (step === 3 && filing) approvals.forEach((a, i) => { if (a.type !== noApproval) required.add('approval:' + i) })

  function go(target: number, check = false) {
    if (check && (feedback || area.current?.querySelector('[data-invalid=true]'))) {
      setValidate(true)
      requestAnimationFrame(() => firstError(area.current))
      return
    }
    // 旧草稿可能保留另一种认证类型。只修正认证字段，不触发主体变更和材料解绑。
    const customerType = combinedCustomerType(subjectName)
    if (kind === 'combined' && step === 1 && customerType && customerType !== authData.customer_type) {
      const corrected = structuredClone(draft)
      corrected.form.auth_data.customer_type = customerType
      change(corrected)
    }
    setValidate(false)
    void update({ step: target })
  }
  function pick(slot: string) {
    setPickerTrigger(document.activeElement as HTMLElement)
    setPicker(slot)
  }
  function closePicker() {
    setPicker('')
  }
  function fields(list: Field[], slot?: string) {
    return <FilingFields fields={list} validate={validate} changed={() => {
      if (slot === 'legal_person') clearLegalPersonRefs(refs)
      else if (slot) delete refs[slot]
      change(next)
    }} />
  }
  function profile(slot: string) {
    return <div className="space-y-3">
      <div className="flex items-center justify-between gap-3"><h2>{profiles[slot]} {refs[slot] && <Badge tone="ok">已入库</Badge>}</h2>
        {view && <Button variant="link" onClick={() => pick(slot)}><FolderOpen />从资料库选择</Button>}</div>
      {fields(profileFields(slot, f, refs, dict, wx, kind), slot)}
    </div>
  }
  function file(slot: string, invalid = required.has(slot) && !refs[slot]) {
    return <div key={slot} data-invalid={invalid}>
      <FileSlot slot={slot} bound={!!refs[slot]} invalid={validate && invalid} combined={kind === 'combined'}
        onUpload={file => attach(slot, file)} onPick={view ? () => pick(slot) : undefined}
        onRemove={() => void update({ remove: [slot] })} />
    </div>
  }
  function multiple(purpose: string) {
    const slots = Object.keys(refs).filter(k => k.startsWith(purpose + ':')).sort((a, b) => Number(a.split(':')[1]) - Number(b.split(':')[1]))
    let index = 0
    while (refs[purpose + ':' + index]) index++
    if (index < 10 || purpose === 'account_supplemental') slots.push(purpose + ':' + index)
    return slots.map(slot => file(slot, required.has(purpose) && !proof(purpose)))
  }
  function approval(index: number) {
    const item = approvals[index]
    const options = approvalTypes.filter(o => !approvals.some((a, i) => i !== index && o.type === a.type) &&
      (approvals.length <= 1 || o.type !== noApproval))
    const missing = !item || !options.some(o => o.type === item.type)
    const slot = 'approval:' + index
    const needsFile = !missing && item.type !== noApproval
    return <div key={slot} className="space-y-2">
      <div className="flex items-center justify-between gap-3" data-invalid={missing}>
        <select aria-label={'前置审批类型 ' + (index + 1)} className="h-9 w-full rounded-md border border-border-strong bg-bg px-2 aria-[invalid=true]:border-bad"
          value={item?.type || ''} aria-invalid={validate && missing} disabled={!!refs[slot]}
          onChange={e => { approvals[index] = { type: Number(e.target.value) }; app.base_info.nrlx_details = approvals; change(next) }}>
          <option value="" disabled>请选择前置审批项或以上都不涉及</option>
          {options.map(o => <option key={o.type} value={o.type}>{o.name}{o.remark && ' · ' + o.remark}</option>)}
        </select>
        {index > 0 && index === approvals.length - 1 && <Button disabled={!!refs[slot]} onClick={() => { approvals.pop(); change(next) }}>移除此项</Button>}
      </div>
      {validate && missing && <p className="text-bad" role="alert">请选择前置审批类型</p>}
      {needsFile && fields([{ key: slot, title: '审批号', value: item.code, write: v => { item.code = String(v) } }])}
      {(needsFile || refs[slot]) && file(slot)}
      {refs[slot] && <p className="text-xs text-muted">变更审批类型前，请先解除审批文件的关联。</p>}
    </div>
  }
  const extras = ['holding_photo', 'commitment_letter', 'business_name_change_letter', 'party_building_confirmation_letter',
    'promise_video', 'authenticity_responsibility_letter', 'authenticity_commitment_letter', 'website_construction_proposal']
  const other = kind === 'combined' || draft.state === 'refill' ? ['subject_other_materials', 'applets_other_materials'] : []
  function submit(action: string) {
    void run(async saved => {
      try {
        await act({ id: saved.id, revision: saved.revision, action })
        exit()
      } catch (cause) {
        if (cause instanceof ApiError && cause.code === 409) throw cause
        exit(errorMessage(cause) + '。请核对最新办理进度。')
      }
    })
  }
  return <div className="space-y-4 text-sm [&_h2]:font-semibold [&_h3]:font-medium">
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" aria-label="返回办理首页" disabled={busy || (!!failedUpdate && !stale)}
          onClick={() => stale ? setReload(true) : void run(async () => exit())}><ArrowLeft /></Button>
        <h2>{kinds[kind]}</h2><Badge>{states[draft.state]}</Badge>
      </div>
      <span role="status" className="text-muted">{status}{status !== '材料已入库' && <> · {draft.updated_by} · <Mono>{formatTime(draft.updated_at)}</Mono></>}</span>
    </div>
    <FilingSteps current={step - 1} titles={titles} />
    {kind === 'combined' && draft.state === 'refill' && current?.auth_passed && <Alert>认证已通过，本次仅补交备案资料。修改认证资料不会影响已通过的认证。</Alert>}
    {current?.reason && <Alert tone="warn">{current.reason}</Alert>}
    {current?.hints?.map(h => <Alert key={h.key_name + h.error} tone="bad">
      {h.key_name} · {h.error} {h.suggest}
      <Button variant="link" disabled={locked} onClick={() => go(hintStep(h.key_name))}>前往修改</Button></Alert>)}
    {!view && <Alert>可上传并沿用已关联材料，当前不可查看原件或复用其他资料。</Alert>}
    {error && <Alert tone="bad">
      <p>{error}</p>{stale && <p>已保留当前输入供核对。重新加载会放弃本地修改。</p>}
      {failedUpdate && !stale && <Button variant="link" disabled={busy} onClick={cancelUpdate}>取消本次操作</Button>}
      <Button variant="link" disabled={busy} onClick={() => stale ? setReload(true) : void retry()}>{stale ? '重新加载' : '重试保存'}</Button>
    </Alert>}
    {failure && <ErrorBanner title="微信选项读取失败" error={failure.error} onRetry={() => void failure.refetch()} />}
    {pending && <p>正在读取微信选项…</p>}
    <Card>
      <fieldset disabled={locked} inert={locked} className="p-5">
        <div ref={area}>
          {step === 1 && <div className="space-y-4">
            {kind === 'combined' && <p>认证主体类型随单位性质确定 · {subjectName || '请选择单位性质'}</p>}
            {auth && !filing && <><h2>微信认证主体</h2><p>{wx.subject || '微信暂未返回主体名称'}</p>{fields(authFields(1, f, dict, wx, rename))}</>}
            {filing && <>
              <p className="text-[13px] text-muted">更换主体资料、证件类型或号码，将解除原人员、相关证件和核验关联。</p>
              {profile('subject')}
            </>}
            {(!personal || refs.license) && file('license')}
            {personal && filing && file('residence_permit')}
            {auth && multiple('qualification_other')}
            <p className="text-[13px] text-muted">证明上传后会自动入库。完整的主体与负责人资料也会长期保存，工作空间内获授权的成员可接续办理。</p>
          </div>}
          {step === 2 && <div className="space-y-4">
            <p className="text-[13px] text-muted">更换姓名、证件类型或证件号码后，请重新提供相应身份信息和证件，并重新核验。</p>
            {auth && profile('contact')}
            {filing && <>
              {!personal && <>
                <label className="flex items-center gap-2"><input type="checkbox" checked={!!sub.legal_person_info} onChange={e => {
                  const changed = structuredClone(draft)
                  if (e.target.checked) changed.form.icp_subject.legal_person_info = {}
                  else delete changed.form.icp_subject.legal_person_info
                  clearLegalPersonRefs(changed.refs)
                  change(changed)
                }} />法定代表人与主体负责人不同</label>
                {sub.legal_person_info && profile('legal_person')}
              </>}
              {personal && <p>个人主体信息应与主体负责人一致。</p>}
              {(['subject', 'applet'] as const).map(prefix => <div key={prefix} className="space-y-3 border-t pt-3">
                {profile(prefix + '_principal')}
                {file(prefix + '_front')}{file(prefix + '_back')}
                {!personal && <><p className="text-[13px] text-muted">负责人非法定代表人时需提供授权书。</p>{file(prefix + '_authorization')}</>}
              </div>)}
            </>}
          </div>}
          {step === 3 && <div className="space-y-4">
            {auth && <>
              <h2>认证信息</h2><p>{current?.paid ? '已支付，补件继续原申请。' : '认证费用由商家在微信内自行支付。'}</p>
              {fields(authFields(3, f, dict, wx, rename))}
              {multiple('account_supplemental')}
              {(personal || proof('auth_ident_material')) && multiple('auth_ident_material')}
            </>}
            {filing && <>
              <h2>小程序备案信息</h2>{fields(appFields(f, dict))}
              <h3>前置审批</h3>
              {Array.from({ length: Math.max(1, approvals.length) }, (_, i) => approval(i))}
              {!!approvals.length && approvals.length < approvalTypes.length && approvals.every(a => !!a.type && a.type !== noApproval) &&
                <Button variant="outline" onClick={() => { approvals.push({ type: 0 }); change(next) }}><Plus />添加审批项</Button>}
              <div className="flex items-center justify-between"><h3>按地区或补件要求提供其他材料</h3>
                <Button variant="link" onClick={() => setExtra(!extra)}>{extra ? '收起' : '展开'}</Button></div>
              {extras.filter(k => extra || proof(k)).map(k => file(k))}
              {other.filter(k => extra || proof(k)).map(multiple)}
            </>}
          </div>}
          {step === 4 && !feedback && <Review subjects={dict.subjects} tid={tid} appid={appid} draft={draft} submit={submit} busy={busy} go={go} />}
        </div>
      </fieldset>
      <CardFooter className="justify-between">
        <Button variant="link" disabled={locked} onClick={() => void run(async () => exit())}>保存并退出</Button>
        <div className="flex gap-3">
          {step > 1 && <Button variant="outline" disabled={locked} onClick={() => go(step - 1)}>上一步</Button>}
          {step < 4 && <Button disabled={locked} onClick={() => go(step + 1, true)}>下一步<ArrowRight /></Button>}
        </div>
      </CardFooter>
    </Card>
    <Dialog open={!!picker} onOpenChange={open => { if (!open) closePicker() }}>
      <DialogContent aria-describedby={undefined} onCloseAutoFocus={e => { e.preventDefault(); pickerTrigger?.focus() }}>
        <DialogHeader><DialogTitle>选择{label(picker)}</DialogTitle></DialogHeader>
        <DialogBody className="space-y-4 text-sm">
          <p>仅显示当前工作空间中用途匹配的资料。更换主体或负责人时需要重新提供相符的证件并核验。</p>
          {picker && <MaterialList key={picker} tid={tid} category={materialQuery(picker, refs).category as Category}
            slot={picker} refs={refs} combined={kind === 'combined'} choose={m => { closePicker(); void update({ reuse: { [picker]: m.id } }) }} />}
        </DialogBody>
      </DialogContent>
    </Dialog>
    <Dialog open={blocker.state === 'blocked'} onOpenChange={open => { if (!open && !busy) stay() }}>
      <DialogContent aria-describedby={undefined} closeDisabled={busy} className="max-w-lg">
        <DialogHeader><DialogTitle>离开当前申请？</DialogTitle></DialogHeader>
        <DialogBody>
          <p>申请有尚未确认保存的修改。放弃后，未保存的输入将丢失。</p>
          {error && <Alert tone="bad">{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={stay}>继续编辑</Button>
          <Button variant="danger" disabled={busy} onClick={blocker.proceed}>放弃并离开</Button>
          {!stale && <Button disabled={busy} onClick={() => void retry(blocker.proceed)}>保存并离开</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <Dialog open={reload} onOpenChange={setReload}>
      <DialogContent aria-describedby={undefined} className="max-w-md">
        <DialogHeader><DialogTitle>重新加载申请</DialogTitle></DialogHeader>
        <DialogBody>将放弃未保存的本地输入，返回办理首页核对最新进度。</DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setReload(false)}>取消</Button>
          <Button variant="danger" onClick={() => exit()}>重新加载</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
}
