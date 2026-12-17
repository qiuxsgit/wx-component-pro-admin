import { useState } from 'react'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useCategories, useCategoryOptions, useChangeCategory, type Category } from '@/lib/categories'

type Edit = { action: 'add' } | { action: 'modify' | 'delete'; row: Category }
const key = (item: { first: number; second: number }) => `${item.first}-${item.second}`
const name = (item: { first_name: string; second_name: string }) => `${item.first_name} / ${item.second_name}`

export function CategoryEditor({ appid }: { appid: string }) {
  const { data, error, refetch, isFetching } = useCategories(appid)
  const [edit, setEdit] = useState<Edit>()
  const [notice, setNotice] = useState('')
  return <Card>
    <CardHeader className="flex items-center justify-between gap-3">
      <CardTitle>{data && `已设置 ${data.categories.length} / ${data.category_limit} 个 · 本周期剩余添加次数 ${data.quota} / ${data.limit}`}</CardTitle>
      <div className="flex gap-2">
        <Button variant="outline" disabled={isFetching} onClick={() => { setNotice(''); void refetch() }}>刷新</Button>
        <Button disabled={!data || data.quota <= 0 || data.categories.length >= data.category_limit}
          onClick={() => setEdit({ action: 'add' })}>添加类目</Button>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      {notice && <Alert tone="ok">{notice}</Alert>}
      {error && <ErrorBanner error={error} onRetry={() => void refetch()} />}
      {!data && !error && <Skeleton className="h-24" />}
      {data && <Table>
        <TableHeader><TableRow>{['序号', '服务类目', '审核状态', '驳回原因', '操作'].map(v => <TableHead key={v}>{v}</TableHead>)}</TableRow></TableHeader>
        <TableBody>
          {!data.categories.length && <TableRow><TableCell colSpan={5}>还没有设置服务类目</TableCell></TableRow>}
          {data.categories.map((row, index) => <TableRow key={key(row)}>
            <TableCell>{index + 1}</TableCell>
            <TableCell>{name(row)}</TableCell>
            <TableCell className={['text-muted', 'text-warn', 'text-bad', 'text-ok'][row.audit_status]}>
              {['未知', '审核中', '未通过', '已通过'][row.audit_status] || '未知'}
            </TableCell>
            <TableCell className="max-w-80 whitespace-normal">{row.audit_reason || '—'}</TableCell>
            <TableCell><div className="flex gap-2">
              {row.audit_status === 2 && <Button size="sm" variant="outline" onClick={() => setEdit({ action: 'modify', row })}>补充资质</Button>}
              {[2, 3].includes(row.audit_status) && <Button size="sm" variant="danger" onClick={() => setEdit({ action: 'delete', row })}>删除</Button>}
            </div></TableCell>
          </TableRow>)}
        </TableBody>
      </Table>}
      <Alert>设置主营类目需登录对应小程序的
        <a className="text-accent" href="https://mp.weixin.qq.com/" target="_blank" rel="noreferrer">微信公众平台</a>，在「设置 → 基本设置 → 服务类目」中选择已通过审核的类目。
      </Alert>
      {edit && data && <CategoryDialog appid={appid} edit={edit} rows={data.categories} close={() => setEdit(undefined)}
        saved={() => { setNotice(edit.action === 'delete' ? '类目已删除' : '已提交，请刷新查看微信审核结果'); setEdit(undefined) }} />}
    </CardContent>
  </Card>
}

function CategoryDialog({ appid, edit, rows, close, saved }: {
  appid: string; edit: Edit; rows: Category[]; close: () => void; saved: () => void
}) {
  const { action } = edit
  const deleting = action === 'delete'
  const options = useCategoryOptions(appid, !deleting)
  const save = useChangeCategory(appid)
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(action === 'add' ? '' : key(edit.row))
  const [files, setFiles] = useState<Record<string, File | undefined>>({})
  const [custom, setCustom] = useState('')
  const item = options.data?.find(v => key(v) === selected)
  const pair = action === 'add' ? item : edit.row
  const required = item?.sensitive || action === 'modify' || Boolean(item?.groups.length)
  const manual = required && !item?.groups.length
  const ready = !required || (Object.values(files).some(Boolean) && (!manual || custom.trim() !== ''))
  const available = options.data?.filter(v => !rows.some(row => key(row) === key(v)) && name(v).includes(search.trim()))
  return <Dialog open onOpenChange={open => { if (!open && !save.isPending) close() }}>
    <DialogContent closeDisabled={save.isPending}>
      <DialogHeader>
        <DialogTitle>{{ add: '添加类目', modify: '补充资质', delete: '删除类目' }[action]}</DialogTitle>
        <DialogDescription>{pair ? name(pair) : '请选择与小程序实际提供的服务相符的类目。'}</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        {deleting ? <Alert tone="warn">删除后无法再以此类目提交代码审核。重新添加会占用添加次数。</Alert> :
          options.error ? <ErrorBanner error={options.error} onRetry={() => void options.refetch()} /> :
          !options.data ? <Skeleton className="h-16" /> :
          <fieldset disabled={save.isPending} className="space-y-3 text-sm">
            {action === 'add' ? <>
              <Input type="search" aria-label="搜索类目" placeholder="搜索一级或二级类目" value={search}
                onChange={e => { setSearch(e.target.value); setSelected(''); setFiles({}); setCustom(''); save.reset() }} />
              <select aria-label="服务类目" className="w-full rounded-md border border-border-strong bg-bg p-2"
              value={selected} onChange={e => { setSelected(e.target.value); setFiles({}); setCustom(''); save.reset() }}>
              <option value="">{available?.length ? '请选择服务类目' : '没有可添加的匹配类目'}</option>
              {available?.map(v => <option key={key(v)} value={key(v)}>{name(v)}</option>)}
            </select></> : <Alert tone="warn">{item ? edit.row.audit_reason : '当前主体已无法选择此类目，请前往微信公众平台核对。'}</Alert>}
            {item && <div key={selected} className="space-y-3">
              {item.remark && <p>{item.remark}</p>}
              {!required ? <p>该类目无需提交资质。</p> : <>
                <p className="text-muted">请按微信要求上传对应资质，每张不超过 2 MB，支持 JPG、PNG、GIF。</p>
                {manual && <label>资质名称<Input value={custom} onChange={e => setCustom(e.target.value)} /></label>}
                {(manual ? [[{ name: '资质图片', url: '' }]] : item.groups).map((group, index) => <div key={index} className="space-y-2">
                  {item.groups.length > 1 && <h4>资质组 {index + 1}</h4>}
                  {group.map(doc => <div key={doc.name}>
                    {doc.name} {/^https?:\/\//.test(doc.url) && <a className="text-accent" href={doc.url} target="_blank" rel="noreferrer">查看示例</a>}
                    <Input aria-label={doc.name} type="file" accept="image/jpeg,image/png,image/gif"
                      onChange={e => setFiles({ ...files, [doc.name]: e.target.files?.[0] })} />
                  </div>)}
                </div>)}
              </>}
            </div>}
          </fieldset>}
        {save.error && <ErrorBanner title="操作失败" error={save.error} />}
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" disabled={save.isPending} onClick={close}>取消</Button>
        <Button variant={deleting ? 'danger' : 'default'} disabled={save.isPending || (!deleting && (!item || !ready || !!options.error))}
          onClick={() => pair && save.mutate({ action, pair, files: manual ? { [custom.trim()]: files['资质图片'] } : files }, { onSuccess: saved })}>
          {save.isPending ? '提交中…' : deleting ? '删除类目' : '提交审核'}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
