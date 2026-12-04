import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { usePublicSiteSettings, useSavePublicSiteSettings } from '@/lib/queries'

export function PublicSitePage() {
  const settings = usePublicSiteSettings()
  const save = useSavePublicSiteSettings()
  const [draft, setDraft] = useState<string>()
  const current = settings.data?.console_url ?? ''
  const value = draft ?? current

  return (
    <div className="max-w-3xl">
      <PageHeader title="官网设置" />
      {settings.isError ? (
        <ErrorBanner title="官网设置加载失败" error={settings.error} onRetry={() => void settings.refetch()} />
      ) : settings.data ? (
        <form
          className="space-y-4 rounded-lg border border-border bg-surface p-5"
          onSubmit={(event) => {
            event.preventDefault()
            save.mutate({ console_url: value.trim() }, { onSuccess: () => setDraft(undefined) })
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="public-console-url">微信工作台地址</Label>
            <Input
              id="public-console-url"
              type="url"
              value={value}
              maxLength={255}
              placeholder="https://console.example.com"
              aria-describedby="public-console-description"
              disabled={save.isPending}
              onChange={(event) => { setDraft(event.target.value); save.reset() }}
            />
            <p id="public-console-description" className="text-[13px] text-muted">
              填写 HTTPS 站点地址。清空并保存后，官网会隐藏工作台和登录入口。
            </p>
          </div>
          {save.isError ? <ErrorBanner title="官网设置保存失败" error={save.error} /> : null}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={save.isPending || value.trim() === current}>
              {save.isPending ? '保存中…' : '保存'}
            </Button>
            {save.isSuccess ? <span role="status" className="text-[13px] text-ok">已保存</span> : null}
          </div>
        </form>
      ) : (
        <Skeleton className="h-36 w-full" />
      )}
    </div>
  )
}
