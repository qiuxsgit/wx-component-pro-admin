import { KeyRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { CopyButton } from '@/components/CopyButton'
import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { Mono } from '@/components/Mono'
import { PageHeader } from '@/components/PageHeader'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatTime } from '@/lib/format'
import { useCreateMCPToken, useMCPTokens, useRevokeMCPToken } from '@/lib/queries'
import type { MCPPermission, MCPToken } from '@/lib/types'

const permissions: { bit: MCPPermission; label: string }[] = [
  { bit: 1, label: '读取 Agent 和模型配置' },
  { bit: 2, label: '写入 Agent 和模型配置' },
  { bit: 4, label: '删除未引用的提示词' },
]
const states = {
  active: { tone: 'ok', label: '有效' },
  expired: { tone: 'warn', label: '已过期' },
  revoked: { tone: 'idle', label: '已吊销' },
} as const

type Action = { kind: 'issue' } | { kind: 'issued'; secret: string } | { kind: 'revoke'; item: MCPToken }

export function MCPTokenPage() {
  const query = useMCPTokens()
  const [action, setAction] = useState<Action | null>(null)
  const [label, setLabel] = useState('')
  const [mask, setMask] = useState(0)
  const [expiry, setExpiry] = useState('')
  const [validation, setValidation] = useState('')
  const create = useCreateMCPToken((secret) => setAction({ kind: 'issued', secret }))
  const revoke = useRevokeMCPToken()
  const pending = create.isPending || revoke.isPending

  function open(next: Action) {
    create.reset()
    revoke.reset()
    setLabel('')
    setMask(0)
    setExpiry('')
    setValidation('')
    setAction(next)
  }

  function close() {
    if (pending) return
    setAction(null)
    create.reset()
    revoke.reset()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = label.trim()
    const date = expiry ? new Date(expiry) : null
    if (!name || Array.from(name).length > 80) { setValidation('请输入 1–80 个字符的名称'); return }
    if (date && !(date.getTime() > Date.now())) { setValidation('到期时间必须晚于当前时间'); return }
    setValidation('')
    create.mutate({ label: name, permissions: mask, expires_at: date?.toISOString() ?? null })
  }

  const items = query.data?.items ?? []
  return <>
    <PageHeader
      title="MCP 令牌"
      description="平台 MCP 可管理 Agent、提示词、模型定价与全局生图模型。写入权限可修改价格和计费倍率。"
      actions={<Button onClick={() => open({ kind: 'issue' })}><KeyRound />签发令牌</Button>}
    />
    {query.isPending && <Skeleton className="h-32" />}
    {query.isError && <ErrorBanner error={query.error} onRetry={() => void query.refetch()} />}
    {query.data && (items.length === 0 ? <EmptyState title="暂无 MCP 令牌" /> : <Table>
      <TableHeader><TableRow>
        <TableHead>序号</TableHead><TableHead>名称</TableHead><TableHead>权限</TableHead><TableHead>状态</TableHead>
        <TableHead>到期时间</TableHead><TableHead>创建时间</TableHead><TableHead>最近使用</TableHead><TableHead className="text-right">操作</TableHead>
      </TableRow></TableHeader>
      <TableBody>{items.map((item, index) => <TableRow key={item.id}>
        <TableCell>{index + 1}</TableCell><TableCell>{item.label}<div className="text-xs text-muted"><Mono>{item.fingerprint}</Mono></div></TableCell>
        <TableCell>{permissions.filter(({ bit }) => (item.permissions & bit) !== 0).map(({ label }) => label).join('、') || '无权限'}</TableCell>
        <TableCell><StatusPill {...states[item.status]} /></TableCell>
        <TableCell><Mono>{item.expires_at ? formatTime(item.expires_at) : '永不过期'}</Mono></TableCell>
        <TableCell><Mono>{formatTime(item.created_at)}</Mono></TableCell><TableCell><Mono>{formatTime(item.last_used_at)}</Mono></TableCell>
        <TableCell className="text-right">{item.status !== 'revoked' && <Button variant="link" size="sm" onClick={() => open({ kind: 'revoke', item })}>吊销</Button>}</TableCell>
      </TableRow>)}</TableBody>
    </Table>)}
    <Dialog open={action !== null} onOpenChange={(value) => { if (!value) close() }}>
      {action && <DialogContent closeDisabled={pending}>
        {action.kind === 'issue' && <>
          <DialogHeader><DialogTitle>签发 MCP 令牌</DialogTitle></DialogHeader>
          <form onSubmit={submit}>
            <DialogBody className="space-y-3">
              {create.isError && <ErrorBanner title="签发失败" error={create.error} />}
              {validation && <p role="alert" className="text-sm text-bad">{validation}</p>}
              <div className="space-y-1"><Label htmlFor="mcp-token-name">名称</Label><Input id="mcp-token-name" required value={label} onChange={(e) => setLabel(e.target.value)} /></div>
              <fieldset className="space-y-1"><legend className="text-sm font-medium">权限</legend>
                {permissions.map(({ bit, label }) => <label key={bit} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="accent-accent" checked={(mask & bit) !== 0} onChange={(e) => setMask(e.target.checked ? mask | bit : mask & ~bit)} />{label}
                </label>)}
              </fieldset>
              <div className="space-y-1"><Label htmlFor="mcp-token-expiry">到期时间（选填）</Label><Input id="mcp-token-expiry" type="datetime-local" value={expiry} onChange={(e) => setExpiry(e.target.value)} /></div>
            </DialogBody>
            <DialogFooter><Button type="button" variant="outline" onClick={close} disabled={pending}>取消</Button><Button type="submit" disabled={pending}>签发</Button></DialogFooter>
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
      </DialogContent>}
    </Dialog>
  </>
}
