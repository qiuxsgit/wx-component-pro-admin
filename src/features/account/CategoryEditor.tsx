import { useState } from 'react'
import { ChevronRight, CircleAlert, ExternalLink } from 'lucide-react'
import { CertificateUpload } from './CertificateUpload'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useCategories, useCategoryOptions, useChangeCategory, type Category } from '@/lib/categories'

type Edit = { action: 'add'; previous?: Category } | { action: 'modify' | 'delete'; row: Category }
type CategoryPair = Pick<Category, 'first' | 'second' | 'first_name' | 'second_name'>
const key = (item: CategoryPair) => `${item.first}-${item.second}`
const name = (item: CategoryPair) => `${item.first_name} / ${item.second_name}`

export function CategoryEditor({ appid }: { appid: string }) {
  const { data, error, refetch, isFetching } = useCategories(appid)
  const [edit, setEdit] = useState<Edit>()
  const [notice, setNotice] = useState('')
  const full = data && (data.quota <= 0 || data.categories.length >= data.category_limit)
  return <Card>
    <CardHeader className="flex items-center justify-between gap-3">
      <CardTitle>{data && `已设置 ${data.categories.length} / ${data.category_limit} 个 · 本周期剩余添加次数 ${data.quota} / ${data.limit}`}</CardTitle>
      <div className="flex gap-2">
        <Button variant="outline" disabled={isFetching} onClick={() => { setNotice(''); void refetch() }}>刷新</Button>
        <Button disabled={!data || full}
          onClick={() => setEdit({ action: 'add' })}>添加类目</Button>
      </div>
    </CardHeader>
    <CardContent className="space-y-4">
      {full && <Alert tone="warn">{data.quota <= 0 ? '本周期添加次数已用完，暂时无法添加或更换类目。' : '已达到类目数量上限，添加或更换前请先清理不再使用的类目。'}</Alert>}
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
              {[2, 3].includes(row.audit_status) && <Button size="sm" variant="outline" disabled={full} onClick={() => setEdit({ action: 'add', previous: row })}>更换类目</Button>}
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
  const previous = action === 'add' ? edit.previous : undefined
  const options = useCategoryOptions(appid, !deleting)
  const save = useChangeCategory(appid)
  const [selected, setSelected] = useState(action === 'add' ? '' : key(edit.row))
  const [files, setFiles] = useState<Record<string, File | undefined>>({})
  const [custom, setCustom] = useState('')
  const item = options.data?.find(v => key(v) === selected)
  const pair = action === 'add' ? item : edit.row
  const required = item?.sensitive || action === 'modify' || Boolean(item?.groups.length)
  const manual = required && !item?.groups.length
  const ready = !required || (Object.values(files).some(Boolean) && (!manual || custom.trim() !== ''))
  return <Dialog open onOpenChange={open => { if (!open && !save.isPending) close() }}>
    <DialogContent className={deleting ? 'w-[28rem]' : 'w-[42rem]'} closeDisabled={save.isPending}>
      <DialogHeader>
        <DialogTitle className="text-base">{{ add: previous ? '更换类目' : '添加类目', modify: '补充资质', delete: '删除类目' }[action]}</DialogTitle>
        <DialogDescription>{pair ? name(pair) : '请选择与小程序实际提供的服务相符的类目。'}</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-4">
        {deleting ? <Alert tone="warn">删除后无法再以此类目提交代码审核。重新添加会占用添加次数。</Alert> :
          options.error ? <ErrorBanner error={options.error} onRetry={() => void options.refetch()} /> :
          !options.data ? <Skeleton className="h-16" /> :
          <fieldset disabled={save.isPending} className="space-y-3 text-sm">
            {action === 'add' ? <>
              {previous && <Alert>当前为「{name(previous)}」。提交新类目会占用一次添加额度。原类目会保留，待新类目审核通过后可手动删除。</Alert>}
              <CategoryTree items={options.data.filter(v => !rows.some(row => key(row) === key(v)))}
                selected={selected} onSelect={value => { setSelected(value); setFiles({}); setCustom(''); save.reset() }} />
            </> : <Alert tone="warn" className="flex items-start gap-2.5">
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              <div><p className="font-medium">审核未通过</p>
                <p className="mt-0.5">{item ? edit.row.audit_reason || '请检查资质材料并重新提交。' : '当前主体已无法选择此类目，请前往微信公众平台核对。'}</p>
              </div>
            </Alert>}
            {item && <div key={selected} className="space-y-3">
              {item.remark && <p>{item.remark}</p>}
              {!required ? <p>该类目无需提交资质。</p> : <>
                <div className="flex items-center justify-between pt-1">
                  <h3 className="font-semibold">资质材料</h3>
                  <span className="text-xs text-muted">JPG、PNG、GIF · 每张不超过 2 MB</span>
                </div>
                {manual && <label>资质名称<Input value={custom} onChange={e => setCustom(e.target.value)} /></label>}
                {(manual ? [[{ name: '资质图片', url: '' }]] : item.groups).map((group, index) => <div key={index} className="space-y-3">
                  {group.map(doc => <div key={doc.name} className="space-y-2">
                    <div className="flex items-start gap-2">
                      {item.groups.length > 1 && <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 text-xs text-muted">第 {index + 1} 组</span>}
                      <span className="flex-1 leading-5">{doc.name}</span>
                      {/^https?:\/\//.test(doc.url) && <a className="inline-flex shrink-0 items-center gap-1 text-[13px] text-accent hover:underline" href={doc.url} target="_blank" rel="noreferrer">
                        查看示例<ExternalLink className="size-3.5" />
                      </a>}
                    </div>
                    <CertificateUpload name={doc.name} file={files[doc.name]}
                      onChange={file => { setFiles(current => ({ ...current, [doc.name]: file })); save.reset() }} />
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
          {save.isPending ? '提交中…' : deleting ? '删除类目' : previous ? '提交新类目' : '提交审核'}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

function CategoryTree({ items, selected, onSelect }: {
  items: CategoryPair[]; selected: string; onSelect: (value: string) => void
}) {
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<Record<number, boolean>>({})
  const query = search.trim()
  const groups = new Map<number, CategoryPair[]>()
  for (const item of items) {
    if (!name(item).includes(query)) continue
    const group = groups.get(item.first)
    if (group) group.push(item)
    else groups.set(item.first, [item])
  }

  return <>
    <Input type="search" aria-label="搜索类目" placeholder="搜索一级或二级类目" value={search}
      onChange={e => { setSearch(e.target.value); setExpanded({}); onSelect('') }} />
    <div key={query} role="group" aria-label="服务类目" className="max-h-64 divide-y overflow-y-auto rounded-md border border-border-strong">
      {!groups.size && <p className="p-4 text-center text-muted">没有可添加的匹配类目</p>}
      {Array.from(groups, ([first, children]) => {
        const open = expanded[first] ?? Boolean(query)
        const title = children[0].first_name
        return <div key={first}>
          <button type="button" aria-expanded={open} onClick={() => setExpanded({ ...expanded, [first]: !open })}
            className="flex w-full items-center gap-2 px-3 py-2 font-medium hover:bg-raised focus-visible:-outline-offset-2">
            <ChevronRight className={`size-4 text-muted ${open ? 'rotate-90' : ''}`} />
            {title}
            <span aria-hidden="true" className="ml-auto text-xs text-muted">{children.length}</span>
          </button>
          {open && <div role="group" aria-label={title} className="mb-1 ml-5 border-l pl-2 pr-1">
            {children.map(child => <label key={key(child)}
              className="flex cursor-pointer items-center gap-2 rounded px-2 py-2 hover:bg-raised has-checked:bg-accent/10 has-checked:text-accent">
              <input type="radio" name="category" className="size-4 accent-accent" value={key(child)}
                checked={selected === key(child)} onChange={e => onSelect(e.target.value)} />
              {child.second_name}
            </label>)}
          </div>}
        </div>
      })}
    </div>
  </>
}
