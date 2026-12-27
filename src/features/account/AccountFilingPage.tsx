import { BadgeCheck, FileCheck2, FolderOpen, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useOutletContext, useParams } from 'react-router-dom'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Pagination } from '@/components/Pagination'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ApiError, errorMessage } from '@/lib/api'
import { ACCOUNT_TYPE_MINI } from '@/lib/enums'
import { formatTime, formatUnixTime } from '@/lib/format'
import { emptyForm, icpStates, kinds, missingStep, sms, states,
  type Draft, type Kind, type Overview, type Progress, type Wechat } from '@/lib/mpFiling'
import { useAuthorizer, useFilingActions, useFilingDetail, useFilingOverview } from '@/lib/queries'
import { FilingSteps } from './FilingFields'
import { FilingForm } from './FilingForm'

const verify = { waiting: '等待管理员核验', failed: '核验未通过，请重新核验', expired: '核验已过期，请重新核验', verified: '核验已通过，请核对提交' }

function Status({ wx, previous }: { wx: Wechat; previous: { auth?: Wechat; icp?: Wechat } }) {
  const date = (n: number) => formatUnixTime(n).slice(0, 10)
  return <div className="grid grid-cols-2 gap-4 text-[13px] text-muted">
    <Card className="flex gap-3 p-4">
      <BadgeCheck className="size-6" />
      <div className="min-w-0 space-y-1 break-words">
        <h2 className="space-x-2 text-sm font-semibold text-fg">微信认证 <Badge tone={wx.verified ? 'ok' : 'idle'}>{wx.verified === undefined ? '未知' : wx.verified ? '已认证' : '未认证'}</Badge></h2>
        <p>{wx.subject || '暂未获取主体信息'}{wx.annual && ' · 需年审'}</p>
        {!!wx.annual_begin && !!wx.annual_end && <p>年审期 <Mono>{date(wx.annual_begin)} 至 {date(wx.annual_end)}</Mono></p>}
        {wx.auth_error && previous.auth && <p>上次核实 · <Mono>{formatTime(previous.auth.checked_at)}</Mono> · {previous.auth.verified ? '已认证' : '未认证'}</p>}
        {wx.auth_error && <p className="text-warn">{wx.auth_error}</p>}
      </div>
    </Card>
    <Card className="flex gap-3 p-4">
      <FileCheck2 className="size-6" />
      <div className="min-w-0 space-y-1 break-words">
        <h2 className="space-x-2 text-sm font-semibold text-fg">小程序备案 <Badge tone={wx.icp_status === 6 ? 'ok' : 'idle'}>
          {wx.is_canceling ? '注销中' : icpStates[wx.icp_status ?? 0] || '未知'}</Badge></h2>
        <p>{wx.record_number || wx.icp_error || sms[wx.sms_verify_status ?? 0] || '暂未取得备案号'}</p>
        {wx.icp_error && previous.icp && <p>上次核实 · <Mono>{formatTime(previous.icp.checked_at)}</Mono> · {previous.icp.record_number || icpStates[previous.icp.icp_status!]}</p>}
      </div>
    </Card>
  </div>
}

const nextSteps: Record<string, string> = {
  submitting: '请稍后刷新进度，避免重复提交。', authorizing: '请小程序管理员在微信内确认授权。',
  paying: '请小程序管理员在微信内自行支付认证费。', paid: '请等待微信创建审核单。', auth_review: '微信正在审核认证申请。',
  auth_passed: '认证已通过，等待转入备案。', icp_review: '微信正在初审备案申请。', bureau_review: '请留意负责人收到的管局短信。',
  unknown: '请先刷新查询微信结果。仍无法确认时，请与微信核实原申请，切勿重复提交。',
  refill: '请按驳回原因补全资料，在原申请中重新提交。', preparing: '申请尚未提交，结束准备后仍可复用资料库中的材料。',
}
function ProgressInfo({ item, manage, wx }: { item: Progress; manage: boolean; wx: Wechat }) {
  const draft = item.draft
  const missing = draft && missingStep(draft, wx)
  return <div className="space-y-1 break-words">
    <p className="text-[13px] text-muted">{item.updated_by} · <Mono>{formatTime(item.updated_at)}</Mono>{draft && ' · 已保存至第 ' + draft.step + ' 步'}</p>
    {missing && <p>还需补充{['', '主体资料或证照', '联系人、负责人信息或证件', '办理材料'][missing]}。</p>}
    {item.auth_passed && item.kind === 'combined' && <p>微信认证已通过，备案继续在原流程办理。</p>}
    {item.paid && <p>认证费已支付，无需再次支付。</p>}
    {item.verification && <p>{verify[item.verification]}{item.verify_at && <> · 发起于 <Mono>{formatTime(item.verify_at)}</Mono></>}</p>}
    {item.verification === 'waiting' && <p>微信核验通知有效期为 24 小时。{item.kind === 'combined' ? '二合一任务有效期为 1 天。' : '备案任务有效期为 3 天。'}</p>}
    {item.state === 'bureau_review' && item.sms_verify_status ? <p>{sms[item.sms_verify_status]}</p> : nextSteps[item.state] && <p>{nextSteps[item.state]}</p>}
    {item.reason && <p className="text-bad">{item.reason}</p>}
    {item.hints?.map(h => <div key={h.key_name + h.error}>{h.key_name} · {h.error} {h.suggest}</div>)}
    {manage && <div className="flex gap-3 text-accent hover:[&_a]:underline">
      {item.verify_url && item.verification === 'waiting' && <a target="_blank" rel="noreferrer" href={item.verify_url}>前往微信核验</a>}
      {!item.paid && item.auth_url && <a target="_blank" rel="noreferrer" href={item.auth_url}>前往微信授权</a>}
      {!item.paid && item.pay_url && item.state === 'paying' && <a target="_blank" rel="noreferrer" href={item.pay_url}>前往微信支付</a>}
    </div>}
  </div>
}

