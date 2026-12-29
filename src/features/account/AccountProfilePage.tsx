import { useState, type ReactNode } from 'react'
import { Navigate, useOutletContext, useParams } from 'react-router-dom'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ACCOUNT_TYPE_MINI, ACCOUNT_TYPE_MP, verifyTypeLabel } from '@/lib/enums'
import { errorMessage } from '@/lib/api'
import { formatUnixTime } from '@/lib/format'
import { remaining } from '@/lib/mpProfile'
import { useAuthorizer, useMPProfile, useMPSearch, useMPSetSearch } from '@/lib/queries'
import type { AuthorizerDetail, MPProfile } from '@/lib/types'

import { ProfileEditDialog } from './ProfileEditDialog'

export function AccountProfilePage() {
  const { appid = '' } = useParams()
  const type = useOutletContext<number>()
  if (type !== ACCOUNT_TYPE_MINI && type !== ACCOUNT_TYPE_MP) return <Navigate to=".." replace />
  return <Profile key={appid} appid={appid} official={type === ACCOUNT_TYPE_MP} />
}

function Profile({ appid, official }: { appid: string; official: boolean }) {
  const { data } = useAuthorizer(appid)
  if (!data) return null
  if (data.auth_status !== 1) return <Alert tone="warn">授权已失效，请重新授权后再管理基本信息。</Alert>
  return <Settings appid={appid} account={data} official={official} />
}

function Row({ label, children, action, left, period = '本年' }: {
  label: string; children: ReactNode; action?: ReactNode; left?: number; period?: string
}) {
  return <div className="grid grid-cols-[100px_1fr_136px_128px] items-center gap-4 border-t border-border px-4 py-3">
    <div className="text-muted">{label}</div>
    <div className="min-w-0 break-words">{children}</div>
    <div className="text-xs text-muted">{left != null && `${period}剩余 ${left} 次`}</div>
    <div className="justify-self-end">{action}</div>
  </div>
}

function Settings({ appid, account, official }: { appid: string; account: AuthorizerDetail; official: boolean }) {
  const { tid = '' } = useParams()
  const profile = useMPProfile(appid, official, tid)
  const search = useMPSearch(appid, !official)
  const [notice, setNotice] = useState('')
  const [edit, setEdit] = useState<{ field: '名称' | '头像' | '简介'; data: MPProfile }>()
  const data = profile.isSuccess ? profile.data : undefined
  const audit = data?.audit
  const unknownType = ![0, 1, 2, 3, 4].includes(data?.principal_type ?? -1)

  function button(field: '名称' | '头像' | '简介', value: string | undefined, left?: number) {
    const blocked = field === '名称' && (audit?.audit_stat === 1 || !!data?.audit_error || unknownType)
    return <Button size="sm" variant="outline" disabled={blocked || left === 0}
      onClick={() => { setNotice(''); if (data) setEdit({ field, data: { ...data, nickname: data.nickname || account.nick_name } }) }}>
      {value ? '修改' : '设置'}{field}
    </Button>
  }

  return <div className="space-y-4 text-[13px]">
    <Card>
      <CardHeader className="flex-row items-center justify-between pt-3">
        <CardTitle>{official ? (account.service_type === 2 ? '服务号资料' : '公众号资料') : '小程序资料'}</CardTitle>
        <Button variant="ghost" size="sm" disabled={profile.isFetching || search.isFetching}
          onClick={() => { setNotice(''); void profile.refetch(); if (!official) void search.refetch() }}>刷新</Button>
      </CardHeader>
      {notice && <Alert tone={profile.isError ? 'warn' : 'ok'}>{notice}{profile.isError && '请刷新核对微信资料。'}</Alert>}
      {profile.isPending && <p className="p-4 text-muted">正在读取资料…</p>}
      {profile.isError && <ErrorBanner title="资料读取失败" error={profile.error} onRetry={() => void profile.refetch()} />}
      {data && <>
        <Row label="头像" left={remaining(data.head_image_info)} action={button('头像', data.head_image_info?.head_image_url, remaining(data.head_image_info))}>
          {data.head_image_info?.head_image_url ? <img className="size-11 rounded-md object-cover" alt="当前头像" src={data.head_image_info.head_image_url} /> : '未设置'}
        </Row>
        {official ? <Row label="名称">{data.nickname || account.nick_name || '未设置'}</Row> :
          <Row label="名称" left={remaining(data.nickname_info)} action={button('名称', data.nickname, remaining(data.nickname_info))}>
            {data.nickname || '未设置'}
            {audit && <p className={audit.audit_stat === 2 ? 'text-bad' : 'text-muted'}>
              {audit.nickname} · {['', '审核中', '未通过', '已通过'][audit.audit_stat]} {audit.fail_reason}
            </p>}
            {data.audit_error && <p className="text-bad">名称审核状态未知（{data.audit_error}），请刷新后再修改名称。</p>}
            {!data.can_check_name && <p className="text-xs text-muted">检测名称需要微信认证权限（权限集 31）</p>}
            {unknownType && <p className="text-warn">无法确定主体类型，暂时无法选择改名材料。</p>}
          </Row>}
        <Row label="简介" period="本月" left={remaining(data.signature_info)} action={button('简介', data.signature_info?.signature, remaining(data.signature_info))}>
          {data.signature_info?.signature || '未设置'}
        </Row>
      </>}
      {!official && search.isPending && <p className="p-4 text-muted">正在读取搜索设置…</p>}
      {!official && search.isError && <ErrorBanner title="搜索设置读取失败" error={search.error} onRetry={() => void search.refetch()} />}
      {!official && search.isSuccess && <Search appid={appid} nickname={account.nick_name} searchable={search.data.searchable} />}
    </Card>
    {data && <Verification data={data} account={official ? account : undefined} />}
    {edit && <ProfileEditDialog {...edit} appid={appid} official={official} onClose={message => { setEdit(undefined); setNotice(message) }} />}
  </div>
}

