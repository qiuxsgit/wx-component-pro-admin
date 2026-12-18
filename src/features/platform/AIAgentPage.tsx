import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'

import { EmptyState } from '@/components/EmptyState'
import { ErrorBanner } from '@/components/ErrorBanner'
import { PageHeader } from '@/components/PageHeader'
import { StatusPill } from '@/components/StatusPill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogBody, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { ApiError } from '@/lib/api'
import { qk, useAIAgents, useAIAssets, useChangeAIAgent, useSaveAIAgent } from '@/lib/queries'
import type { AIAgent, AIAgentInput, AIAgentList, AIAgentRole, AIAsset } from '@/lib/types'
import { cn } from '@/lib/utils'

import { AIModelPicker, aiSelectClass } from './AIModelPicker'

function AssetSelection({ label, items, selected, onChange }: {
  label: string; items: AIAsset[]; selected: string[]; onChange: (ids: string[]) => void
}) {
  return <fieldset className="min-w-0 space-y-1 rounded-md border border-border px-3 pb-2">
    <legend className="px-1 text-sm font-medium">{label}</legend>
    {items.length === 0 && <p className="text-xs text-muted">暂无{label}</p>}
    {items.map(item => <label key={item.id} className="flex items-center gap-2 text-sm">
      <input type="checkbox" className="accent-accent" checked={selected.includes(item.id)}
        onChange={event => onChange(event.target.checked ? [...selected, item.id] : selected.filter(id => id !== item.id))} />
      {item.name}
    </label>)}
  </fieldset>
}

