import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { errorMessage } from '@/lib/api'
import { testStorage, useFileStorage, useSaveFileStorage } from '@/lib/queries'
import type { FileStorage } from '@/lib/types'

const names = { gfs: 'GFS', oss: '阿里云 OSS' }

function defaults(saved: FileStorage, provider: FileStorage['provider']): FileStorage {
  if (saved.provider === provider) return { ...saved, secret: '' }
  return provider === 'oss' ? { provider, prefix: 'wxcp/' } : { provider }
}

function StorageEditor({ saved }: { saved: FileStorage }) {
  const [draft, setDraft] = useState(() => defaults(saved, saved.provider || 'gfs'))
  const [confirm, setConfirm] = useState(false)
  const [file, setFile] = useState<File>()
  const [checking, setChecking] = useState(false)
  const [failure, setFailure] = useState('')
  const [result, setResult] = useState<Awaited<ReturnType<typeof testStorage>>>()
  const [preview, setPreview] = useState<'loading' | 'ok' | 'failed'>('loading')
  const save = useSaveFileStorage()
  const busy = checking || save.isPending
  const gfs = draft.provider === 'gfs'
  const changed = saved.configured && (saved.provider !== draft.provider || (gfs
    ? saved.url !== draft.url?.trim().replace(/\/+$/, '') || saved.app_id !== draft.app_id?.trim()
    : saved.region !== draft.region?.trim() || saved.bucket !== draft.bucket?.trim()))
  const keepSecret = saved.configured && !changed && (gfs || saved.access_key_id === draft.access_key_id?.trim())

  function resetStatus() {
    setFailure('')
    setResult(undefined)
    save.reset()
  }

  function field(key: keyof Omit<FileStorage, 'configured' | 'internal' | 'provider'>, label: string, placeholder = '', required = true) {
    return <div className="space-y-1.5">
      <Label htmlFor={key}>{label}</Label>
      <Input id={key} required={required} value={draft[key] ?? ''} placeholder={placeholder}
        autoComplete={key === 'secret' ? 'new-password' : 'off'}
        type={key === 'secret' ? 'password' : key === 'url' || key === 'domain' ? 'url' : 'text'}
        onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
    </div>
  }

  function submit() {
    setConfirm(false)
    save.mutate(draft, { onSuccess: data => setDraft(defaults(data, data.provider)) })
  }

  async function check() {
    resetStatus()
    if (!file || !file.size || file.size > 512 * 1024 || !['image/jpeg', 'image/png'].includes(file.type)) {
      setFailure('请选择不超过 512 KB 的 PNG 或 JPEG 图片。')
      return
    }
    setChecking(true)
    try {
      setPreview('loading')
      setResult(await testStorage(draft, file))
    } catch (error) {
      setFailure(errorMessage(error))
    } finally {
      setChecking(false)
    }
  }

  return (
    <form className="max-w-3xl space-y-4" onChange={resetStatus} onSubmit={event => {
      event.preventDefault()
      if (changed) setConfirm(true)
      else submit()
    }}>
      <fieldset disabled={busy} className="space-y-5 rounded-lg border border-border bg-surface p-5">
        <div className="flex items-center gap-5">
          <span className="text-sm font-medium">存储平台</span>
          {(['gfs', 'oss'] as const).map(provider => (
            <label key={provider} className="flex cursor-pointer items-center gap-2 text-sm">
              <input className="accent-accent" type="radio" name="provider" checked={draft.provider === provider}
                onChange={() => setDraft(defaults(saved, provider))} />
              {names[provider]}
            </label>
          ))}
          <span className="ml-auto text-xs text-muted">{saved.configured ? '当前使用 ' + names[saved.provider] : '尚未配置'}</span>
        </div>
        <div className="grid grid-cols-2 gap-x-5 gap-y-4">
          {gfs ? <>
            <div className="col-span-2">
              {field('url', '服务地址', 'https://gfs.example.com')}
              <p className="mt-1 text-xs text-muted">填写浏览器和服务端均可访问的 GFS V2 根地址。</p>
            </div>
            {field('app_id', 'App ID')}
          </> : <>
            {field('region', 'Region', 'cn-hangzhou')}
            <div className="space-y-1">
              {field('bucket', 'Bucket')}
              <p className="text-xs text-muted">请使用从未开启版本控制的私有桶。版本控制已开启或暂停时，同名文件防覆盖设置无效。</p>
            </div>
            {field('access_key_id', 'AccessKey ID')}
          </>}
          {field('secret', gfs ? 'App Secret' : 'AccessKey Secret', keepSecret ? '已配置，留空保留' : '请输入密钥', !keepSecret)}
          {!gfs && <>
            {field('domain', '自定义域名（选填）', 'https://files.example.com', false)}
            {field('prefix', '存储目录前缀（选填）', 'wxcp/', false)}
            <div className="col-span-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="accent-accent" checked={!!draft.internal}
                  onChange={e => setDraft({ ...draft, internal: e.target.checked })} />
                启用内网访问
              </label>
              <p className="mt-1 text-xs text-muted">服务端通过同地域内网读写，浏览器始终通过公网访问。若默认域名限制预览，请配置已绑定的 HTTPS 自定义域名。</p>
            </div>
          </>}
        </div>
      </fieldset>
      <fieldset disabled={busy} className="space-y-3 rounded-lg border border-border bg-surface p-5">
        <Label htmlFor="test-image">测试图片</Label>
        <p className="text-xs text-muted">使用上方配置直传一张不超过 512 KB 的 PNG 或 JPEG。测试图片会留在目标存储中，不绑定业务，也不会保存配置。</p>
        <div className="flex items-center gap-4">
          <Input id="test-image" className="py-1.5" type="file" accept="image/png,image/jpeg" onChange={e => setFile(e.target.files?.[0])} />
          <Button variant="outline" type="button" onClick={event => {
            if (event.currentTarget.form?.reportValidity()) void check()
          }}>{checking ? '测试中…' : '测试连接'}</Button>
        </div>
        {failure && <p role="alert" className="text-sm text-bad">{failure}</p>}
        {result && <div className="flex items-center gap-4 rounded-md bg-raised p-3">
          <img className="size-16 rounded object-contain" alt="测试图片预览" src={result.url} referrerPolicy="no-referrer"
            onLoad={() => setPreview('ok')} onError={() => setPreview('failed')} />
          <div role="status" className="space-y-1 text-[13px]">
            <p className="text-ok">客户端直传成功，服务端已验证凭据和文件信息。</p>
            <p className={preview === 'failed' ? 'text-bad' : undefined}>公网预览{preview === 'ok' ? '成功' : preview === 'failed' ? '失败，请检查访问域名。' : '检查中…'}</p>
            <p className={result.internal === false ? 'text-bad' : 'text-muted'}>
              服务商内网读取{result.internal === null ? '未验证' : result.internal ? '成功' : '失败'}，公众号服务内网未验证。
            </p>
          </div>
        </div>}
      </fieldset>
      {save.isError && <ErrorBanner title="配置保存失败" error={save.error} />}
      <div className="flex items-center justify-end gap-3">
        {save.isSuccess && <span className="text-sm text-ok" role="status">配置已保存</span>}
        <Button type="button" variant="outline" disabled={busy} onClick={() => {
          setDraft(defaults(saved, saved.provider || 'gfs'))
          resetStatus()
        }}>取消更改</Button>
        <Button type="submit" disabled={busy}>{save.isPending ? '保存中…' : '保存配置'}</Button>
      </div>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="w-[28rem]">
          <DialogHeader>
            <DialogTitle>确认切换存储来源？</DialogTitle>
            <DialogDescription>切换后历史文件将无法通过新来源读取。系统不会自动迁移文件或更新历史引用，请先确认已完成迁移。</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">取消</Button></DialogClose>
            <Button type="button" onClick={submit}>确认切换</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  )
}

export function FileStoragePage() {
  const storage = useFileStorage()
  return (
    <div>
      <PageHeader title="文件存储" description="官网、工作空间和公众号共用一套配置。保存后新请求立即生效。" />
      {storage.isError && <ErrorBanner error={storage.error} onRetry={() => void storage.refetch()} />}
      {storage.isPending && <Skeleton className="h-64" />}
      {storage.data && <StorageEditor saved={storage.data} />}
    </div>
  )
}
