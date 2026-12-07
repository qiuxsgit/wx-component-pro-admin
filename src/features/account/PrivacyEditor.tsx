import { useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { formatUnixTime } from '@/lib/format'
import { useMPPrivacy, useMPSetPrivacy, useMPUploadPrivacyFile } from '@/lib/queries'
import type { PrivacyOwnerSetting, PrivacySetting, PrivacyVersion } from '@/lib/types'
import { cn } from '@/lib/utils'

const contacts = [
  { key: 'contact_email', label: '联系邮箱', type: 'email' },
  { key: 'contact_phone', label: '联系电话', type: 'tel' },
  { key: 'contact_qq', label: '联系 QQ' },
  { key: 'contact_weixin', label: '联系微信' },
] as const

const policies = [
  { key: 'notice_method', label: '通知方式' },
  { key: 'store_expire_timestamp', label: '保存期限', placeholder: '例如 30天', optional: true },
] as const

const ownerFields: { key: keyof PrivacyOwnerSetting; label: string; type?: string; placeholder?: string; optional?: boolean }[] = [
  ...contacts, ...policies,
]

const customOption = '__custom__'
type PrivacyRow = { id: number; key: string; text: string; custom: boolean }

function privacyLabels(data: PrivacySetting) {
  const labels = new Map((data.privacy_desc ?? []).map(({ privacy_key, privacy_desc }) => [privacy_key, privacy_desc]))
  for (const key of data.privacy_list) {
    if (!labels.has(key)) {
      labels.set(key, data.setting_list.find((item) => item.privacy_key === key)?.privacy_label || key)
    }
  }
  return labels
}

function missingDescriptions(data: PrivacySetting) {
  return data.privacy_list.filter((key) => !data.setting_list.some((item) =>
    item.privacy_key === key && item.privacy_text.trim(),
  ))
}

function hasPrivacySetting(data: PrivacySetting) {
  return data.update_time > 0 || data.setting_list.length > 0
    || Object.values(data.owner_setting).some((value) => value.trim() !== '')
}

function PrivacyDialog({
  appid, data, onSaved,
}: { appid: string; data: PrivacySetting; onSaved: () => void }) {
  const save = useMPSetPrivacy(appid)
  const upload = useMPUploadPrivacyFile(appid)
  const busy = save.isPending || upload.isPending
  const labels = privacyLabels(data)
  const detected = new Set(data.privacy_list)
  const [owner, setOwner] = useState(() => ({ ...data.owner_setting }))
  const fileInput = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [uploadedID, setUploadedID] = useState('')
  const fileInvalid = file && (!/\.txt$/i.test(file.name) || file.size === 0 || file.size > 100 * 1024)
  const [editingItems, setEditingItems] = useState(false)
  const [rows, setRows] = useState<PrivacyRow[]>(() => [
    ...data.setting_list.map((item, id) => ({
      id, key: item.privacy_key, text: item.privacy_text, custom: !labels.has(item.privacy_key),
    })),
    ...data.privacy_list
      .filter((key) => !data.setting_list.some((item) => item.privacy_key === key))
      .map((key, index) => ({ id: data.setting_list.length + index, key, text: '', custom: false })),
  ])
  const nextId = useRef(rows.length)
  const [error, setError] = useState('')
  const missing = editingItems
    ? data.privacy_list.filter((key) => !rows.some((row) => row.key === key && row.text.trim()))
    : missingDescriptions(data)

  function update(id: number, value: Partial<PrivacyRow>) {
    setRows((rows) => rows.map((row) => row.id === id ? { ...row, ...value } : row))
  }

  function selectFile(next?: File) {
    setFile(next)
    setUploadedID('')
    upload.reset()
    save.reset()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || fileInvalid) return
    setError('')
    if (!contacts.some(({ key }) => owner[key]?.trim())) {
      setError('请至少填写一种开发者联系方式。')
      event.currentTarget.querySelector<HTMLInputElement>('#privacy-contact_email')?.focus()
      return
    }
    const period = (owner.store_expire_timestamp ?? '').trim()
    if (period && !/^[1-9]\d*天$/.test(period)) {
      setError('保存期限请填写正整数天数，例如 30天，或留空。')
      event.currentTarget.querySelector<HTMLInputElement>('#privacy-store_expire_timestamp')?.focus()
      return
    }
    const items = editingItems ? rows.map(({ key, text }) => ({
      privacy_key: key.trim(), privacy_text: text.trim(),
    })) : null
    if (items?.some(({ privacy_key, privacy_text }) => !privacy_key || !privacy_text)) {
      setError('请填写每条信息类型的名称和收集用途。')
      return
    }
    if (items && new Set(items.map(({ privacy_key }) => privacy_key)).size !== items.length) {
      setError('同一信息类型只能添加一次。')
      return
    }
    const savePrivacy = (mediaID: string) => save.mutate({
      owner_setting: { ...owner, store_expire_timestamp: period, ext_file_media_id: mediaID },
      setting_list: items,
    }, { onSuccess: onSaved })
    if (file && !uploadedID) {
      upload.mutate(file, { onSuccess: ({ ext_file_media_id }) => {
        setUploadedID(ext_file_media_id)
        savePrivacy(ext_file_media_id)
      } })
    } else {
      savePrivacy(uploadedID || owner.ext_file_media_id || '')
    }
  }

  return (
    <DialogContent className="w-[min(860px,calc(100vw-2rem))]" closeDisabled={busy}>
      <DialogHeader>
        <DialogTitle>编辑隐私保护指引</DialogTitle>
        <DialogDescription>修改开发版指引，提交审核并发布后可在现网生效。</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <form className="space-y-5" id="privacy-edit-form" onSubmit={submit}>
          <fieldset className="space-y-5" disabled={busy}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {ownerFields.map(({ key, label, type, optional, placeholder }) => (
                <div key={key} className="space-y-1.5">
                  <Label htmlFor={'privacy-' + key}>{label}{optional ? '（选填）' : ''}</Label>
                  <Input
                    id={'privacy-' + key}
                    type={type}
                    placeholder={placeholder}
                    value={owner[key] ?? ''}
                    required={key === 'notice_method'}
                    onChange={(event) => setOwner({ ...owner, [key]: event.target.value })}
                  />
                </div>
              ))}
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="privacy-file">补充文件（选填）</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input ref={fileInput} id="privacy-file" type="file" accept=".txt"
                    className="w-full max-w-md file:mr-3 file:border-0 file:bg-transparent file:font-medium file:text-accent"
                    aria-invalid={Boolean(fileInvalid)} aria-describedby="privacy-file-help"
                    onChange={(event) => selectFile(event.target.files?.[0])} />
                  {file ? <Button type="button" variant="outline" onClick={() => {
                    if (fileInput.current) fileInput.current.value = ''
                    selectFile()
                  }}>撤销选择</Button> : owner.ext_file_media_id && (
                    <Button type="button" variant="outline" onClick={() => setOwner({ ...owner, ext_file_media_id: '' })}>移除补充文件</Button>
                  )}
                </div>
                <p className={cn('text-xs', fileInvalid ? 'text-bad' : 'text-muted')} id="privacy-file-help">
                  {fileInvalid ? '请选择非空且不超过 100 KB 的 TXT 文件。' : '仅支持 TXT 文件，最多 100 KB。'}
                </p>
                <p className="text-xs text-muted" role="status">
                  {file ? (uploadedID ? '补充文件已上传，待保存指引' : null)
                    : owner.ext_file_media_id ? '已添加补充文件'
                      : data.owner_setting.ext_file_media_id ? '保存后移除现有补充文件' : null}
                </p>
              </div>
            </div>
            <section className="space-y-2 border-t border-border pt-4">
              <h3 className="text-sm font-semibold">隐私条目</h3>
              <Label className="flex w-fit items-center gap-2">
                <input className="size-4 accent-accent" type="checkbox" checked={editingItems}
                  onChange={(event) => setEditingItems(event.target.checked)} />
                编辑隐私条目
              </Label>
              <p className="text-xs text-muted">
                {editingItems ? '保存后将替换微信开发版指引中的隐私条目。' : '本次保存会保留现有隐私条目。'}
              </p>
              {missing.length > 0 && <p className="text-xs text-warn">
                微信检测到以下类型还需要说明用途：{missing.map((key) => labels.get(key) ?? key).join('、')}。
              </p>}
              {editingItems && <>
                <div className="space-y-2">
                  {rows.map((row, index) => {
                    const locked = !row.custom && detected.has(row.key)
                    const number = index + 1
                    return (
                      <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] items-center gap-2 sm:grid-cols-[minmax(0,0.95fr)_minmax(0,1.2fr)_minmax(0,2.15fr)]">
                        <select
                          aria-label={`第 ${number} 项信息类型`}
                          value={row.custom ? customOption : row.key}
                          disabled={locked}
                          required
                          onChange={(event) => update(row.id, {
                            key: event.target.value === customOption ? '' : event.target.value,
                            custom: event.target.value === customOption,
                          })}
                          className="h-9 w-full rounded-md border border-border-strong bg-bg px-2 text-sm text-fg focus-visible:outline-2 focus-visible:outline-accent">
                          <option value="">选择信息类型</option>
                          {[...labels.entries()].map(([key, label]) => (
                            <option key={key} value={key} disabled={key !== row.key && rows.some((item) => !item.custom && item.key === key)}>{label}</option>
                          ))}
                          <option value={customOption}>自定义信息类型</option>
                        </select>
                        {row.custom && <Input
                          aria-label={`第 ${number} 项自定义名称`} placeholder="填写自定义名称" value={row.key}
                          required onChange={(event) => update(row.id, { key: event.target.value })}
                        />}
                        <div className={cn('flex min-w-0 gap-2', row.custom ? 'col-span-2 sm:col-span-1' : 'sm:col-span-2')}>
                          <Input aria-label={`第 ${number} 项用途说明`} placeholder="填写收集用途" value={row.text}
                            required onChange={(event) => update(row.id, { text: event.target.value })} />
                          <Button type="button" variant="outline" disabled={locked}
                            onClick={() => setRows((rows) => rows.filter(({ id }) => id !== row.id))}>移除</Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => {
                  const id = nextId.current++
                  setRows((rows) => [...rows, { id, key: '', text: '', custom: false }])
                }}>添加条目</Button>
              </>}
            </section>
          </fieldset>
          {error && <Alert tone="bad">{error}</Alert>}
          {upload.isError && <ErrorBanner title="补充文件上传失败" error={upload.error} />}
          {save.isError && <ErrorBanner title="保存隐私指引失败" error={save.error} />}
        </form>
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild><Button variant="outline" disabled={busy}>取消</Button></DialogClose>
        <Button type="submit" form="privacy-edit-form" disabled={busy || Boolean(fileInvalid)}>
          {upload.isPending ? '上传补充文件中…' : save.isPending ? '保存中…' : '保存隐私指引'}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

export function PrivacyEditor({ appid }: { appid: string }) {
  const { search } = useLocation()
  const [version, setVersion] = useState<PrivacyVersion>(1)
  const development = version === 2
  const query = useMPPrivacy(appid, version)
  const [open, setOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  const data = query.data
  const labels = data && privacyLabels(data)
  const missing = data && development ? missingDescriptions(data) : []
  const configured = data && hasPrivacySetting(data)
  const missingCode = data && development && data.code_exist === 0
  const checkAgain = () => void query.refetch()

  return (
    <Tabs value={String(version)} onValueChange={(value) => setVersion(value === '1' ? 1 : 2)}>
      <TabsList aria-label="隐私指引版本" className="w-fit gap-0.5 rounded-md border-0 bg-raised p-0.5">
        <TabsTrigger value="1" className="mb-0 rounded-md border-0 py-1.5 data-[state=active]:bg-surface">现网版</TabsTrigger>
        <TabsTrigger value="2" className="mb-0 rounded-md border-0 py-1.5 data-[state=active]:bg-surface">开发版</TabsTrigger>
      </TabsList>
      <TabsContent value={String(version)} className="space-y-4 pt-3">
        <Dialog open={open} onOpenChange={setOpen}>
          <Card>
            <CardHeader className="flex-row items-start justify-between gap-3">
              <div className="space-y-1">
                <CardTitle>指引设置</CardTitle>
                <CardDescription>
                  {development ? '开发版指引随小程序代码提审，发布后可在正式版生效。' : '正式版小程序用户可见的指引。'}
                </CardDescription>
              </div>
              <div className="flex items-center gap-3">
                {data && data.update_time > 0 && (
                  <span className="text-xs text-muted">微信更新时间 {formatUnixTime(data.update_time)}</span>
                )}
                {development && data && (
                  <DialogTrigger asChild>
                    <Button variant="outline" size="sm">编辑开发版指引</Button>
                  </DialogTrigger>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {query.isPending && <Skeleton className="h-40 w-full" />}
              {query.isError && <ErrorBanner title="隐私指引加载失败" error={query.error} onRetry={checkAgain} />}
              {development && saved && data && (configured
                ? <Alert tone="ok" role="status">开发版隐私指引已保存。</Alert>
                : <Alert tone="warn" role="status" className="flex items-center justify-between gap-3">
                    <span>微信暂未返回本次提交的开发版指引</span>
                    <Button variant="outline" size="sm" onClick={checkAgain} disabled={query.isFetching}>重新查询</Button>
                  </Alert>)}
              {data && !configured && (
                <div className="space-y-2 rounded-md border border-dashed border-border-strong p-4 text-[13px]">
                  <h3 className="font-semibold">暂无{development ? '开发版' : '现网版'}指引</h3>
                  {missingCode && <>
                    <p className="text-muted">微信尚未检测到通过服务商上传的开发版代码。</p>
                    <Button asChild variant="outline" size="sm">
                      <Link to={{ pathname: '../versions', search }}>前往版本与发布</Link>
                    </Button>
                  </>}
                </div>
              )}
              {data && configured && <div className="grid grid-cols-2 gap-4">
                {[{ title: '开发者联系方式', fields: contacts }, { title: '通知与保存', fields: policies }].map(({ title, fields }) => (
                  <div key={title} className="space-y-2">
                    <h3 className="text-sm font-medium">{title}</h3>
                    <dl className="space-y-2 text-[13px]">
                      {fields.map(({ key, label }) => (
                        <div key={key} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2">
                          <dt className="text-muted">{label}</dt>
                          <dd className="break-all">{data.owner_setting[key] || '未填写'}</dd>
                        </div>
                      ))}
                      {fields === policies && <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2">
                        <dt className="text-muted">补充文件</dt>
                        <dd>{data.owner_setting.ext_file_media_id ? '已添加' : '未添加'}</dd>
                      </div>}
                    </dl>
                  </div>
                ))}
              </div>}
            </CardContent>
          </Card>
          {data && (configured || missing.length > 0) && (
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>隐私条目</CardTitle>
                {data.setting_list.length > 0 && <span className="text-xs text-muted">{data.setting_list.length} 项</span>}
              </CardHeader>
              <CardContent className="space-y-3">
                {missing.length > 0 && (
                  <Alert tone="warn">微信检测到以下类型尚未填写用途：{missing.map((key) => labels?.get(key) ?? key).join('、')}。</Alert>
                )}
                {data.setting_list.length ? (
                  <Table>
                    <TableHeader><TableRow><TableHead className="w-1/3">信息类型</TableHead><TableHead>用途说明</TableHead></TableRow></TableHeader>
                    <TableBody>{data.setting_list.map((item) => (
                      <TableRow key={item.privacy_key}>
                        <TableCell className="whitespace-normal">{labels?.get(item.privacy_key) || item.privacy_label || item.privacy_key}</TableCell>
                        <TableCell className="whitespace-normal">{item.privacy_text || '待填写'}</TableCell>
                      </TableRow>
                    ))}</TableBody>
                  </Table>
                ) : <p className="text-sm text-muted">无隐私条目</p>}
              </CardContent>
            </Card>
          )}
          {development && open && data && <PrivacyDialog appid={appid} data={data} onSaved={() => {
            setSaved(true)
            setOpen(false)
          }} />}
        </Dialog>
      </TabsContent>
    </Tabs>
  )
}
