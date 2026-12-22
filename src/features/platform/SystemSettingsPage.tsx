import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'

import { WeChatCallbackURLs } from '@/components/WeChatCallbackURLs'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FieldError } from '@/features/setup/FieldError'
import { useSaveSystemSetting, useSystemSettings } from '@/lib/queries'
import type { SystemSetting } from '@/lib/types'

import { settingLimit, systemSettingSchema } from './settingsSchema'

const secretHelp = '先填写 GFS 服务地址。输入新密钥进行替换，留空可单独修改备注。'

const settingDetails: Record<string, { label: string; help: string } | undefined> = {
  tenant_quota_default: { label: '默认租户额度', help: '填写 0 至 1000 的整数。0 表示使用默认额度的账号不能自助建租户。' },
  sms_daily_limit: { label: '短信验证码日上限', help: '填写 0 至 1000000 的整数。0 表示暂停发送验证码短信。' },
  platform_name: { label: '平台官网名称', help: '留空使用默认名称。' },
  gfs_url: { label: 'GFS 服务地址', help: '填写浏览器和服务端均可访问的地址。更换地址后需重新配置密钥。' },
  gfs_app_id: { label: 'GFS 应用 ID', help: '填写 GFS 应用分配的 ID。' },
  gfs_app_secret: { label: 'GFS 应用密钥', help: secretHelp },
  gfs_public_read_secret: { label: 'GFS 公开读密钥', help: secretHelp },
  user_auth_public_origins: { label: '官网来源', help: '填写允许查询登录状态的官网根地址，多个地址用英文逗号分隔。首项用作工作台的官网入口。留空关闭官网登录态查询。' },
  wechat_callback_origin: { label: '微信回调根地址', help: '填写接收微信推送的 HTTPS 根地址。保存后还需手动更新微信开放平台的两个接收 URL。' },
  oa_auth_origin: { label: '公众号网页授权地址', help: '填写与两个工作台不同的 HTTPS 根地址，不含 /h5/oauth/callback。留空暂停网页授权。' },
  console_origin: { label: '微信工作台地址', help: '填写工作台 HTTPS 根地址，与官网设置同步。授权回跳和个人 MCP 默认使用该地址。' },
  oa_console_origin: { label: '公众号工作台地址', help: '使用与微信工作台同一主域下的另一个 HTTPS 主机，不带端口或路径。留空时使用微信工作台下的 /oa/。' },
  user_auth_redirect_hosts: { label: '授权回跳主机', help: '留空跟随微信工作台。需要单独指定时填写完整主机列表，用英文逗号分隔。首项用于扫码回调，不含协议、端口或路径。' },
  project_mcp_origin: { label: '个人 MCP 来源', help: '留空跟随微信工作台。独立提供个人 MCP 时填写 HTTPS 根地址，不含 /api/v1/mcp。' },
  platform_base_url: { label: '平台对外访问地址', help: '填写管理端对外访问地址，包含协议和非默认端口。管理端 MCP 用它校验请求来源，留空将停用该入口。' },
  toapis_callback_url: { label: 'ToAPIs 回调地址', help: '填写完整的 HTTPS 回调地址，协议、域名和端口须与 ToAPIs Token 的默认回调地址一致。留空时使用平台 HTTPS 地址加 /callback/toapis。' },
}

function SettingEditor({ item, onStart, onSaved }: {
  item: SystemSetting
  onStart: () => void
  onSaved: (label: string) => void
}) {
  const [open, setOpen] = useState(false)
  const details = settingDetails[item.key]
  const label = details?.label ?? item.key
  return (
    <Dialog open={open} onOpenChange={(next) => {
      setOpen(next)
      if (next) onStart()
    }}>
      <DialogTrigger asChild>
        <Button variant="link" size="sm" className="pr-0" aria-label={`编辑${label}`}>编辑</Button>
      </DialogTrigger>
      <DialogContent className="w-[min(28rem,calc(100vw-2rem))]">
        <DialogHeader>
          <DialogTitle>编辑配置</DialogTitle>
          <DialogDescription>{label}</DialogDescription>
        </DialogHeader>
        <SettingForm item={item} help={details?.help} onSaved={() => {
          setOpen(false)
          onSaved(label)
        }} />
      </DialogContent>
    </Dialog>
  )
}

