import { KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'

import { CopyButton } from '@/components/CopyButton'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { DateField, PickerDialogContent } from '@/components/ui/date-picker'
import { Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatTime } from '@/lib/format'
import { useCreateMCPToken, useMCPTokens, useRevokeMCPToken, useUpdateMCPToken } from '@/lib/queries'
import type { MCPToken } from '@/lib/types'
import { MCPApprovalDialog } from './MCPApprovalDialog'

const states = {
  active: { tone: 'ok', label: '有效' },
  expired: { tone: 'warn', label: '已过期' },
  revoked: { tone: 'idle', label: '已吊销' },
} as const

type Action = { kind: 'edit'; item: MCPToken } | { kind: 'issue' } | { kind: 'issued'; secret: string } | { kind: 'revoke'; item: MCPToken }

export function MCPTokenPage() {
  const query = useMCPTokens()
  const [params, setParams] = useSearchParams()
  const confirmation = params.get('confirmation')
  const [action, setAction] = useState<Action | null>(null)
  const [label, setLabel] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [expiry, setExpiry] = useState('')
  const [validation, setValidation] = useState('')
  const create = useCreateMCPToken((secret) => setAction({ kind: 'issued', secret }))
  const update = useUpdateMCPToken()
  const revoke = useRevokeMCPToken()
  const pending = create.isPending || update.isPending || revoke.isPending

  function open(next: Action) {
    create.reset()
    revoke.reset()
    update.reset()
    setLabel('')
    setSelected(next.kind === 'edit' ? next.item.permissions : [])
    setExpiry('')
    setValidation('')
    setAction(next)
  }

  function close() {
    if (pending) return
    setAction(null)
    create.reset()
    revoke.reset()
    update.reset()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (action?.kind === 'edit') {
      update.mutate({ id: action.item.id, ver: action.item.ver, permissions: selected }, { onSuccess: () => setAction(null) })
      return
    }
    const name = label.trim()
    const date = expiry ? new Date(expiry) : null
    if (!name || Array.from(name).length > 80) { setValidation('请输入 1–80 个字符的名称'); return }
    if (date && !(date.getTime() > Date.now())) { setValidation('到期时间必须晚于当前时间'); return }
    setValidation('')
    create.mutate({ label: name, permissions: selected, expires_at: date?.toISOString() ?? null })
  }

  const items = query.data?.items ?? []
  const permissions = query.data?.permission_options ?? []
  const groups = [...new Set(permissions.map((p) => p.group))]
  const granted = permissions.filter((p) => selected.includes(p.key))
  const tools = granted.filter((p) => p.requires.every((key) => selected.includes(key))).flatMap((p) => p.tools)
  const editing = action?.kind === 'edit'
  return <>
    <PageHeader
      title="MCP 令牌"
      description="平台 MCP 可排查授权、回调与费用问题。模型定价与全局生图模型可分别授权。"
      actions={<><Button variant="outline" onClick={() => setParams({ confirmation: '' })}>确认请求</Button>
        <Button disabled={!permissions.length} onClick={() => open({ kind: 'issue' })}><KeyRound />签发令牌</Button></>}
    />
    {confirmation !== null && <MCPApprovalDialog key={confirmation} initialID={confirmation}
      onClose={() => setParams({}, { replace: true })} />}
    {query.isPending && <Skeleton className="h-32" />}
    {query.isError && <ErrorBanner error={query.error} onRetry={() => void query.refetch()} />}
    {query.data && (items.length === 0 ? <EmptyState title="暂无 MCP 令牌" /> : <Table>
      <TableHeader><TableRow>
        <TableHead>序号</TableHead><TableHead>名称</TableHead><TableHead>权限</TableHead><TableHead>状态</TableHead>
        <TableHead>到期时间</TableHead><TableHead>创建时间</TableHead><TableHead>最近使用</TableHead><TableHead className="text-right">操作</TableHead>
      </TableRow></TableHeader>
      <TableBody>{items.map((item, index) => <TableRow key={item.id}>
        <TableCell>{index + 1}</TableCell><TableCell>{item.label}<div className="text-xs text-muted"><Mono>{item.fingerprint}</Mono></div></TableCell>
        <TableCell className="max-w-80 whitespace-normal">{permissions.filter(({ key }) => item.permissions.includes(key)).map(({ label }) => label).join('、') || '无权限'}</TableCell>
        <TableCell><StatusPill {...states[item.status]} /></TableCell>
        <TableCell><Mono>{item.expires_at ? formatTime(item.expires_at) : '永不过期'}</Mono></TableCell>
        <TableCell><Mono>{formatTime(item.created_at)}</Mono></TableCell><TableCell><Mono>{formatTime(item.last_used_at)}</Mono></TableCell>
        <TableCell className="text-right">
          {item.status === 'active' && permissions.length > 0 && <Button variant="link" size="sm" onClick={() => open({ kind: 'edit', item })}>编辑权限</Button>}
          {item.status !== 'revoked' && <Button variant="link" size="sm" onClick={() => open({ kind: 'revoke', item })}>吊销</Button>}</TableCell>
      </TableRow>)}</TableBody>
    </Table>)}
    <Dialog open={action !== null} onOpenChange={(value) => { if (!value) close() }}>
      {action && <PickerDialogContent closeDisabled={pending}>
        {(action.kind === 'issue' || editing) && <>
          <DialogHeader>
            <DialogTitle>{editing ? `编辑权限 · ${action.item.label}` : '签发 MCP 令牌'}</DialogTitle>
            <DialogDescription>授权范围为整个平台，包含未来新增的工作空间和账号。变更在下次请求时生效，客户端可重新连接刷新列表。</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="flex min-h-0 flex-col">
            <DialogBody className="space-y-4">
              {create.isError && <ErrorBanner title="签发失败" error={create.error} />}
              {update.isError && <ErrorBanner title="权限未保存" error={update.error} />}
              {validation && <p role="alert" className="text-sm text-bad">{validation}</p>}
              {!editing && <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1"><Label htmlFor="mcp-token-name">名称</Label><Input id="mcp-token-name" required value={label} onChange={(e) => setLabel(e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor="mcp-token-expiry">到期时间（选填）</Label>
                  <DateField id="mcp-token-expiry" local precision="minute" value={expiry} onChange={setExpiry} /></div>
              </div>}
              {groups.map((group) => <fieldset key={group}>
                <legend className="mb-2 text-sm font-medium">{group}</legend>
                <div className="grid grid-cols-3 gap-2">
                  {permissions.filter((p) => p.group === group).map(({ key, label, requires }) => <div key={key}>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" className="accent-accent" checked={selected.includes(key)} onChange={(e) => setSelected(e.target.checked ? [...selected, key] : selected.filter((k) => k !== key))} />{label}
                    </label>
                    {requires.length > 0 && <p className="ml-5 text-xs text-muted">
                      需同时勾选{permissions.filter((p) => requires.includes(p.key)).map((p) => p.label).join('、')}
                    </p>}
                  </div>)}
                </div>
              </fieldset>)}
              <section className="space-y-2 rounded-md border border-border p-3">
                <h3 className="text-sm font-medium">预计可用工具 · {tools.length}</h3>
                {tools.length > 0 ? <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                  {tools.map((tool) => <Mono key={tool}>{tool}</Mono>)}
                </div> : <p className="text-xs text-muted">当前授权无法调用任何工具。</p>}
                {granted.some((p) => !p.requires.every((key) => selected.includes(key))) &&
                  <p className="text-xs text-warn">缺少前置权限的工具不会生效。</p>}
              </section>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close} disabled={pending}>取消</Button>
              <Button type="submit" disabled={pending}>{editing ? '保存权限' : '签发'}</Button>
            </DialogFooter>
          </form>
        </>}
        {action.kind === 'issued' && <>
          <DialogHeader><DialogTitle>令牌已签发</DialogTitle><DialogDescription>明文只显示这一次，关闭后无法再次查看。</DialogDescription></DialogHeader>
          <DialogBody className="flex items-center gap-2"><Mono className="min-w-0 flex-1 break-all">{action.secret}</Mono><CopyButton value={action.secret} /></DialogBody>
          <DialogFooter><Button onClick={close} disabled={pending}>完成</Button></DialogFooter>
        </>}
        {action.kind === 'revoke' && <>
          <DialogHeader><DialogTitle>吊销令牌</DialogTitle><DialogDescription>吊销后，「{action.item.label}」无法继续调用平台 MCP。</DialogDescription></DialogHeader>
          {revoke.isError && <DialogBody><ErrorBanner title="吊销失败" error={revoke.error} /></DialogBody>}
          <DialogFooter><Button variant="outline" onClick={close} disabled={pending}>取消</Button><Button variant="danger" disabled={pending} onClick={() => revoke.mutate(action.item, { onSuccess: () => setAction(null) })}>确认吊销</Button></DialogFooter>
        </>}
      </PickerDialogContent>}
    </Dialog>
  </>
}
