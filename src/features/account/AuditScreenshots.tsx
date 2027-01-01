import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { errorMessage } from '@/lib/api'
import { useMPAuditScreenshots } from '@/lib/queries'
import type { MPAuditScreenshot } from '@/lib/types'

interface ScreenshotProps {
  /** 管理端账号路径的唯一变量是 AppID。 */
  base: string
  versionId: string
  auditId: string
  count: number
  collapsible?: boolean
}

export function AuditScreenshots(props: ScreenshotProps) {
  const { base, versionId, auditId, count } = props
  if (!base || !versionId || !auditId || auditId === '0' || !count) return null
  return <Feedback key={`${base}:${versionId}:${auditId}`} {...props} />
}

function Feedback(props: ScreenshotProps) {
  const [open, setOpen] = useState(!props.collapsible)
  const title = `审核截图（${props.count}）`
  return (
    <div className="mt-1 text-xs text-muted">
      {props.collapsible ? (
        <Button variant="link" size="sm" className="h-auto px-0" aria-expanded={open} onClick={() => setOpen(!open)}>
          {title}
        </Button>
      ) : title}
      {open && <Gallery {...props} />}
    </div>
  )
}

type Renewal = 'loading' | 'renewed' | 'broken' | 'retrying'
type ImageKind = 'thumbnail' | 'preview'

/** 轮询可能每次都返回新签名；仅显式续签时重挂图片，避免中断加载。 */
function ScreenshotImage({ src, alt, ...props }: ComponentProps<'img'>) {
  const [source] = useState(src)
  return <img {...props} src={source} alt={alt} referrerPolicy="no-referrer" />
}

