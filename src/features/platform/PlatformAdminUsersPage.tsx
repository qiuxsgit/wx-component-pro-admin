import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { byteLength, MAX_PASSWORD_BYTES, MIN_PASSWORD_BYTES } from '@/features/setup/schema'
import { ApiError } from '@/lib/api'
import { formatTime } from '@/lib/format'
import { qk, useCreatePlatformAdminUser, usePlatformAdminUsers, useUpdatePlatformAdminUser } from '@/lib/queries'
import type { AuthIdentity, PlatformAdminUser } from '@/lib/types'

type Action =
  | { kind: 'create' }
  | { kind: 'reset'; user: PlatformAdminUser }
  | { kind: 'status'; user: PlatformAdminUser }

export function PlatformAdminUsersPage({ identity }: { identity: AuthIdentity }) {
  const query = usePlatformAdminUsers()
  const create = useCreatePlatformAdminUser()
  const update = useUpdatePlatformAdminUser()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [action, setAction] = useState<Action | null>(null)
  const [error, setError] = useState<unknown>(null)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const busy = create.isPending || update.isPending
  const denied = [query.error, error].some((failure) =>
    failure instanceof ApiError && failure.subCode === 40301,
  )

  useEffect(() => {
    if (denied) void qc.invalidateQueries({ queryKey: qk.me })
  }, [denied, qc])

  if (denied) return <EmptyState title="没有权限管理平台管理员" />

  function open(nextAction: Action, button: HTMLButtonElement) {
    trigger.current = button
    setError(null)
    setAction(nextAction)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!action || busy) return
    setError(null)

    if (action.kind === 'status') {
      update.mutate(
        { id: action.user.id, patch: { status: action.user.status === 1 ? 0 : 1 } },
        { onSuccess: () => setAction(null), onError: setError },
      )
      return
    }

    const fields = new FormData(event.currentTarget)
    const password = String(fields.get('password') ?? '')
    const size = byteLength(password)
    if (size < MIN_PASSWORD_BYTES || size > MAX_PASSWORD_BYTES) {
      setError(new Error(size < MIN_PASSWORD_BYTES
        ? `密码至少 ${MIN_PASSWORD_BYTES} 字节`
        : `密码最长 ${MAX_PASSWORD_BYTES} 字节`))
      return
    }

    if (action.kind === 'create') {
      const username = String(fields.get('username') ?? '').trim()
      if (!username || [...username].length > 64) {
        setError(new Error('用户名须为 1 至 64 个字符'))
        return
      }
      create.mutate({ username, password }, { onSuccess: () => setAction(null), onError: setError })
      return
    }

    update.mutate({ id: action.user.id, patch: { password } }, {
      onSuccess: () => {
        setAction(null)
        if (action.user.username === identity.username) {
          qc.clear()
          navigate('/login', { replace: true })
        }
      },
      onError: setError,
    })
  }

  const disabling = action?.kind === 'status' && action.user.status === 1
  const title = action?.kind === 'create' ? '添加子管理员'
    : action?.kind === 'reset' ? '重置密码'
      : disabling ? '停用管理员' : '恢复管理员'

  return (
    <>
      <PageHeader
        title="平台管理员"
        actions={<Button size="sm" onClick={(event) => open({ kind: 'create' }, event.currentTarget)}>
          <Plus /> 添加子管理员
        </Button>}
      />
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => void query.refetch()} /> : null}
      {query.isPending ? <Skeleton className="h-36 w-full" /> : null}
      {query.data ? <Card className="overflow-hidden">
        {query.data.items.length === 0 ? <EmptyState title="暂无平台管理员" /> : (
          <Table className="min-w-[35rem] whitespace-nowrap" aria-label="平台管理员列表">
            <TableHeader>
              <TableRow>
                <TableHead>用户名</TableHead>
                <TableHead>角色</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>最近登录</TableHead>
                <TableHead className="text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.items.map((user) => (
                <TableRow key={user.id} className="h-9">
                  <TableCell className="py-1">
                    {user.username}{user.username === identity.username
                      ? <span className="ml-2 text-xs text-muted">当前账号</span> : null}
                  </TableCell>
                  <TableCell className="py-1">{user.role === 'owner' ? '总管理员' : '子管理员'}</TableCell>
                  <TableCell className="py-1"><StatusPill tone={user.status === 1 ? 'ok' : 'idle'} label={user.status === 1 ? '正常' : '已停用'} /></TableCell>
                  <TableCell className="py-1 text-muted">
                    {user.last_login_at ? <Mono>{formatTime(user.last_login_at)}</Mono> : '未登录'}
                  </TableCell>
                  <TableCell className="py-1">
                    <div className="grid grid-cols-[max-content_2em] justify-end gap-3">
                      <Button
                        variant="link" size="sm" className="h-6 px-0"
                        onClick={(event) => open({ kind: 'reset', user }, event.currentTarget)}
                      >重置密码</Button>
                      {user.role === 'admin' ? <Button
                        variant="link" size="sm" className={`h-6 px-0 ${user.status === 1 ? 'text-bad' : 'text-warn'}`}
                        onClick={(event) => open({ kind: 'status', user }, event.currentTarget)}
                      >{user.status === 1 ? '停用' : '恢复'}</Button> : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card> : null}

      <Dialog open={action !== null} onOpenChange={(open) => { if (!open && !busy) setAction(null) }}>
        {action ? <DialogContent className="max-w-md" onCloseAutoFocus={(event) => {
          event.preventDefault()
          trigger.current?.focus()
        }}>
          <form onSubmit={submit} className="flex min-h-0 flex-col">
            <DialogHeader>
              <DialogTitle>{title}</DialogTitle>
              <DialogDescription>
                {action.kind === 'create' ? '设置该账号首次登录使用的用户名和密码。'
                  : action.kind === 'reset' ? `${action.user.username} 的现有会话将失效，需要用新密码登录。`
                    : disabling ? `${action.user.username} 的现有会话将失效，停用期间无法登录。`
                      : `${action.user.username} 恢复后可以重新登录。`}
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-3">
              {error ? <ErrorBanner title="操作失败" error={error} /> : null}
              {action.kind === 'create' ? <div className="grid gap-1.5">
                <Label htmlFor="platform-admin-username">用户名</Label>
                <Input id="platform-admin-username" name="username" autoComplete="off" required disabled={busy} />
              </div> : null}
              {action.kind !== 'status' ? <div className="grid gap-1.5">
                <Label htmlFor="platform-admin-password">{action.kind === 'create' ? '初始密码' : '新密码'}</Label>
                <Input id="platform-admin-password" name="password" type="password" autoComplete="new-password" required disabled={busy} />
              </div> : null}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setAction(null)}>取消</Button>
              <Button type="submit" size="sm" disabled={busy}
                variant={disabling ? 'danger' : action.kind === 'status' ? 'outline' : 'default'}
                className={action.kind === 'status' && !disabling ? 'border-warn-bd bg-warn-bg text-warn hover:bg-warn-bd' : undefined}
              >{action.kind === 'create' ? '添加' : action.kind === 'reset' ? '重置' : disabling ? '停用' : '恢复'}</Button>
            </DialogFooter>
          </form>
        </DialogContent> : null}
      </Dialog>
    </>
  )
}
