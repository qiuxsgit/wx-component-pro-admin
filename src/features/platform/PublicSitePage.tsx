import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import brandMark from '@/app/brand-mark.svg?no-inline'
import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { FieldError } from '@/features/setup/FieldError'
import { ApiError } from '@/lib/api'
import { usePublicSite, usePublicSiteSettings, useSavePublicSiteSettings, useUploadPublicSiteIcon } from '@/lib/queries'
import type { PublicSiteSettings, PublicSiteUpdate } from '@/lib/types'

import { publicSiteSchema } from './settingsSchema'

const MAX_ICON_SIZE = 512 * 1024
const DEFAULT_NAME = '微信第三方平台'

type IconDraft =
  | { kind: 'default' }
  | { kind: 'upload'; file: File; preview: string; uploaded?: { fileID: string; ticket: string } }

function PublicSiteForm({ settings }: { settings: PublicSiteSettings }) {
  const save = useSavePublicSiteSettings()
  const upload = useUploadPublicSiteIcon()
  const fileInput = useRef<HTMLInputElement>(null)
  const [iconDraft, setIconDraft] = useState<IconDraft | null>(null)
  const [fileError, setFileError] = useState('')
  const { control, register, reset, handleSubmit, formState: { dirtyFields, errors, isSubmitting } } = useForm({
    resolver: zodResolver(publicSiteSchema),
    defaultValues: { platform_name: settings.platform_name, console_url: settings.console_url },
    values: { platform_name: settings.platform_name, console_url: settings.console_url },
    resetOptions: { keepDirtyValues: true },
  })
  const [platformName, consoleURL] = useWatch({ control, name: ['platform_name', 'console_url'] })
  const nameChanged = dirtyFields.platform_name && platformName.trim() !== settings.platform_name
  const consoleChanged = dirtyFields.console_url && consoleURL.trim() !== settings.console_url
  const changed = Boolean(nameChanged || consoleChanged || iconDraft)
  const preview = iconDraft?.kind === 'upload' ? iconDraft.preview : undefined

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview)
  }, [preview])

  function chooseIcon(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.type !== 'image/png' || file.size > MAX_ICON_SIZE) {
      setFileError('请选择不超过 512 KB 的 PNG 图片。')
      return
    }
    setFileError('')
    setIconDraft({ kind: 'upload', file, preview: URL.createObjectURL(file) })
    upload.reset()
    save.reset()
  }

  return (
    <form
      className="space-y-5 rounded-lg border border-border bg-surface p-4"
      noValidate
      onSubmit={handleSubmit(async (values) => {
        if (!changed) return
        const update: PublicSiteUpdate = {}
        if (nameChanged) update.platform_name = values.platform_name
        if (consoleChanged) update.console_url = values.console_url
        try {
          if (iconDraft?.kind === 'default') update.icon_file_id = ''
          if (iconDraft?.kind === 'upload') {
            const uploaded = iconDraft.uploaded ?? await upload.mutateAsync(iconDraft.file)
            setIconDraft({ ...iconDraft, uploaded })
            update.icon_file_id = uploaded.fileID
            update.icon_upload_ticket = uploaded.ticket
          }
          const saved = await save.mutateAsync(update)
          reset({ platform_name: saved.platform_name, console_url: saved.console_url })
          setIconDraft(null)
        } catch (error) {
          // 保存失败后保留候选图片。凭证失效时，下次保存会重新上传。
          if (error instanceof ApiError && error.code === 409 && update.icon_upload_ticket && iconDraft?.kind === 'upload') {
            setIconDraft({ ...iconDraft, uploaded: undefined })
          }
        }
      })}
    >
      <div className="space-y-1.5">
        <Label htmlFor="public-platform-name">平台名称</Label>
        <Input
          id="public-platform-name"
          placeholder="使用默认平台名称"
          disabled={isSubmitting}
          aria-invalid={Boolean(errors.platform_name)}
          {...register('platform_name')}
        />
        <FieldError message={errors.platform_name?.message} />
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium text-fg">平台图标</p>
        <div className="flex flex-wrap items-center gap-2">
          <img
            src={preview ?? (iconDraft?.kind === 'default' ? brandMark : settings.icon_url || brandMark)}
            alt="平台图标"
            width={52}
            height={52}
            className="size-13 shrink-0 rounded-lg border border-border bg-raised p-2 object-contain"
          />
          <input
            ref={fileInput}
            type="file"
            accept="image/png"
            className="sr-only"
            tabIndex={-1}
            aria-label="选择 PNG 图标"
            onChange={chooseIcon}
            disabled={isSubmitting}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => fileInput.current?.click()}
            disabled={isSubmitting}
          >
            上传图标
          </Button>
          {iconDraft?.kind !== 'default' && (settings.icon_file_id || preview) ? (
            <Button type="button" variant="ghost" disabled={isSubmitting} onClick={() => {
              setIconDraft(settings.icon_file_id ? { kind: 'default' } : null)
              setFileError('')
              upload.reset()
              save.reset()
            }}>
              恢复默认
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted">建议使用不超过 512 KB 的方形 PNG。保存后将用于公开站和管理端。</p>
        <FieldError message={fileError} />
        {upload.isError ? <ErrorBanner title="图标上传失败" error={upload.error} /> : null}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="public-console-url">微信工作台地址</Label>
        <Input
          id="public-console-url"
          type="url"
          maxLength={255}
          placeholder="https://console.example.com"
          aria-describedby="public-console-description"
          aria-invalid={Boolean(errors.console_url)}
          disabled={isSubmitting}
          {...register('console_url')}
        />
        <p id="public-console-description" className="text-xs text-muted">
          填写 HTTPS 站点地址。清空并保存后，官网会隐藏工作台和登录入口。
        </p>
        <FieldError message={errors.console_url?.message} />
      </div>
      {save.isError ? <ErrorBanner title="官网设置保存失败" error={save.error} /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSubmitting || !changed}>
          {upload.isPending ? '上传中…' : save.isPending ? '保存中…' : '保存官网设置'}
        </Button>
        {save.isSuccess && !changed ? <span role="status" className="text-[13px] text-ok">已保存</span> : null}
      </div>
    </form>
  )
}