function Flow({ kind, item }: { kind: Kind; item?: Progress }) {
  const titles = kind === 'combined' ? ['填写资料', '管理员核验', '微信认证', '小程序备案'] :
    kind === 'icp' ? ['填写资料', '管理员核验', '平台初审', '管局审核'] : ['填写资料', '管理员授权与支付', '微信审核']
  let current = 0
  if (item && item.state !== 'draft') {
    if (item.state === 'unknown' || item.state === 'submitting') return null
    if (kind === 'combined' && item.auth_passed || item.state === 'bureau_review') current = 3
    else if (item.state === 'preparing' || (['auth', 'annual'].includes(kind) && ['paying', 'authorizing'].includes(item.state))) current = 1
    else if (item.state !== 'refill') current = 2
  }
  return <FilingSteps current={current} titles={titles} />
}

export function AccountFilingPage() {
  const { tid = '', appid = '' } = useParams()
  const type = useOutletContext<number>()
  const { data } = useAuthorizer(appid)
  if (type !== ACCOUNT_TYPE_MINI) return <Navigate to=".." replace />
  if (data?.auth_status !== 1) return <Alert tone="warn">授权已失效，请客户在微信工作台重新授权后查询原申请。未结束的申请仍会阻止迁移。</Alert>
  return <Filing key={tid + '/' + appid} tid={tid} appid={appid} />
}

const dialogTitles = { ways: '选择办理方式', delete: '删除草稿', 'finish-preparation': '结束核验准备', detail: '办理详情', resolve: '核实结果' }