function Gallery({ base, versionId, auditId }: ScreenshotProps) {
  const [expired, setExpired] = useState(false)
  const { query, write, download } = useMPAuditScreenshots(base, versionId, auditId, expired)
  const { mutate } = write
  const { data, refetch } = query
  const [selected, select] = useState<number>()
  const openPreview = useRef<number | undefined>(undefined)
  useLayoutEffect(() => { openPreview.current = selected }, [selected])
  const [renewals, setRenewals] = useState<Record<number, Renewal>>({})
  const [generation, setGeneration] = useState<Record<number, number>>({})
  const unconfirmedLoads = useRef(new Map<number, Set<ImageKind>>())
  const renewing = useRef<ReturnType<typeof refetch> | null>(null)
  const [round, setRound] = useState(0)
  const request = useRef<AbortController | null>(null)
  const denied = data === null
  const items = write.isSuccess || write.variables?.position ? data?.items : undefined
  const pending = items?.some(item => item.status === 'pending')

  useEffect(() => {
    if (denied) return
    request.current = new AbortController()
    mutate({ signal: request.current.signal })
    return () => request.current?.abort()
  }, [denied, mutate])

  // 轮询、图片续签均不能延长这一轮的等待上限。
  const waiting = !denied && (write.isPending || write.isIdle || !!pending)
  useEffect(() => {
    if (!waiting) return
    const stop = setTimeout(() => {
      request.current?.abort()
      setExpired(true)
    }, 30_000)
    return () => clearTimeout(stop)
  }, [waiting, round])

  function restart(position?: number) {
    setExpired(false)
    setRound(value => value + 1)
    if (position || !items) {
      request.current?.abort()
      request.current = new AbortController()
      mutate({ position, signal: request.current.signal })
    } else {
      void refetch()
    }
  }

  function mark(position: number, state: Renewal) {
    setRenewals(prev => ({ ...prev, [position]: state }))
    if (state === 'broken') select(current => current === position ? undefined : current)
  }

  async function renew(position: number, kind?: ImageKind) {
    if (renewals[position] === 'loading') return
    // 仅限制上次续签时已展示且尚未加载成功的入口，不拦截后来首次打开的预览。
    if (kind && renewals[position] === 'renewed' && unconfirmedLoads.current.get(position)?.has(kind)) {
      return mark(position, 'broken')
    }
    mark(position, renewals[position] === 'broken' ? 'retrying' : 'loading')
    // 同一帧多张缩略图与预览可能同时报错，一次 GET 会重签整个审核单。
    renewing.current ??= refetch()
    const result = await renewing.current
    renewing.current = null
    if (result.isError || !result.data?.items.some(item => item.position === position && item.preview_url)) {
      return mark(position, 'broken')
    }
    const visible = new Set<ImageKind>(['thumbnail'])
    if (openPreview.current === position) visible.add('preview')
    unconfirmedLoads.current.set(position, visible)
    setGeneration(prev => ({ ...prev, [position]: (prev[position] ?? 0) + 1 }))
    mark(position, 'renewed')
  }

  if (denied) return <div className="text-bad">无权查看截图</div>
  const ready = (items ?? []).filter(item => item.status === 'ready' && item.preview_url
    && renewals[item.position] !== 'broken' && renewals[item.position] !== 'retrying')
  const index = ready.findIndex(item => item.position === selected)
  const active = ready[index]
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      {!items && !write.isError && !expired && <span>获取中</span>}
      {items?.map(item => {
        const { position, status, preview_url } = item
        if (status === 'pending' || renewals[position] === 'retrying') return <span key={position}>获取中</span>
        if (status === 'failed' || !preview_url || renewals[position] === 'broken') {
          return (
            <span key={position} className="text-bad">
              <span>{write.variables?.position === position && expired ? '获取超时'
                : write.isError && write.variables.position === position ? errorMessage(write.error) : '获取失败'}</span>
              {' · '}
              <Button variant="link" size="sm" className="px-0" disabled={write.isPending && !expired}
                onClick={() => status === 'failed' ? restart(position) : void renew(position)}>重试</Button>
            </span>
          )
        }
        return (
          <button type="button" key={position} onClick={() => select(position)}>
            <ScreenshotImage key={generation[position]} className="size-16 rounded border border-border object-contain"
              src={preview_url} alt={`审核截图 ${position}`} onLoad={() => unconfirmedLoads.current.get(position)?.delete('thumbnail')}
              onError={() => void renew(position, 'thumbnail')} />
          </button>
        )
      })}
      {((!items && (write.isError || expired)) || (pending && (expired || query.isError))) && (
        <span className="text-bad">
          {expired ? '获取超时' : '获取失败'} · <Button variant="link" size="sm" className="px-0"
            onClick={() => restart()}>刷新</Button>
        </span>
      )}
      {active && (
        <Dialog open onOpenChange={open => { if (!open) select(undefined) }}>
          <DialogContent aria-describedby={undefined}>
            <DialogHeader><DialogTitle>审核截图</DialogTitle></DialogHeader>
            <Preview key={active.position} item={active} generation={generation[active.position]}
              onLoad={() => unconfirmedLoads.current.get(active.position)?.delete('preview')}
              onError={() => void renew(active.position, 'preview')} download={download} />
            {ready.length > 1 && (
              <DialogFooter className="justify-center">
                <Button variant="outline" size="sm" disabled={index === 0} onClick={() => select(ready[index - 1].position)}>上一张</Button>
                <span className="text-sm">{index + 1} / {ready.length}</span>
                <Button variant="outline" size="sm" disabled={index === ready.length - 1} onClick={() => select(ready[index + 1].position)}>下一张</Button>
              </DialogFooter>
            )}
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

function Preview({ item, generation, onLoad, onError, download }: {
  item: MPAuditScreenshot
  generation: number
  onLoad: () => void
  onError: () => void
  download: ReturnType<typeof useMPAuditScreenshots>['download']
}) {
  const [zoom, setZoom] = useState(100)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function save() {
    const controller = new AbortController()
    request.current = controller
    setSaving(true)
    setFailed(false)
    try {
      const blob = await download(item, controller.signal)
      controller.signal.throwIfAborted()
      const link = document.createElement('a')
      const extension = blob.type.split(';')[0].split('/')[1]
      link.download = `审核截图-${item.position}.${extension === 'jpeg' ? 'jpg' : extension}`
      link.href = URL.createObjectURL(blob)
      try { link.click() } finally { setTimeout(() => URL.revokeObjectURL(link.href), 1000) }
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (!controller.signal.aborted) setSaving(false)
    }
  }

  return (
    <>
      <DialogBody className="overflow-auto bg-bg">
        <ScreenshotImage key={generation} alt={`审核截图原图 ${item.position}`} src={item.preview_url} onLoad={onLoad} onError={onError}
          className="mx-auto max-w-none object-contain" style={{ width: `${zoom}%`, height: `${zoom * 0.55}vh` }} />
      </DialogBody>
      <DialogFooter className="justify-center">
        <Button variant="outline" size="sm" disabled={zoom <= 25} onClick={() => setZoom(zoom - 25)}>缩小</Button>
        <span className="text-sm">{zoom}%</span>
        <Button variant="outline" size="sm" disabled={zoom >= 400} onClick={() => setZoom(zoom + 25)}>放大</Button>
        <Button size="sm" disabled={saving} onClick={() => void save()}>下载</Button>
        {failed && <span role="alert" className="text-sm text-bad">下载失败，请重试</span>}
      </DialogFooter>
    </>
  )
}
