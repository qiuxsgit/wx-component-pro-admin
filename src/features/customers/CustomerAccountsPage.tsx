import { Search } from 'lucide-react'
import { useRef, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { Pagination } from '@/components/Pagination'
import { StatusPill } from '@/components/StatusPill'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { errorMessage } from '@/lib/api'
import { formatMaskedPhone, formatTime } from '@/lib/format'
import { useCustomerAccounts, usePlatformSettings, useUpdateCustomerAccount } from '@/lib/queries'
import type { CustomerAccount } from '@/lib/types'

import { PhoneDisplay, PhoneDisplayScope } from './PhoneDisplay'

const PAGE_SIZE = 50

type AccountAction = { kind: 'quota' | 'status'; account: CustomerAccount }

function AccountActionDialog({
  action, defaultQuota, onClose, onRestoreFocus,
}: {
  action: AccountAction
  defaultQuota: number | undefined
  onClose: () => void
  onRestoreFocus: (event: Event) => void
}) {
  const { kind, account } = action
  const quota = kind === 'quota'
  const active = account.status === 1
  const title = quota ? '调整自助建租户额度' : active ? '停用账号' : '启用账号'
  const confirmLabel = quota ? '保存额度' : title
  const [useDefault, setUseDefault] = useState(account.tenant_quota === null)
  const update = useUpdateCustomerAccount()

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="max-w-md" onCloseAutoFocus={onRestoreFocus}>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            const form = new FormData(event.currentTarget)
            if (quota) {
              const amount = useDefault ? null : Number(form.get('tenant_quota'))
              update.mutate({ id: account.account_id, tenant_quota: amount }, { onSuccess: onClose })
            } else {
              update.mutate({ id: account.account_id, status: active ? 0 : 1 }, { onSuccess: onClose })
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              <Mono>{formatMaskedPhone(account.phone)}</Mono>
              {quota ? null : active
                ? ' 停用后，该账号无法登录微信工作台，已有会话会失效。'
                : ' 启用后，该账号可以重新登录微信工作台。'}
            </DialogDescription>
          </DialogHeader>
          {(quota || update.isError) && (
            <DialogBody className="space-y-3">
              {quota && (
                <fieldset className="space-y-3" disabled={update.isPending}>
                  <legend className="mb-2 text-sm font-medium">额度来源</legend>
                  <div className="flex items-center gap-2 text-sm">
                    <label className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="quota_mode"
                        checked={useDefault}
                        onChange={() => setUseDefault(true)}
                        aria-describedby={defaultQuota === undefined ? undefined : 'customer-default-quota'}
                      />
                      <span>使用平台默认值</span>
                    </label>
                    {defaultQuota !== undefined && (
                      <span id="customer-default-quota" className="text-muted">{defaultQuota} 个</span>
                    )}
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="quota_mode"
                      checked={!useDefault}
                      onChange={() => setUseDefault(false)}
                    />
                    <span>设置账号专属额度</span>
                  </label>
                  <div className="space-y-1.5" hidden={useDefault}>
                    <Label htmlFor="customer-tenant-quota">专属额度</Label>
                    <Input
                      id="customer-tenant-quota"
                      name="tenant_quota"
                      type="number"
                      min={0}
                      max={1000}
                      step={1}
                      required
                      defaultValue={account.tenant_quota ?? defaultQuota}
                      disabled={useDefault}
                      aria-describedby="customer-quota-hint"
                    />
                    <p id="customer-quota-hint" className="text-xs text-muted">设为 0 时，该账号无法自助创建租户。</p>
                  </div>
                </fieldset>
              )}
              {update.isError && <Alert tone="bad">{errorMessage(update.error)}</Alert>}
            </DialogBody>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>取消</Button>
            <Button
              type="submit"
              variant={!quota && active ? 'danger' : 'default'}
              disabled={update.isPending}
            >
              {update.isPending ? '处理中…' : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function CustomerAccountsPage() {
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const [action, setAction] = useState<AccountAction | null>(null)
  const actionButton = useRef<HTMLButtonElement | null>(null)
  const phone = params.get('phone') ?? ''
  const offset = Math.max(0, Number.parseInt(params.get('offset') ?? '0', 10) || 0)
  const accounts = useCustomerAccounts({ phone: phone || undefined, limit: PAGE_SIZE, offset })
  const settings = usePlatformSettings()
  const defaultQuota = settings.data?.tenant_quota_default

  function search(prefix: string) {
    setParams(prefix ? { phone: prefix } : {}, { replace: true })
  }

  return (
    <div>
      <PageHeader
        title="客户账号"
        description="按登录手机号查找账号，管理登录状态和自助建租户额度。"
      />
      {settings.isError && (
        <ErrorBanner title="平台默认额度加载失败" error={settings.error} onRetry={() => void settings.refetch()} />
      )}
      <Card className="overflow-hidden">
        <form
          key={phone}
          className="flex flex-wrap items-end gap-2 border-b border-border px-4 py-3"
          onSubmit={(event) => {
            event.preventDefault()
            search(String(new FormData(event.currentTarget).get('phone') ?? '').trim())
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="customer-phone-prefix">手机号前缀</Label>
            <Input
              id="customer-phone-prefix"
              name="phone"
              className="w-60 max-w-full"
              inputMode="numeric"
              pattern="[0-9]{0,11}"
              maxLength={11}
              placeholder="例如 1390000"
              defaultValue={phone}
            />
          </div>
          <Button type="submit" variant="outline"><Search />查询</Button>
          {phone && <Button type="button" variant="ghost" onClick={() => search('')}>清除筛选</Button>}
        </form>
        {accounts.isError ? (
          <div className="p-4">
            <ErrorBanner title="客户账号加载失败" error={accounts.error} onRetry={() => void accounts.refetch()} />
          </div>
        ) : accounts.data ? (
          <>
            {accounts.data.items.length === 0 ? (
              <div className="p-4"><EmptyState title={phone ? '没有匹配的客户账号' : '暂无客户账号'} /></div>
            ) : (
              <PhoneDisplayScope key={location.search}>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>客户账号</TableHead>
                      <TableHead>状态</TableHead>
                      <TableHead className="whitespace-nowrap">自助建租户额度</TableHead>
                      <TableHead>时间</TableHead>
                      <TableHead className="text-right">操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {accounts.data.items.map((account) => {
                      const active = account.status === 1
                      const quota = account.tenant_quota ?? defaultQuota
                      return (
                        <TableRow key={account.account_id}>
                          <TableCell>
                            <div className={account.nickname ? 'font-medium' : 'text-muted'}>
                              {account.nickname || '未设置昵称'}
                            </div>
                            <PhoneDisplay accountId={account.account_id} maskedPhone={account.phone} />
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <StatusPill tone={active ? 'ok' : 'idle'} label={active ? '正常' : '已停用'} />
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div>{quota === undefined ? '—' : quota + ' 个'}</div>
                            <span className="text-xs text-muted">
                              {account.tenant_quota === null ? '平台默认' : '账号专属'}
                              {quota === 0 && ' · 禁止自助创建'}
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <dl className="grid w-max grid-cols-[auto_1fr] items-baseline gap-x-2 gap-y-0.5">
                              <dt className="text-xs text-muted">最近登录</dt>
                              <dd>{account.last_login_at ? <Mono>{formatTime(account.last_login_at)}</Mono> : '从未登录'}</dd>
                              <dt className="text-xs text-muted">注册时间</dt>
                              <dd><Mono>{formatTime(account.created_at)}</Mono></dd>
                            </dl>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap">
                            <Button
                              type="button" size="sm" variant="link" className="px-2"
                              onClick={(event) => {
                                actionButton.current = event.currentTarget
                                setAction({ kind: 'quota', account })
                              }}
                            >
                              调整额度
                            </Button>
                            <Button
                              type="button" size="sm" variant="link" className="px-2"
                              onClick={(event) => {
                                actionButton.current = event.currentTarget
                                setAction({ kind: 'status', account })
                              }}
                            >
                              {active ? '停用' : '启用'}
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </PhoneDisplayScope>
            )}
            <Pagination
              total={accounts.data.total}
              limit={accounts.data.limit}
              offset={accounts.data.offset}
              onChange={(next) => {
                const query = new URLSearchParams(params)
                if (next) query.set('offset', String(next))
                else query.delete('offset')
                setParams(query, { replace: true })
              }}
            />
          </>
        ) : (
          <div className="p-4"><Skeleton className="h-32 w-full" /></div>
        )}
      </Card>
      {action && (
        <AccountActionDialog
          action={action}
          defaultQuota={defaultQuota}
          onClose={() => setAction(null)}
          onRestoreFocus={(event) => {
            if (actionButton.current?.isConnected) {
              event.preventDefault()
              actionButton.current.focus()
            }
          }}
        />
      )}
    </div>
  )
}