function Filing({ tid, appid }: { tid: string; appid: string }) {
  const query = useFilingOverview(tid, appid)
  const actions = useFilingActions(tid, appid)
  const [fresh, setFresh] = useState<Overview>()
  const data = fresh ?? query.data
  const [previous, setPrevious] = useState<{ auth?: Wechat; icp?: Wechat }>({})
  const [editing, setEditing] = useState<Draft>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const busy = pending || query.isFetching
  const [dialog, setDialog] = useState<keyof typeof dialogTitles>()
  const [evidence, setEvidence] = useState('')
  const [id, setId] = useState('')
  const trigger = useRef<HTMLElement | null>(null)
  const detail = useFilingDetail(tid, appid, dialog === 'detail' ? id : '')
  const [offset, setOffset] = useState(0)
  const item = data?.current
  function show(value: keyof typeof dialogTitles) {
    trigger.current = document.activeElement as HTMLElement
    setEvidence('')
    setDialog(value)
  }
  function restart(message = '') {
    setEditing(undefined)
    setDialog(undefined)
    setPrevious({})
    setFresh(undefined)
    setError(message)
    setOffset(0)
    void query.refetch()
  }
  async function refresh() {
    if (busy) return
    setPending(true)
    try {
      const next = await actions.refresh()
      if (data && data.ownership === next.ownership && data.manage === next.manage) {
        const old = data.wechat
        setPrevious(prev => ({
          auth: old.verified !== undefined ? old : prev.auth,
          icp: old.icp_status !== undefined ? old : prev.icp,
        }))
      } else setPrevious({})
      setFresh(next)
      setOffset(0)
      setError('')
    } catch (cause) {
      if (cause instanceof ApiError && [401, 403, 404, 409].includes(cause.code)) restart(errorMessage(cause))
      else setError(errorMessage(cause))
    } finally { setPending(false) }
  }
  useEffect(() => {
    if (editing || busy || dialog || item?.verification !== 'waiting') return
    const timer = window.setInterval(() => { if (!document.hidden) void refresh() }, 15000)
    return () => window.clearInterval(timer)
  })

  if (query.isError) return <ErrorBanner error={query.error} onRetry={() => void query.refetch()} />
  if (!data || query.isFetching) return <p>正在读取认证与备案进度…</p>
  if (editing) return <FilingForm tid={tid} appid={appid} overview={data} initial={editing} exit={restart} />
  const { actions: ways, manage, view, wechat, blocked } = data
  const history = item ? [item, ...data.history] : data.history
  const recommended = ways.includes('combined') ? 'combined' : ways.includes('annual') ? 'annual' : ways[0]
  const title = (k: Kind) => k === 'auth' && wechat.verified ? '认证改名' : kinds[k]
  const reason = item ? blocked[item.kind] : blocked.combined
  const phone = Object.values(blocked).find(r => r.includes('服务商联系电话'))
  async function start(kind: Kind) {
    if (!data || busy) return
    setPending(true)
    setError('')
    try {
      const draft = await actions.save({ body: { id: '', revision: 0, ownership: data.ownership, kind, step: 1, form: emptyForm(kind, wechat) } })
      setDialog(undefined)
      if (draft.kind !== kind || draft.state !== 'draft') restart('已有其他办理事项，请核对最新进度。')
      else setEditing(draft)
    } catch (cause) { restart(errorMessage(cause)) }
    finally { setPending(false) }
  }
  async function confirm() {
    if (!item || !dialog || busy || !item.actions?.includes(dialog)) return
    setPending(true)
    try {
      if (dialog === 'delete') await actions.discard(item)
      else await actions.act({ id: item.id, revision: item.revision, action: dialog,
        ...(dialog === 'resolve' && { confirm: true, evidence }) })
      restart()
    } catch (cause) { restart(errorMessage(cause)) } finally { setPending(false) }
  }
  const destructive = dialog === 'delete' || dialog === 'finish-preparation'
  return <div className="space-y-4 text-sm">
    <div className="flex items-center justify-between">
      <h2 className="font-semibold">当前状态</h2>
      <div className="flex items-center gap-2">
        <span className="text-muted"><Mono>{formatTime(wechat.checked_at)}</Mono> 更新</span>
        <Button size="sm" variant="link" disabled={busy} onClick={() => void refresh()}><RefreshCw />刷新状态</Button>
        {view && <Button variant="outline" size="sm" asChild><Link to={'/customers/tenants/' + encodeURIComponent(tid) + '/filing-materials?appid=' + encodeURIComponent(appid)}>
          <FolderOpen />资料库</Link></Button>}
      </div>
    </div>
    <Status wx={wechat} previous={previous} />
    {(error || data.warning) && <Alert tone={error ? 'bad' : 'warn'}>{error || data.warning}</Alert>}
    {manage && phone && <Alert tone="warn">{phone}<Button asChild variant="link"><Link to="/platform/settings">系统设置</Link></Button></Alert>}
    <Card className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-2">
          <h2 className="flex items-center gap-2 font-semibold">
            {item ? kinds[item.kind] : recommended && manage ? title(recommended) : '当前没有在办申请'}
            {item ? <Badge>{states[item.state]}</Badge> : recommended && manage ? <Badge tone="ok">推荐</Badge> : null}
          </h2>
          {item ? <ProgressInfo item={item} manage={manage} wx={wechat} /> : manage && recommended && <p className="text-muted">
            {recommended === 'combined' ? '一次填写，认证通过后继续办理备案。' : '可复用当前工作空间已保存的资料。'}</p>}
        </div>
        {!manage ? <Badge>仅可查看进度</Badge> : item ? <>
          {item.draft && <Button disabled={busy} onClick={() => setEditing(item.draft)}>
            {item.state === 'refill' ? '修改并重提' : item.verification === 'verified' ? '核对提交' : '继续填写'}</Button>}
          {item.actions?.includes('resolve') && !!item.resolve_evidence?.length && <Button variant="outline" disabled={busy} onClick={() => show('resolve')}>核实结果</Button>}
        </> : <div className="flex gap-2">
          <Button variant="link" disabled={busy} onClick={() => show('ways')}>{recommended ? '其他办理方式' : '查看办理条件'}</Button>
          {recommended && <Button disabled={busy} onClick={() => void start(recommended)}>开始办理</Button>}
        </div>}
      </div>
      {reason && reason !== phone && (!recommended || item) && <div className="flex items-center gap-3">
        <p>{reason}</p>
        <Link className="text-accent" to="../basic-info">基本信息</Link>
        <Link className="text-accent" to="../categories">服务类目</Link>
        <Link className="text-accent" to="../funcinfo">权限集</Link>
      </div>}
      {(item || recommended) && <Flow kind={item?.kind ?? recommended} item={item} />}
      {item && <p className="border-t pt-3 text-[13px] text-muted">{item.state === 'draft'
        ? '草稿不随账号迁移。迁移或解除归属后草稿失效，已入库原件留在原工作空间。'
        : '申请尚未结束，暂不能迁移账号或解除归属。请先在本页核对进度。'}</p>}
    </Card>
    <Card>
      <h2 className="p-4 font-semibold">办理记录 <span className="text-xs font-normal text-muted">共 {history.length} 条</span></h2>
      <Table>
        <TableHeader><TableRow>{['序号', '办理事项', '当前状态', '最近操作人', '更新时间', '操作'].map(t => <TableHead key={t}>{t}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {history.slice(offset, offset + 10).map((r, i) => <TableRow key={r.id}>
            <TableCell>{offset + i + 1}</TableCell><TableCell>{kinds[r.kind]}</TableCell>
            <TableCell>{states[r.state]}</TableCell><TableCell>{r.updated_by}</TableCell><TableCell><Mono>{formatTime(r.updated_at)}</Mono></TableCell>
            <TableCell>
              <Button variant="link" size="sm" disabled={busy} onClick={() => { setId(r.id); show('detail') }}>查看详情</Button>
              {manage && r === item && r.actions?.includes('delete') && <Button variant="ghost" className="text-bad" size="sm" disabled={busy} onClick={() => show('delete')}>删除草稿</Button>}
              {manage && r === item && r.actions?.includes('finish-preparation') && <Button variant="ghost" size="sm" disabled={busy} onClick={() => show('finish-preparation')}>结束准备</Button>}
            </TableCell>
          </TableRow>)}
          {!history.length && <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted">暂无办理记录</TableCell></TableRow>}
        </TableBody>
      </Table>
      {history.length > 10 && <Pagination offset={offset} limit={10} onChange={setOffset} total={history.length} />}
    </Card>
    <Dialog open={!!dialog} onOpenChange={open => { if (!open && !busy) setDialog(undefined) }}>
      <DialogContent className="max-w-xl" closeDisabled={busy} aria-describedby={undefined}
        onCloseAutoFocus={e => { e.preventDefault(); trigger.current?.focus() }}>
        <DialogHeader><DialogTitle>{dialog && dialogTitles[dialog]}</DialogTitle></DialogHeader>
        <DialogBody className="space-y-3 text-sm">
          {destructive && item && <p>{dialogTitles[dialog]}后，「{wechat.nickname || <Mono>{appid}</Mono>}」的{kinds[item.kind]}申请将无法继续。资料库中的资料和原件仍会保留。</p>}
          {dialog === 'resolve' && item && <>
            <p>请先与微信核实「{wechat.nickname}」<Mono>{appid}</Mono> 的{kinds[item.kind]}申请。此操作将按核实结果结束申请或恢复原单补件，并记录操作人与依据。</p>
            {item.resolve_evidence?.includes('not_received') && <label className="flex items-center gap-2"><input type="radio" name="evidence" disabled={busy}
              checked={evidence === 'not_received'} onChange={() => setEvidence('not_received')} />已核实微信未受理本次提交</label>}
            {item.resolve_evidence?.includes('closed_by_wechat') && <label className="flex items-center gap-2"><input type="radio" name="evidence" disabled={busy}
              checked={evidence === 'closed_by_wechat'} onChange={() => setEvidence('closed_by_wechat')} />已向微信核实原流程已结束</label>}
          </>}
          {dialog === 'detail' && (detail.isError ? <ErrorBanner error={detail.error} onRetry={() => void detail.refetch()} /> : !detail.data ? <p>读取中…</p> :
            <><h3>{kinds[detail.data.kind]} · {states[detail.data.state]}</h3><ProgressInfo item={detail.data} manage={manage} wx={wechat} /></>)}
          {dialog === 'ways' && (Object.keys(kinds) as Kind[]).map(kind => <div className="flex items-center justify-between" key={kind}>
            <div><strong>{title(kind)}</strong><p className="text-muted">{blocked[kind]}</p></div>
            {ways.includes(kind) && <Button disabled={busy} onClick={() => void start(kind)}>办理</Button>}
          </div>)}
        </DialogBody>
        {(destructive || dialog === 'resolve') && <DialogFooter>
          <Button variant="outline" onClick={() => setDialog(undefined)} disabled={busy}>取消</Button>
          <Button variant="danger" disabled={busy || (dialog === 'resolve' && !evidence)} onClick={() => void confirm()}>
            {dialog === 'resolve' ? '确认核实' : dialogTitles[dialog]}</Button>
        </DialogFooter>}
      </DialogContent>
    </Dialog>
  </div>
}
