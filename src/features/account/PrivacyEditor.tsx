import { useState } from 'react'

import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatTime } from '@/lib/format'
import { useMPPrivacy, useMPSetPrivacy } from '@/lib/queries'
import type { PrivacyOwnerSetting, PrivacySetting } from '@/lib/types'

const CONTACT_FIELDS: { key: keyof PrivacyOwnerSetting; label: string; placeholder: string }[] = [
  { key: 'contact_email', label: '联系邮箱', placeholder: 'ops@example.com' },
  { key: 'contact_phone', label: '联系电话', placeholder: '13800000000' },
  { key: 'contact_qq', label: '联系 QQ', placeholder: '10000' },
  { key: 'contact_weixin', label: '联系微信', placeholder: 'wxid' },
  { key: 'notice_method', label: '通知方式', placeholder: '如何通知用户隐私政策变更' },
]

const EMPTY_OWNER: PrivacyOwnerSetting = {
  contact_email: '',
  contact_phone: '',
  contact_qq: '',
  contact_weixin: '',
  ext_file_media_id: '',
  notice_method: '',
  store_expire_timestamp: '',
}

/** 表单本体。初值一次性喂进 useState，重置靠父组件换 key（同 DomainEditor）。 */
function PrivacyForm({
  appid,
  data,
  onReload,
}: {
  appid: string
  data: PrivacySetting
  onReload: () => void
}) {
  const save = useMPSetPrivacy(appid)
  const [owner, setOwner] = useState<PrivacyOwnerSetting>(() => ({
    ...EMPTY_OWNER,
    ...data.owner_setting,
  }))

  return (
    <CardContent className="space-y-4">
      {/* 这条不是提醒，是防止误删：微信那个接口是全量覆盖。 */}
      <Alert tone="warn">
        <AlertTitle>只改联系方式，不动隐私类型说明</AlertTitle>
        微信的 <Mono>setprivacysetting</Mono> 是<strong>全量覆盖</strong>接口 ——
        漏传 <Mono>setting_list</Mono> 等于把整份隐私类型说明清空。
        本页保存时不提交它，由服务端用当前配置补齐。要改隐私类型说明，
        请到微信公众平台后台操作。
      </Alert>

      {data.code_exist === 0 ? (
        <Alert tone="idle">
          这个小程序还没上传过代码，微信侧暂时没有可用的隐私类型清单。
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {CONTACT_FIELDS.map((f) => (
          <div key={f.key}>
            <Label htmlFor={f.key}>{f.label}</Label>
            <Input
              id={f.key}
              className="mt-1.5"
              placeholder={f.placeholder}
              value={owner[f.key]}
              onChange={(e) => setOwner((o) => ({ ...o, [f.key]: e.target.value }))}
            />
          </div>
        ))}
      </div>

      {save.isError ? <ErrorBanner title="保存失败" error={save.error} /> : null}
      {save.isSuccess ? <Alert tone="ok">隐私协议配置已更新。</Alert> : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          onClick={() => save.mutate({ owner_setting: owner, setting_list: null })}
          disabled={save.isPending}
        >
          {save.isPending ? '保存中…' : '保存联系方式'}
        </Button>
        <Button variant="outline" onClick={onReload} disabled={save.isPending}>
          重新读取
        </Button>
        {data.update_time > 0 ? (
          <span className="text-[12px] text-faint">
            微信侧更新于 <Mono>{formatTime(new Date(data.update_time * 1000).toISOString())}</Mono>
          </span>
        ) : null}
      </div>

      <div>
        <div className="mb-1.5 text-xs text-faint">
          已声明的隐私类型（只读，共 {data.setting_list.length} 项）
        </div>
        {data.setting_list.length === 0 ? (
          <p className="text-[13px] text-faint">微信侧暂无隐私类型说明。</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-56">类型</TableHead>
                <TableHead>用途说明</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.setting_list.map((it) => (
                <TableRow key={it.privacy_key}>
                  <TableCell>
                    <Mono>{it.privacy_key}</Mono>
                    {it.privacy_label ? (
                      <span className="ml-1.5 text-[12px] text-faint">{it.privacy_label}</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-[13px]">{it.privacy_text || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </CardContent>
  )
}

export function PrivacyEditor({ appid }: { appid: string }) {
  const query = useMPPrivacy(appid)
  const [reloadKey, setReloadKey] = useState(0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>隐私协议</CardTitle>
        <CardDescription>小程序用户隐私保护指引里的开发者联系方式。</CardDescription>
      </CardHeader>

      {query.isPending ? (
        <CardContent>
          <Skeleton className="h-56 w-full" />
        </CardContent>
      ) : query.isError ? (
        <CardContent>
          <ErrorBanner
            title="隐私协议加载失败"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        </CardContent>
      ) : (
        <PrivacyForm
          key={`${appid}:${reloadKey}`}
          appid={appid}
          data={query.data}
          onReload={() => {
            setReloadKey((k) => k + 1)
            void query.refetch()
          }}
        />
      )}
    </Card>
  )
}
