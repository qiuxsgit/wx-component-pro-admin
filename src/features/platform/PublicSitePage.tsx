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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { FieldError } from '@/features/setup/FieldError'
import { ApiError } from '@/lib/api'
import { usePublicSite, usePublicSiteSettings, useSavePublicSiteSettings, useUploadPublicSiteImage } from '@/lib/queries'
import type { PublicSiteSettings, PublicSiteUpdate } from '@/lib/types'

import { publicSiteSchema, systemSettingSchema } from './settingsSchema'
import { SiteCases } from './SiteCases'
import { SiteFiling } from './SiteFiling'

const MAX_IMAGE_SIZE = 512 * 1024
const DEFAULT_NAME = '微信第三方平台'

type ImageDraft =
  | { kind: 'default' }
  | { kind: 'upload'; file: File; preview: string; uploaded?: { fileID: string; ticket: string } }

function useSiteImage(purpose: 'icon' | 'wechat_qrcode', savedID: string) {
  const upload = useUploadPublicSiteImage(purpose)
  const [draft, setDraft] = useState<ImageDraft | null>(null)
  const [error, setError] = useState('')
  const preview = draft?.kind === 'upload' ? draft.preview : undefined

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview)
  }, [preview])

  function reset(next: ImageDraft | null = null) {
    setDraft(next)
    setError('')
    upload.reset()
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const qr = purpose === 'wechat_qrcode'
    const valid = file.type === 'image/png' || (qr && file.type === 'image/jpeg')
    if (!valid || !file.size || file.size > MAX_IMAGE_SIZE) {
      setError(qr ? '请选择不超过 512 KB 的 PNG 或 JPEG 图片。' : '请选择不超过 512 KB 的 PNG 图片。')
      return
    }
    reset({ kind: 'upload', file, preview: URL.createObjectURL(file) })
  }

  async function prepare() {
    if (!draft) return
    if (draft.kind === 'default') return { fileID: '', ticket: undefined }
    const uploaded = draft.uploaded ?? await upload.mutateAsync(draft.file)
    setDraft({ ...draft, uploaded })
    return uploaded
  }

  function expire() {
    if (draft?.kind === 'upload') setDraft({ ...draft, uploaded: undefined })
  }

  const clear = () => reset(savedID ? { kind: 'default' } : null)
  return { draft, preview, error, upload, choose, clear, reset, prepare, expire }
}

function siteValues(settings: PublicSiteSettings) {
  return {
    platform_name: settings.platform_name, console_url: settings.console_url,
    wechat_name: settings.wechat_name ?? '', wechat_guide: settings.wechat_guide ?? '',
  }
}