function Search({ appid, nickname, searchable }: { appid: string; nickname: string; searchable: boolean }) {
  const [target, setTarget] = useState<boolean>()
  const save = useMPSetSearch(appid)
  const action = searchable ? '关闭微信搜索' : '开启微信搜索'
  return <Row label="微信搜索" action={<Button variant="outline" size="sm" onClick={() => {
    save.reset()
    setTarget(!searchable)
  }}>{action}</Button>}>
    {searchable ? '已开启' : '已关闭'}
    <Dialog open={target !== undefined} onOpenChange={() => setTarget(undefined)}>
      <DialogContent className="max-w-md" closeDisabled={save.isPending}>
        <DialogHeader>
          <DialogTitle>{target ? '开启' : '关闭'}微信搜索</DialogTitle>
          <DialogDescription>{nickname} <Mono>{appid}</Mono></DialogDescription>
        </DialogHeader>
        <DialogBody>
          {target ? '开启后，用户可以通过微信搜索找到这个小程序。' : '关闭后，用户将无法通过微信搜索找到这个小程序。'}
          {save.isError && <Alert tone="bad">{errorMessage(save.error)}</Alert>}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" disabled={save.isPending} onClick={() => setTarget(undefined)}>取消</Button>
          <Button disabled={save.isPending} onClick={() => target !== undefined && save.mutate(target, { onSuccess: () => setTarget(undefined) })}>
            {target ? '确认开启' : '确认关闭'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </Row>
}

function Verification({ data, account }: { data: MPProfile; account?: AuthorizerDetail }) {
  const verify = data.wx_verify_info
  const status = (flag?: boolean) => flag == null ? '—' : flag ? '已认证' : '未认证'
  const fields = account ? {
    微信号: account.alias,
    '原始 ID': account.user_name,
    主体名称: data.principal_name || account.principal_name,
    认证状态: verifyTypeLabel(account.verify_type),
  } : {
    主体名称: data.principal_name,
    主体类型: ['个人', '企业', '媒体', '政府', '其他组织'][data.principal_type ?? -1],
    实名状态: ['', '成功', '处理中', '失败'][data.realname_status ?? -1],
    资质认证: status(verify?.qualification_verify),
    名称认证: status(verify?.naming_verify),
    年审: verify?.annual_review == null ? '—' : verify.annual_review ? '需年审' : '无需年审',
  }
  return <Card>
    <CardHeader><CardTitle>主体与认证</CardTitle></CardHeader>
    <dl className="grid grid-cols-3 gap-4 border-t border-border p-4">
      {Object.entries(fields).map(([label, value]) => <div key={label} className="flex gap-4">
        <dt className="w-16 shrink-0 text-muted">{label}</dt><dd>{value || '—'}</dd>
      </div>)}
      {!account && (verify?.annual_review_begin_time || verify?.annual_review_end_time) ? <div className="col-span-3 flex gap-4">
        <dt className="w-16 text-muted">年审时间</dt>
        <dd><Mono>{formatUnixTime(verify.annual_review_begin_time ?? 0)} 至 {formatUnixTime(verify.annual_review_end_time ?? 0)}</Mono></dd>
      </div> : null}
    </dl>
  </Card>
}
