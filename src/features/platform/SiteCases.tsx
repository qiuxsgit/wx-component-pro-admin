import { zodResolver } from '@hookform/resolvers/zod'
import { ExternalLink, GripVertical, Plus, Upload, X } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { useForm } from 'react-hook-form'

import { ErrorBanner } from '@/components/ErrorBanner'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FieldError } from '@/features/setup/FieldError'
import { useOrderSiteCases, usePublishSiteCase, useSaveSiteCase, useSiteCases } from '@/lib/queries'
import type { SiteCase, SiteUpload } from '@/lib/types'

import { CaseGallery } from './CaseGallery'
import { caseSchema } from './settingsSchema'
import { useSiteImages, type DraftImage } from './siteImages'

function useDragOrder<T>(items: T[], apply: (next: T[]) => void, disabled: boolean) {
  const from = useRef<number | null>(null)
  const [over, setOver] = useState<number | null>(null)

  return (index: number) => ({
    draggable: !disabled && items.length > 1,
    'data-drop': over === index,
    onDragStart(e: DragEvent) {
      from.current = index
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', String(index))
    },
    onDragOver(e: DragEvent) {
      e.preventDefault()
      if (from.current !== null && index !== from.current) setOver(index)
    },
    onDragLeave() { setOver(null) },
    onDragEnd() { from.current = null; setOver(null) },
    onDrop(e: DragEvent) {
      e.preventDefault()
      setOver(null)
      const source = from.current
      from.current = null
      if (disabled || source === null || source === index) return
      const next = items.slice()
      next.splice(index, 0, ...next.splice(source, 1))
      apply(next)
    },
  })
}