function AgentForm({ item, roles, selectedRole, onSaved }: {
  item?: AIAgent; roles: AIAgentList['roles']; selectedRole: AIAgentRole | ''; onSaved: () => void
}) {
  const formId = useId()
  const [input, setInput] = useState<AIAgentInput | (Omit<AIAgentInput, 'role'> & { role: '' })>(item ? {
    name: item.name, role: item.role, provider_id: item.provider_id, model: item.model, model_name: item.model_name,
    persona_id: item.persona_id, work_id: item.work_id, rule_ids: item.rule_ids, skill_ids: item.skill_ids,
  } : { name: '', role: selectedRole, provider_id: '', model: '', model_name: '', persona_id: '', work_id: '', rule_ids: [], skill_ids: [] })
  const persona = useAIAssets('persona')
  const work = useAIAssets('work')
  const rules = useAIAssets('rule')
  const skills = useAIAssets('skill')
  const mutation = useSaveAIAgent()
  const failed = [persona, work, rules, skills].find(source => source.isError)
  const loading = [persona, work, rules, skills].some(source => source.isPending)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (input.role && input.name.trim() && input.model && input.skill_ids.length) {
      mutation.mutate({ id: item?.id, input: { ...input, role: input.role } }, { onSuccess: onSaved })
    }
  }

  return <DialogContent className="w-[36rem]" closeDisabled={mutation.isPending}>
    <DialogHeader>
      <DialogTitle>{item ? '编辑 Agent' : '新增 Agent'}</DialogTitle>
      <DialogDescription>{item ? '保存后用于新任务。' : '保存后为停用状态，可在列表中启用。'}</DialogDescription>
    </DialogHeader>
    <form className="flex min-h-0 flex-col" onSubmit={submit}>
      <DialogBody className="space-y-3">
        {mutation.isError && <ErrorBanner title="保存 Agent 失败" error={mutation.error} />}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1"><Label htmlFor={formId + 'name'}>名称</Label>
            <Input id={formId + 'name'} required maxLength={80} value={input.name} onChange={event => setInput({ ...input, name: event.target.value })} />
          </div>
          <div className="space-y-1"><Label htmlFor={formId + 'role'}>角色</Label>
            {item ? <Input id={formId + 'role'} readOnly value={roles.find(role => role.role === item.role)?.name ?? item.role} />
              : <select id={formId + 'role'} required className={aiSelectClass} value={input.role}
                onChange={event => setInput({ ...input, role: event.target.value as AIAgentRole | '' })}>
                <option value="">请选择角色</option>
                {roles.map(role => <option key={role.role} value={role.role}>{role.name}</option>)}
              </select>}
          </div>
        </div>
        <AIModelPicker value={input} onChange={choice => setInput(current => ({ ...current, ...choice }))} />
        {failed && <ErrorBanner title="加载提示词配置失败" error={failed.error} onRetry={() => void failed.refetch()} />}
        {loading ? <Skeleton className="h-16" /> : <>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1"><Label htmlFor={formId + 'persona'}>人设</Label>
              <select id={formId + 'persona'} className={aiSelectClass} required value={input.persona_id} onChange={event => setInput({ ...input, persona_id: event.target.value })}>
                <option value="">请选择人设</option>{persona.data?.items.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </div>
            <div className="space-y-1"><Label htmlFor={formId + 'work'}>工作内容</Label>
              <select id={formId + 'work'} className={aiSelectClass} required value={input.work_id} onChange={event => setInput({ ...input, work_id: event.target.value })}>
                <option value="">请选择工作内容</option>{work.data?.items.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <p className="text-sm text-muted">公共指令、输出约定、工具说明和场景补充按操作自动引用，可在「AI 配置」下的「提示词库」中分别编辑。</p>
            <AssetSelection label="规则" items={rules.data?.items ?? []} selected={input.rule_ids} onChange={ids => setInput({ ...input, rule_ids: ids })} />
            <AssetSelection label="技能（至少一项）" items={skills.data?.items ?? []} selected={input.skill_ids} onChange={ids => setInput({ ...input, skill_ids: ids })} />
          </div>
        </>}
      </DialogBody>
      <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={mutation.isPending}>取消</Button></DialogClose>
        <Button type="submit" disabled={loading || !!failed || mutation.isPending || !input.model || !input.skill_ids.length}>保存</Button>
      </DialogFooter>
    </form>
  </DialogContent>
}

function AgentEditor({ item, roles, selectedRole }: { item?: AIAgent; roles: AIAgentList['roles']; selectedRole: AIAgentRole | '' }) {
  const [open, setOpen] = useState(false)
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>{item ? <Button variant="link" size="sm">编辑</Button> : <Button size="sm"><Plus />新增 Agent</Button>}</DialogTrigger>
    {open && <AgentForm item={item} roles={roles} selectedRole={selectedRole} onSaved={() => setOpen(false)} />}
  </Dialog>
}

type Action = '启用' | '停用' | '删除'

function AgentAction({ item, current, role, action }: { item: AIAgent; current?: AIAgent; role: string; action: Action }) {
  const [intent, setIntent] = useState<{ action: Action; active?: AIAgent }>()
  const cache = useQueryClient()
  const mutation = useChangeAIAgent()
  const chosen = intent?.action ?? action
  const removing = chosen === '删除'
  const enabling = chosen === '启用'
  const stale = mutation.error instanceof ApiError && mutation.error.subCode === 40918
  const active = intent?.active
  const alreadyChanged = stale && (active?.id === item.id) === enabling
  const description = removing ? '删除后无法恢复。' : enabling
    ? active && active.id !== item.id ? `「${active.name}」将自动停用。「${item.name}」将接收该角色的新任务。` : '此 Agent 将接收该角色的新任务。'
    : `停用后，「${role}」暂停接收新任务，直到再次启用 Agent。`

  function confirm() {
    mutation.mutate({ id: item.id, status: removing ? undefined : { enabled: enabling, expected_active_id: active?.id ?? null } }, {
      onSuccess: () => setIntent(undefined),
      onError: error => {
        if (!(error instanceof ApiError) || error.subCode !== 40918) return
        const updated = cache.getQueryData<AIAgentList>(qk.aiAgents)
        const activeId = updated?.roles.find(group => group.role === item.role)?.active_id
        setIntent({ action: chosen, active: updated?.items.find(agent => agent.id === activeId) })
      },
    })
  }

  return <Dialog open={!!intent} onOpenChange={open => {
    if (open) mutation.reset()
    setIntent(open ? { action, active: current } : undefined)
  }}>
    <DialogTrigger asChild><Button variant="link" size="sm" className={action === '删除' ? 'text-bad' : undefined}>{action}</Button></DialogTrigger>
    <DialogContent className="w-[28rem]" closeDisabled={mutation.isPending}>
      <DialogHeader><DialogTitle>{chosen} {item.name}</DialogTitle><DialogDescription>{alreadyChanged ? `此 Agent 当前已${chosen}。` : description}</DialogDescription></DialogHeader>
      {mutation.isError && !alreadyChanged && <DialogBody><ErrorBanner title={stale ? '请核对当前启用项后再确认' : `${chosen}失败`} error={mutation.error} /></DialogBody>}
      <DialogFooter><DialogClose asChild><Button type="button" variant="outline" disabled={mutation.isPending}>{alreadyChanged ? '关闭' : '取消'}</Button></DialogClose>
        {!alreadyChanged && <Button variant={removing ? 'danger' : 'default'} disabled={mutation.isPending} onClick={confirm}>确认{chosen}</Button>}
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

export function AIAgentPage() {
  const agents = useAIAgents()
  const [role, setRole] = useState<AIAgentRole | ''>('')
  const [state, setState] = useState('')
  const roles = agents.data?.roles ?? []
  const items = agents.data?.items ?? []
  const filtered = items.filter(item => (!role || role === item.role) && (!state || item.enabled === (state === 'enabled')))
  return <>
    <PageHeader title="Agents" description="按角色管理公众号的对话、写文案、排版、续写和审稿。"
      actions={agents.data && <AgentEditor roles={roles} selectedRole={role} />} />
    {agents.isPending && <Skeleton className="h-36" />}
    {agents.isError && <ErrorBanner title="加载 Agents 失败" error={agents.error} onRetry={() => void agents.refetch()} />}
    {agents.data && <Card className="overflow-hidden">
      <div className="flex items-center gap-3 border-b border-border p-3">
        <label className="flex items-center gap-2 whitespace-nowrap text-sm text-muted">角色
          <select className={cn(aiSelectClass, 'w-auto')} value={role} onChange={event => setRole(event.target.value as AIAgentRole | '')}>
            <option value="">全部角色</option>{roles.map(option => <option key={option.role} value={option.role}>{option.name}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 whitespace-nowrap text-sm text-muted">状态
          <select className={cn(aiSelectClass, 'w-auto')} value={state} onChange={event => setState(event.target.value)}>
            <option value="">全部状态</option><option value="enabled">已启用</option><option value="disabled">已停用</option>
          </select>
        </label>
        <span className="ml-auto text-xs text-muted">{filtered.length} 个 Agent</span>
      </div>
      {filtered.length === 0 ? <div className="p-4"><EmptyState title={role || state ? '暂无符合条件的 Agent' : '暂无 Agent'}
        action={role || state ? <Button variant="outline" size="sm" onClick={() => { setRole(''); setState('') }}>清除筛选</Button> : undefined} /></div>
        : <Table>
          <TableHeader><TableRow><TableHead>名称</TableHead><TableHead>角色</TableHead><TableHead>提供商与模型</TableHead><TableHead>状态</TableHead><TableHead className="text-right">操作</TableHead></TableRow></TableHeader>
          <TableBody>{filtered.map(item => {
            const group = roles.find(value => value.role === item.role)
            const active = items.find(value => value.id === group?.active_id)
            return <TableRow key={item.id}>
              <TableCell className="font-medium">{item.name}</TableCell><TableCell>{group?.name ?? item.role}</TableCell>
              <TableCell><div>{item.provider_name}</div><div className="text-xs text-muted">{item.model_name || item.model}</div></TableCell>
              <TableCell><StatusPill tone={item.enabled ? 'ok' : 'idle'} label={item.enabled ? '已启用' : '已停用'} /></TableCell>
              <TableCell><div className="flex justify-end gap-1">
                <AgentEditor item={item} roles={roles} selectedRole={role} />
                <AgentAction item={item} current={active} role={group?.name ?? item.role} action={item.enabled ? '停用' : '启用'} />
                {!item.enabled && <AgentAction item={item} role={group?.name ?? item.role} action="删除" />}
              </div></TableCell>
            </TableRow>
          })}</TableBody>
        </Table>}
    </Card>}
  </>
}
