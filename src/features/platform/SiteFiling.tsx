import { zodResolver } from '@hookform/resolvers/zod'
import { ExternalLink, ImagePlus, RotateCcw, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import brandMark from '@/app/brand-mark.svg?no-inline'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { FieldError } from '@/features/setup/FieldError'
import { usePublicSite, useSavePublicSiteSettings } from '@/lib/queries'
import type { PublicSiteSettings, PublicSiteUpdate } from '@/lib/types'

import { filingDefaults, filingSchema, validFilingURL } from './settingsSchema'
import { useSiteImages, type LocalImage } from './siteImages'

function values(settings: PublicSiteSettings) {
  return {
    icp_number: settings.icp_number ?? '',
    icp_url: settings.icp_url || filingDefaults.icp_url,
    police_number: settings.police_number ?? '',
    police_url: settings.police_url || filingDefaults.police_url,
  }
}

function FilingLink({ number, url, icon }: { number: string; url: string; icon?: string | null }) {
  if (!number) return null
  if (!validFilingURL(url)) return <span className="text-faint">{number}</span>
  return (
    <a className="inline-flex items-center gap-1 hover:text-accent" href={url} target="_blank" rel="noopener noreferrer">
      {icon && <img key={icon} src={icon} alt="" className="size-[18px] shrink-0 object-contain"
        onError={e => { e.currentTarget.hidden = true }} />}
      {number}<ExternalLink className="size-3 shrink-0" />
    </a>
  )
}

export function SiteFiling({ settings, origin }: { settings: PublicSiteSettings; origin?: string }) {
  const published = usePublicSite()
  const save = useSavePublicSiteSettings()
  const images = useSiteImages('police_icon')
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  // undefined 沿用已保存图标，null 显式清除。
  const [icon, setIcon] = useState<LocalImage | null>()
  const hasIcon = icon === undefined ? Boolean(settings.police_icon_file_id) : !!icon
  const preview = icon === undefined ? settings.police_icon_url : icon?.url
  const current = values(settings)
  const { register, control, setValue, handleSubmit, reset, formState: { errors, isSubmitting, isSubmitted } } = useForm({
    resolver: zodResolver(filingSchema),
    defaultValues: current,
    values: current,
    resetOptions: { keepDirtyValues: true },
  })
  const draft = useWatch({ control, defaultValue: current })
  const keys = Object.keys(current) as (keyof typeof current)[]
  const changed = keys.some(key => draft[key] !== current[key]) || icon !== undefined
  const busy = images.reading || isSubmitting
  const police = draft.police_number?.trim() || ''
  const incomplete = Boolean(police) !== hasIcon
  const name = settings.platform_name || '微信第三方平台'

  function replaceIcon(next?: LocalImage | null) {
    images.release(icon ?? null)
    setIcon(next)
    save.reset()
  }

  function choose(files: FileList | null) {
    if (!busy) void images.choose(files, ([image]) => replaceIcon(image))
  }

  function linkInput(key: keyof typeof filingDefaults, label: string) {
    const fallback = filingDefaults[key]
    const value = draft[key]?.trim() || fallback
    const valid = validFilingURL(value)
    const restore = () => setValue(key, fallback, { shouldDirty: true, shouldValidate: true })
    return (
      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <Label htmlFor={key}>{label}</Label>
          <button type="button" className="flex items-center gap-1 text-xs text-accent disabled:text-faint"
            aria-label={`恢复${label}默认值`} disabled={draft[key] === fallback} onClick={restore}>
            <RotateCcw className="size-3.5" />恢复默认
          </button>
        </div>
        <div className="relative flex items-center">
          <Input id={key} type="url" autoComplete="off" spellCheck={false} className="pr-10"
            aria-invalid={!valid} {...register(key, { onBlur: () => { if (!draft[key]?.trim()) restore() } })} />
          {valid && <a className="absolute right-2 p-1 text-accent" aria-label={`打开${label}`}
            href={value} target="_blank" rel="noopener noreferrer"><ExternalLink className="size-4" /></a>}
        </div>
        {!valid && <FieldError message="请填写完整的 HTTPS 链接，或恢复默认地址。" />}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-[minmax(468px,0.83fr)_minmax(0,1.17fr)] items-start gap-5">
      <form noValidate className="rounded-lg border border-border bg-surface p-5"
        onSubmitCapture={() => {
          if (!draft.icp_url?.trim()) setValue('icp_url', filingDefaults.icp_url)
          if (!draft.police_url?.trim()) setValue('police_url', filingDefaults.police_url)
        }}
        onSubmit={handleSubmit(async fields => {
          if (busy || incomplete || !changed) return
          const update: PublicSiteUpdate = {}
          for (const key of keys) {
            if (fields[key] !== current[key]) update[key] = fields[key]
          }
          try {
            if (icon) {
              const file = await images.prepare(icon)
              update.police_icon_file_id = file.file_id
              update.police_icon_upload_ticket = file.upload_ticket
            } else if (icon === null) {
              update.police_icon_file_id = ''
            }
            const saved = Object.keys(update).length ? await save.mutateAsync(update) : settings
            reset(values(saved), { keepDirtyValues: false })
            images.release(icon ?? null)
            setIcon(undefined)
          } catch (reason) {
            images.expire(reason)
          }
        })}>
        <fieldset className="space-y-4" disabled={busy}>
          <div>
            <div className="mb-1.5 flex items-center gap-1">
              <Label htmlFor="icp_number">ICP 备案号</Label>
              <span className="text-bad">*</span>
              <span className="ml-auto text-xs text-muted">填写含网站序号的完整备案号</span>
            </div>
            <Input id="icp_number" required autoComplete="off" aria-invalid={!!errors.icp_number} {...register('icp_number')} />
            <FieldError message={errors.icp_number?.message} />
          </div>
          {linkInput('icp_url', '工信部备案查询链接')}
          <details open className="space-y-3 border-t border-border pt-4">
            <summary className="cursor-pointer text-sm font-semibold">公安联网备案</summary>
            <p className="text-xs text-muted">请使用
              <a href="https://beian.mps.gov.cn/" className="mx-1 text-accent" target="_blank" rel="noopener noreferrer">
                全国互联网安全管理服务平台 ↗
              </a>提供的编号和图标。
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="police_number">公安备案号</Label>
              <Input id="police_number" placeholder="填写完整的公安备案号" {...register('police_number')}
                aria-invalid={!!errors.police_number || (isSubmitted && incomplete && !police)} />
              <FieldError message={errors.police_number?.message || (isSubmitted && incomplete && !police ? '请填写完整的公安备案号。' : '')} />
            </div>
            {linkInput('police_url', '公安备案查询链接')}
            <div className="space-y-1.5">
              <div className="flex justify-between text-[13px] font-medium text-muted">
                <span id="police-icon-title">公安备案图标</span>
                {icon !== undefined && <button type="button" onClick={() => replaceIcon()}
                  className="flex items-center gap-1 text-xs text-accent"><RotateCcw className="size-3.5" />撤销更改</button>}
              </div>
              <div role="group" aria-labelledby="police-icon-title"
                className={`flex items-center gap-2 rounded-lg border bg-raised p-3 ${dragging ? 'border-dashed border-accent' : 'border-border-strong'}`}
                onDragOver={e => { e.preventDefault(); setDragging(true) }}
                onDragLeave={() => setDragging(false)}
                onDrop={e => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files) }}>
                <input type="file" hidden accept={images.accept} ref={input} aria-label="选择公安备案图标"
                  onChange={e => { choose(e.target.files); e.target.value = '' }} />
                <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  onClick={() => input.current?.click()}>
                  <span className="public-site-preview grid size-12 shrink-0 place-items-center rounded-lg bg-bg text-muted">
                    {preview ? <img src={preview} alt="" className="size-8 object-contain" /> : <ImagePlus className="size-5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{icon?.file.name || (hasIcon ? '当前备案图标' : '尚未选择图标')}</span>
                    <span className="block text-xs text-muted">{icon
                      ? `${icon.width} × ${icon.height} 像素 · ${(icon.file.size / 1024).toFixed(1)} KB`
                      : hasIcon ? '可拖入图片替换' : '点击选择或拖入图片'}</span>
                  </span>
                  <span className="flex items-center gap-2 rounded-md border border-border-strong px-3 py-1.5 text-[13px]">
                    <Upload className="size-4" />{hasIcon ? '更换图标' : '选择图标'}
                  </span>
                </button>
                {hasIcon && <Button type="button" size="icon" variant="ghost" aria-label="移除备案图标"
                  onClick={() => replaceIcon(settings.police_icon_file_id ? null : undefined)}><Trash2 /></Button>}
              </div>
              <p className="text-xs text-muted">支持 512 KB 以内的 PNG 或 JPEG，页脚按 18 × 18 像素显示。</p>
              <FieldError message={images.error || (isSubmitted && incomplete && !hasIcon ? '请选择公安备案图标，或清空公安备案号。' : '')} />
            </div>
          </details>
          {save.isError && <ErrorBanner title="备案信息保存失败" error={save.error} />}
          <div className="flex items-center gap-3 border-t border-border pt-4">
            <Button type="submit" disabled={!changed}>{isSubmitting ? '保存中…' : '保存备案信息'}</Button>
            <Button type="button" variant="outline" disabled={!changed && !images.error}
              onClick={() => { reset(current, { keepDirtyValues: false }); replaceIcon() }}>取消更改</Button>
            {save.isSuccess && !changed && <span role="status" className="text-xs text-ok">备案信息已保存</span>}
          </div>
        </fieldset>
      </form>
      <section aria-labelledby="footer-title" className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="flex items-center gap-3 p-4">
          <h2 id="footer-title" className="text-sm font-semibold">公开站页脚预览</h2>
          <span role="status" className={`text-xs ${changed ? 'text-warn' : 'text-muted'}`}>{changed ? '尚未保存' : '当前设置'}</span>
          {origin && <a className="ml-auto flex items-center gap-1 text-xs text-accent" href={origin + '/#foot'}
            target="_blank" rel="noopener noreferrer">查看页脚<ExternalLink className="size-3.5" /></a>}
        </div>
        <div className="public-site-preview @container bg-bg px-5 text-fg">
          <div className="flex items-center justify-between gap-3 py-5">
            <div className="flex min-w-0 items-center gap-2">
              <img src={settings.icon_url || brandMark} alt="" className="size-7" />
              <span className="truncate font-semibold">{name}</span>
            </div>
            <span className="flex shrink-0 gap-3 text-xs text-muted">
              <span>产品中心</span>{published.data?.has_cases && <span>客户案例</span>}<span>联系我们</span>
            </span>
          </div>
          <div className="grid items-center justify-items-center gap-2 border-t border-border py-4 text-xs text-muted [overflow-wrap:anywhere] @min-[655px]:grid-cols-[1fr_auto_1fr]">
            <span className="@min-[655px]:justify-self-start">© {new Date().getFullYear()} {name}</span>
            <FilingLink number={draft.icp_number?.trim() || ''} url={draft.icp_url?.trim() || filingDefaults.icp_url} />
            {hasIcon && police && <span className="@min-[655px]:justify-self-end">
              <FilingLink number={police} url={draft.police_url?.trim() || filingDefaults.police_url} icon={preview} />
            </span>}
          </div>
        </div>
        <p className="p-4 text-xs text-muted">两个查询链接可直接使用或单独修改。点击备案号即可核对跳转地址。</p>
      </section>
    </div>
  )
}