function PublicSiteForm({ settings }: { settings: PublicSiteSettings }) {
  const save = useSavePublicSiteSettings()
  const iconInput = useRef<HTMLInputElement>(null)
  const qrInput = useRef<HTMLInputElement>(null)
  const icon = useSiteImage('icon', settings.icon_file_id)
  const qr = useSiteImage('wechat_qrcode', settings.wechat_qrcode_file_id)
  const qrURL = qr.draft ? qr.preview : settings.wechat_qrcode_url
  const current = siteValues(settings)
  const { control, register, reset, handleSubmit, formState: { dirtyFields, errors, isSubmitting } } = useForm({
    resolver: zodResolver(publicSiteSchema),
    defaultValues: current,
    values: current,
    resetOptions: { keepDirtyValues: true },
  })
  const fields = useWatch({ control })
  const textChanges: PublicSiteUpdate = {}
  for (const key of Object.keys(current) as (keyof typeof current)[]) {
    const text = fields[key]?.trim()
    if (dirtyFields[key] && text !== current[key]) textChanges[key] = text
  }
  const changed = Boolean(Object.keys(textChanges).length || icon.draft || qr.draft)

  return (
    <form
      className="space-y-5 rounded-lg border border-border bg-surface p-4"
      noValidate
      onSubmit={handleSubmit(async () => {
        if (!changed) return
        const update = { ...textChanges }
        try {
          const brand = await icon.prepare()
          if (brand) {
            update.icon_file_id = brand.fileID
            update.icon_upload_ticket = brand.ticket
          }
          const wechat = await qr.prepare()
          if (wechat) {
            update.wechat_qrcode_file_id = wechat.fileID
            update.wechat_qrcode_upload_ticket = wechat.ticket
          }
          const saved = await save.mutateAsync(update)
          reset(siteValues(saved))
          icon.reset()
          qr.reset()
        } catch (error) {
          if (error instanceof ApiError && error.code === 409) {
            icon.expire()
            qr.expire()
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
            src={icon.preview ?? (icon.draft?.kind === 'default' ? brandMark : settings.icon_url || brandMark)}
            alt="平台图标"
            width={52}
            height={52}
            className="size-13 shrink-0 rounded-lg border border-border bg-raised p-2 object-contain"
          />
          <input
            ref={iconInput}
            type="file"
            accept="image/png"
            className="sr-only"
            tabIndex={-1}
            aria-label="选择 PNG 图标"
            onChange={icon.choose}
            disabled={isSubmitting}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => iconInput.current?.click()}
            disabled={isSubmitting}
          >
            上传图标
          </Button>
          {icon.draft?.kind !== 'default' && (settings.icon_file_id || icon.preview) ? (
            <Button type="button" variant="ghost" disabled={isSubmitting} onClick={() => {
              icon.clear()
              save.reset()
            }}>
              恢复默认
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted">建议使用不超过 512 KB 的方形 PNG。保存后将用于公开站和管理端。</p>
        <FieldError message={icon.error} />
        {icon.upload.isError ? <ErrorBanner title="图标上传失败" error={icon.upload.error} /> : null}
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
          与系统设置中的微信工作台地址同步。授权回跳和个人 MCP 默认跟随此地址。清空后官网隐藏工作台和登录入口。
        </p>
        <FieldError message={errors.console_url?.message} />
      </div>
      <section className="space-y-3 border-t border-border pt-4" aria-labelledby="wechat-title">
        <div>
          <h2 id="wechat-title" className="text-sm font-semibold">微信公众号</h2>
          <p className="mt-1 text-xs text-muted">保存二维码后，官网页脚、联系我们和工作台左下角将显示关注入口。清除后隐藏。</p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wechat-name">公众号名称</Label>
          <Input id="wechat-name" placeholder="微信公众号" disabled={isSubmitting}
            aria-invalid={Boolean(errors.wechat_name)} {...register('wechat_name')} />
          <FieldError message={errors.wechat_name?.message} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="wechat-guide">关注引导语</Label>
          <Input id="wechat-guide" placeholder="微信扫码关注公众号" disabled={isSubmitting}
            aria-invalid={Boolean(errors.wechat_guide)} {...register('wechat_guide')} />
          <FieldError message={errors.wechat_guide?.message} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {qrURL && <img src={qrURL} alt="公众号二维码" width={112} height={112} className="size-28 rounded-lg border border-border object-contain" />}
          <input ref={qrInput} type="file" accept="image/png,image/jpeg" className="sr-only" tabIndex={-1}
            aria-label="选择公众号二维码" onChange={qr.choose} disabled={isSubmitting} />
          <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => qrInput.current?.click()}>
            {qrURL ? '更换二维码' : '上传二维码'}
          </Button>
          {qr.draft?.kind !== 'default' && (settings.wechat_qrcode_file_id || qr.preview) ? (
            <Button type="button" variant="ghost" disabled={isSubmitting} onClick={() => { qr.clear(); save.reset() }}>
              清除二维码
            </Button>
          ) : null}
        </div>
        <p className="text-xs text-muted">请上传公众号后台下载的二维码，支持 PNG、JPEG，大小不超过 512 KB。</p>
        <FieldError message={qr.error} />
        {qr.upload.isError ? <ErrorBanner title="二维码上传失败" error={qr.upload.error} /> : null}
      </section>
      {save.isError ? <ErrorBanner title="官网设置保存失败" error={save.error} /> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSubmitting || !changed}>
          {icon.upload.isPending || qr.upload.isPending ? '上传中…' : save.isPending ? '保存中…' : '保存官网设置'}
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
              <span>产品中心</span>
              {published.data?.console_url ? <span>工作台</span> : null}
            </div>
          </div>
          <div className="bg-bg px-4 py-5">
            <p className="text-xs text-muted [overflow-wrap:anywhere]">{name}</p>
            <p className="mt-1 text-lg font-semibold text-fg">一个工作台，管好公众号和小程序</p>
          </div>
        </div>
        {published.isError ? (
          <div className="px-4 pt-3"><ErrorBanner title="公开配置预览加载失败" error={published.error} /></div>
        ) : <p className="px-4 py-2.5 text-xs text-muted">预览显示已保存的设置。</p>}
      </section>
      <section aria-labelledby="admin-preview-title" className="overflow-hidden rounded-lg border border-border bg-surface">
        <h2 id="admin-preview-title" className="px-4 py-3 text-sm font-semibold">管理端预览</h2>
        <div className="public-site-preview">
          <BrowserTab icon={icon} title={name} />
        </div>
        <div className="flex items-center gap-2.5 border-t border-border px-4 py-3">
          <img className="size-7 shrink-0 object-contain" src={icon} alt="" width={28} height={28} />
          <span className="min-w-0 truncate text-[13px] font-semibold text-fg">{name}</span>
        </div>
      </section>
    </div>
  )
}

export function PublicSitePage() {
  const settings = usePublicSiteSettings()
  const [tab, setTab] = useState('basic')
  const url = settings.data?.public_url?.trim()
  const origin = url && systemSettingSchema('user_auth_public_origins').safeParse({ value: url, remark: '' }).success
    ? URL.parse(url)?.origin : undefined

  return (
    <div>
      <PageHeader title="官网设置" description="管理平台品牌、工作台入口、公众号、客户案例与备案信息。" />
      {settings.isError ? (
        <ErrorBanner title="官网设置加载失败" error={settings.error} onRetry={() => void settings.refetch()} />
      ) : null}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="官网设置">
          <TabsTrigger value="basic">基础设置</TabsTrigger>
          <TabsTrigger value="cases">客户案例</TabsTrigger>
          <TabsTrigger value="filing">网站备案</TabsTrigger>
        </TabsList>
        {settings.isPending && <Skeleton className="mt-4 h-72 w-full" />}
        <TabsContent value="basic" forceMount hidden={tab !== 'basic'}>
          <div className="grid grid-cols-2 items-start gap-4">
            {settings.data && <PublicSiteForm settings={settings.data} />}
            <SitePreviews />
          </div>
        </TabsContent>
        <TabsContent value="cases"><SiteCases origin={origin} /></TabsContent>
        <TabsContent value="filing" forceMount hidden={tab !== 'filing'}>
          {settings.data && <SiteFiling settings={settings.data} origin={origin} />}
        </TabsContent>
      </Tabs>
    </div>
  )
}