function SettingForm({ item, help, onSaved }: { item: SystemSetting; help?: string; onSaved: () => void }) {
  const save = useSaveSystemSetting()
  const limit = settingLimit(item.key)
  const { control, register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(systemSettingSchema(item.key)),
    defaultValues: { value: item.secret ? '' : item.value ?? '', remark: item.remark },
  })

  const currentValue = useWatch({ control, name: 'value' })

  return (
    <form
      className="flex min-h-0 flex-col"
      noValidate
      onSubmit={handleSubmit(({ value, remark }) => {
        save.mutate({ key: item.key, value: item.secret && value === '' ? undefined : value, remark }, { onSuccess: onSaved })
      })}
    >
      <DialogBody className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="system-setting-value">配置值</Label>
          <Input
            id="system-setting-value"
            type={item.secret ? 'password' : limit !== undefined ? 'number' : item.key.endsWith('_url') || item.key.endsWith('_origin') ? 'url' : 'text'}
            min={limit !== undefined ? 0 : undefined}
            max={limit}
            autoComplete={item.secret ? 'new-password' : 'off'}
            placeholder={item.secret && item.configured ? '已配置，留空保留' : undefined}
            disabled={save.isPending}
            aria-invalid={Boolean(errors.value)}
            aria-describedby={help ? 'system-setting-help' : undefined}
            {...register('value')}
          />
          {help ? <p id="system-setting-help" className="text-xs text-muted">{help}</p> : null}
          <FieldError message={errors.value?.message} />
          {item.key === 'wechat_callback_origin' && <WeChatCallbackURLs origin={currentValue} />}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="system-setting-remark">备注</Label>
          <textarea
            id="system-setting-remark"
            rows={3}
            className="w-full resize-y rounded-md border border-border-strong bg-bg px-3 py-2 text-sm text-fg focus-visible:border-accent"
            disabled={save.isPending}
            aria-invalid={Boolean(errors.remark)}
            {...register('remark')}
          />
          <FieldError message={errors.remark?.message} />
        </div>
        {save.isError ? <ErrorBanner title="设置保存失败" error={save.error} /> : null}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild><Button type="button" variant="outline">取消</Button></DialogClose>
        <Button type="submit" disabled={save.isPending}>{save.isPending ? '保存中…' : '保存'}</Button>
      </DialogFooter>
    </form>
  )
}

function SettingValue({ item }: { item: SystemSetting }) {
  if (item.secret) return <span className="text-[13px] text-muted">{item.configured ? '已配置' : '未配置'}</span>
  if (!item.value) {
    return <span className="text-[13px] text-muted">{item.key === 'platform_name' ? '使用默认名称' : '未配置'}</span>
  }
  if (item.key === 'gfs_app_id') return <Mono>{item.value}</Mono>
  return <span className="font-medium tabular-nums">{item.value}</span>
}

export function SystemSettingsPage() {
  const settings = useSystemSettings()
  const [savedName, setSavedName] = useState('')

  return (
    <div>
      <PageHeader title="系统设置" />
      {settings.isError ? (
        <ErrorBanner title="系统设置加载失败" error={settings.error} onRetry={() => void settings.refetch()} />
      ) : null}
      {settings.isPending ? <Skeleton className="h-52 w-full" /> : null}
      {settings.data?.items.length === 0 ? <EmptyState title="暂无可编辑的系统设置" /> : null}
      {settings.data?.items.length ? (
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <Table className="min-w-[34rem]">
            <TableHeader className="bg-raised">
              <TableRow>
                <TableHead scope="col" className="w-[24%] px-4 text-muted">配置项</TableHead>
                <TableHead scope="col" className="w-[28%] px-4 text-muted">当前值</TableHead>
                <TableHead scope="col" className="px-4 text-muted">备注</TableHead>
                <TableHead scope="col" className="w-18 px-4 text-right text-muted">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {settings.data.items.map((item) => (
                <TableRow key={item.key}>
                  <TableCell className="px-4">
                    <div className="font-medium">{settingDetails[item.key]?.label ?? item.key}</div>
                    {item.key.startsWith('gfs_') ? <Mono className="block text-[11px] text-muted">{item.key}</Mono> : null}
                  </TableCell>
                  <TableCell className="px-4 [overflow-wrap:anywhere]"><SettingValue item={item} /></TableCell>
                  <TableCell className="px-4 text-[13px] text-muted [overflow-wrap:anywhere]">{item.remark || '—'}</TableCell>
                  <TableCell className="px-4 text-right">
                    <SettingEditor item={item} onStart={() => setSavedName('')} onSaved={setSavedName} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
      <p role="status" className="mt-2 text-[13px] text-ok">{savedName ? `已保存${savedName}` : ''}</p>
    </div>
  )
}