function BrowserTab({ icon, title }: { icon: string; title: string }) {
  return (
    <div className="bg-raised px-2.5 pt-2.5">
      <div className="flex w-full max-w-64 items-center gap-2 rounded-t-md border border-b-0 border-border bg-surface px-2.5 py-1.5 text-xs text-fg">
        <img className="size-4 shrink-0 object-contain" src={icon} alt="" width={16} height={16} />
        <span className="truncate" title={title}>{title}</span>
      </div>
    </div>
  )
}

function SitePreviews() {
  const published = usePublicSite()
  const icon = published.data?.icon_url || brandMark
  const name = published.data?.platform_name || DEFAULT_NAME

  return (
    <div className="min-w-0 space-y-4">
      <section aria-labelledby="public-preview-title" className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h2 id="public-preview-title" className="text-sm font-semibold">公开站预览</h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={published.isFetching}
            onClick={() => void published.refetch()}
          >
            刷新预览
          </Button>
        </div>
        <div className="public-site-preview">
          <BrowserTab icon={icon} title={name} />
          <div className="flex items-center justify-between gap-2 border-y border-border bg-surface px-3 py-3 text-fg">
            <div className="flex min-w-0 items-center gap-2 text-[13px] font-semibold">
              <img className="size-6 shrink-0 object-contain" src={icon} alt="官网图标" width={24} height={24} />
              <span className="truncate">{name}</span>
            </div>
            <div className="flex shrink-0 flex-wrap gap-x-3 text-[11px] text-muted">
              <span>首页</span>
              <span>产品服务</span>
              {published.data?.console_url ? <span>工作台</span> : null}
            </div>
          </div>
          <div className="bg-bg px-4 py-5">
            <p className="text-xs text-muted [overflow-wrap:anywhere]">{name}</p>
            <p className="mt-1 text-lg font-semibold text-fg">公众号与小程序集中管理</p>
          </div>
        </div>
        {published.isError ? (
          <div className="px-4 pt-3"><ErrorBanner title="公开配置预览加载失败" error={published.error} /></div>
        ) : <p className="px-4 py-2.5 text-xs text-muted">预览显示已保存的设置。</p>}
      </section>
      <section aria-labelledby="admin-preview-title" className="overflow-hidden rounded-lg border border-border bg-surface">
        <h2 id="admin-preview-title" className="px-4 py-3 text-sm font-semibold">管理端预览</h2>
        <div className="public-site-preview">
          <BrowserTab icon={icon} title="wx-component-pro 管理端" />
        </div>
        <div className="flex items-center gap-2.5 border-t border-border px-4 py-3">
          <img className="size-7 shrink-0 object-contain" src={icon} alt="" width={28} height={28} />
          <div>
            <div className="text-[13px] font-semibold text-fg">wx-component-pro</div>
            <div className="text-[11px] text-muted">微信第三方平台 · 管理端</div>
          </div>
        </div>
      </section>
    </div>
  )
}

export function PublicSitePage() {
  const settings = usePublicSiteSettings()
  return (
    <div>
      <PageHeader title="官网设置" description="修改公开站的品牌和微信工作台入口。" />
      {settings.isError ? (
        <ErrorBanner title="官网设置加载失败" error={settings.error} onRetry={() => void settings.refetch()} />
      ) : null}
      <div className="@container">
        <div className="grid items-start gap-4 @min-[44rem]:grid-cols-2">
          {settings.data ? <PublicSiteForm settings={settings.data} /> : null}
          {settings.isPending ? <Skeleton className="h-72 w-full" /> : null}
          <SitePreviews />
        </div>
      </div>
    </div>
  )
}