function CaseEditor({ item, close }: { item: SiteCase | null; close: () => void }) {
  const save = useSaveSiteCase()
  const shots = useSiteImages('case_screenshot')
  const qr = useSiteImages('case_qrcode')
  const picInput = useRef<HTMLInputElement>(null)
  const qrInput = useRef<HTMLInputElement>(null)
  const [screenshots, setScreenshots] = useState<DraftImage[]>(item?.screenshots ?? [])
  const [code, setCode] = useState<DraftImage | null>(item?.qrcode ?? null)
  const { register, handleSubmit, formState: { errors, isSubmitting, isSubmitted } } = useForm({
    resolver: zodResolver(caseSchema),
    defaultValues: { name: item?.name ?? '', label: item?.label ?? '', description: item?.description ?? '' },
  })
  const busy = isSubmitting || shots.reading || qr.reading
  const draggable = useDragOrder(screenshots, setScreenshots, busy)

  return (
    <Dialog open onOpenChange={open => { if (!open && !busy) close() }}>
      <DialogContent className="w-[min(44rem,95vw)]" closeDisabled={busy}>
        <DialogHeader>
          <DialogTitle>{item ? '编辑案例' : '添加案例'}</DialogTitle>
          <DialogDescription>{item?.published ? '保存后同步更新公开站' : '保存后需上架才会展示'}</DialogDescription>
        </DialogHeader>
        <form className="flex min-h-0 flex-col" noValidate onSubmit={handleSubmit(async fields => {
          if (busy || !screenshots.length) return
          try {
            const uploads: SiteUpload[] = []
            for (const shot of screenshots) uploads.push(await shots.prepare(shot))
            const qrcode = code ? await qr.prepare(code) : null
            await save.mutateAsync({ id: item?.id, body: { ...fields, screenshots: uploads, qrcode } })
            close()
          } catch (reason) {
            shots.expire(reason)
            qr.expire(reason)
          }
        })}>
          <DialogBody>
            <fieldset className="space-y-4" disabled={busy}>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="case-name">案例名称</Label>
                  <Input id="case-name" placeholder="小程序名称" required aria-invalid={!!errors.name} {...register('name')} />
                  <FieldError message={errors.name?.message} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="case-label">展示标签</Label><span className="ml-2 text-xs text-faint">选填</span>
                  <Input id="case-label" placeholder="例如，自营小程序" aria-invalid={!!errors.label} {...register('label')} />
                  <FieldError message={errors.label?.message} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="case-description">案例简介</Label>
                <textarea id="case-description" rows={2} required placeholder="介绍这款小程序能帮用户做什么"
                  className="block w-full resize-y rounded-md border border-border-strong bg-bg px-3 py-2 text-sm placeholder:text-faint"
                  aria-invalid={!!errors.description} {...register('description')} />
                <FieldError message={errors.description?.message} />
              </div>
              <div>
                <span className="text-[13px] text-muted">界面截图</span>
                <span className="ml-3 text-xs text-faint">拖拽排序，前两张展示在首页，点击案例可查看全部</span>
                <div className="mt-2 flex flex-wrap gap-3">
                  {screenshots.map((shot, index) => (
                    <div key={'file_id' in shot ? shot.file_id : shot.url} {...draggable(index)}
                      className="relative w-24 cursor-grab rounded-lg border border-border-strong bg-raised p-1 data-[drop=true]:border-accent">
                      {shot.url ? <img src={shot.url} alt={`截图 ${index + 1}`} draggable={false}
                        className="h-36 w-full rounded-md object-cover object-top" /> : <span className="text-xs text-muted">无法预览</span>}
                      <span className="mt-1 block text-center text-xs text-muted">第 {index + 1} 张</span>
                      <button type="button" aria-label={`移除第 ${index + 1} 张截图`}
                        className="absolute top-1 right-1 rounded-full bg-surface p-1 text-fg hover:text-bad"
                        onClick={() => { shots.release(shot); setScreenshots(screenshots.filter(s => s !== shot)) }}>
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                  <input type="file" hidden multiple accept={shots.accept} ref={picInput} aria-label="选择界面截图"
                    onChange={e => {
                      void shots.choose(e.target.files, files => setScreenshots([...screenshots, ...files]))
                      e.target.value = ''
                    }} />
                  <button type="button" onClick={() => picInput.current?.click()}
                    className="flex min-h-40 w-24 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border-strong bg-raised text-[13px] text-muted hover:border-accent">
                    <Plus className="size-5" />添加截图
                  </button>
                </div>
                <p className="mt-2 text-xs text-muted">支持 PNG、JPEG 或 WebP，每张不超过 512 KB。</p>
                <FieldError message={shots.error || (isSubmitted && !screenshots.length ? '请添加至少一张截图' : '')} />
              </div>
              <div>
                <span className="text-[13px] text-muted">小程序码</span>
                <span className="ml-3 text-xs text-faint">选填，支持 512 KB 以内的 PNG 或 JPEG，上传后访客可以扫码体验</span>
                <div className="mt-2 flex items-center gap-2">
                  {code?.url && <img src={code.url} className="public-site-preview size-20 rounded-md bg-surface p-1 object-contain" alt="小程序码预览" />}
                  <input ref={qrInput} type="file" hidden accept={qr.accept} aria-label="选择小程序码"
                    onChange={e => {
                      void qr.choose(e.target.files, ([next]) => { qr.release(code); setCode(next) })
                      e.target.value = ''
                    }} />
                  <Button type="button" variant="outline" size="sm" onClick={() => qrInput.current?.click()}>
                    <Upload />{code ? '更换小程序码' : '上传小程序码'}
                  </Button>
                  {code && <Button type="button" variant="ghost" size="sm" onClick={() => { qr.release(code); setCode(null) }}>移除小程序码</Button>}
                </div>
                <FieldError message={qr.error} />
              </div>
              {save.isError && <ErrorBanner title="案例保存失败" error={save.error} />}
            </fieldset>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close} disabled={busy}>取消</Button>
            <Button type="submit" disabled={busy}>{isSubmitting ? '保存中…' : '保存案例'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function SiteCases({ origin }: { origin?: string }) {
  const list = useSiteCases()
  const publish = usePublishSiteCase()
  const order = useOrderSiteCases()
  const [editor, setEditor] = useState<SiteCase | null>()
  const [gallery, setGallery] = useState<{ item: SiteCase; trigger: HTMLButtonElement; tone: number }>()
  const items = list.data?.items ?? []
  const published = items.filter(item => item.published).length
  const busy = order.isPending || publish.isPending
  const draggable = useDragOrder(items, next => order.mutate(next.map(item => item.id)), busy)

  return (
    <section aria-labelledby="customer-cases">
      <div className="mb-4 flex items-center gap-3">
        <div className="mr-auto">
          <h2 id="customer-cases" className="text-sm font-semibold">客户案例</h2>
          <p className="mt-1 text-[13px] text-muted">拖拽调整展示顺序。公开站只展示已上架的案例。</p>
        </div>
        {origin && list.data && <Button asChild variant="outline" size="sm">
          <a href={origin + (published ? '/#cases' : '/')} target="_blank" rel="noopener noreferrer">
            {published ? '查看公开站效果' : '查看公开站首页'}<ExternalLink />
          </a>
        </Button>}
        <Button size="sm" disabled={busy} onClick={() => setEditor(null)}><Plus />添加案例</Button>
      </div>
      {list.isPending && <Skeleton className="h-48" />}
      {list.isError && <ErrorBanner title="案例列表加载失败" error={list.error} onRetry={() => void list.refetch()} />}
      {order.isError && <ErrorBanner title="案例排序保存失败" error={order.error} />}
      {publish.isError && <ErrorBanner title="展示状态更新失败" error={publish.error} />}
      {list.data && <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <Table className="min-w-[880px] text-[13px]">
          <TableHeader><TableRow>
            {['序号', '案例名称', '简介', '界面截图', '小程序码', '展示状态', '操作'].map(label =>
              <TableHead className="whitespace-nowrap" key={label}>{label}</TableHead>)}
          </TableRow></TableHeader>
          <TableBody>
            {items.map((item, index) => (
              <TableRow key={item.id} {...draggable(index)} className="data-[drop=true]:bg-raised">
                <TableCell className="w-16">
                  <span className="flex cursor-grab items-center gap-2 text-muted" title="拖拽调整展示顺序">
                    {index + 1}<GripVertical className="size-4 text-faint" />
                  </span>
                </TableCell>
                <TableCell className="w-1/6 break-all">
                  <strong className="font-semibold">{item.name}</strong>
                  <span className="mt-1 block text-xs text-muted">{item.label}</span>
                </TableCell>
                <TableCell><span className="line-clamp-3 break-all text-muted">{item.description}</span></TableCell>
                <TableCell>
                  <button className="flex items-center whitespace-nowrap text-xs text-muted" aria-label={`查看${item.name}截图`}
                    onClick={e => setGallery({ item, trigger: e.currentTarget, tone: index % 2 })}>
                    {item.screenshots.slice(0, 3).map(shot => shot.url && <img key={shot.file_id} src={shot.url} alt="" draggable={false}
                      className="-mr-2 h-12 w-7 rounded border border-surface object-cover object-top" />)}
                    <span className="ml-4">{item.screenshots.length} 张</span>
                  </button>
                </TableCell>
                <TableCell className="whitespace-nowrap">{item.qrcode ? '已上传' : '未上传'}</TableCell>
                <TableCell><StatusPill tone={item.published ? 'ok' : 'idle'} label={item.published ? '已上架' : '已下架'} /></TableCell>
                <TableCell className="w-40">
                  <div className="flex items-center gap-3 whitespace-nowrap text-accent">
                    <button disabled={busy} onClick={() => setEditor(item)}>编辑</button>
                    <button onClick={e => setGallery({ item, trigger: e.currentTarget, tone: index % 2 })}>预览</button>
                    <button disabled={busy} onClick={() => publish.mutate({ id: item.id, published: !item.published })}>
                      {item.published ? '下架' : '上架'}
                    </button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!items.length && <p className="py-10 text-center text-sm text-muted">暂无客户案例</p>}
        <p className="border-t border-border px-4 py-3 text-xs text-muted">共 {items.length} 个案例，已上架 {published} 个</p>
      </div>}
      {gallery && <CaseGallery {...gallery} close={() => setGallery(undefined)} />}
      {editor !== undefined && <CaseEditor item={editor} close={() => setEditor(undefined)} />}
    </section>
  )
}
