import { ArrowLeft, CloudUpload, FileCheck2, Plus, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Pagination } from '@/components/Pagination'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FilingFields } from '@/features/account/FilingFields'
import { errorMessage } from '@/lib/api'
import { ACCOUNT_TYPE_MINI } from '@/lib/enums'
import { formatTime } from '@/lib/format'
import { emptyForm, files, label, materialQuery, profiles, type Category, type Material, type Refs } from '@/lib/mpFiling'
import { fieldError, firstError, profileFields } from '@/lib/mpFilingFields'
import { useAddFilingMaterial, useFilingDictionaries, useFilingMaterial, useFilingMaterials } from '@/lib/queries'
import type { AuthorizerSummary } from '@/lib/types'

const categories = { subject: '主体资料', person: '负责人资料', file: '证明材料' }
const pageSize = 20
const gif = ['account_supplemental', 'qualification_other', 'auth_ident_material']

export function FileSlot({ slot, bound, onUpload, onPick, onRemove, invalid, combined }: {
  slot: string; bound?: boolean; onUpload: (file: File) => Promise<void>; onPick?: () => void; onRemove?: () => void; invalid?: boolean; combined?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const video = slot === 'promise_video'
  const allowGif = gif.includes(slot.split(':')[0]) && !combined
  const accept = video ? 'video/mp4' : 'image/jpeg,image/png' + (allowGif ? ',image/gif' : '')
  const tip = video ? 'MP4 视频' : 'JPG、PNG' + (allowGif ? '、GIF' : '') + '，最大 2 MB'
  async function send(file?: File) {
    if (!file || busy || input.current?.matches(':disabled')) return
    if (!file.size || !accept.split(',').includes(file.type) || !video && file.size > 2 * 1024 * 1024) {
      setError('请选择非空文件。' + tip)
      return
    }
    setBusy(true)
    setError('')
    try { await onUpload(file) } catch (cause) { setError(errorMessage(cause)) } finally { setBusy(false) }
  }
  return <div className="flex items-center gap-2 rounded-lg border border-dashed border-border-strong bg-raised px-4 py-3" data-invalid={!!invalid} onDragOver={e => e.preventDefault()}
    onDrop={e => { e.preventDefault(); void send(e.dataTransfer.files[0]) }}>
    <div className="text-muted">{bound ? <FileCheck2 /> : <CloudUpload />}</div>
    <div className="min-w-0 flex-1"><strong>{label(slot)}</strong>
      <div className="text-xs text-muted" role="status">{busy ? '正在上传并保存到资料库…' : bound ? '已入库 · 已关联材料' : '拖到这里或选择文件 · ' + tip}</div>
      {(error || invalid) && <span className="text-bad" role="alert">{error || '请提供这份材料'}</span>}
    </div>
    <input hidden ref={input} type="file" accept={accept} aria-label={label(slot)}
      onChange={e => { void send(e.target.files?.[0]); e.target.value = '' }} />
    <Button variant="outline" size="sm" disabled={busy} onClick={() => input.current?.click()}>{error ? '重新上传' : bound ? '更换' : '上传文件'}</Button>
    {onPick && <Button size="sm" variant="link" disabled={busy} onClick={onPick}>从资料库选择</Button>}
    {bound && onRemove && <Button size="sm" variant="ghost" disabled={busy} onClick={onRemove}>解除关联</Button>}
  </div>
}

export function MaterialList({ tid, category, slot, refs, choose, combined }: {
  tid: string; category: Category; slot?: string; refs?: Refs; choose?: (item: Material) => void; combined?: boolean
}) {
  const [offset, setOffset] = useState(0)
  const [q, setQuery] = useState('')
  const [match, setMatch] = useState(true)
  const [detail, setDetail] = useState<{ id: string; trigger: HTMLElement }>()
  const filter = slot ? materialQuery(slot, match ? refs ?? {} : {}) : { category }
  const canMatch = slot && refs && Object.keys(materialQuery(slot, refs)).some(k => k.endsWith('_id'))
  const list = useFilingMaterials(tid, { ...filter, q, page: offset / pageSize + 1, page_size: pageSize })
  return <div className="space-y-3">
    <div className="flex items-center gap-4">
      <form className="flex items-center gap-2" onSubmit={e => {
        e.preventDefault()
        setQuery(String(new FormData(e.currentTarget).get('name')).trim())
        setOffset(0)
      }}>
        <Input aria-label="搜索资料" name="name" type="search" placeholder="输入资料名称" className="w-64" />
        <Button variant="outline" type="submit">搜索</Button>
      </form>
      {canMatch && <label className="flex items-center gap-2"><input type="checkbox" checked={match}
        onChange={e => { setMatch(e.target.checked); setOffset(0) }} />仅当前关联的主体或负责人</label>}
    </div>
    {list.isPending ? <p>正在读取资料…</p> : list.isError ? <ErrorBanner error={list.error} onRetry={() => void list.refetch()} /> :
      <div className="rounded-lg border">
        <Table>
          <TableHeader><TableRow>
            {['序号', '资料名称', '资料类型', '更新时间', '操作'].map(t => <TableHead key={t}>{t}</TableHead>)}
          </TableRow></TableHeader>
          <TableBody>
            {list.data.items.map((m, i) => <TableRow key={m.id}>
              <TableCell>{offset + i + 1}</TableCell>
              <TableCell className="max-w-64 break-all">{m.name || '待清理的原件'}</TableCell>
              <TableCell>{label(m.purpose)}{m.state === 'deleting' && <span className="text-warn"> · 待清理</span>}</TableCell>
              <TableCell><Mono>{formatTime(m.updated_at)}</Mono></TableCell>
              <TableCell className="whitespace-nowrap">
                {m.state === 'active' && <Button size="sm" variant="link"
                  onClick={e => setDetail({ id: m.id, trigger: e.currentTarget })}>查看</Button>}
                {choose && <Button size="sm" variant="link" disabled={m.state !== 'active' || (combined && m.content_type === 'image/gif')}
                  onClick={() => choose(m)}>选择</Button>}
              </TableCell>
            </TableRow>)}
            {!list.data.items.length && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted">
              {q || choose ? '没有匹配的资料' : '还没有' + categories[category]}
            </TableCell></TableRow>}
          </TableBody>
        </Table>
        {list.data.total > pageSize && <Pagination total={list.data.total} limit={pageSize} offset={offset} onChange={setOffset} />}
      </div>}
    {detail && <MaterialDetail tid={tid} {...detail} close={() => setDetail(undefined)} />}
  </div>
}

function MaterialDetail({ tid, id, trigger, close }: { tid: string; id: string; trigger: HTMLElement; close: () => void }) {
  const detail = useFilingMaterial(tid, id)
  const [failed, setFailed] = useState(false)
  const m = detail.data
  return <Dialog open onOpenChange={open => { if (!open) close() }}>
    <DialogContent className="max-w-2xl" aria-describedby={undefined} onCloseAutoFocus={e => { e.preventDefault(); trigger.focus() }}>
      <DialogHeader><DialogTitle>资料详情</DialogTitle></DialogHeader>
      <DialogBody className="space-y-4 break-all">
        {detail.isError ? <ErrorBanner error={detail.error} onRetry={() => void detail.refetch()} /> :
          detail.isFetching || !m ? <p>正在读取资料…</p> : <>
            <p><strong>{m.name}</strong> · {label(m.purpose)} · <Mono>{formatTime(m.updated_at)}</Mono></p>
            {m.form && <dl className="grid grid-cols-2 gap-4">{profileFields(m.purpose, m.form, {}).map(field =>
              <div key={field.key}><dt className="text-xs text-muted">{field.title}</dt><dd>{field.value || '—'}</dd></div>)}</dl>}
            {m.url && !failed && (m.content_type === 'video/mp4'
              ? <video className="mx-auto max-h-[55vh]" src={m.url} controls onError={() => setFailed(true)} />
              : <img className="mx-auto max-h-[55vh]" src={m.url} referrerPolicy="no-referrer" alt={m.name} onError={() => setFailed(true)} />)}
            {failed && <Alert tone="bad">原件预览失败<Button variant="link" onClick={() => { setFailed(false); void detail.refetch() }}>重新获取</Button></Alert>}
          </>}
      </DialogBody>
    </DialogContent>
  </Dialog>
}

function AddMaterial({ category, tid, accounts, trigger, close }: {
  category: Category; tid: string; accounts: AuthorizerSummary[]; trigger: HTMLElement; close: () => void
}) {
  const [slot, setSlot] = useState({ subject: 'subject', person: 'contact', file: 'license' }[category])
  const controller = useRef(new AbortController())
  useEffect(() => {
    const c = new AbortController()
    controller.current = c
    return () => c.abort()
  }, [])
  const [appid, setAppid] = useState(accounts[0]?.appid ?? '')
  const [form, setForm] = useState(() => emptyForm())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [validate, setValidate] = useState(false)
  const area = useRef<HTMLDivElement>(null)
  const dictionary = slot === 'subject' || slot.endsWith('_principal')
  const { data, pending, failure } = useFilingDictionaries(tid, appid, dictionary && appid ?
    slot === 'subject' ? ['districts', 'subjects', 'certificates'] : ['subjects', 'certificates'] : [])
  const next = structuredClone(form)
  if (slot === 'legal_person') next.icp_subject.legal_person_info ??= {}
  const fields = category === 'file' ? [] : profileFields(slot, next, {}, appid ? data : undefined)
  const { upload, add } = useAddFilingMaterial(tid)
  async function save(file?: File) {
    if (fields.some(fieldError)) {
      setValidate(true)
      requestAnimationFrame(() => firstError(area.current))
      return
    }
    setBusy(true)
    setError('')
    const signal = controller.current.signal
    try {
      if (file) await upload({ slot, file, signal })
      else await add({ slot, form: next, signal })
      close()
    } catch (cause) { setError(errorMessage(cause)) } finally { setBusy(false) }
  }
  const selectClass = 'w-full rounded-md border border-border-strong bg-bg px-3 py-2'
  return <Dialog open onOpenChange={open => { if (!open && !busy) close() }}>
    <DialogContent aria-describedby={undefined} className="max-w-3xl" closeDisabled={busy}
      onCloseAutoFocus={e => { e.preventDefault(); trigger.focus() }}>
      <DialogHeader><DialogTitle>{category === 'file' ? '上传证明材料' : '新增' + categories[category]}</DialogTitle></DialogHeader>
      <DialogBody ref={area}>
        <fieldset className="space-y-4" disabled={busy}>
          {category !== 'subject' && <select className={selectClass} aria-label="资料类型" value={slot}
            onChange={e => { setSlot(e.target.value); setForm(emptyForm()); setValidate(false); setError('') }}>
            {Object.entries(category === 'file' ? files : profiles).filter(([v]) => v !== 'subject')
              .map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>}
          {dictionary && accounts.length > 0 && <select className={selectClass} aria-label="微信字典来源"
            value={appid} onChange={e => setAppid(e.target.value)}>
            {accounts.map(a => <option key={a.appid} value={a.appid}>从小程序读取微信选项 · {a.nick_name || a.appid}</option>)}
            <option value="">手填代码</option>
          </select>}
          {dictionary && !appid && <p>请按微信备案资料填写单位性质、证件类型及地区代码。也可由办理人在申请中从微信选项选择后自动入库。</p>}
          {failure && <ErrorBanner title="微信选项读取失败" error={failure.error} onRetry={() => void failure.refetch()} />}
          {pending && <p>正在读取微信选项…</p>}
          {category === 'file' ? <FileSlot key={slot} slot={slot} onUpload={save} /> :
            <FilingFields fields={fields} changed={() => setForm(next)} validate={validate} />}
          {error && <Alert tone="bad">{error}</Alert>}
        </fieldset>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={close} disabled={busy}>取消</Button>
        {category !== 'file' && <Button disabled={busy || pending || !!failure} onClick={() => void save()}>保存资料</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

export function TenantMaterials({ tid, accounts }: { tid: string; accounts: AuthorizerSummary[] }) {
  const [category, setCategory] = useState<Category>('file')
  const [add, setAdd] = useState<HTMLElement>()
  const [params] = useSearchParams()
  const mini = accounts.filter(a => a.account_type === ACCOUNT_TYPE_MINI)
  const account = mini.find(a => a.appid === params.get('appid'))
  return <div className="space-y-4 text-sm">
    <div className="flex items-center justify-between">
      <p className="text-muted">资料长期保存在当前工作空间，获授权的成员可查看和复用。仅客户可删除资料。</p>
      {account && <Button variant="link" asChild><Link to={'/customers/tenants/' + encodeURIComponent(tid) + '/authorizers/' + encodeURIComponent(account.appid) + '/filing'}>
        <ArrowLeft />返回{account.nick_name || account.appid}</Link></Button>}
    </div>
    <div className="flex items-center justify-between">
      <Tabs value={category} onValueChange={v => setCategory(v as Category)}>
        <TabsList aria-label="资料分类">{Object.entries(categories).map(([key, label]) =>
          <TabsTrigger key={key} value={key}>{label}</TabsTrigger>)}</TabsList>
      </Tabs>
      <Button onClick={e => setAdd(e.currentTarget)}>
        {category === 'file' ? <><Upload />上传材料</> : <><Plus />新增{categories[category]}</>}
      </Button>
    </div>
    <MaterialList key={category} tid={tid} category={category} />
    {add && <AddMaterial category={category} tid={tid} accounts={mini.filter(a => a.auth_status === 1)} trigger={add} close={() => setAdd(undefined)} />}
  </div>
}
