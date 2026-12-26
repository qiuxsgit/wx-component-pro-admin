import { useRef, useState } from 'react'
import { CloudUpload, ImageUp, Trash2, ZoomIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

export function CertificateUpload({ name, file, onChange }: {
  name: string; file?: File; onChange: (file?: File) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')

  function choose(next?: File) {
    const message = next && !['image/jpeg', 'image/png', 'image/gif'].includes(next.type)
      ? '请选择 JPG、PNG 或 GIF 图片。' : next && next.size > 2 * 1024 * 1024
        ? '图片超过 2 MB，请压缩后重试。' : ''
    setError(message)
    onChange(message ? undefined : next)
  }

  function preview(image: HTMLImageElement | null) {
    if (!image || !file) return
    const url = URL.createObjectURL(file)
    image.src = url
    return () => URL.revokeObjectURL(url)
  }

  return <div>
    <input ref={input} hidden type="file" aria-label={name} accept="image/jpeg,image/png,image/gif"
      onChange={e => {
        const next = e.target.files?.[0]
        if (next) choose(next)
        e.target.value = ''
      }} />
    {file ? <div className="flex items-center gap-3 rounded-lg border border-border bg-bg p-2.5">
      <Dialog>
        <DialogTrigger asChild>
          <button type="button" aria-label={`预览${name}`} className="group relative shrink-0 overflow-hidden rounded-md border border-border">
            <img ref={preview} className="size-12 object-cover" alt="" />
            <ZoomIn className="absolute inset-0 m-auto size-6 rounded bg-surface p-1 text-accent opacity-0 group-hover:opacity-100" />
          </button>
        </DialogTrigger>
        <DialogContent className="p-5">
          <DialogTitle className="pr-7">{name}</DialogTitle>
          <img ref={preview} alt={name} className="mt-3 min-h-0 object-contain" />
        </DialogContent>
      </Dialog>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium" title={file.name}>{file.name}</p>
        <p className="mt-1 text-xs text-muted">{Math.ceil(file.size / 1024)} KB · 待提交</p>
      </div>
      <Button type="button" variant="ghost" size="sm" aria-label={`更换${name}`} onClick={() => input.current?.click()}>
        <ImageUp />更换
      </Button>
      <Button type="button" variant="ghost" size="sm" className="text-bad" aria-label={`移除${name}`} onClick={() => choose()}>
        <Trash2 />移除
      </Button>
    </div> : <button type="button" aria-label={`上传${name}`}
      className={cn('flex h-20 w-full cursor-pointer items-center justify-center gap-3 rounded-lg border border-dashed border-border-strong bg-bg text-muted transition-colors hover:border-accent hover:bg-accent/5 focus-visible:outline-accent disabled:cursor-default disabled:opacity-50',
        dragging && 'border-accent bg-accent/10')}
      onClick={() => input.current?.click()}
      onDragOver={e => { e.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={e => {
        e.preventDefault()
        setDragging(false)
        if (!e.currentTarget.matches(':disabled')) choose(e.dataTransfer.files[0])
      }}>
      <CloudUpload aria-hidden className="pointer-events-none size-6 text-accent" />
      <span className="pointer-events-none"><span className="font-medium text-accent">选择{name}</span> 或拖放图片到这里</span>
    </button>}
    {error && <p role="alert" className="mt-1.5 text-[13px] text-bad">{error}</p>}
  </div>
}
