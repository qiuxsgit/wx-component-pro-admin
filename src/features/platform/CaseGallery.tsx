import * as Modal from '@radix-ui/react-dialog'
import { ChevronLeft, ChevronRight, Columns3, QrCode, Smartphone, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import type { SiteCase } from '@/lib/types'

import './case-gallery.css'

type GalleryProps = { item: SiteCase; trigger: HTMLButtonElement; tone: number; close: () => void }
type Shot = { file_id: string; url: string }
type RingProps = { shots: Shot[]; goal: number; move: (position: number) => void; failed: (shot: Shot) => void }

function wrap(value: number, count: number) {
  return ((value % count) + count) % count
}

function Ring({ shots, goal, move, failed }: RingProps) {
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [position, setPosition] = useState(goal)
  const motion = useRef({ cursor: goal, speed: 0 })
  const touch = useRef<React.Touch | null>(null)
  const cursor = reduced ? goal : position
  const center = Math.round(cursor)
  const count = shots.length

  useEffect(() => {
    const track = motion.current
    if (reduced || (goal === track.cursor && !track.speed)) return
    // 保持连续位置和速度，快速连点或反向时也从当前位置推进。
    let time = performance.now()
    let frame = requestAnimationFrame(tick)
    function tick(now: number) {
      const dt = Math.min(.035, Math.max(0, (now - time) / 1000))
      time = now
      const delta = Math.max(-1.15, Math.min(1.15, goal - track.cursor))
      const decay = Math.exp(-14 * dt)
      const k = track.speed - 14 * delta
      track.cursor += delta + (k * dt - delta) * decay
      track.speed = (track.speed - 14 * k * dt) * decay
      if (Math.abs(track.cursor - goal) < .0008 && Math.abs(track.speed) < .015) {
        track.cursor = goal
        track.speed = 0
      } else {
        frame = requestAnimationFrame(tick)
      }
      setPosition(track.cursor)
    }
    return () => cancelAnimationFrame(frame)
  }, [goal, reduced])

  // 用连续位置作 key。两端的图完全透明后才移出，跨首尾时只对图片下标取模。
  const offsets = count === 1 ? [0] : [-2, -1, 0, 1, 2]
  return (
    <div role="group" aria-label="单张预览" className="case-ring"
      onTouchStart={e => { touch.current = e.touches.length === 1 ? e.touches[0] : null }}
      onTouchEnd={e => {
        const start = touch.current
        if (!start || count < 2) return
        const end = e.changedTouches[0]
        const dx = end.clientX - start.clientX
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(end.clientY - start.clientY)) move(goal + (dx < 0 ? 1 : -1))
      }}>
      {offsets.map(offset => {
        const slot = center + offset
        const index = wrap(slot, count)
        const shot = shots[index]
        const distance = slot - cursor
        const angle = Math.max(-2, Math.min(2, distance)) * Math.PI / 4
        const depth = Math.cos(angle) ** 2
        const style = {
          '--x': Math.sin(angle) * Math.SQRT2,
          '--depth': depth,
          '--caption': Math.max(0, 2 * depth - 1) ** 2,
          opacity: Math.abs(distance) >= 1.96 ? 0 : depth ** 2 * (3 - 2 * depth),
          zIndex: Math.round(depth * 3) + 1,
        } as CSSProperties
        return (
          <button key={slot} className="case-shot" style={style} onClick={() => move(slot)}
            aria-label={offset === 0 ? `当前截图 ${index + 1}` : offset < 0 ? '左侧截图' : '右侧截图'}
            aria-hidden={Math.abs(offset) > 1} disabled={Math.abs(offset) !== 1}>
            <img alt="" draggable={false} src={shot.url} onError={() => failed(shot)} />
            <span>界面截图 · {index + 1} / {count}</span>
          </button>
        )
      })}
    </div>
  )
}

export function CaseGallery({ item, trigger, tone, close }: GalleryProps) {
  const [single, setSingle] = useState(false)
  const [goal, setGoal] = useState(0)
  const [failed, setFailed] = useState<string[]>([])
  const [qrError, setQrError] = useState(false)
  const rail = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const shots = item.screenshots.filter((s): s is Shot => !!s.url && !failed.includes(s.file_id))
  const count = shots.length
  const overview = count > 1 && !single

  function skip(shot: Shot) {
    setFailed(current => [...current, shot.file_id])
  }

  function display(position: number) {
    heading.current?.focus({ preventScroll: true })
    setGoal(position)
    setSingle(true)
  }

  function step(by: number) {
    if (count < 2) return
    if (overview && count > 4) {
      const first = rail.current?.firstElementChild
      if (first) rail.current?.scrollBy({ left: by * (first.clientWidth + 34), behavior: 'smooth' })
    } else {
      setGoal(current => current + by)
      setSingle(true)
    }
  }

  return (
    <Modal.Root open onOpenChange={open => { if (!open) close() }}>
      <Modal.Portal>
        <Modal.Overlay className="case-gallery-shade fixed inset-0 z-50 backdrop-blur-md" />
        <Modal.Content className="case-gallery public-site-preview" data-tone={tone}
          style={{ '--cols': Math.min(4, Math.max(3, count)) } as CSSProperties}
          onOpenAutoFocus={e => { e.preventDefault(); heading.current?.focus({ preventScroll: true }) }}
          onCloseAutoFocus={e => { e.preventDefault(); trigger.focus({ preventScroll: true }) }}
          onKeyDown={e => {
            if (!e.currentTarget.contains(e.target as Node)) return
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault()
              step(e.key === 'ArrowRight' ? 1 : -1)
            }
          }}>
          <div className="flex shrink-0 items-center gap-4 px-8 py-5">
            <div className="mr-auto min-w-0">
              <div className="flex items-center gap-3">
                <Modal.Title tabIndex={-1} ref={heading} className="truncate text-2xl font-semibold outline-none">{item.name}</Modal.Title>
                {item.label && <span className="max-w-2/5 truncate border-l border-border-strong pl-3 text-sm text-muted">{item.label}</span>}
              </div>
              <Modal.Description className="mt-1 truncate text-sm text-muted">{item.description}</Modal.Description>
            </div>
            {item.qrcode?.url && <Dialog>
              <DialogTrigger asChild><Button variant="outline" className="shrink-0 bg-surface"><QrCode />扫码体验</Button></DialogTrigger>
              <DialogContent className="public-site-preview w-80 items-center gap-3 rounded-2xl p-6 text-fg">
                <DialogTitle>扫码体验</DialogTitle>
                {qrError ? <p className="text-sm text-bad">小程序码无法加载</p>
                  : <img src={item.qrcode.url} onError={() => setQrError(true)} alt="小程序码" className="size-60 object-contain" />}
                <DialogDescription>使用微信扫描小程序码</DialogDescription>
              </DialogContent>
            </Dialog>}
            {count > 1 && <div role="group" aria-label="查看方式" className="flex shrink-0 rounded-xl bg-raised p-1">
              <Button variant="ghost" size="sm" aria-pressed={overview} className="aria-pressed:bg-surface aria-pressed:text-fg aria-pressed:shadow-sm"
                onClick={() => setSingle(false)}><Columns3 />总览</Button>
              <Button variant="ghost" size="sm" aria-pressed={!overview} className="aria-pressed:bg-surface aria-pressed:text-fg aria-pressed:shadow-sm"
                onClick={() => display(goal)}><Smartphone />单张</Button>
            </div>}
            <Modal.Close aria-label="关闭截图预览" className="grid size-10 shrink-0 place-items-center rounded-full border border-border bg-surface shadow-sm">
              <X className="size-5" />
            </Modal.Close>
          </div>
          <div className="relative flex min-h-0 flex-1">
            {count === 0 ? <p className="m-auto text-muted">暂无可用截图</p>
              : overview ? (
                <div ref={rail} className="case-overview" data-many={count > 4}>
                  {shots.map((shot, index) => <button key={shot.file_id} className="case-shot"
                    aria-label={`查看第 ${index + 1} 张截图`} onClick={() => display(index)}>
                    <img src={shot.url} alt="" draggable={false} onError={() => skip(shot)} />
                    <span>{String(index + 1).padStart(2, '0')} · 界面截图</span>
                  </button>)}
                </div>
              ) : <Ring shots={shots} goal={goal} move={display} failed={skip} />}
            {count > 1 && (!overview || count > 4) && <>
              <button className="case-step left-6" aria-label="上一张" onClick={() => step(-1)}><ChevronLeft /></button>
              <button className="case-step right-6" aria-label="下一张" onClick={() => step(1)}><ChevronRight /></button>
            </>}
          </div>
        </Modal.Content>
      </Modal.Portal>
    </Modal.Root>
  )
}
